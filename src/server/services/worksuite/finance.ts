import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { ACCOUNT_TYPES, buildStatements, checkJournal, type AccountType, type Balance, type JournalLine } from "@/core/worksuite";
import { getDb, type Executor } from "../../db";
import * as s from "../../db/schema";
import { audit, type Actor, type ReqCtx } from "../../audit";
import { AppError } from "../../errors";
import { ensureWorksuiteSeed, nextNumber, requireModule } from "./common";

/**
 * Double-entry accounting (ported from the Fodan Softnet ledger). Amounts are whole kobo. Journals are never edited or
 * deleted: a mistake is corrected by reverseJournal(), which posts the mirror entry and links both. Automatic postings
 * (payroll, fee receipts, project expenses) carry a source and id, and a unique index stops anything being posted twice.
 */
const today = () => new Date().toISOString().slice(0, 10);
const VIEW = ["accounts.view", "accounts.post"] as const;

export async function postJournal(db: Executor, input: { date?: string; memo: string; source?: string; sourceId?: string | null; lines: JournalLine[]; userId: string | null }) {
  let lines: JournalLine[];
  try { lines = checkJournal(input.lines); } catch (e) { throw new AppError("VALIDATION", (e as Error).message); }
  if (!input.memo.trim()) throw new AppError("VALIDATION", "Write a description (memo) for the journal.");
  if (input.date && !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new AppError("VALIDATION", "The date is not valid.");
  const codes = [...new Set(lines.map((l) => l.accountCode))];
  const accts = await db.select().from(s.wsAccounts).where(inArray(s.wsAccounts.code, codes));
  const byCode = new Map(accts.map((a) => [a.code, a]));
  for (const c of codes) {
    const a = byCode.get(c);
    if (!a) throw new AppError("VALIDATION", `Account ${c} does not exist.`);
    if (!a.active) throw new AppError("VALIDATION", `Account ${c} (${a.name}) is inactive.`);
  }
  const no = `JV-${new Date().getFullYear()}-${String(await nextNumber("journal", db)).padStart(5, "0")}`;
  const [j] = await db.insert(s.wsJournals).values({ no, date: input.date || today(), memo: input.memo.trim().slice(0, 500), source: input.source ?? "manual", sourceId: input.sourceId ?? null, postedBy: input.userId }).returning();
  await db.insert(s.wsJournalLines).values(lines.map((l) => ({ journalId: j.id, accountId: byCode.get(l.accountCode)!.id, debitMinor: l.debit, creditMinor: l.credit, description: (l.description ?? "").slice(0, 300) })));
  return j;
}

export async function postManualJournal(actor: Actor, input: { date?: string; memo: string; lines: JournalLine[] }, ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  await ensureWorksuiteSeed();
  return getDb().transaction(async (tx) => {
    const j = await postJournal(tx, { ...input, source: "manual", userId: actor.id });
    await audit({ actor, action: "finance.journal_post", entityType: "ws_journal", entityId: j.id, summary: j.no, metadata: { memo: input.memo, lines: input.lines } }, ctx, tx);
    return j;
  });
}

export async function reverseJournal(actor: Actor, id: string, reason: string, ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  if (!reason.trim()) throw new AppError("VALIDATION", "Give a reason for the reversal.");
  return getDb().transaction(async (tx) => {
    const [j] = await tx.select().from(s.wsJournals).where(eq(s.wsJournals.id, id)).for("update");
    if (!j) throw new AppError("NOT_FOUND", "Journal not found.");
    if (j.reversedBy) throw new AppError("CONFLICT", "This journal has already been reversed.");
    if (j.reversalOf) throw new AppError("VALIDATION", "A reversal cannot itself be reversed; post a new journal instead.");
    const lines = await tx.select({ l: s.wsJournalLines, code: s.wsAccounts.code }).from(s.wsJournalLines).innerJoin(s.wsAccounts, eq(s.wsAccounts.id, s.wsJournalLines.accountId)).where(eq(s.wsJournalLines.journalId, id));
    const rev = await postJournal(tx, { memo: `Reversal of ${j.no}: ${reason.trim()}`, source: "reversal", sourceId: j.id, userId: actor.id, lines: lines.map((x) => ({ accountCode: x.code, debit: x.l.creditMinor, credit: x.l.debitMinor, description: x.l.description })) });
    await tx.update(s.wsJournals).set({ reversedBy: rev.id, status: "reversed" }).where(eq(s.wsJournals.id, id));
    await tx.update(s.wsJournals).set({ reversalOf: id }).where(eq(s.wsJournals.id, rev.id));
    await audit({ actor, action: "finance.journal_reverse", entityType: "ws_journal", entityId: id, summary: `${j.no} reversed by ${rev.no}`, metadata: { reason } }, ctx, tx);
    return rev;
  });
}

/** Balances per account (debits and credits) within an optional date range. */
export async function balances(from?: string, to?: string): Promise<(Balance & { id: string; active: boolean; system: boolean })[]> {
  await ensureWorksuiteSeed();
  const db = getDb();
  const rows = await db.select({ id: s.wsJournalLines.accountId, dr: sql<number>`coalesce(sum(${s.wsJournalLines.debitMinor}),0)::bigint`, cr: sql<number>`coalesce(sum(${s.wsJournalLines.creditMinor}),0)::bigint` })
    .from(s.wsJournalLines).innerJoin(s.wsJournals, eq(s.wsJournals.id, s.wsJournalLines.journalId))
    .where(and(from ? gte(s.wsJournals.date, from) : undefined, to ? lte(s.wsJournals.date, to) : undefined)).groupBy(s.wsJournalLines.accountId);
  const map = new Map(rows.map((r) => [r.id, r]));
  const all = await db.select().from(s.wsAccounts).orderBy(asc(s.wsAccounts.code));
  return all.map((a) => ({ id: a.id, code: a.code, name: a.name, type: a.type, active: a.active, system: a.system, dr: Number(map.get(a.id)?.dr ?? 0), cr: Number(map.get(a.id)?.cr ?? 0) }));
}

export async function statements(actor: Actor, from: string, to: string) {
  await requireModule(actor, "finance", [...VIEW]);
  const [period, cumulative] = await Promise.all([balances(from, to), balances(undefined, to)]);
  return buildStatements(period, cumulative);
}

export async function chart(actor: Actor) {
  await requireModule(actor, "finance", [...VIEW]);
  return balances();
}

export async function ledger(actor: Actor, accountId: string, from?: string, to?: string) {
  await requireModule(actor, "finance", [...VIEW]);
  const db = getDb();
  const [acct] = await db.select().from(s.wsAccounts).where(eq(s.wsAccounts.id, accountId));
  if (!acct) return null;
  const rows = await db.select({ l: s.wsJournalLines, j: s.wsJournals }).from(s.wsJournalLines).innerJoin(s.wsJournals, eq(s.wsJournals.id, s.wsJournalLines.journalId))
    .where(and(eq(s.wsJournalLines.accountId, accountId), from ? gte(s.wsJournals.date, from) : undefined, to ? lte(s.wsJournals.date, to) : undefined))
    .orderBy(asc(s.wsJournals.date), asc(s.wsJournals.createdAt)).limit(3000);
  return { acct, rows };
}

export async function journals(actor: Actor, limit = 100) {
  await requireModule(actor, "finance", [...VIEW]);
  const db = getDb();
  const js = await db.select().from(s.wsJournals).orderBy(desc(s.wsJournals.createdAt)).limit(limit);
  const lines = js.length ? await db.select({ l: s.wsJournalLines, code: s.wsAccounts.code, name: s.wsAccounts.name }).from(s.wsJournalLines).innerJoin(s.wsAccounts, eq(s.wsAccounts.id, s.wsJournalLines.accountId)).where(inArray(s.wsJournalLines.journalId, js.map((j) => j.id))) : [];
  return js.map((j) => ({ ...j, lines: lines.filter((x) => x.l.journalId === j.id) }));
}

export async function saveAccount(actor: Actor, input: { code: string; name: string; type: string; active?: boolean }, ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  const code = input.code.trim(), name = input.name.trim();
  if (!/^\d{4,6}$/.test(code)) throw new AppError("VALIDATION", "An account code is 4 to 6 digits.");
  if (!name) throw new AppError("VALIDATION", "Give the account a name.");
  if (!ACCOUNT_TYPES.includes(input.type as AccountType)) throw new AppError("VALIDATION", "Choose the account type.");
  const db = getDb();
  const [cur] = await db.select().from(s.wsAccounts).where(eq(s.wsAccounts.code, code));
  if (cur) {
    if (cur.system && cur.type !== input.type) throw new AppError("VALIDATION", "The type of a system account cannot change.");
    await db.update(s.wsAccounts).set({ name, type: input.type, active: input.active ?? cur.active }).where(eq(s.wsAccounts.id, cur.id));
  } else await db.insert(s.wsAccounts).values({ code, name, type: input.type, active: input.active ?? true });
  await audit({ actor, action: cur ? "finance.account_update" : "finance.account_create", entityType: "ws_account", entityId: code, metadata: { before: cur ?? null, after: input } }, ctx);
}

export async function saveBudget(actor: Actor, input: { year: number; accountId: string; amountMinor: number; departmentId?: string | null; note?: string }, ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2100) throw new AppError("VALIDATION", "Enter a valid year.");
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 0) throw new AppError("VALIDATION", "Enter a valid amount.");
  const db = getDb();
  const dept = input.departmentId || null;
  const [cur] = await db.select().from(s.wsBudgets).where(and(eq(s.wsBudgets.year, input.year), eq(s.wsBudgets.accountId, input.accountId), dept ? eq(s.wsBudgets.departmentId, dept) : isNull(s.wsBudgets.departmentId)));
  if (cur) await db.update(s.wsBudgets).set({ amountMinor: input.amountMinor, note: input.note ?? "" }).where(eq(s.wsBudgets.id, cur.id));
  else await db.insert(s.wsBudgets).values({ year: input.year, accountId: input.accountId, departmentId: dept, amountMinor: input.amountMinor, note: input.note ?? "", createdBy: actor.id });
  await audit({ actor, action: "finance.budget_save", entityType: "ws_budget", entityId: input.accountId, metadata: { ...input, before: cur?.amountMinor ?? null } }, ctx);
}

/** Budget against actual for a year, per account (and department where set). */
export async function budgetReport(actor: Actor, year: number) {
  await requireModule(actor, "finance", [...VIEW]);
  const db = getDb();
  const bs = await db.select({ b: s.wsBudgets, code: s.wsAccounts.code, name: s.wsAccounts.name, type: s.wsAccounts.type, dept: s.departments.name }).from(s.wsBudgets)
    .innerJoin(s.wsAccounts, eq(s.wsAccounts.id, s.wsBudgets.accountId)).leftJoin(s.departments, eq(s.departments.id, s.wsBudgets.departmentId)).where(eq(s.wsBudgets.year, year)).orderBy(asc(s.wsAccounts.code));
  const actual = new Map((await balances(`${year}-01-01`, `${year}-12-31`)).map((a) => [a.code, a.type === "income" ? a.cr - a.dr : a.dr - a.cr]));
  return bs.map((x) => ({ ...x, actual: actual.get(x.code) ?? 0 }));
}

/** Confirmed fee payments not yet in the ledger (from the college's existing Finance → payments). */
export async function unpostedFeePayments() {
  const db = getDb();
  return db.select({ id: s.payments.id, receiptNo: s.payments.receiptNo, amount: s.payments.amount, method: s.payments.method, paidAt: s.payments.paidAt }).from(s.payments)
    .where(and(eq(s.payments.status, "CONFIRMED"), sql`not exists (select 1 from ws_journals j where j.source = 'fee_payment' and j.source_id = ${s.payments.id}::text)`))
    .orderBy(asc(s.payments.paidAt)).limit(500);
}

/** Posts confirmed fee receipts to the ledger (Dr cash or bank, Cr tuition fees). Each receipt is posted once only. */
export async function postFeePayments(actor: Actor, ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  await ensureWorksuiteSeed();
  const list = await unpostedFeePayments();
  let posted = 0;
  for (const p of list) {
    const minor = Math.round(Number(p.amount) * 100);
    if (!(minor > 0)) continue;
    const cash = p.method === "CASH" ? "1000" : p.method === "CARD" ? "1020" : "1010";
    await getDb().transaction(async (tx) => {
      await postJournal(tx, { date: p.paidAt.toISOString().slice(0, 10), memo: `Fee receipt ${p.receiptNo}`, source: "fee_payment", sourceId: p.id, userId: actor.id, lines: [{ accountCode: cash, debit: minor, credit: 0 }, { accountCode: "4000", debit: 0, credit: minor }] });
    });
    posted++;
  }
  await audit({ actor, action: "finance.post_fee_payments", entityType: "ws_journal", summary: `${posted} fee receipt(s) posted to the ledger` }, ctx);
  return posted;
}

/** Posts an approved project expense to the ledger (Dr the chosen expense account, Cr bank or cash). Once only. */
export async function postProjectExpense(actor: Actor, recordId: string, expenseAccount: string, payFrom: "1000" | "1010", ctx: ReqCtx = {}) {
  await requireModule(actor, "finance", ["accounts.post"]);
  await ensureWorksuiteSeed();
  const db = getDb();
  const [r] = await db.select().from(s.wsRecords).where(and(eq(s.wsRecords.id, recordId), eq(s.wsRecords.entity, "project_expense")));
  if (!r) throw new AppError("NOT_FOUND", "Expense not found.");
  if (r.status !== "approved") throw new AppError("VALIDATION", "Only an approved expense can be posted.");
  if (!r.amountMinor || r.amountMinor <= 0) throw new AppError("VALIDATION", "The expense has no amount.");
  const [acct] = await db.select().from(s.wsAccounts).where(eq(s.wsAccounts.code, expenseAccount));
  if (!acct || acct.type !== "expense") throw new AppError("VALIDATION", "Choose an expense account.");
  return db.transaction(async (tx) => {
    const j = await postJournal(tx, { memo: `Project expense ${r.ref}: ${r.title}`, source: "project_expense", sourceId: r.id, userId: actor.id, lines: [{ accountCode: expenseAccount, debit: r.amountMinor!, credit: 0 }, { accountCode: payFrom, debit: 0, credit: r.amountMinor! }] });
    await audit({ actor, action: "finance.post_project_expense", entityType: "ws_record", entityId: r.id, summary: `${r.ref} → ${j.no}` }, ctx, tx);
    return j;
  });
}
