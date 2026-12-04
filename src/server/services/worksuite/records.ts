import "server-only";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { can } from "@/core/permissions";
import { canMove, cleanData, entityDef, PRIORITIES, toMinor, type EntityDef } from "@/core/worksuite";
import { getDb } from "../../db";
import * as s from "../../db/schema";
import { audit, type Actor, type ReqCtx } from "../../audit";
import { AppError } from "../../errors";
import { nextNumber, refFor, requireModule } from "./common";
import { notifyUser } from "../notifications";

/**
 * Business records for CRM, Projects and HR (ported from the Fodan Softnet records engine). Each entity has validated
 * fields, its own reference series, a status workflow (only listed moves are allowed) and its own permissions.
 */
async function defFor(actor: Actor, entity: string, write: boolean): Promise<EntityDef> {
  const def = entityDef(entity);
  if (!def) throw new AppError("NOT_FOUND", "Unknown record type.");
  await requireModule(actor, def.module, write ? [def.manage] : [def.view, def.manage]);
  return def;
}

const uuidOr = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

/** User, department and parent fields are mirrored to real foreign-key columns, for joins, "my records" and reports. */
function links(def: EntityDef, data: Record<string, unknown>) {
  const pick = (t: string) => { const f = def.fields.find((x) => x.type === t); return f ? uuidOr(data[f.name]) : null; };
  return { assigneeId: pick("user"), departmentId: pick("department"), parentId: pick("parent") };
}

export interface RecordInput { title: string; data: Record<string, string>; amount?: string; dueDate?: string; priority?: string }

export async function listRecords(actor: Actor, entity: string, q: { status?: string; search?: string; page?: number; mine?: boolean; parentId?: string } = {}) {
  const def = await defFor(actor, entity, false);
  const db = getDb();
  const conds: SQL[] = [eq(s.wsRecords.entity, entity), isNull(s.wsRecords.archivedAt)];
  if (q.status && def.statuses.includes(q.status)) conds.push(eq(s.wsRecords.status, q.status));
  if (q.search) { const t = `%${q.search.slice(0, 80)}%`; conds.push(or(ilike(s.wsRecords.title, t), ilike(s.wsRecords.ref, t), sql`${s.wsRecords.data}::text ilike ${t}`)!); }
  if (q.mine) conds.push(or(eq(s.wsRecords.assigneeId, actor.id), eq(s.wsRecords.createdBy, actor.id))!);
  if (q.parentId && uuidOr(q.parentId)) conds.push(eq(s.wsRecords.parentId, q.parentId));
  const pageSize = 25, page = Math.max(1, q.page ?? 1);
  const rows = await db.select({ r: s.wsRecords, assignee: sql<string | null>`(select first_name || ' ' || last_name from users where users.id = ${s.wsRecords.assigneeId})` })
    .from(s.wsRecords).where(and(...conds)).orderBy(desc(s.wsRecords.createdAt)).limit(pageSize).offset((page - 1) * pageSize);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.wsRecords).where(and(...conds));
  const counts = await db.select({ status: s.wsRecords.status, n: sql<number>`count(*)::int` }).from(s.wsRecords).where(and(eq(s.wsRecords.entity, entity), isNull(s.wsRecords.archivedAt))).groupBy(s.wsRecords.status);
  const amount = def.amountLabel ? (await db.select({ t: sql<number>`coalesce(sum(${s.wsRecords.amountMinor}),0)::bigint` }).from(s.wsRecords).where(and(...conds)))[0].t : null;
  return { def, rows, total: n, page, pageSize, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), amount: amount == null ? null : Number(amount) };
}

export async function getRecord(actor: Actor, id: string) {
  const db = getDb();
  const [r] = await db.select().from(s.wsRecords).where(eq(s.wsRecords.id, id));
  if (!r) return null;
  const def = await defFor(actor, r.entity, false);
  const events = await db.select({ e: s.wsRecordEvents, by: sql<string | null>`(select first_name || ' ' || last_name from users where users.id = ${s.wsRecordEvents.actorId})` })
    .from(s.wsRecordEvents).where(eq(s.wsRecordEvents.recordId, id)).orderBy(desc(s.wsRecordEvents.createdAt));
  const children = await db.select().from(s.wsRecords).where(and(eq(s.wsRecords.parentId, id), isNull(s.wsRecords.archivedAt))).orderBy(desc(s.wsRecords.createdAt)).limit(200);
  return { r, def, events, children, canManage: can(actor, def.manage) };
}

export async function createRecord(actor: Actor, entity: string, i: RecordInput, ctx: ReqCtx = {}) {
  const def = await defFor(actor, entity, true);
  const title = i.title.trim().slice(0, 300);
  if (!title) throw new AppError("VALIDATION", `${def.titleLabel ?? "Title"} is required.`);
  let data: Record<string, unknown>;
  try { data = cleanData(def, i.data); } catch (e) { throw new AppError("VALIDATION", (e as Error).message); }
  const db = getDb();
  const ref = refFor(def.prefix, await nextNumber(`rec:${def.prefix}`));
  const [r] = await db.insert(s.wsRecords).values({
    entity, ref, title, status: def.statuses[0], priority: (PRIORITIES as readonly string[]).includes(i.priority ?? "") ? i.priority! : "normal", data,
    amountMinor: def.amountLabel ? toMinor(i.amount) : null, dueDate: i.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(i.dueDate) ? i.dueDate : null, ...links(def, data), createdBy: actor.id,
  }).returning();
  await db.insert(s.wsRecordEvents).values({ recordId: r.id, kind: "created", toStatus: r.status, actorId: actor.id });
  await audit({ actor, action: "worksuite.record_create", entityType: entity, entityId: r.id, summary: `${def.label} ${ref}`, metadata: { ref, title } }, ctx);
  if (r.assigneeId && r.assigneeId !== actor.id) await notifyUser({ userId: r.assigneeId, category: "ANNOUNCEMENT", title: `${def.label} ${ref} assigned to you`, body: title, link: `/admin/worksuite/r/${entity}/${r.id}` }).catch(() => {});
  return r;
}

export async function updateRecord(actor: Actor, id: string, i: RecordInput, ctx: ReqCtx = {}) {
  const db = getDb();
  const [cur] = await db.select().from(s.wsRecords).where(eq(s.wsRecords.id, id));
  if (!cur) throw new AppError("NOT_FOUND", "Record not found.");
  const def = await defFor(actor, cur.entity, true);
  let data: Record<string, unknown>;
  try { data = cleanData(def, i.data); } catch (e) { throw new AppError("VALIDATION", (e as Error).message); }
  const title = i.title.trim().slice(0, 300) || cur.title;
  await db.update(s.wsRecords).set({ title, data, priority: (PRIORITIES as readonly string[]).includes(i.priority ?? "") ? i.priority! : cur.priority,
    amountMinor: def.amountLabel ? toMinor(i.amount) : null, dueDate: i.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(i.dueDate) ? i.dueDate : null, ...links(def, data), updatedAt: new Date() }).where(eq(s.wsRecords.id, id));
  await db.insert(s.wsRecordEvents).values({ recordId: id, kind: "edited", actorId: actor.id });
  await audit({ actor, action: "worksuite.record_update", entityType: cur.entity, entityId: id, metadata: { ref: cur.ref, before: { title: cur.title, data: cur.data, amount: cur.amountMinor }, after: { title, data } } }, ctx);
}

/** Status changes follow the workflow; approving or rejecting your own project expense is refused. */
export async function moveRecord(actor: Actor, id: string, to: string, note: string, ctx: ReqCtx = {}) {
  const db = getDb();
  const [cur] = await db.select().from(s.wsRecords).where(eq(s.wsRecords.id, id));
  if (!cur) throw new AppError("NOT_FOUND", "Record not found.");
  const def = await defFor(actor, cur.entity, true);
  if (!canMove(def, cur.status, to)) throw new AppError("VALIDATION", `A ${def.label.toLowerCase()} cannot move from “${cur.status.replace(/_/g, " ")}” to “${to.replace(/_/g, " ")}”.`);
  if (def.key === "project_expense" && ["approved", "rejected"].includes(to) && cur.createdBy === actor.id && actor.userType !== "SUPER_ADMIN") throw new AppError("FORBIDDEN", "You cannot approve or reject an expense you submitted.");
  await db.update(s.wsRecords).set({ status: to, updatedAt: new Date() }).where(eq(s.wsRecords.id, id));
  await db.insert(s.wsRecordEvents).values({ recordId: id, kind: "status", fromStatus: cur.status, toStatus: to, note: note.slice(0, 2000), actorId: actor.id });
  await audit({ actor, action: "worksuite.record_status", entityType: cur.entity, entityId: id, metadata: { ref: cur.ref, from: cur.status, to, note } }, ctx);
  return { ...cur, status: to };
}

export async function commentRecord(actor: Actor, id: string, note: string) {
  const db = getDb();
  const [cur] = await db.select().from(s.wsRecords).where(eq(s.wsRecords.id, id));
  if (!cur) throw new AppError("NOT_FOUND", "Record not found.");
  await defFor(actor, cur.entity, false);
  if (!note.trim()) throw new AppError("VALIDATION", "Write a comment first.");
  await db.insert(s.wsRecordEvents).values({ recordId: id, kind: "comment", note: note.trim().slice(0, 4000), actorId: actor.id });
}

export async function archiveRecord(actor: Actor, id: string, ctx: ReqCtx = {}) {
  const db = getDb();
  const [cur] = await db.select().from(s.wsRecords).where(eq(s.wsRecords.id, id));
  if (!cur) throw new AppError("NOT_FOUND", "Record not found.");
  await defFor(actor, cur.entity, true);
  await db.update(s.wsRecords).set({ archivedAt: new Date() }).where(eq(s.wsRecords.id, id));
  await db.insert(s.wsRecordEvents).values({ recordId: id, kind: "archived", actorId: actor.id });
  await audit({ actor, action: "worksuite.record_archive", entityType: cur.entity, entityId: id, metadata: { ref: cur.ref } }, ctx);
}

/** Choices for user, department and parent fields. */
export async function pickLists(entities: string[]) {
  const db = getDb();
  const [users, deps] = await Promise.all([
    db.select({ id: s.users.id, name: sql<string>`${s.users.firstName} || ' ' || ${s.users.lastName}` }).from(s.users)
      .where(and(inArray(s.users.userType, ["STAFF", "SUPER_ADMIN"]), eq(s.users.status, "ACTIVE"), isNull(s.users.deletedAt))).orderBy(asc(s.users.firstName)),
    db.select({ id: s.departments.id, name: s.departments.name }).from(s.departments).orderBy(asc(s.departments.name)),
  ]);
  const parents: Record<string, { id: string; name: string }[]> = {};
  for (const e of entities) parents[e] = await db.select({ id: s.wsRecords.id, name: sql<string>`${s.wsRecords.ref} || ' · ' || ${s.wsRecords.title}` }).from(s.wsRecords)
    .where(and(eq(s.wsRecords.entity, e), isNull(s.wsRecords.archivedAt))).orderBy(desc(s.wsRecords.createdAt)).limit(500);
  return { users, deps, parents };
}

/** Lead converted: an agreement or opportunity linked to it is created without re-typing (CRM: lead to client). */
export async function convertLead(actor: Actor, leadId: string, to: "opportunity" | "agreement", ctx: ReqCtx = {}) {
  const db = getDb();
  const [lead] = await db.select().from(s.wsRecords).where(and(eq(s.wsRecords.id, leadId), eq(s.wsRecords.entity, "lead")));
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found.");
  const d = lead.data as Record<string, string>;
  const r = await createRecord(actor, to, { title: lead.title, amount: lead.amountMinor != null ? String(lead.amountMinor / 100) : "", data: to === "opportunity" ? { lead: lead.id, owner: d.owner ?? "", notes: d.notes ?? "" } : { lead: lead.id, terms: `Agreement with ${lead.title}. ${d.interest ?? ""}`.trim() } }, ctx);
  if (canMoveTo(lead.status, "converted")) await moveRecord(actor, lead.id, "converted", `Converted to ${r.ref}`, ctx);
  return r;
}
const canMoveTo = (from: string, to: string) => { const def = entityDef("lead")!; return canMove(def, from, to); };
