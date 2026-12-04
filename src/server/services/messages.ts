import "server-only";
import { createHash } from "node:crypto";
import { can } from "@/core/permissions";
import {
  DEFAULT_GROUPS, MAX_TEXT, REACTIONS, canDirect, checkMessage, courseGroupKey, isStaff, listOf, parseMentions, plainText, qualifies, withinWindow,
  type AutoRule, type Person,
} from "@/core/messages-policy";
import { audit, securityEvent, type Actor, type ReqCtx } from "../audit";
import { AppError } from "../errors";
import { q, bytes, type Rows } from "../raw-sql";
import { getSetting } from "../settings";
import { getBrand } from "../brand";
import { requireFeature } from "./access";
import { isDeveloper as isOwnerId } from "./developer";
import { notifyUser } from "./notifications";

/**
 * Messages: groups and private chats inside the Community. Every read and write passes through `access()`:
 * membership is the only way into a conversation. The Developer (platform owner) may read any conversation
 * in audited oversight mode; Super Admins and staff holding "messages.moderate" run the control centre.
 */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ONLINE_SEC = 40;

/** The Developer: the platform owner (a Super Admin with the owner flag). */
export const isDeveloper = (a: Pick<Actor, "id" | "userType">) => (a.userType === "SUPER_ADMIN" ? isOwnerId(a.id) : Promise.resolve(false));
/** The Developer and the Super Admins the Developer appoints control Messages; staff given "Moderate Messages" help. Nobody else. */
export const isModerator = (a: Actor) => a.userType === "SUPER_ADMIN" || (isStaff(a.userType) && can(a, "messages.moderate"));

export const areaOf = (userType: string) => (userType === "STUDENT" || userType === "ALUMNI" ? "student" : "admin");
export const messagesPath = (userType: string) => `/${areaOf(userType)}/messages`;

export async function messagesSettings() {
  return getSetting("messages");
}

async function allowedDomains() {
  const s = await messagesSettings();
  const own: string[] = [];
  for (const v of [process.env.APP_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (!v) continue;
    try { own.push(new URL(v.startsWith("http") ? v : `https://${v}`).hostname.replace(/^www\./, "")); } catch { /* ignore */ }
  }
  return [...listOf(s.allowedDomains), ...own];
}

/** Who may use Messages at all right now (Community switch, Messages switch, the learner's COMMUNITY feature). Applicants never. */
export async function requireMessagesUser(actor: Actor) {
  if (actor.userType === "APPLICANT") throw new AppError("FORBIDDEN", "Messages open once you are admitted.");
  if (await isDeveloper(actor)) return;
  const [s, brand] = await Promise.all([messagesSettings(), getBrand()]);
  if (!s.enabled || !brand.flags.community) throw new AppError("FORBIDDEN", "Messages are switched off at the moment.");
  if (actor.userType === "STUDENT" || actor.userType === "ALUMNI") await requireFeature(actor.id, "COMMUNITY", actor.userType);
}

/** A Community pause stops both discussion posts and Messages: one moderation record for the whole Community. */
export async function activePause(actor: Pick<Actor, "id">) {
  const [r] = await q`SELECT reason, until FROM community_suspensions WHERE user_id = ${actor.id} AND lifted_at IS NULL AND (until IS NULL OR until > now()) ORDER BY created_at DESC LIMIT 1`;
  return r ? { reason: r.reason as string, until: r.until ? new Date(r.until).toISOString() : null } : null;
}

// --------------------------------------------------------------------------------------- groups

async function people(only?: string[]): Promise<Map<string, Person>> {
  const filter = only ? q`AND u.id = ANY(${only})` : q``;
  const rows = await q`SELECT u.id, u.user_type FROM users u WHERE u.status = 'ACTIVE' AND u.deleted_at IS NULL AND u.user_type <> 'APPLICANT' ${filter}`;
  const ids = rows.map((r) => r.id as string);
  const map = new Map<string, Person>(rows.map((r) => [r.id as string, { id: r.id, userType: r.user_type, courses: [], teaches: [] }]));
  if (!ids.length) return map;
  // Current registrations: active enrolment, not dropped, on an offering that is still open.
  for (const r of await q`SELECT st.user_id, cr.course_id FROM course_registrations cr JOIN enrolments e ON e.id = cr.enrolment_id JOIN students st ON st.id = e.student_id
                          JOIN offerings o ON o.id = cr.offering_id
                          WHERE st.user_id = ANY(${ids}) AND cr.status <> 'DROPPED' AND e.status = 'ACTIVE' AND o.status = 'OPEN'`) map.get(r.user_id)?.courses.push(r.course_id);
  for (const r of await q`SELECT o.lecturer_id AS user_id, o.course_id FROM offerings o WHERE o.status = 'OPEN' AND o.lecturer_id = ANY(${ids})
                          UNION SELECT os.user_id, o.course_id FROM offering_staff os JOIN offerings o ON o.id = os.offering_id WHERE o.status = 'OPEN' AND os.user_id = ANY(${ids})`) map.get(r.user_id)?.teaches.push(r.course_id);
  return map;
}

const seeded = globalThis as unknown as { __msgSeeded?: number };

/** Creates the default groups and one group per course with an open offering; picks up new courses every 10 minutes. Deleted groups are not recreated. */
export async function ensureGroups(force = false) {
  if (!force && (seeded.__msgSeeded ?? 0) > Date.now() - 600_000) return;
  seeded.__msgSeeded = Date.now();
  const retired = new Set(((await q`SELECT value FROM settings WHERE key = 'messages_retired'`)[0]?.value as string[] | undefined) ?? []);
  for (const g of DEFAULT_GROUPS) {
    if (retired.has(g.key)) continue;
    await q`INSERT INTO msg_conversations (kind, key, name, description, rule, admins_only_post) VALUES ('GROUP', ${g.key}, ${g.name}, ${g.description}, ${q.json(g.rule)}, ${g.adminsOnlyPost})
            ON CONFLICT (key) WHERE key IS NOT NULL DO NOTHING`;
  }
  for (const c of await q`SELECT DISTINCT c.id, c.code, c.title FROM courses c JOIN offerings o ON o.course_id = c.id AND o.status = 'OPEN' ORDER BY c.code`) {
    const key = courseGroupKey(c.id);
    if (retired.has(key)) continue;
    await q`INSERT INTO msg_conversations (kind, key, name, description, rule, admins_only_post)
            VALUES ('GROUP', ${key}, ${`${c.code}: ${c.title}`.slice(0, 120)}, ${"Questions and notices for this course, with its lecturers."}, ${q.json({ kind: "course", courseId: c.id })}, false)
            ON CONFLICT (key) WHERE key IS NOT NULL DO NOTHING`;
  }
  // A course with no open offering keeps its history, read-only.
  await q`UPDATE msg_conversations SET archived = true WHERE key LIKE 'course:%' AND NOT archived
          AND NOT EXISTS (SELECT 1 FROM offerings o WHERE 'course:' || o.course_id::text = msg_conversations.key AND o.status = 'OPEN')`;
  await q`UPDATE msg_conversations SET archived = false WHERE key LIKE 'course:%' AND archived AND archived_by IS NULL
          AND EXISTS (SELECT 1 FROM offerings o WHERE 'course:' || o.course_id::text = msg_conversations.key AND o.status = 'OPEN')`;
  await purgeExpired();
}

export async function retireKey(key: string | null, by: string) {
  if (!key) return;
  const [cur] = await q`SELECT value FROM settings WHERE key = 'messages_retired'`;
  const list = new Set<string>((cur?.value as string[] | undefined) ?? []);
  list.add(key);
  await q`INSERT INTO settings (key, value, updated_by) VALUES ('messages_retired', ${q.json([...list])}, ${by})
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/** Retention: content of messages deleted longer ago than the retention period is erased; unused files are removed. */
export async function purgeExpired() {
  const s = await messagesSettings();
  const r = await q`UPDATE msg_messages m SET body = '', file_id = NULL
                    WHERE m.deleted_at IS NOT NULL AND m.deleted_at < now() - make_interval(days => ${s.retentionDays}) AND (m.body <> '' OR m.file_id IS NOT NULL)`;
  await q`DELETE FROM msg_files f WHERE f.created_at < now() - interval '1 day'
          AND NOT EXISTS (SELECT 1 FROM msg_messages m WHERE m.file_id = f.id) AND NOT EXISTS (SELECT 1 FROM msg_conversations c WHERE c.icon_file_id = f.id)`;
  return r.count;
}

/** Applies automatic membership (all users, some users, or one group). Manual removals are respected. */
export async function syncMembership(userIds?: string[], conversationId?: string) {
  const groups = conversationId
    ? await q`SELECT id, rule FROM msg_conversations WHERE id = ${conversationId} AND kind = 'GROUP'`
    : await q`SELECT id, rule FROM msg_conversations WHERE kind = 'GROUP' AND NOT archived AND rule->>'kind' <> 'manual'`;
  if (!groups.length) return { added: 0, removed: 0 };
  const ppl = await people(userIds);
  const gids = groups.map((g) => g.id as string);
  const uids = [...ppl.keys()];
  const existing = uids.length ? await q`SELECT conversation_id, user_id, source, removed FROM msg_members WHERE conversation_id = ANY(${gids}) AND user_id = ANY(${uids})` : [];
  const have = new Map(existing.map((e) => [`${e.conversation_id}:${e.user_id}`, e]));
  const add: Record<string, unknown>[] = [];
  const drop: [string, string][] = [];
  for (const g of groups) {
    const rule = g.rule as AutoRule;
    if (rule.kind === "manual") continue;
    for (const p of ppl.values()) {
      const e = have.get(`${g.id}:${p.id}`);
      const ok = qualifies(p, rule);
      if (ok && !e) add.push({ conversation_id: g.id, user_id: p.id, source: "AUTO" });
      if (!ok && e && e.source === "AUTO" && !e.removed) drop.push([g.id, p.id]);
    }
  }
  for (let i = 0; i < add.length; i += 400) await q`INSERT INTO msg_members ${q.values(add.slice(i, i + 400), ["conversation_id", "user_id", "source"])} ON CONFLICT DO NOTHING`;
  for (const [c, u] of drop) await q`DELETE FROM msg_members WHERE conversation_id = ${c} AND user_id = ${u} AND source = 'AUTO'`;
  if (!userIds) await q`DELETE FROM msg_members m USING users u WHERE u.id = m.user_id AND (u.status <> 'ACTIVE' OR u.deleted_at IS NOT NULL) AND m.conversation_id = ANY(${gids})`;
  return { added: add.length, removed: drop.length };
}

/** Every inbox load: groups exist, this user's automatic memberships are current, presence is updated. */
export async function prepareFor(actor: Actor) {
  await ensureGroups();
  await syncMembership([actor.id]);
  await q`INSERT INTO msg_presence (user_id, last_seen) VALUES (${actor.id}, now()) ON CONFLICT (user_id) DO UPDATE SET last_seen = now()`;
}

// --------------------------------------------------------------------------------------- access

type Row = Rows[number];
export type Access = { conv: Row; member: Row | null; oversight: boolean; moderator: boolean; groupAdmin: boolean };

export async function access(actor: Actor, conversationId: string, ctx?: ReqCtx): Promise<Access> {
  if (!UUID.test(conversationId)) throw new AppError("NOT_FOUND", "Conversation not found.");
  const [conv] = await q`SELECT * FROM msg_conversations WHERE id = ${conversationId}`;
  if (!conv) throw new AppError("NOT_FOUND", "Conversation not found.");
  const [member] = await q`SELECT * FROM msg_members WHERE conversation_id = ${conversationId} AND user_id = ${actor.id} AND NOT removed`;
  const moderator = isModerator(actor);
  if (!member && !(await isDeveloper(actor))) {
    if (ctx) await securityEvent({ type: "IDOR_ATTEMPT", severity: "MEDIUM", userId: actor.id, detail: { conversationId, via: "messages" } }, ctx);
    throw new AppError("NOT_FOUND", "Conversation not found.");
  }
  if (conv.archived && !moderator) throw new AppError("NOT_FOUND", "This group has been archived.");
  return { conv, member: member ?? null, oversight: !member, moderator, groupAdmin: moderator || member?.role === "ADMIN" };
}

async function moderatorIds(): Promise<Set<string>> {
  const rows = await q`SELECT u.id FROM users u WHERE u.status = 'ACTIVE' AND u.deleted_at IS NULL AND (u.user_type = 'SUPER_ADMIN'
    OR EXISTS (SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id WHERE ur.user_id = u.id AND rp.permission_key = 'messages.moderate'))`;
  return new Set(rows.map((r) => r.id as string));
}

export async function directAllowed(actor: Actor, other: { id: string; userType: string }) {
  const s = await messagesSettings();
  const mods = await moderatorIds();
  return canDirect({ id: actor.id, userType: actor.userType }, other, s, { a: mods.has(actor.id), b: mods.has(other.id) });
}

/** Why this user may not post here now, or null. */
export async function postBlock(actor: Actor, a: Access): Promise<string | null> {
  const s = await messagesSettings();
  if (a.oversight) return "You are reading this conversation as the Developer. Add yourself as a member to post.";
  if (a.conv.archived) return "This group has been archived. It is read-only.";
  const pause = await activePause(actor);
  if (pause) return `Your messaging is paused${pause.until ? ` until ${new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(new Date(pause.until))}` : ""}. Reason: ${pause.reason}`;
  if (a.conv.kind === "GROUP") {
    if (a.conv.admins_only_post && !a.groupAdmin && !isStaff(actor.userType)) return "Only staff post in this group. You can read and react.";
    if (!isStaff(actor.userType) && !a.groupAdmin && !s.learnersPostInGroups) return "Staff post in the groups at the moment. You can read and react, or start a private chat with a member of staff.";
  }
  if (a.conv.kind === "DIRECT") {
    const [o] = await q`SELECT u.id, u.user_type, u.status FROM msg_members m JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ${a.conv.id} AND m.user_id <> ${actor.id}`;
    if (!o || o.status !== "ACTIVE") return "This person is no longer active.";
    if (!(await directAllowed(actor, { id: o.id, userType: o.user_type }))) return "Private messages with this person are not allowed by the college's policy.";
  }
  return null;
}

async function guardPost(actor: Actor, a: Access) {
  const why = await postBlock(actor, a);
  if (why) throw new AppError("FORBIDDEN", why);
}

async function notifyModerators(title: string, body: string) {
  for (const id of await moderatorIds()) await notifyUser({ userId: id, category: "SECURITY", title, body, link: "/admin/messages/control?tab=reports" }).catch(() => {});
}

/** Content check; refusals are logged and repeated refusals pause the sender (shared Community pause). */
export async function check(actor: Actor, text: string, conversationId: string | null, ctx: ReqCtx) {
  const s = await messagesSettings();
  const r = checkMessage(text, { blockedWords: s.blockedWords, allowedWords: s.allowedWords, allowedDomains: await allowedDomains(), maxLength: MAX_TEXT });
  if (r.ok) return r;
  if (r.category === "empty" || r.category === "length") throw new AppError("VALIDATION", r.reason);
  await q`INSERT INTO msg_flags (user_id, conversation_id, category, matched, excerpt) VALUES (${actor.id}, ${conversationId}, ${r.category}, ${r.match.slice(0, 80)}, ${plainText(text).slice(0, 300)})`;
  await audit({ actor, action: "messages.blocked", entityType: "msg_conversation", entityId: conversationId ?? actor.id, summary: `Message refused: ${r.category}` }, ctx);
  if (s.autoPauseAfter > 0 && !(await isDeveloper(actor))) {
    const [{ n }] = await q`SELECT count(*)::int AS n FROM msg_flags WHERE user_id = ${actor.id} AND created_at > now() - interval '24 hours'`;
    if (n >= s.autoPauseAfter && !(await activePause(actor))) {
      await q`INSERT INTO community_suspensions (user_id, reason, until) VALUES (${actor.id}, ${"Paused automatically after repeated messages that broke the Community rules."}, now() + interval '24 hours')`;
      await notifyModerators(`Messaging paused for ${actor.name}`, `${n} messages were refused in 24 hours. Review in Messages → Control centre.`);
    }
  }
  throw new AppError("VALIDATION", r.reason);
}

// --------------------------------------------------------------------------------------- reading

const fullName = (r: { first_name?: string; last_name?: string }) => `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() || "User";
/** Students and alumni see one another as "First L."; staff see full names and are seen by full name. */
function displayName(viewer: Actor, r: { first_name?: string; last_name?: string; user_type?: string; id?: string }) {
  if (r.id === viewer.id) return fullName(r);
  if (isStaff(String(r.user_type))) return fullName(r);
  if (isStaff(viewer.userType)) return fullName(r);
  return `${r.first_name ?? ""} ${(r.last_name ?? "").slice(0, 1)}.`.trim();
}
const roleLabel = (t: string) => (t === "SUPER_ADMIN" ? "Administration" : t === "STAFF" ? "Staff" : t === "ALUMNI" ? "Alumnus" : "Student");

export async function inbox(actor: Actor) {
  const s = await messagesSettings();
  const moderator = isModerator(actor);
  const rows = await q`
    SELECT c.id, c.kind, c.key, c.name, c.description, c.icon_file_id, c.archived, c.admins_only_post, m.muted, m.role AS my_role,
      (SELECT count(*)::int FROM msg_members x WHERE x.conversation_id = c.id AND NOT x.removed) AS members,
      (SELECT count(*)::int FROM msg_messages z WHERE z.conversation_id = c.id AND z.created_at > m.last_read_at AND z.sender_id IS DISTINCT FROM ${actor.id} AND z.deleted_at IS NULL AND z.kind <> 'SYSTEM') AS unread,
      (SELECT count(*)::int FROM msg_messages z WHERE z.conversation_id = c.id AND z.created_at > m.last_read_at AND ${actor.id}::uuid = ANY(z.mentions) AND z.deleted_at IS NULL) AS mentions,
      lm.body AS last_body, lm.kind AS last_kind, lm.deleted_at AS last_deleted, lm.created_at AS last_at, lu.first_name AS last_first, lu.last_name AS last_last, lu.user_type AS last_type, lu.id AS last_uid,
      ou.id AS other_id, ou.first_name AS other_first, ou.last_name AS other_last, ou.user_type AS other_type, op.last_seen AS other_seen
    FROM msg_members m JOIN msg_conversations c ON c.id = m.conversation_id
    LEFT JOIN LATERAL (SELECT body, kind, deleted_at, created_at, sender_id FROM msg_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) lm ON true
    LEFT JOIN users lu ON lu.id = lm.sender_id
    LEFT JOIN LATERAL (SELECT user_id FROM msg_members WHERE conversation_id = c.id AND user_id <> ${actor.id} AND c.kind = 'DIRECT' LIMIT 1) om ON true
    LEFT JOIN users ou ON ou.id = om.user_id
    LEFT JOIN msg_presence op ON op.user_id = ou.id
    WHERE m.user_id = ${actor.id} AND NOT m.removed AND (NOT c.archived OR ${moderator})
      AND (c.kind = 'GROUP' OR lm.created_at IS NOT NULL OR c.created_by = ${actor.id})
    ORDER BY COALESCE(lm.created_at, c.created_at) DESC`;
  await q`UPDATE msg_members SET last_delivered_at = now() WHERE user_id = ${actor.id} AND NOT removed`;
  return {
    me: { id: actor.id, name: actor.name, userType: actor.userType, moderator, staff: isStaff(actor.userType), developer: await isDeveloper(actor) },
    settings: { voiceNotes: s.voiceNotes, attachments: s.attachments, editWindowMin: s.editWindowMin, deleteWindowMin: s.deleteWindowMin, reactions: REACTIONS },
    pause: await activePause(actor),
    conversations: rows.map((r) => ({
      id: r.id as string, kind: r.kind as "GROUP" | "DIRECT", archived: r.archived as boolean, adminsOnly: r.admins_only_post as boolean, muted: r.muted as boolean, members: r.members as number,
      name: r.kind === "DIRECT" ? displayName(actor, { id: r.other_id, first_name: r.other_first, last_name: r.other_last, user_type: r.other_type }) : (r.name as string),
      description: r.description as string, icon: (r.icon_file_id as string | null) ?? null, isClass: String(r.key ?? "").startsWith("course:"), isPta: r.key === "assembly",
      otherRole: r.other_type ? roleLabel(r.other_type) : null,
      online: s.showLastSeen && r.other_seen ? Date.now() - new Date(r.other_seen).getTime() < ONLINE_SEC * 1000 : false,
      lastSeen: s.showLastSeen && r.other_seen ? new Date(r.other_seen).toISOString() : null,
      unread: r.unread as number, mentions: r.mentions as number,
      preview: r.last_at ? { at: new Date(r.last_at).toISOString(), who: r.last_first ? displayName(actor, { id: r.last_uid, first_name: r.last_first, last_name: r.last_last, user_type: r.last_type }).split(" ")[0] : "", text: r.last_deleted ? "Message deleted" : r.last_kind === "VOICE" ? "🎤 Voice note" : r.last_kind === "FILE" ? `📎 ${plainText(r.last_body || "Attachment")}` : plainText(r.last_body ?? "").slice(0, 90) } : null,
    })),
  };
}

export async function unreadTotal(actor: Pick<Actor, "id">) {
  const [r] = await q`SELECT count(*)::int AS n FROM msg_members m JOIN msg_messages z ON z.conversation_id = m.conversation_id JOIN msg_conversations c ON c.id = m.conversation_id AND NOT c.archived
                      WHERE m.user_id = ${actor.id} AND NOT m.removed AND NOT m.muted AND z.created_at > m.last_read_at AND z.sender_id IS DISTINCT FROM ${actor.id} AND z.deleted_at IS NULL AND z.kind <> 'SYSTEM'`;
  return (r?.n as number) ?? 0;
}

export async function messages(actor: Actor, a: Access, o: { after?: string | null; before?: string | null } = {}) {
  const s = await messagesSettings();
  const after = o.after && !Number.isNaN(Date.parse(o.after)) ? new Date(o.after) : null;
  const before = o.before && !Number.isNaN(Date.parse(o.before)) ? new Date(o.before) : null;
  const rows = await q`
    SELECT * FROM (
      SELECT m.*, u.first_name, u.last_name, u.user_type,
        f.name AS file_name, f.mime AS file_mime, f.kind AS file_kind, f.size AS file_size, f.original_size AS file_original, f.duration_sec,
        r.body AS reply_body, r.kind AS reply_kind, r.deleted_at AS reply_deleted, ru.id AS reply_uid, ru.first_name AS reply_first, ru.last_name AS reply_last, ru.user_type AS reply_type
      FROM msg_messages m
      LEFT JOIN users u ON u.id = m.sender_id
      LEFT JOIN msg_files f ON f.id = m.file_id
      LEFT JOIN msg_messages r ON r.id = m.reply_to
      LEFT JOIN users ru ON ru.id = r.sender_id
      WHERE m.conversation_id = ${a.conv.id}
        ${after ? q`AND (m.created_at > ${after} OR m.edited_at > ${after} OR m.deleted_at > ${after} OR m.pinned_at > ${after})` : q``}
        ${before ? q`AND m.created_at < ${before}` : q``}
      ORDER BY m.created_at DESC LIMIT 50
    ) t ORDER BY created_at ASC`;
  const ids = rows.map((r) => r.id as string);
  const reacts = ids.length ? await q`SELECT r.message_id, r.emoji, r.user_id, u.first_name FROM msg_reactions r JOIN users u ON u.id = r.user_id WHERE r.message_id = ANY(${ids})` : [];
  const changed = after ? await q`SELECT DISTINCT r.message_id FROM msg_reactions r JOIN msg_messages m ON m.id = r.message_id WHERE m.conversation_id = ${a.conv.id} AND r.created_at > ${after}` : [];
  const others = await q`SELECT user_id, last_read_at, last_delivered_at FROM msg_members WHERE conversation_id = ${a.conv.id} AND NOT removed AND user_id <> ${actor.id}`;
  const out = rows.map((r) => {
    const mine = r.sender_id === actor.id;
    const created = new Date(r.created_at);
    const del = !!r.deleted_at;
    const tally: Record<string, { n: number; who: string[]; mine: boolean }> = {};
    for (const x of reacts.filter((x) => x.message_id === r.id)) { const t = (tally[x.emoji] ??= { n: 0, who: [], mine: false }); t.n++; t.who.push(x.first_name); if (x.user_id === actor.id) t.mine = true; }
    const readBy = mine ? others.filter((x) => new Date(x.last_read_at) >= created).length : 0;
    const delivered = mine ? others.filter((x) => new Date(x.last_delivered_at) >= created || new Date(x.last_read_at) >= created).length : 0;
    return {
      id: r.id as string, kind: r.kind as string, at: created.toISOString(), mine, sender: r.sender_id ? displayName(actor, { id: r.sender_id, first_name: r.first_name, last_name: r.last_name, user_type: r.user_type }) : "System",
      senderRole: r.user_type ? roleLabel(r.user_type) : null, staff: isStaff(String(r.user_type)),
      body: del && !a.moderator ? "" : (r.body as string), deleted: del, deletedVisibleToModerator: del && a.moderator,
      edited: !!r.edited_at, forwarded: r.forwarded as boolean, pinned: !!r.pinned_at,
      file: r.file_id && (!del || a.moderator) ? { id: r.file_id as string, name: r.file_name as string, mime: r.file_mime as string, kind: r.file_kind as string, size: r.file_size as number, original: r.file_original as number, duration: r.duration_sec as number | null } : null,
      reply: r.reply_to ? { id: r.reply_to as string, who: displayName(actor, { id: r.reply_uid, first_name: r.reply_first, last_name: r.reply_last, user_type: r.reply_type }), text: r.reply_deleted ? "Message deleted" : r.reply_kind === "VOICE" ? "🎤 Voice note" : plainText(r.reply_body ?? "").slice(0, 120) } : null,
      reactions: Object.entries(tally).map(([emoji, t]) => ({ emoji, ...t })),
      status: mine ? (others.length === 0 ? "sent" : readBy === others.length ? "read" : delivered === others.length ? "delivered" : "sent") : null,
      readBy: mine && a.conv.kind === "GROUP" ? readBy : undefined,
      canEdit: mine && !del && r.kind === "TEXT" && withinWindow(created, s.editWindowMin),
      canDelete: !del && ((mine && withinWindow(created, s.deleteWindowMin)) || a.groupAdmin),
    };
  });
  const typing = await q`SELECT u.first_name FROM msg_presence p JOIN users u ON u.id = p.user_id JOIN msg_members m ON m.user_id = p.user_id AND m.conversation_id = ${a.conv.id} AND NOT m.removed
                         WHERE p.typing_in = ${a.conv.id} AND p.typing_until > now() AND p.user_id <> ${actor.id}`;
  if (a.member) {
    await q`UPDATE msg_members SET last_read_at = now(), last_delivered_at = now() WHERE conversation_id = ${a.conv.id} AND user_id = ${actor.id}`;
    await q`INSERT INTO msg_presence (user_id, last_seen) VALUES (${actor.id}, now()) ON CONFLICT (user_id) DO UPDATE SET last_seen = now()`;
  }
  return { messages: out, typing: typing.map((t) => t.first_name as string), reactionsChanged: changed.map((x) => x.message_id as string), now: new Date().toISOString() };
}

export async function details(actor: Actor, a: Access, ctx: ReqCtx) {
  const s = await messagesSettings();
  // Students and alumni see the staff (to mention them) and the member count; staff see everyone.
  const seeAll = isStaff(actor.userType) || a.conv.kind === "DIRECT";
  const members = await q`SELECT u.id, u.first_name, u.last_name, u.user_type, m.role AS group_role, m.source, p.last_seen FROM msg_members m JOIN users u ON u.id = m.user_id LEFT JOIN msg_presence p ON p.user_id = u.id
                          WHERE m.conversation_id = ${a.conv.id} AND NOT m.removed AND u.status = 'ACTIVE' ${seeAll ? q`` : q`AND (u.user_type IN ('STAFF','SUPER_ADMIN') OR u.id = ${actor.id})`}
                          ORDER BY m.role, u.first_name LIMIT 1500`;
  const [{ n: total }] = await q`SELECT count(*)::int AS n FROM msg_members WHERE conversation_id = ${a.conv.id} AND NOT removed`;
  const pinned = await q`SELECT m.id, m.body, m.kind, u.id AS uid, u.first_name, u.last_name, u.user_type FROM msg_messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.conversation_id = ${a.conv.id} AND m.pinned_at IS NOT NULL AND m.deleted_at IS NULL ORDER BY m.pinned_at DESC LIMIT 10`;
  let name = a.conv.name as string;
  if (a.conv.kind === "DIRECT") { const o = members.find((x) => x.id !== actor.id); name = o ? displayName(actor, o) : "Private chat"; }
  if (a.oversight) await audit({ actor, action: "messages.oversight_view", entityType: "msg_conversation", entityId: a.conv.id, summary: "Developer read a conversation without being a member" }, ctx);
  const online = (seen: unknown) => (s.showLastSeen && seen ? Date.now() - new Date(seen as string).getTime() < ONLINE_SEC * 1000 : false);
  return {
    id: a.conv.id as string, kind: a.conv.kind as string, name, description: a.conv.description as string, icon: (a.conv.icon_file_id as string | null) ?? null, archived: a.conv.archived as boolean,
    adminsOnly: a.conv.admins_only_post as boolean, isPta: a.conv.key === "assembly", isClass: String(a.conv.key ?? "").startsWith("course:"),
    oversight: a.oversight, groupAdmin: a.groupAdmin, moderator: a.moderator, postBlock: await postBlock(actor, a), muted: !!a.member?.muted, total,
    members: members.map((m) => ({ id: m.id as string, name: displayName(actor, m), role: roleLabel(m.user_type), groupRole: m.group_role as string, auto: m.source === "AUTO", online: online(m.last_seen), lastSeen: s.showLastSeen && m.last_seen ? new Date(m.last_seen).toISOString() : null })),
    pinned: pinned.map((p) => ({ id: p.id as string, who: p.uid ? displayName(actor, { id: p.uid, first_name: p.first_name, last_name: p.last_name, user_type: p.user_type }) : "", text: p.kind === "VOICE" ? "🎤 Voice note" : plainText(p.body).slice(0, 140) })),
  };
}

// --------------------------------------------------------------------------------------- writing

async function memberIdSet(convId: string) {
  return new Set((await q`SELECT user_id FROM msg_members WHERE conversation_id = ${convId} AND NOT removed`).map((r) => String(r.user_id).toLowerCase()));
}
async function rateOk(actor: Actor) {
  const [r] = await q`SELECT count(*)::int AS n FROM msg_messages WHERE sender_id = ${actor.id} AND created_at > now() - interval '1 minute'`;
  if ((r.n as number) >= 30) throw new AppError("RATE_LIMITED", "You are sending messages too quickly. Please wait a moment.");
}
async function replyTarget(a: Access, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const [r] = await q`SELECT id FROM msg_messages WHERE id = ${id} AND conversation_id = ${a.conv.id}`;
  return (r?.id as string) ?? null;
}
async function afterSend(actor: Actor, a: Access, msgId: string, text: string, mentions: string[]) {
  await q`UPDATE msg_conversations SET last_message_at = now() WHERE id = ${a.conv.id}`;
  await q`UPDATE msg_members SET last_read_at = now(), last_delivered_at = now() WHERE conversation_id = ${a.conv.id} AND user_id = ${actor.id}`;
  await q`UPDATE msg_presence SET typing_in = NULL, typing_until = NULL WHERE user_id = ${actor.id}`;
  const targets = mentions.filter((m) => m !== actor.id.toLowerCase());
  if (!targets.length) return;
  const where = a.conv.kind === "GROUP" ? ` in ${a.conv.name}` : "";
  for (const t of await q`SELECT id, user_type FROM users WHERE id = ANY(${targets})`) {
    await notifyUser({ userId: t.id, category: "ANNOUNCEMENT", title: `${actor.name} mentioned you${where}`, body: plainText(text).slice(0, 200), link: `${messagesPath(t.user_type)}?c=${a.conv.id}&m=${msgId}` }).catch(() => {});
  }
}

export async function sendText(actor: Actor, a: Access, input: { text: unknown; replyTo?: unknown }, ctx: ReqCtx) {
  await guardPost(actor, a);
  await rateOk(actor);
  const r = await check(actor, String(input.text ?? ""), a.conv.id, ctx);
  const mentions = parseMentions(r.text, await memberIdSet(a.conv.id));
  const reply = await replyTarget(a, input.replyTo);
  const [m] = await q`INSERT INTO msg_messages (conversation_id, sender_id, body, kind, reply_to, mentions) VALUES (${a.conv.id}, ${actor.id}, ${r.text}, 'TEXT', ${reply}, ${mentions}::uuid[]) RETURNING id`;
  await afterSend(actor, a, m.id, r.text, mentions);
  return { id: m.id as string };
}

export async function sendFile(actor: Actor, a: Access, f: { data: Buffer; name: string; mime: string; kind: string; size: number; originalSize: number; method: string; voice: boolean; duration: number | null }, caption: string, replyTo: unknown, ctx: ReqCtx) {
  const s = await messagesSettings();
  await guardPost(actor, a);
  await rateOk(actor);
  if (f.voice ? !s.voiceNotes : !s.attachments) throw new AppError("FORBIDDEN", f.voice ? "Voice notes are switched off." : "Attachments are switched off.");
  const cap = caption.trim() ? (await check(actor, caption.slice(0, 1000), a.conv.id, ctx)).text : "";
  if (!f.voice) await check(actor, f.name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_-]+/g, " "), a.conv.id, ctx).catch((e) => { throw new AppError("VALIDATION", `File name: ${(e as Error).message}`); });
  const [file] = await q`INSERT INTO msg_files (name, mime, kind, size, original_size, method, sha256, data, duration_sec, uploaded_by)
                         VALUES (${f.name}, ${f.mime}, ${f.kind}, ${f.size}, ${f.originalSize}, ${f.method}, ${createHash("sha256").update(f.data).digest("hex")}, ${f.data}, ${f.duration}, ${actor.id}) RETURNING id`;
  const mentions = parseMentions(cap, await memberIdSet(a.conv.id));
  const reply = await replyTarget(a, replyTo);
  const [m] = await q`INSERT INTO msg_messages (conversation_id, sender_id, body, kind, file_id, reply_to, mentions) VALUES (${a.conv.id}, ${actor.id}, ${cap}, ${f.voice ? "VOICE" : "FILE"}, ${file.id}, ${reply}, ${mentions}::uuid[]) RETURNING id`;
  await afterSend(actor, a, m.id, cap || f.name, mentions);
  return { id: m.id as string };
}

async function messageIn(a: Access, id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) throw new AppError("NOT_FOUND", "Message not found.");
  const [m] = await q`SELECT * FROM msg_messages WHERE id = ${id} AND conversation_id = ${a.conv.id}`;
  if (!m) throw new AppError("NOT_FOUND", "Message not found.");
  return m;
}

export async function editMessage(actor: Actor, a: Access, id: unknown, text: unknown, ctx: ReqCtx) {
  const s = await messagesSettings();
  const m = await messageIn(a, id);
  if (m.sender_id !== actor.id || m.deleted_at || m.kind !== "TEXT") throw new AppError("FORBIDDEN", "You can only edit your own text messages.");
  if (!withinWindow(m.created_at, s.editWindowMin)) throw new AppError("FORBIDDEN", `Messages can only be edited within ${s.editWindowMin} minutes of sending.`);
  await guardPost(actor, a);
  const r = await check(actor, String(text ?? ""), a.conv.id, ctx);
  await q`UPDATE msg_messages SET body = ${r.text}, edited_at = clock_timestamp(), mentions = ${parseMentions(r.text, await memberIdSet(a.conv.id))}::uuid[] WHERE id = ${m.id}`;
  await audit({ actor, action: "messages.edit", entityType: "msg_message", entityId: m.id, summary: "Message edited", metadata: { before: String(m.body).slice(0, 1000) } }, ctx);
}

export async function deleteMessage(actor: Actor, a: Access, id: unknown, ctx: ReqCtx) {
  const s = await messagesSettings();
  const m = await messageIn(a, id);
  if (m.deleted_at) return;
  const own = m.sender_id === actor.id && withinWindow(m.created_at, s.deleteWindowMin) && !a.oversight;
  if (!own && !a.groupAdmin) throw new AppError("FORBIDDEN", m.sender_id === actor.id ? `Messages can only be deleted within ${s.deleteWindowMin} minutes of sending.` : "You cannot delete this message.");
  await q`UPDATE msg_messages SET deleted_at = clock_timestamp(), deleted_by = ${actor.id}, pinned_at = NULL WHERE id = ${m.id}`;
  await audit({ actor, action: own ? "messages.delete_own" : "messages.delete_moderated", entityType: "msg_message", entityId: m.id }, ctx);
}

export async function react(actor: Actor, a: Access, id: unknown, emoji: unknown) {
  if (a.oversight) throw new AppError("FORBIDDEN", "Join the conversation to react.");
  if (await activePause(actor)) throw new AppError("FORBIDDEN", "Your messaging is paused.");
  const m = await messageIn(a, id);
  if (m.deleted_at) throw new AppError("VALIDATION", "This message was deleted.");
  const e = String(emoji ?? "");
  const [cur] = await q`SELECT emoji FROM msg_reactions WHERE message_id = ${m.id} AND user_id = ${actor.id}`;
  if (!e || cur?.emoji === e) { await q`DELETE FROM msg_reactions WHERE message_id = ${m.id} AND user_id = ${actor.id}`; return; }
  if (!REACTIONS.includes(e)) throw new AppError("VALIDATION", "Choose one of the available reactions.");
  await q`INSERT INTO msg_reactions (message_id, user_id, emoji) VALUES (${m.id}, ${actor.id}, ${e}) ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = now()`;
}

export async function pin(actor: Actor, a: Access, id: unknown, on: boolean) {
  const m = await messageIn(a, id);
  if (!(a.groupAdmin || (a.conv.kind === "DIRECT" && a.member) || (a.conv.kind === "GROUP" && isStaff(actor.userType) && a.member))) throw new AppError("FORBIDDEN", "Only group administrators can pin messages.");
  if (m.deleted_at) throw new AppError("VALIDATION", "This message was deleted.");
  await q`UPDATE msg_messages SET pinned_at = ${on ? q`clock_timestamp()` : null}, pinned_by = ${on ? actor.id : null} WHERE id = ${m.id}`;
}

export async function typing(actor: Actor, a: Access) {
  if (!a.member) return;
  await q`INSERT INTO msg_presence (user_id, last_seen, typing_in, typing_until) VALUES (${actor.id}, now(), ${a.conv.id}, now() + interval '6 seconds')
          ON CONFLICT (user_id) DO UPDATE SET last_seen = now(), typing_in = EXCLUDED.typing_in, typing_until = EXCLUDED.typing_until`;
}

export async function forward(actor: Actor, from: Access, id: unknown, to: unknown, ctx: ReqCtx) {
  const m = await messageIn(from, id);
  if (m.deleted_at || m.kind === "SYSTEM") throw new AppError("VALIDATION", "This message cannot be forwarded.");
  const list = (Array.isArray(to) ? to : []).filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 5);
  if (!list.length) throw new AppError("VALIDATION", "Choose where to forward it.");
  let n = 0;
  for (const target of list) {
    const a = await access(actor, target, ctx);
    await guardPost(actor, a);
    await rateOk(actor);
    const [x] = await q`INSERT INTO msg_messages (conversation_id, sender_id, body, kind, file_id, forwarded) VALUES (${a.conv.id}, ${actor.id}, ${m.body}, ${m.kind}, ${m.file_id}, true) RETURNING id`;
    await afterSend(actor, a, x.id, m.body, []);
    n++;
  }
  return { forwarded: n };
}

export async function report(actor: Actor, a: Access, id: unknown, reason: unknown, ctx: ReqCtx) {
  const m = await messageIn(a, id);
  const why = String(reason ?? "").trim().slice(0, 300) || "No reason given";
  const [dup] = await q`SELECT 1 FROM msg_reports WHERE message_id = ${m.id} AND reporter_id = ${actor.id}`;
  if (dup) return;
  await q`INSERT INTO msg_reports (message_id, conversation_id, reporter_id, reason, snapshot) VALUES (${m.id}, ${a.conv.id}, ${actor.id}, ${why}, ${plainText(m.body).slice(0, 2000)})`;
  await audit({ actor, action: "messages.reported", entityType: "msg_message", entityId: m.id, summary: why }, ctx);
  await notifyModerators("A message was reported", why);
}

export async function setMuted(actor: Actor, a: Access, muted: boolean) {
  if (!a.member) return;
  await q`UPDATE msg_members SET muted = ${muted} WHERE conversation_id = ${a.conv.id} AND user_id = ${actor.id}`;
}

export async function openDirect(actor: Actor, otherId: unknown) {
  if (typeof otherId !== "string" || !UUID.test(otherId) || otherId === actor.id) throw new AppError("VALIDATION", "Choose a person.");
  const [o] = await q`SELECT id, user_type FROM users WHERE id = ${otherId} AND status = 'ACTIVE' AND deleted_at IS NULL`;
  if (!o) throw new AppError("NOT_FOUND", "Person not found.");
  if (!(await directAllowed(actor, { id: o.id, userType: o.user_type }))) throw new AppError("FORBIDDEN", "Private messages with this person are not allowed by the college's policy.");
  if (await activePause(actor)) throw new AppError("FORBIDDEN", "Your messaging is paused.");
  const key = [actor.id, o.id].sort().join(":");
  const [c] = await q`INSERT INTO msg_conversations (kind, dm_key, created_by) VALUES ('DIRECT', ${key}, ${actor.id})
                      ON CONFLICT (dm_key) WHERE dm_key IS NOT NULL DO UPDATE SET dm_key = EXCLUDED.dm_key RETURNING id`;
  await q`INSERT INTO msg_members (conversation_id, user_id, source) VALUES (${c.id}, ${actor.id}, 'MANUAL'), (${c.id}, ${o.id}, 'MANUAL') ON CONFLICT (conversation_id, user_id) DO UPDATE SET removed = false`;
  return c.id as string;
}

/** People this user may start a private chat with, by the college's policy. */
export async function directory(actor: Actor, query: string) {
  const term = `%${query.replace(/[%_\\]/g, "\\$&").slice(0, 60)}%`;
  const staffOnly = !isStaff(actor.userType) && !(await messagesSettings()).learnerLearner;
  const rows = await q`SELECT id, first_name, last_name, user_type FROM users WHERE status = 'ACTIVE' AND deleted_at IS NULL AND id <> ${actor.id} AND user_type <> 'APPLICANT'
                       ${staffOnly ? q`AND user_type IN ('STAFF','SUPER_ADMIN')` : q``}
                       AND (${query === ""} OR (first_name || ' ' || last_name) ILIKE ${term} ${isStaff(actor.userType) ? q`OR email ILIKE ${term}` : q``})
                       ORDER BY (user_type = 'SUPER_ADMIN') DESC, first_name, last_name LIMIT 200`;
  const out: { id: string; name: string; role: string }[] = [];
  for (const r of rows) {
    if (out.length >= 40) break;
    if (await directAllowed(actor, { id: r.id, userType: r.user_type })) out.push({ id: r.id, name: displayName(actor, r), role: roleLabel(r.user_type) });
  }
  return out;
}

export async function search(actor: Actor, query: string) {
  const t = query.trim();
  if (t.length < 2) return [];
  const term = `%${t.replace(/[%_\\]/g, "\\$&").slice(0, 80)}%`;
  const rows = await q`SELECT m.id, m.conversation_id, m.body, m.created_at, u.id AS uid, u.first_name, u.last_name, u.user_type, c.kind, c.name
                       FROM msg_messages m JOIN msg_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = ${actor.id} AND NOT cm.removed
                       JOIN msg_conversations c ON c.id = m.conversation_id LEFT JOIN users u ON u.id = m.sender_id
                       WHERE m.deleted_at IS NULL AND m.body ILIKE ${term} ORDER BY m.created_at DESC LIMIT 50`;
  return rows.map((r) => ({ id: r.id as string, conversationId: r.conversation_id as string, where: r.kind === "GROUP" ? (r.name as string) : "Private chat", who: displayName(actor, { id: r.uid, first_name: r.first_name, last_name: r.last_name, user_type: r.user_type }), at: new Date(r.created_at).toISOString(), text: plainText(r.body).slice(0, 200) }));
}

/** Files are readable only by members of a conversation that carries them, the Developer, and moderators for reported messages. */
export async function fileFor(actor: Actor, id: string) {
  if (!UUID.test(id)) return null;
  const mod = isModerator(actor);
  const [f] = await q`SELECT f.* FROM msg_files f WHERE f.id = ${id}
    AND (${await isDeveloper(actor)}
      OR EXISTS (SELECT 1 FROM msg_messages m JOIN msg_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = ${actor.id} AND NOT cm.removed WHERE m.file_id = f.id AND m.deleted_at IS NULL)
      OR EXISTS (SELECT 1 FROM msg_conversations c JOIN msg_members cm ON cm.conversation_id = c.id AND cm.user_id = ${actor.id} AND NOT cm.removed WHERE c.icon_file_id = f.id)
      OR (${mod} AND EXISTS (SELECT 1 FROM msg_messages m JOIN msg_reports r ON r.message_id = m.id WHERE m.file_id = f.id)))`;
  return f ? { name: String(f.name), mime: String(f.mime), kind: String(f.kind), size: Number(f.size), data: bytes(f.data) } : null;
}

export async function systemNote(conversationId: string, text: string) {
  await q`INSERT INTO msg_messages (conversation_id, sender_id, body, kind) VALUES (${conversationId}, NULL, ${text}, 'SYSTEM')`;
}
