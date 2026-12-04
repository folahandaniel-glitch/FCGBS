import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { can } from "@/core/permissions";
import { LEAVE_TYPES, workingDays, type Allowance } from "@/core/worksuite";
import { getDb } from "../../db";
import * as s from "../../db/schema";
import { audit, type Actor, type ReqCtx } from "../../audit";
import { AppError } from "../../errors";
import { getSetting } from "../../settings";
import { notifyUser } from "../notifications";
import { moduleOn, nextNumber, requireModule } from "./common";

/**
 * HRMS: personnel files (biodata, qualifications, skills, work history, next of kin, emergency contact, bank, pay),
 * departments and reporting lines (manager), leave with balances, and the staff directory. Pay figures are visible only
 * to payroll officers; everyone else in HR sees the file without salary or bank details.
 */
export async function staffDirectory(actor: Actor, q: { search?: string; departmentId?: string; status?: string } = {}) {
  await requireModule(actor, "hr", ["hr.view", "hr.manage"]);
  const db = getDb();
  const term = q.search ? `%${q.search.slice(0, 80)}%` : null;
  const rows = await db.select({
    userId: s.users.id, first: s.users.firstName, last: s.users.lastName, email: s.users.email, phone: s.users.phone, userType: s.users.userType, userStatus: s.users.status,
    e: s.wsEmployees, dept: s.departments.name, manager: sql<string | null>`(select first_name || ' ' || last_name from users m where m.id = ${s.wsEmployees.managerId})`,
  }).from(s.users).leftJoin(s.wsEmployees, eq(s.wsEmployees.userId, s.users.id)).leftJoin(s.departments, eq(s.departments.id, s.wsEmployees.departmentId))
    .where(and(inArray(s.users.userType, ["STAFF", "SUPER_ADMIN"]), isNull(s.users.deletedAt), term ? sql`(${s.users.firstName} || ' ' || ${s.users.lastName} || ' ' || ${s.users.email} || ' ' || coalesce(${s.wsEmployees.staffNo}, '')) ilike ${term}` : undefined,
      q.departmentId ? eq(s.wsEmployees.departmentId, q.departmentId) : undefined, q.status ? eq(s.wsEmployees.status, q.status) : undefined))
    .orderBy(asc(s.users.firstName), asc(s.users.lastName)).limit(1000);
  const pay = can(actor, "payroll.prepare");
  return rows.map((r) => ({ ...r, e: r.e ? { ...r.e, basicMinor: pay ? r.e.basicMinor : null, allowances: pay ? r.e.allowances : [], bank: pay ? r.e.bank : {} } : null }));
}

export async function personnelFile(actor: Actor, userId: string) {
  await requireModule(actor, "hr", ["hr.view", "hr.manage"]);
  const db = getDb();
  const [u] = await db.select().from(s.users).where(and(eq(s.users.id, userId), inArray(s.users.userType, ["STAFF", "SUPER_ADMIN"])));
  if (!u) return null;
  const [e] = await db.select().from(s.wsEmployees).where(eq(s.wsEmployees.userId, userId));
  const [profile] = await db.select().from(s.staffProfiles).where(eq(s.staffProfiles.userId, userId));
  const leave = await db.select().from(s.wsLeaveRequests).where(eq(s.wsLeaveRequests.userId, userId)).orderBy(desc(s.wsLeaveRequests.startDate)).limit(50);
  const records = await db.select().from(s.wsRecords).where(and(eq(s.wsRecords.assigneeId, userId), isNull(s.wsRecords.archivedAt), inArray(s.wsRecords.entity, can(actor, "hr.disciplinary") ? ["onboarding", "contract", "movement", "appraisal", "staff_training", "staff_document", "exit", "disciplinary"] : ["onboarding", "contract", "movement", "appraisal", "staff_training", "staff_document", "exit"]))).orderBy(desc(s.wsRecords.createdAt));
  const pay = can(actor, "payroll.prepare");
  return { u, e: e ? { ...e, basicMinor: pay ? e.basicMinor : null, allowances: pay ? e.allowances : [], bank: pay ? e.bank : {} } : null, profile, leave, records, pay, balances: await leaveBalances(userId) };
}

export interface FileInput {
  position: string; departmentId?: string | null; managerId?: string | null; employmentType: string; hiredOn?: string | null; status?: string;
  biodata: Record<string, string>; qualifications: string[]; skills: string[]; workHistory: string[];
  nextOfKin: { name?: string; relationship?: string; phone?: string; address?: string }; emergencyContact: { name?: string; phone?: string };
  pay?: { gradeId?: string | null; basicMinor: number; allowances: Allowance[]; bank: { bankName?: string; accountName?: string; accountNumber?: string } };
}

const TYPES = ["full_time", "part_time", "contract", "visiting", "volunteer"];
const STATUSES = ["active", "suspended", "exited"];
const date = (v?: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Creates or updates a personnel file. Pay and bank fields change only for payroll officers. Staff numbers are issued once. */
export async function savePersonnelFile(actor: Actor, userId: string, i: FileInput, ctx: ReqCtx = {}) {
  await requireModule(actor, "hr", ["hr.manage"]);
  const db = getDb();
  const [u] = await db.select({ id: s.users.id }).from(s.users).where(and(eq(s.users.id, userId), inArray(s.users.userType, ["STAFF", "SUPER_ADMIN"])));
  if (!u) throw new AppError("NOT_FOUND", "Staff member not found.");
  if (!TYPES.includes(i.employmentType)) throw new AppError("VALIDATION", "Choose the type of employment.");
  if (i.status && !STATUSES.includes(i.status)) throw new AppError("VALIDATION", "Choose a valid status.");
  if (i.managerId === userId) throw new AppError("VALIDATION", "A person cannot report to themselves.");
  if (i.pay && !can(actor, "payroll.prepare")) throw new AppError("FORBIDDEN", "Only payroll officers can change pay or bank details.");
  if (i.pay && (!Number.isInteger(i.pay.basicMinor) || i.pay.basicMinor < 0 || i.pay.allowances.some((a) => !a.name.trim() || !Number.isInteger(a.amountMinor) || a.amountMinor < 0))) throw new AppError("VALIDATION", "Check the salary and allowance amounts.");
  const [cur] = await db.select().from(s.wsEmployees).where(eq(s.wsEmployees.userId, userId));
  const clip = (xs: string[]) => xs.map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, 50);
  const base = {
    position: i.position.trim().slice(0, 120), departmentId: i.departmentId || null, managerId: i.managerId || null, employmentType: i.employmentType, hiredOn: date(i.hiredOn), status: i.status ?? cur?.status ?? "active",
    biodata: Object.fromEntries(Object.entries(i.biodata).map(([k, v]) => [k, String(v).trim().slice(0, 300)]).filter(([, v]) => v)),
    qualifications: clip(i.qualifications), skills: clip(i.skills), workHistory: clip(i.workHistory), nextOfKin: i.nextOfKin, emergencyContact: i.emergencyContact,
    ...(i.pay ? { gradeId: i.pay.gradeId || null, basicMinor: i.pay.basicMinor, allowances: i.pay.allowances.map((a) => ({ name: a.name.trim().slice(0, 60), amountMinor: a.amountMinor })), bank: i.pay.bank } : {}),
    updatedAt: new Date(),
  };
  if (cur) await db.update(s.wsEmployees).set({ ...base, exitedOn: base.status === "exited" ? (cur.exitedOn ?? new Date().toISOString().slice(0, 10)) : null }).where(eq(s.wsEmployees.id, cur.id));
  else await db.insert(s.wsEmployees).values({ ...base, userId, staffNo: `FCGBS/STF/${String(await nextNumber("staff_no")).padStart(4, "0")}` });
  // Pay figures are never written into the audit trail; only the fact that they changed.
  await audit({ actor, action: cur ? "hr.file_update" : "hr.file_create", entityType: "ws_employee", entityId: userId, metadata: { position: base.position, departmentId: base.departmentId, managerId: base.managerId, status: base.status, payChanged: !!i.pay } }, ctx);
}

/* ------------------------------------------------------------------ leave */

export async function leaveBalances(userId: string, year = new Date().getFullYear()) {
  const ent = await getSetting("leaveEntitlement");
  const used = await getDb().select({ type: s.wsLeaveRequests.type, d: sql<number>`coalesce(sum(${s.wsLeaveRequests.days}),0)::int` }).from(s.wsLeaveRequests)
    .where(and(eq(s.wsLeaveRequests.userId, userId), eq(s.wsLeaveRequests.status, "approved"), sql`extract(year from ${s.wsLeaveRequests.startDate}) = ${year}`)).groupBy(s.wsLeaveRequests.type);
  const u = new Map(used.map((x) => [x.type, x.d]));
  return LEAVE_TYPES.map((t) => ({ type: t, entitlement: ent[t] ?? 0, used: u.get(t) ?? 0, left: Math.max(0, (ent[t] ?? 0) - (u.get(t) ?? 0)) }));
}

/** Any member of staff applies for leave (self-service). Paid leave cannot exceed what is left for the year. */
export async function applyForLeave(actor: Actor, i: { type: string; startDate: string; endDate: string; reason: string }, ctx: ReqCtx = {}) {
  if (actor.userType !== "STAFF" && actor.userType !== "SUPER_ADMIN") throw new AppError("FORBIDDEN", "Leave is for members of staff.");
  if (!(await moduleOn("hr", actor))) throw new AppError("FORBIDDEN", "Human resources is switched off at the moment.");
  if (!(LEAVE_TYPES as readonly string[]).includes(i.type)) throw new AppError("VALIDATION", "Choose the type of leave.");
  if (!date(i.startDate) || !date(i.endDate) || i.endDate < i.startDate) throw new AppError("VALIDATION", "Check the start and end dates.");
  const days = workingDays(i.startDate, i.endDate);
  if (!days) throw new AppError("VALIDATION", "The dates include no working days.");
  if (i.type !== "Unpaid") {
    const bal = (await leaveBalances(actor.id, Number(i.startDate.slice(0, 4)))).find((b) => b.type === i.type)!;
    if (days > bal.left) throw new AppError("VALIDATION", `You have ${bal.left} day(s) of ${i.type.toLowerCase()} leave left this year; this request needs ${days}.`);
  }
  const db = getDb();
  const [clash] = await db.select({ id: s.wsLeaveRequests.id }).from(s.wsLeaveRequests).where(and(eq(s.wsLeaveRequests.userId, actor.id), inArray(s.wsLeaveRequests.status, ["pending", "approved"]), sql`${s.wsLeaveRequests.startDate} <= ${i.endDate} and ${s.wsLeaveRequests.endDate} >= ${i.startDate}`));
  if (clash) throw new AppError("CONFLICT", "You already have leave booked or pending in those dates.");
  const [r] = await db.insert(s.wsLeaveRequests).values({ userId: actor.id, type: i.type, startDate: i.startDate, endDate: i.endDate, days, reason: i.reason.trim().slice(0, 1000) }).returning();
  await audit({ actor, action: "hr.leave_apply", entityType: "ws_leave", entityId: r.id, metadata: { type: i.type, days } }, ctx);
  const [e] = await db.select({ managerId: s.wsEmployees.managerId }).from(s.wsEmployees).where(eq(s.wsEmployees.userId, actor.id));
  if (e?.managerId) await notifyUser({ userId: e.managerId, category: "ANNOUNCEMENT", title: `${actor.name} applied for ${i.type.toLowerCase()} leave`, body: `${i.startDate} to ${i.endDate} (${days} working day(s))`, link: "/admin/worksuite/hr/leave" }).catch(() => {});
  return r;
}

export async function cancelLeave(actor: Actor, id: string) {
  const db = getDb();
  const [r] = await db.select().from(s.wsLeaveRequests).where(and(eq(s.wsLeaveRequests.id, id), eq(s.wsLeaveRequests.userId, actor.id)));
  if (!r) throw new AppError("NOT_FOUND", "Request not found.");
  if (r.status !== "pending") throw new AppError("VALIDATION", "Only a pending request can be cancelled.");
  await db.update(s.wsLeaveRequests).set({ status: "cancelled" }).where(eq(s.wsLeaveRequests.id, id));
}

/** Leave decisions: by a holder of leave.approve, or by the person's own manager; never by the applicant. */
export async function decideLeave(actor: Actor, id: string, decision: "approved" | "declined", note: string, ctx: ReqCtx = {}) {
  const db = getDb();
  const [r] = await db.select().from(s.wsLeaveRequests).where(eq(s.wsLeaveRequests.id, id));
  if (!r) throw new AppError("NOT_FOUND", "Request not found.");
  if (!(await moduleOn("hr", actor))) throw new AppError("FORBIDDEN", "Human resources is switched off at the moment.");
  const [e] = await db.select({ managerId: s.wsEmployees.managerId }).from(s.wsEmployees).where(eq(s.wsEmployees.userId, r.userId));
  if (!can(actor, "leave.approve") && e?.managerId !== actor.id) throw new AppError("FORBIDDEN", "Only the person's manager or a leave approver can decide.");
  if (r.userId === actor.id) throw new AppError("FORBIDDEN", "You cannot decide your own leave.");
  if (r.status !== "pending") throw new AppError("VALIDATION", "This request has already been decided.");
  await db.update(s.wsLeaveRequests).set({ status: decision, decidedBy: actor.id, decidedAt: new Date(), decisionNote: note.trim().slice(0, 1000) || null }).where(eq(s.wsLeaveRequests.id, id));
  await audit({ actor, action: `hr.leave_${decision}`, entityType: "ws_leave", entityId: id, metadata: { userId: r.userId, type: r.type, days: r.days, note } }, ctx);
  await notifyUser({ userId: r.userId, category: "ANNOUNCEMENT", title: `Your ${r.type.toLowerCase()} leave was ${decision}`, body: note || `${r.startDate} to ${r.endDate}`, link: "/admin/worksuite/me" }).catch(() => {});
}

export async function leaveQueue(actor: Actor, status = "pending") {
  if (!(await moduleOn("hr", actor))) throw new AppError("FORBIDDEN", "Human resources is switched off at the moment.");
  const db = getDb();
  const all = can(actor, "leave.approve") || can(actor, "hr.view");
  return db.select({ r: s.wsLeaveRequests, name: sql<string>`${s.users.firstName} || ' ' || ${s.users.lastName}`, managerId: s.wsEmployees.managerId }).from(s.wsLeaveRequests)
    .innerJoin(s.users, eq(s.users.id, s.wsLeaveRequests.userId)).leftJoin(s.wsEmployees, eq(s.wsEmployees.userId, s.wsLeaveRequests.userId))
    .where(and(status === "all" ? undefined : eq(s.wsLeaveRequests.status, status), all ? undefined : eq(s.wsEmployees.managerId, actor.id), ne(s.wsLeaveRequests.userId, all ? "00000000-0000-0000-0000-000000000000" : actor.id)))
    .orderBy(desc(s.wsLeaveRequests.createdAt)).limit(300);
}

export async function myLeave(actor: Actor) {
  return getDb().select().from(s.wsLeaveRequests).where(eq(s.wsLeaveRequests.userId, actor.id)).orderBy(desc(s.wsLeaveRequests.startDate)).limit(100);
}

/** Workforce analytics for the HR dashboard. */
export async function hrSummary(actor: Actor) {
  await requireModule(actor, "hr", ["hr.view", "hr.manage"]);
  const db = getDb();
  const [c] = await db.select({
    staff: sql<number>`(select count(*)::int from users where user_type in ('STAFF','SUPER_ADMIN') and deleted_at is null and status = 'ACTIVE')`,
    files: sql<number>`(select count(*)::int from ws_employees where status = 'active')`,
    suspended: sql<number>`(select count(*)::int from ws_employees where status = 'suspended')`,
    exited: sql<number>`(select count(*)::int from ws_employees where status = 'exited')`,
    pendingLeave: sql<number>`(select count(*)::int from ws_leave_requests where status = 'pending')`,
    onLeave: sql<number>`(select count(distinct user_id)::int from ws_leave_requests where status = 'approved' and current_date between start_date and end_date)`,
  }).from(sql`(select 1) x`);
  const byDept = await db.select({ dept: sql<string>`coalesce(${s.departments.name}, 'No department')`, n: sql<number>`count(*)::int` }).from(s.wsEmployees).leftJoin(s.departments, eq(s.departments.id, s.wsEmployees.departmentId)).where(eq(s.wsEmployees.status, "active")).groupBy(s.departments.name);
  const byType = await db.select({ t: s.wsEmployees.employmentType, n: sql<number>`count(*)::int` }).from(s.wsEmployees).where(eq(s.wsEmployees.status, "active")).groupBy(s.wsEmployees.employmentType);
  return { ...c, byDept, byType };
}
