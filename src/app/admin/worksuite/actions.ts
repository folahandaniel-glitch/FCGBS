"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { action, type ActionResult } from "@/server/http";
import { AppError } from "@/server/errors";
import { toMinor, type Allowance, type JournalLine, type PayrollRules } from "@/core/worksuite";
import { archiveRecord, commentRecord, convertLead, createRecord, moveRecord, updateRecord } from "@/server/services/worksuite/records";
import { applyForLeave, cancelLeave, decideLeave, savePersonnelFile } from "@/server/services/worksuite/hr";
import { approvePayroll, payPayroll, preparePayroll, publishRules, saveGrade } from "@/server/services/worksuite/payroll";
import { postFeePayments, postManualJournal, postProjectExpense, reverseJournal, saveAccount, saveBudget } from "@/server/services/worksuite/finance";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const lines = (f: FormData, k: string) => str(f, k).split("\n").map((x) => x.trim()).filter(Boolean);
const STAFF = { role: "staff" as const };

/** "Housing: 50,000" lines to allowances in kobo. */
function allowancesOf(text: string): Allowance[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.lastIndexOf(":");
    if (i < 1) throw new AppError("VALIDATION", `Write each allowance as “Name: amount” (problem: “${l}”).`);
    const amountMinor = toMinor(l.slice(i + 1));
    if (amountMinor == null) throw new AppError("VALIDATION", `“${l}” has no valid amount.`);
    return { name: l.slice(0, i).trim(), amountMinor };
  });
}

/* ------------------------------------------------------------------ records (CRM, projects, HR records) */

function recordInput(f: FormData) {
  const data: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("d_") && typeof v === "string") data[k.slice(2)] = v;
  return { title: str(f, "title"), data, amount: str(f, "amount"), dueDate: str(f, "dueDate"), priority: str(f, "priority") };
}

export async function createRecordAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let target = "";
  const r = await action(STAFF, async (a, ctx) => {
    const entity = str(f, "_entity");
    const rec = await createRecord(a, entity, recordInput(f), ctx);
    target = `/admin/worksuite/r/${entity}/${rec.id}`;
  }, "Saved.");
  if (r.ok && target) redirect(target);
  return r;
}
export async function updateRecordAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await updateRecord(a, str(f, "_id"), recordInput(f), ctx); revalidatePath("/admin/worksuite"); }, "Saved.");
}
export async function moveRecordAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await moveRecord(a, str(f, "_id"), str(f, "to"), str(f, "note"), ctx); revalidatePath("/admin/worksuite"); }, "Status updated.");
}
export async function commentRecordAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a) => { await commentRecord(a, str(f, "_id"), str(f, "note")); revalidatePath("/admin/worksuite"); }, "Comment added.");
}
export async function archiveRecordAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  const entity = str(f, "_entity");
  const r = await action(STAFF, async (a, ctx) => { await archiveRecord(a, str(f, "_id"), ctx); }, "Archived.");
  if (r.ok) redirect(`/admin/worksuite/r/${entity}`);
  return r;
}
export async function convertLeadAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let target = "";
  const r = await action(STAFF, async (a, ctx) => {
    const to = str(f, "to") === "agreement" ? "agreement" : "opportunity";
    const rec = await convertLead(a, str(f, "_id"), to, ctx);
    target = `/admin/worksuite/r/${to}/${rec.id}`;
  }, "Converted.");
  if (r.ok && target) redirect(target);
  return r;
}
export async function postExpenseAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => {
    const j = await postProjectExpense(a, str(f, "_id"), str(f, "account"), str(f, "payFrom") === "1000" ? "1000" : "1010", ctx);
    revalidatePath("/admin/worksuite");
    return j.no;
  }, "Posted to the ledger.");
}

/* ------------------------------------------------------------------ HR */

export async function savePersonnelFileAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => {
    const withPay = f.get("_withPay") === "1";
    const basic = toMinor(str(f, "basic"));
    await savePersonnelFile(a, str(f, "_userId"), {
      position: str(f, "position"), departmentId: str(f, "departmentId") || null, managerId: str(f, "managerId") || null, employmentType: str(f, "employmentType"), hiredOn: str(f, "hiredOn") || null, status: str(f, "status") || undefined,
      biodata: { dateOfBirth: str(f, "dateOfBirth"), gender: str(f, "gender"), maritalStatus: str(f, "maritalStatus"), address: str(f, "address"), stateOfOrigin: str(f, "stateOfOrigin"), nationality: str(f, "nationality") },
      qualifications: lines(f, "qualifications"), skills: lines(f, "skills"), workHistory: lines(f, "workHistory"),
      nextOfKin: { name: str(f, "nokName"), relationship: str(f, "nokRelationship"), phone: str(f, "nokPhone"), address: str(f, "nokAddress") },
      emergencyContact: { name: str(f, "emName"), phone: str(f, "emPhone") },
      pay: withPay ? { gradeId: str(f, "gradeId") || null, basicMinor: basic ?? 0, allowances: allowancesOf(str(f, "allowances")), bank: { bankName: str(f, "bankName"), accountName: str(f, "accountName"), accountNumber: str(f, "accountNumber") } } : undefined,
    }, ctx);
    revalidatePath("/admin/worksuite/hr");
  }, "Personnel file saved.");
}
export async function applyLeaveAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await applyForLeave(a, { type: str(f, "type"), startDate: str(f, "startDate"), endDate: str(f, "endDate"), reason: str(f, "reason") }, ctx); revalidatePath("/admin/worksuite/me"); }, "Leave request sent.");
}
export async function cancelLeaveAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a) => { await cancelLeave(a, str(f, "_id")); revalidatePath("/admin/worksuite/me"); }, "Request cancelled.");
}
export async function decideLeaveAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await decideLeave(a, str(f, "_id"), str(f, "decision") === "approved" ? "approved" : "declined", str(f, "note"), ctx); revalidatePath("/admin/worksuite/hr/leave"); }, "Decision recorded.");
}

/* ------------------------------------------------------------------ payroll */

export async function saveGradeAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await saveGrade(a, { code: str(f, "code"), name: str(f, "name"), basicMinor: toMinor(str(f, "basic")) ?? 0, allowances: allowancesOf(str(f, "allowances")) }, ctx); revalidatePath("/admin/worksuite/payroll"); }, "Grade saved.");
}
export async function preparePayrollAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let target = "";
  const r = await action(STAFF, async (a, ctx) => { const run = await preparePayroll(a, str(f, "period"), {}, ctx); target = `/admin/worksuite/payroll/${run.id}`; }, "Payroll prepared.");
  if (r.ok && target) redirect(target);
  return r;
}
export async function approvePayrollAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await approvePayroll(a, str(f, "_id"), ctx); revalidatePath("/admin/worksuite/payroll"); }, "Payroll approved.");
}
export async function payPayrollAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { const j = await payPayroll(a, str(f, "_id"), ctx); revalidatePath("/admin/worksuite/payroll"); return j.no; }, "Payment authorised and posted to the ledger.");
}
export async function publishRulesAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => {
    const pct = (k: string) => { const n = Number(str(f, k)); if (!Number.isFinite(n)) throw new AppError("VALIDATION", `${k} must be a number.`); return n; };
    const bands = lines(f, "bands").map((l) => {
      const [upTo, rate] = l.split(/[:@]/).map((x) => x.trim());
      return { upTo: /^(none|above|-)?$/i.test(upTo) ? null : toMinor(upTo), rate: Number(rate) };
    });
    if (bands.some((b) => !Number.isFinite(b.rate) || (b.upTo !== null && b.upTo == null))) throw new AppError("VALIDATION", "Write each band as “upper limit: rate”, and the last as “none: rate”.");
    const rules: PayrollRules = { taxBands: bands, pensionEmployeePct: pct("pensionEmployeePct"), pensionEmployerPct: pct("pensionEmployerPct"), pensionBase: str(f, "pensionBase").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean),
      nhfPct: pct("nhfPct"), nhfBase: ["basic"], applyNhf: f.get("applyNhf") === "on", rentReliefPct: pct("rentReliefPct"), rentReliefCapMinor: toMinor(str(f, "rentReliefCap")) ?? 0 };
    await publishRules(a, { name: str(f, "name"), effectiveFrom: str(f, "effectiveFrom"), rules, notes: str(f, "notes") }, ctx);
    revalidatePath("/admin/worksuite/payroll");
  }, "New rule-set version published.");
}

/* ------------------------------------------------------------------ finance */

export async function postJournalAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => {
    const ls: JournalLine[] = [];
    for (let i = 0; i < 12; i++) {
      const code = str(f, `acct_${i}`);
      if (!code) continue;
      ls.push({ accountCode: code, debit: toMinor(str(f, `dr_${i}`)) ?? 0, credit: toMinor(str(f, `cr_${i}`)) ?? 0, description: str(f, `desc_${i}`) });
    }
    const j = await postManualJournal(a, { date: str(f, "date") || undefined, memo: str(f, "memo"), lines: ls }, ctx);
    revalidatePath("/admin/worksuite/finance");
    return j.no;
  }, "Journal posted.");
}
export async function reverseJournalAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { const j = await reverseJournal(a, str(f, "_id"), str(f, "reason"), ctx); revalidatePath("/admin/worksuite/finance"); return j.no; }, "Journal reversed.");
}
export async function saveAccountAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await saveAccount(a, { code: str(f, "code"), name: str(f, "name"), type: str(f, "type"), active: f.get("active") === "on" }, ctx); revalidatePath("/admin/worksuite/finance"); }, "Account saved.");
}
export async function saveBudgetAction(_: ActionResult | null, f: FormData) {
  return action(STAFF, async (a, ctx) => { await saveBudget(a, { year: Number(str(f, "year")), accountId: str(f, "accountId"), amountMinor: toMinor(str(f, "amount")) ?? -1, departmentId: str(f, "departmentId") || null, note: str(f, "note") }, ctx); revalidatePath("/admin/worksuite/finance/budgets"); }, "Budget saved.");
}
export async function postFeesAction(_: ActionResult | null, _f: FormData) {
  return action(STAFF, async (a, ctx) => { const n = await postFeePayments(a, ctx); revalidatePath("/admin/worksuite/finance"); return n; }, "Fee receipts posted to the ledger.");
}
