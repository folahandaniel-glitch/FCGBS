"use server";
import { revalidatePath } from "next/cache";
import { action, type ActionResult } from "@/server/http";
import { audit } from "@/server/audit";
import { AppError } from "@/server/errors";
import { putSetting, getSetting } from "@/server/settings";
import { q } from "@/server/raw-sql";
import { prepareAttachment } from "@/server/attachments";
import { isDeveloper, purgeExpired, retireKey, syncMembership, systemNote, UUID } from "@/server/services/messages";
import { checkMessage, type AutoRule } from "@/core/messages-policy";
import { createHash } from "node:crypto";

/**
 * Messages control centre. Super Admins and staff holding "messages.moderate" manage groups, members, reports
 * and pauses. The rules and the private-chat policy need "super.settings" (the Developer and Super Admins);
 * deleting a group is for the Developer alone.
 */
const MOD = { role: "staff" as const, perm: "messages.moderate" as const };
const DEV = { role: "staff" as const, perm: "super.settings" as const };
const done = () => revalidatePath("/admin/messages/control");
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const uid = (v: FormDataEntryValue | null) => { const s = str(v, 40); if (!UUID.test(s)) throw new AppError("VALIDATION", "Not found."); return s; };
const clean = (text: string, what: string) => {
  const r = checkMessage(text, { blockedWords: "", allowedWords: "", allowedDomains: [] });
  if (!r.ok && r.category !== "empty") throw new AppError("VALIDATION", `${what}: ${r.reason}`);
};

function ruleFrom(fd: FormData): AutoRule {
  const k = str(fd.get("rule"), 20);
  if (k === "staff" || k === "everyone" || k === "students" || k === "ministry" || k === "alumni") return { kind: k };
  if (k === "course") return { kind: "course", courseId: uid(fd.get("courseId")) };
  return { kind: "manual" };
}

async function group(id: string) {
  const [g] = await q`SELECT * FROM msg_conversations WHERE id = ${id} AND kind = 'GROUP'`;
  if (!g) throw new AppError("NOT_FOUND", "Group not found.");
  return g;
}

export async function createGroupAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const name = str(fd.get("name"), 80), description = str(fd.get("description"), 400);
    if (!name) throw new AppError("VALIDATION", "Enter the group name.");
    clean(name, "Name"); if (description) clean(description, "Description");
    const rule = ruleFrom(fd);
    const [g] = await q`INSERT INTO msg_conversations (kind, name, description, rule, admins_only_post, created_by) VALUES ('GROUP', ${name}, ${description}, ${q.json(rule)}, ${fd.get("adminsOnly") === "on"}, ${actor.id}) RETURNING id`;
    await q`INSERT INTO msg_members (conversation_id, user_id, role, source) VALUES (${g.id}, ${actor.id}, 'ADMIN', 'MANUAL') ON CONFLICT DO NOTHING`;
    const r = await syncMembership(undefined, g.id);
    await systemNote(g.id, `${actor.name} created this group.`);
    await audit({ actor, action: "messages.group_create", entityType: "msg_conversation", entityId: g.id, summary: name, metadata: { rule } }, ctx);
    done();
    return { members: r.added + 1 };
  }, "Group created.");
}

export async function updateGroupAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const g = await group(uid(fd.get("id")));
    const name = str(fd.get("name"), 80) || g.name;
    const description = str(fd.get("description"), 400);
    clean(name, "Name"); if (description) clean(description, "Description");
    const rule = fd.get("rule") ? ruleFrom(fd) : (g.rule as AutoRule);
    await q`UPDATE msg_conversations SET name = ${name}, description = ${description}, admins_only_post = ${fd.get("adminsOnly") === "on"}, rule = ${q.json(rule)} WHERE id = ${g.id}`;
    if (name !== g.name) await systemNote(g.id, `${actor.name} renamed the group to "${name}".`);
    if (JSON.stringify(rule) !== JSON.stringify(g.rule)) await syncMembership(undefined, g.id);
    await audit({ actor, action: "messages.group_update", entityType: "msg_conversation", entityId: g.id, summary: name }, ctx);
    done();
  }, "Group updated.");
}

export async function groupIconAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const g = await group(uid(fd.get("id")));
    const f = fd.get("icon");
    if (!(f instanceof File) || !f.size) throw new AppError("VALIDATION", "Choose an image.");
    if (!/\.(png|jpe?g|webp)$/i.test(f.name)) throw new AppError("VALIDATION", "The icon must be a PNG, JPEG or WebP image.");
    const p = await prepareAttachment(f.name, Buffer.from(await f.arrayBuffer()));
    if (!p.ok) throw new AppError("VALIDATION", p.error);
    const [file] = await q`INSERT INTO msg_files (name, mime, kind, size, original_size, method, sha256, data, uploaded_by)
      VALUES (${p.name}, ${p.mime}, ${p.kind}, ${p.finalSize}, ${p.originalSize}, ${p.method}, ${createHash("sha256").update(p.data).digest("hex")}, ${p.data}, ${actor.id}) RETURNING id`;
    await q`UPDATE msg_conversations SET icon_file_id = ${file.id} WHERE id = ${g.id}`;
    await audit({ actor, action: "messages.group_icon", entityType: "msg_conversation", entityId: g.id }, ctx);
    done();
  }, "Icon updated.");
}

export async function archiveGroupAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const g = await group(uid(fd.get("id")));
    const on = fd.get("on") === "1";
    await q`UPDATE msg_conversations SET archived = ${on}, archived_by = ${on ? actor.id : null} WHERE id = ${g.id}`;
    await systemNote(g.id, on ? `${actor.name} archived this group. It is now read-only.` : `${actor.name} restored this group.`);
    await audit({ actor, action: on ? "messages.group_archive" : "messages.group_restore", entityType: "msg_conversation", entityId: g.id }, ctx);
    done();
  }, "Saved.");
}

export async function deleteGroupAction(_: ActionResult | null, fd: FormData) {
  return action(DEV, async (actor, ctx) => {
    if (!(await isDeveloper(actor))) throw new AppError("FORBIDDEN", "Only the Developer can delete groups.");
    const g = await group(uid(fd.get("id")));
    if (str(fd.get("confirm"), 20) !== "DELETE") throw new AppError("VALIDATION", "Type DELETE to confirm. Archiving keeps the messages instead.");
    const [{ n }] = await q`SELECT count(*)::int AS n FROM msg_messages WHERE conversation_id = ${g.id}`;
    await retireKey(g.key, actor.id);
    await q`DELETE FROM msg_conversations WHERE id = ${g.id}`;
    await audit({ actor, action: "messages.group_delete", entityType: "msg_conversation", entityId: g.id, summary: `${g.name} (${n} messages)` }, ctx);
    revalidatePath("/admin/messages/control");
  }, "Group deleted.");
}

export async function syncAction(_: ActionResult | null) {
  return action(MOD, async (actor, ctx) => {
    const r = await syncMembership();
    await audit({ actor, action: "messages.sync", entityType: "msg_conversation", summary: `${r.added} added, ${r.removed} removed` }, ctx);
    done();
    return r;
  }, "Automatic membership updated.");
}

export async function addMemberAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const g = await group(uid(fd.get("id")));
    const email = str(fd.get("email"), 160).toLowerCase();
    const [u] = await q`SELECT id, first_name, last_name, user_type FROM users WHERE status = 'ACTIVE' AND deleted_at IS NULL AND lower(email) = ${email}`;
    if (!u) throw new AppError("NOT_FOUND", "No active account has that e-mail address.");
    if (u.user_type === "APPLICANT") throw new AppError("VALIDATION", "Applicants join Messages once they are admitted.");
    await q`INSERT INTO msg_members (conversation_id, user_id, source) VALUES (${g.id}, ${u.id}, 'MANUAL') ON CONFLICT (conversation_id, user_id) DO UPDATE SET removed = false, source = 'MANUAL'`;
    await systemNote(g.id, `${actor.name} added ${u.first_name} ${u.last_name}.`);
    await audit({ actor, action: "messages.member_add", entityType: "msg_conversation", entityId: g.id, metadata: { user: u.id } }, ctx);
    done();
  }, "Member added.");
}

export async function memberAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const g = await group(uid(fd.get("id")));
    const user = uid(fd.get("user"));
    const what = str(fd.get("what"), 20);
    const [u] = await q`SELECT first_name, last_name, user_type FROM users WHERE id = ${user}`;
    if (!u) throw new AppError("NOT_FOUND", "Person not found.");
    if (what === "remove") {
      if (u.user_type === "SUPER_ADMIN" && !(await isDeveloper(actor))) throw new AppError("FORBIDDEN", "Only the Developer can remove a Super Admin from a group.");
      // Kept as a removed row so automatic rules do not add the person back.
      await q`UPDATE msg_members SET removed = true, role = 'MEMBER' WHERE conversation_id = ${g.id} AND user_id = ${user}`;
      await systemNote(g.id, `${actor.name} removed ${u.first_name} ${u.last_name}.`);
    } else if (what === "restore") {
      await q`UPDATE msg_members SET removed = false WHERE conversation_id = ${g.id} AND user_id = ${user}`;
    } else if (what === "admin" || what === "member") {
      if (u.user_type !== "STAFF" && u.user_type !== "SUPER_ADMIN") throw new AppError("VALIDATION", "Only members of staff can be group administrators.");
      await q`UPDATE msg_members SET role = ${what === "admin" ? "ADMIN" : "MEMBER"} WHERE conversation_id = ${g.id} AND user_id = ${user} AND NOT removed`;
    } else throw new AppError("VALIDATION", "Unknown action.");
    await audit({ actor, action: `messages.member_${what}`, entityType: "msg_conversation", entityId: g.id, metadata: { user } }, ctx);
    done();
  }, "Saved.");
}

export async function reportAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const id = uid(fd.get("id"));
    const what = str(fd.get("what"), 20);
    const [r] = await q`SELECT * FROM msg_reports WHERE id = ${id}`;
    if (!r) throw new AppError("NOT_FOUND", "Report not found.");
    if (what === "delete" && r.message_id) await q`UPDATE msg_messages SET deleted_at = clock_timestamp(), deleted_by = ${actor.id}, pinned_at = NULL WHERE id = ${r.message_id} AND deleted_at IS NULL`;
    await q`UPDATE msg_reports SET status = ${what === "dismiss" ? "DISMISSED" : "ACTIONED"}, handled_by = ${actor.id}, handled_at = now() WHERE id = ${r.id}`;
    await audit({ actor, action: `messages.report_${what}`, entityType: "msg_report", entityId: r.id }, ctx);
    done();
  }, "Report handled.");
}

/** One pause covers the whole Community: discussion posts and Messages. */
export async function pauseAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const user = fd.get("user") ? uid(fd.get("user")) : null;
    const email = str(fd.get("email"), 160).toLowerCase();
    const [u] = user ? await q`SELECT id, user_type, first_name, last_name FROM users WHERE id = ${user}`
      : await q`SELECT id, user_type, first_name, last_name FROM users WHERE lower(email) = ${email}`;
    if (!u) throw new AppError("NOT_FOUND", "Person not found.");
    if (u.user_type === "SUPER_ADMIN") throw new AppError("FORBIDDEN", "Super Admins cannot be paused.");
    const hours = Math.max(0, Math.min(24 * 365, Math.round(Number(fd.get("hours")) || 0)));
    const reason = str(fd.get("reason"), 200) || "Paused by a moderator.";
    await q`INSERT INTO community_suspensions (user_id, reason, until, created_by) VALUES (${u.id}, ${reason}, ${hours ? q`now() + make_interval(hours => ${hours})` : null}, ${actor.id})`;
    await audit({ actor, action: "messages.pause", entityType: "user", entityId: u.id, summary: reason, metadata: { hours } }, ctx);
    done();
  }, "Messaging paused.");
}

export async function liftPauseAction(_: ActionResult | null, fd: FormData) {
  return action(MOD, async (actor, ctx) => {
    const user = uid(fd.get("user"));
    await q`UPDATE community_suspensions SET lifted_at = now(), lifted_by = ${actor.id} WHERE user_id = ${user} AND lifted_at IS NULL`;
    await audit({ actor, action: "messages.unpause", entityType: "user", entityId: user }, ctx);
    done();
  }, "Pause lifted.");
}

export async function saveMessagesSettingsAction(_: ActionResult | null, fd: FormData) {
  return action(DEV, async (actor, ctx) => {
    const cur = await getSetting("messages");
    const num = (k: string, d: number) => { const n = Math.round(Number(fd.get(k))); return Number.isFinite(n) ? n : d; };
    const next = {
      enabled: fd.get("enabled") === "on", staffStaff: fd.get("staffStaff") === "on",
      learnerStaff: fd.get("learnerStaff") === "OFF" ? "OFF" : "ALL_STAFF", learnerLearner: fd.get("learnerLearner") === "on",
      learnersPostInGroups: fd.get("learnersPostInGroups") === "on",
      attachments: fd.get("attachments") === "on", voiceNotes: fd.get("voiceNotes") === "on", showLastSeen: fd.get("showLastSeen") === "on",
      editWindowMin: num("editWindowMin", cur.editWindowMin), deleteWindowMin: num("deleteWindowMin", cur.deleteWindowMin), retentionDays: num("retentionDays", cur.retentionDays),
      autoPauseAfter: num("autoPauseAfter", cur.autoPauseAfter), blockedWords: str(fd.get("blockedWords"), 8000), allowedWords: str(fd.get("allowedWords"), 4000), allowedDomains: str(fd.get("allowedDomains"), 2000),
    };
    await putSetting("messages", next, actor.id);
    await audit({ actor, action: "messages.settings", entityType: "settings", entityId: "messages", metadata: { before: cur, after: next } }, ctx);
    done();
  }, "Messages rules saved.");
}

export async function purgeAction(_: ActionResult | null) {
  return action(DEV, async (actor, ctx) => {
    const n = await purgeExpired();
    await audit({ actor, action: "messages.purge", entityType: "msg_message", summary: `${n} erased` }, ctx);
    done();
    return { n };
  }, "Expired deleted messages erased.");
}
