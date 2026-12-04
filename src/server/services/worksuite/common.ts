import "server-only";
import { eq, sql } from "drizzle-orm";
import { can, type Permission } from "@/core/permissions";
import { CHART, PAYROLL_RULES_V1, type WorksuiteModuleKey } from "@/core/worksuite";
import { getDb, type Executor } from "../../db";
import * as s from "../../db/schema";
import type { Actor } from "../../audit";
import { AppError } from "../../errors";
import { getSetting } from "../../settings";
import { isDeveloper } from "../developer";

/** Next number in a named series (journal numbers, record references, staff numbers). Safe under concurrency. */
export async function nextNumber(key: string, db: Executor = getDb()) {
  const [r] = await db.insert(s.wsCounters).values({ key, value: 1 }).onConflictDoUpdate({ target: s.wsCounters.key, set: { value: sql`${s.wsCounters.value} + 1` } }).returning();
  return r.value;
}
export const refFor = (prefix: string, n: number) => `${prefix}-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`;

/** Is the module switched on? The Developer always passes (to repair or inspect a switched-off module). */
export async function moduleOn(key: WorksuiteModuleKey, actor?: Pick<Actor, "id">) {
  const sw = await getSetting("worksuite");
  if (sw[key] !== false) return true;
  return actor ? isDeveloper(actor.id) : false;
}

/** Refuses when the module is off or the person lacks every one of the listed permissions. */
export async function requireModule(actor: Actor, key: WorksuiteModuleKey, perms: Permission[]) {
  if (!(await moduleOn(key, actor))) throw new AppError("FORBIDDEN", "This module is switched off. The Developer can switch it on.");
  if (!perms.some((p) => can(actor, p))) throw new AppError("FORBIDDEN", "You do not have permission for this.");
}

const seeded = globalThis as unknown as { __wsSeeded?: boolean };

/** Creates the chart of accounts and payroll rule set version 1 the first time (idempotent; never overwrites edits). */
export async function ensureWorksuiteSeed(db: Executor = getDb()) {
  if (seeded.__wsSeeded) return;
  for (const [code, name, type] of CHART) await db.insert(s.wsAccounts).values({ code, name, type, system: true }).onConflictDoNothing();
  const [rs] = await db.select({ id: s.wsPayrollRuleSets.id }).from(s.wsPayrollRuleSets).where(eq(s.wsPayrollRuleSets.version, 1));
  if (!rs) await db.insert(s.wsPayrollRuleSets).values({ version: 1, name: "Nigeria Tax Act 2025 bands, Pension Reform Act 2014", effectiveFrom: "2026-01-01", rules: PAYROLL_RULES_V1 as unknown as Record<string, unknown>, notes: "Confirm with a tax adviser before the first live run." }).onConflictDoNothing();
  seeded.__wsSeeded = true;
}

/** Headline figures for the Worksuite overview (each card is shown only to people with that module's permissions). */
export async function overviewStats() {
  const [c] = (await getDb().execute(sql`select
    (select count(*)::int from ws_employees where status = 'active') as staff,
    (select count(*)::int from ws_leave_requests where status = 'pending') as leave,
    (select count(*)::int from ws_records where entity = 'lead' and status in ('new','contacted','qualified') and archived_at is null) as leads,
    (select coalesce(sum(amount_minor),0)::bigint from ws_records where entity = 'opportunity' and status not in ('won','lost') and archived_at is null) as pipeline,
    (select count(*)::int from ws_records where entity = 'project' and status in ('planning','active','on_hold','closing') and archived_at is null) as projects,
    (select count(*)::int from ws_records where entity = 'task' and status <> 'done' and due_date < current_date and archived_at is null) as overdue,
    (select count(*)::int from ws_payroll_runs where status in ('prepared','approved')) as payroll,
    (select coalesce(sum(case when a.code in ('1000','1010','1020') then l.debit_minor - l.credit_minor else 0 end),0)::bigint from ws_journal_lines l join ws_accounts a on a.id = l.account_id) as cash`)).rows as Record<string, number | string>[];
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Number(v)])) as Record<"staff" | "leave" | "leads" | "pipeline" | "projects" | "overdue" | "payroll" | "cash", number>;
}
