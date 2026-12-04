import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { can } from "@/core/permissions";
import { computePayslip, payrollStepAllowed, type Allowance, type PayrollRules } from "@/core/worksuite";
import { getDb } from "../../db";
import * as s from "../../db/schema";
import { audit, type Actor, type ReqCtx } from "../../audit";
import { AppError } from "../../errors";
import { notifyUser } from "../notifications";
import { isDeveloper } from "../developer";
import { ensureWorksuiteSeed, requireModule } from "./common";
import { postJournal } from "./finance";

/**
 * Payroll with separation of duties (ported from Fodan Softnet): one person prepares, a second approves, a third authorises
 * payment, which posts the ledger entry. Rule sets are versioned; a run keeps the version it used. Staff see only their own
 * payslips, and only after the run is paid.
 */
export async function latestRules() {
  await ensureWorksuiteSeed();
  const [r] = await getDb().select().from(s.wsPayrollRuleSets).orderBy(desc(s.wsPayrollRuleSets.version)).limit(1);
  return r;
}

export async function ruleSets(actor: Actor) {
  await requireModule(actor, "payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  await ensureWorksuiteSeed();
  return getDb().select().from(s.wsPayrollRuleSets).orderBy(desc(s.wsPayrollRuleSets.version));
}

/** Publishes a new rule-set version (old versions are never edited). */
export async function publishRules(actor: Actor, input: { name: string; effectiveFrom: string; rules: PayrollRules; notes?: string }, ctx: ReqCtx = {}) {
  await requireModule(actor, "payroll", ["payroll.prepare"]);
  const r = input.rules;
  if (!input.name.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom)) throw new AppError("VALIDATION", "Give the rule set a name and an effective date.");
  if (!r.taxBands.length || r.taxBands.some((b) => !(b.rate >= 0 && b.rate <= 100)) || r.taxBands[r.taxBands.length - 1].upTo !== null) throw new AppError("VALIDATION", "Tax bands need rates from 0 to 100, and the last band must have no upper limit.");
  for (const [k, v] of [["pensionEmployeePct", r.pensionEmployeePct], ["pensionEmployerPct", r.pensionEmployerPct], ["nhfPct", r.nhfPct], ["rentReliefPct", r.rentReliefPct]] as const) if (!(v >= 0 && v <= 100)) throw new AppError("VALIDATION", `${k} must be from 0 to 100.`);
  const cur = await latestRules();
  const [row] = await getDb().insert(s.wsPayrollRuleSets).values({ version: (cur?.version ?? 0) + 1, name: input.name.trim().slice(0, 160), effectiveFrom: input.effectiveFrom, rules: r as unknown as Record<string, unknown>, notes: input.notes?.slice(0, 2000) ?? "", createdBy: actor.id }).returning();
  await audit({ actor, action: "payroll.rules_publish", entityType: "ws_payroll_rule_set", entityId: row.id, summary: `Version ${row.version}`, metadata: r }, ctx);
  return row;
}

export async function grades(actor: Actor) {
  await requireModule(actor, "payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  return getDb().select().from(s.wsSalaryGrades).orderBy(asc(s.wsSalaryGrades.code));
}

export async function saveGrade(actor: Actor, i: { code: string; name: string; basicMinor: number; allowances: Allowance[] }, ctx: ReqCtx = {}) {
  await requireModule(actor, "payroll", ["payroll.prepare"]);
  const code = i.code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,20}$/.test(code) || !i.name.trim()) throw new AppError("VALIDATION", "Give the grade a short code (letters, numbers) and a name.");
  if (!Number.isInteger(i.basicMinor) || i.basicMinor < 0 || i.allowances.some((a) => !a.name.trim() || !Number.isInteger(a.amountMinor) || a.amountMinor < 0)) throw new AppError("VALIDATION", "Check the amounts.");
  const db = getDb();
  const [cur] = await db.select().from(s.wsSalaryGrades).where(eq(s.wsSalaryGrades.code, code));
  if (cur) await db.update(s.wsSalaryGrades).set({ name: i.name.trim(), basicMinor: i.basicMinor, allowances: i.allowances }).where(eq(s.wsSalaryGrades.id, cur.id));
  else await db.insert(s.wsSalaryGrades).values({ code, name: i.name.trim(), basicMinor: i.basicMinor, allowances: i.allowances });
  await audit({ actor, action: cur ? "payroll.grade_update" : "payroll.grade_create", entityType: "ws_salary_grade", entityId: code }, ctx);
}

/** Step 1, preparation: recomputes every active personnel file with pay from the latest rule set. */
export async function preparePayroll(actor: Actor, period: string, adjustments: Record<string, { bonusMinor?: number; arrearsMinor?: number; otherDeductionsMinor?: number }>, ctx: ReqCtx = {}) {
  await requireModule(actor, "payroll", ["payroll.prepare"]);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new AppError("VALIDATION", "The period must look like 2026-12.");
  const rs = await latestRules();
  const db = getDb();
  const [exists] = await db.select().from(s.wsPayrollRuns).where(eq(s.wsPayrollRuns.period, period));
  if (exists && exists.status !== "prepared") throw new AppError("CONFLICT", `Payroll for ${period} is already ${exists.status}.`);
  const emps = (await db.select().from(s.wsEmployees).where(eq(s.wsEmployees.status, "active"))).filter((e) => e.basicMinor > 0 || (e.allowances ?? []).some((a) => a.amountMinor > 0));
  if (!emps.length) throw new AppError("VALIDATION", "No active personnel file has pay set. Set pay on each file under HR first.");
  return db.transaction(async (tx) => {
    let run = exists;
    if (run) await tx.delete(s.wsPayslips).where(eq(s.wsPayslips.runId, run.id));
    else [run] = await tx.insert(s.wsPayrollRuns).values({ period, ruleSetId: rs.id, preparedBy: actor.id }).returning();
    let g = 0, n = 0;
    for (const e of emps) {
      const p = computePayslip(e.basicMinor, e.allowances ?? [], rs.rules as unknown as PayrollRules, adjustments[e.userId] ?? {});
      await tx.insert(s.wsPayslips).values({ runId: run.id, userId: e.userId, lines: { earnings: p.earnings, deductions: p.deductions, employerPension: p.employerPension, paye: p.paye, pension: p.pension, nhf: p.nhf, ruleVersion: rs.version, staffNo: e.staffNo, position: e.position }, grossMinor: p.gross, deductionsMinor: p.totalDeductions, netMinor: p.net });
      g += p.gross; n += p.net;
    }
    await tx.update(s.wsPayrollRuns).set({ ruleSetId: rs.id, preparedBy: actor.id, totalGrossMinor: g, totalNetMinor: n, status: "prepared", approvedBy: null, approvedAt: null }).where(eq(s.wsPayrollRuns.id, run.id));
    await audit({ actor, action: "payroll.prepare", entityType: "ws_payroll_run", entityId: run.id, summary: period, metadata: { employees: emps.length, gross: g, net: n, ruleVersion: rs.version } }, ctx, tx);
    return run;
  });
}

/** Step 2, approval by someone other than the preparer. */
export async function approvePayroll(actor: Actor, runId: string, ctx: ReqCtx = {}) {
  await requireModule(actor, "payroll", ["payroll.approve"]);
  const db = getDb();
  const [run] = await db.select().from(s.wsPayrollRuns).where(eq(s.wsPayrollRuns.id, runId));
  if (!run || run.status !== "prepared") throw new AppError("VALIDATION", "Only a prepared payroll can be approved.");
  if (!payrollStepAllowed("approve", run, actor.id, await isDeveloper(actor.id))) throw new AppError("FORBIDDEN", "The person who prepared a payroll cannot approve it.");
  await db.update(s.wsPayrollRuns).set({ status: "approved", approvedBy: actor.id, approvedAt: new Date() }).where(eq(s.wsPayrollRuns.id, runId));
  await audit({ actor, action: "payroll.approve", entityType: "ws_payroll_run", entityId: runId, summary: run.period }, ctx);
}

/** Step 3, payment by someone who neither prepared nor approved. Posts the payroll journal and releases payslips. */
export async function payPayroll(actor: Actor, runId: string, ctx: ReqCtx = {}) {
  await requireModule(actor, "payroll", ["payroll.pay"]);
  const dev = await isDeveloper(actor.id);
  const db = getDb();
  const out = await db.transaction(async (tx) => {
    const [run] = await tx.select().from(s.wsPayrollRuns).where(eq(s.wsPayrollRuns.id, runId)).for("update");
    if (!run || run.status !== "approved") throw new AppError("VALIDATION", "Only an approved payroll can be paid.");
    if (!payrollStepAllowed("pay", run, actor.id, dev)) throw new AppError("FORBIDDEN", "Payment must be authorised by someone who neither prepared nor approved this payroll.");
    const slips = await tx.select().from(s.wsPayslips).where(eq(s.wsPayslips.runId, runId));
    const sum = (k: string) => slips.reduce((t, p) => t + Number((p.lines as Record<string, number>)[k] ?? 0), 0);
    const gross = slips.reduce((t, p) => t + p.grossMinor, 0), net = slips.reduce((t, p) => t + p.netMinor, 0);
    const other = gross - net - sum("paye") - sum("pension") - sum("nhf");
    const j = await postJournal(tx, { memo: `Payroll ${run.period}`, source: "payroll", sourceId: run.id, userId: actor.id, lines: [
      { accountCode: "5100", debit: gross, credit: 0 }, { accountCode: "5110", debit: sum("employerPension"), credit: 0 },
      { accountCode: "2100", debit: 0, credit: sum("paye") }, { accountCode: "2110", debit: 0, credit: sum("pension") + sum("employerPension") }, { accountCode: "2120", debit: 0, credit: sum("nhf") },
      { accountCode: "2130", debit: 0, credit: other }, { accountCode: "1010", debit: 0, credit: net }] });
    await tx.update(s.wsPayrollRuns).set({ status: "paid", paidBy: actor.id, paidAt: new Date(), journalId: j.id }).where(eq(s.wsPayrollRuns.id, runId));
    await audit({ actor, action: "payroll.pay", entityType: "ws_payroll_run", entityId: runId, summary: `${run.period} → ${j.no}`, metadata: { net } }, ctx, tx);
    return { run, slips, j };
  });
  for (const p of out.slips) await notifyUser({ userId: p.userId, category: "ANNOUNCEMENT", title: `Your payslip for ${out.run.period} is ready`, link: "/admin/worksuite/me" }).catch(() => {});
  return out.j;
}

export async function runs(actor: Actor) {
  await requireModule(actor, "payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  return getDb().select({ r: s.wsPayrollRuns, n: sql<number>`(select count(*)::int from ws_payslips p where p.run_id = ${s.wsPayrollRuns.id})`,
    prep: sql<string | null>`(select first_name || ' ' || last_name from users u where u.id = ${s.wsPayrollRuns.preparedBy})`,
    appr: sql<string | null>`(select first_name || ' ' || last_name from users u where u.id = ${s.wsPayrollRuns.approvedBy})`,
    paid: sql<string | null>`(select first_name || ' ' || last_name from users u where u.id = ${s.wsPayrollRuns.paidBy})` }).from(s.wsPayrollRuns).orderBy(desc(s.wsPayrollRuns.period));
}

export async function runSlips(actor: Actor, runId: string) {
  await requireModule(actor, "payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  const db = getDb();
  const [run] = await db.select().from(s.wsPayrollRuns).where(eq(s.wsPayrollRuns.id, runId));
  if (!run) return null;
  const slips = await db.select({ p: s.wsPayslips, name: sql<string>`${s.users.firstName} || ' ' || ${s.users.lastName}` }).from(s.wsPayslips).innerJoin(s.users, eq(s.users.id, s.wsPayslips.userId)).where(eq(s.wsPayslips.runId, runId)).orderBy(asc(s.users.firstName));
  return { run, slips };
}

/** Self-service: only your own payslips, only from paid runs. */
export async function myPayslips(actor: Actor) {
  return getDb().select({ p: s.wsPayslips, period: s.wsPayrollRuns.period }).from(s.wsPayslips).innerJoin(s.wsPayrollRuns, eq(s.wsPayrollRuns.id, s.wsPayslips.runId))
    .where(and(eq(s.wsPayslips.userId, actor.id), eq(s.wsPayrollRuns.status, "paid"))).orderBy(desc(s.wsPayrollRuns.period));
}
export async function myPayslip(actor: Actor, id: string) {
  const [r] = await getDb().select({ p: s.wsPayslips, period: s.wsPayrollRuns.period, status: s.wsPayrollRuns.status }).from(s.wsPayslips).innerJoin(s.wsPayrollRuns, eq(s.wsPayrollRuns.id, s.wsPayslips.runId)).where(eq(s.wsPayslips.id, id));
  if (!r) return null;
  const officer = can(actor, "payroll.prepare") || can(actor, "payroll.approve") || can(actor, "payroll.pay");
  if (r.p.userId !== actor.id && !officer) return null;
  if (r.p.userId === actor.id && r.status !== "paid" && !officer) return null;
  return r;
}

/** Annual summary per employee (for P9-style reporting). */
export async function annualSummary(actor: Actor, year: number) {
  await requireModule(actor, "payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  return getDb().select({ userId: s.wsPayslips.userId, name: sql<string>`max(${s.users.firstName} || ' ' || ${s.users.lastName})`, gross: sql<number>`sum(${s.wsPayslips.grossMinor})::bigint`, net: sql<number>`sum(${s.wsPayslips.netMinor})::bigint`,
    paye: sql<number>`sum((${s.wsPayslips.lines}->>'paye')::bigint)::bigint`, pension: sql<number>`sum((${s.wsPayslips.lines}->>'pension')::bigint)::bigint`, months: sql<number>`count(*)::int` })
    .from(s.wsPayslips).innerJoin(s.wsPayrollRuns, eq(s.wsPayrollRuns.id, s.wsPayslips.runId)).innerJoin(s.users, eq(s.users.id, s.wsPayslips.userId))
    .where(and(eq(s.wsPayrollRuns.status, "paid"), sql`left(${s.wsPayrollRuns.period}, 4) = ${String(year)}`)).groupBy(s.wsPayslips.userId);
}
