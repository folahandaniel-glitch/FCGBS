import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { seedStructure } from "@/server/seed";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { hashPassword } from "@/server/auth/password";
import { loadPermissions } from "@/server/auth/session";
import type { Actor } from "@/server/audit";
import { q } from "@/server/raw-sql";
import {
  access, activePause, deleteMessage, details, directory, editMessage, ensureGroups, fileFor, inbox, messages, openDirect, postBlock, prepareFor,
  react, report, requireMessagesUser, search, sendFile, sendText, syncMembership, unreadTotal,
} from "@/server/services/messages";
import { createPost } from "@/server/services/community";

const ctx = { ip: "10.0.0.9", userAgent: "vitest" };
let close: () => Promise<void>;
type T = "SUPER_ADMIN" | "STAFF" | "STUDENT" | "ALUMNI" | "APPLICANT";
async function mk(email: string, type: T, name: string, opts: { role?: string; developer?: boolean } = {}): Promise<Actor> {
  const db = getDb();
  const [u] = await db.insert(s.users).values({ email, passwordHash: await hashPassword("Str0ng!Passw0rd#42"), userType: type, firstName: name, lastName: "Tester", isDeveloper: !!opts.developer }).returning();
  if (opts.role) { const [r] = await db.select().from(s.roles).where(eq(s.roles.key, opts.role)); await db.insert(s.userRoles).values({ userId: u.id, roleId: r.id }); }
  return { id: u.id, userType: type, permissions: await loadPermissions(u.id), name: `${name} Tester`, email };
}

let dev: Actor, sa: Actor, lec: Actor, lec2: Actor, stu: Actor, stu2: Actor, alum: Actor, app: Actor;
let courseId: string, course2: string;

beforeAll(async () => {
  const f = await freshDb();
  close = f.close;
  await seedStructure(f.db);
  const db = f.db;
  dev = await mk("dev@t.com", "SUPER_ADMIN", "Dev", { developer: true });
  sa = await mk("sa@t.com", "SUPER_ADMIN", "Super");
  lec = await mk("lec@t.com", "STAFF", "Lecturer", { role: "lecturer" });
  lec2 = await mk("lec2@t.com", "STAFF", "Other", { role: "lecturer" });
  stu = await mk("stu@t.com", "STUDENT", "Ada");
  stu2 = await mk("stu2@t.com", "STUDENT", "Bayo");
  alum = await mk("alum@t.com", "ALUMNI", "Chidi");
  app = await mk("app@t.com", "APPLICANT", "Dayo");
  const [term] = await db.select().from(s.academicTerms).limit(1);
  const [prog] = await db.select().from(s.programmes).limit(1);
  const cs = await db.select().from(s.courses).limit(2);
  courseId = cs[0].id; course2 = cs[1].id;
  const [o1] = await db.insert(s.offerings).values({ courseId, termId: term.id, lecturerId: lec.id }).returning();
  await db.insert(s.offerings).values({ courseId: course2, termId: term.id, lecturerId: lec2.id });
  for (const [i, who] of [stu, stu2].entries()) {
    const [st] = await db.insert(s.students).values({ userId: who.id, studentNumber: `FC/T/${i}` }).returning();
    const [en] = await db.insert(s.enrolments).values({ studentId: st.id, programmeId: prog.id }).returning();
    if (i === 0) await db.insert(s.courseRegistrations).values({ enrolmentId: en.id, offeringId: o1.id, courseId });
  }
  await ensureGroups(true);
  await syncMembership();
}, 180000);
afterAll(async () => { await close?.(); });

const conv = async (key: string) => (await q`SELECT id FROM msg_conversations WHERE key = ${key}`)[0].id as string;
const isMember = async (key: string, a: Actor) => (await q`SELECT 1 FROM msg_members WHERE conversation_id = ${await conv(key)} AND user_id = ${a.id} AND NOT removed`).length > 0;

describe("groups and membership", () => {
  it("creates the default groups and a group per course with an open offering", async () => {
    const keys = (await q`SELECT key FROM msg_conversations WHERE kind = 'GROUP' ORDER BY key`).map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(["faculty", "assembly", "students", "ministry", "alumni", `course:${courseId}`, `course:${course2}`]));
    expect(keys.some((k) => k === "pta")).toBe(false);
  });
  it("puts every member of staff in Faculty & Staff and everyone but applicants in the College Assembly", async () => {
    for (const a of [dev, sa, lec, lec2]) expect(await isMember("faculty", a), a.email).toBe(true);
    for (const a of [stu, alum, app]) expect(await isMember("faculty", a), a.email).toBe(false);
    for (const a of [dev, lec, stu, stu2, alum]) expect(await isMember("assembly", a), a.email).toBe(true);
    expect(await isMember("assembly", app)).toBe(false);
  });
  it("course groups hold that course's lecturer and registered students only", async () => {
    const k = `course:${courseId}`;
    expect(await isMember(k, lec)).toBe(true);
    expect(await isMember(k, stu)).toBe(true);
    expect(await isMember(k, lec2)).toBe(false);
    expect(await isMember(k, stu2)).toBe(false);
    expect(await isMember(k, alum)).toBe(false);
  });
});

describe("access", () => {
  it("applicants never use Messages", async () => {
    await expect(requireMessagesUser(app)).rejects.toThrow(/admitted/);
  });
  it("members only: a non-member cannot open a group, and the attempt is logged", async () => {
    await expect(access(stu2, await conv(`course:${courseId}`), ctx)).rejects.toThrow(/not found/i);
    await expect(access(alum, await conv("faculty"), ctx)).rejects.toThrow(/not found/i);
    const [{ n }] = await q`SELECT count(*)::int AS n FROM security_events WHERE type = 'IDOR_ATTEMPT' AND user_id = ${stu2.id}`;
    expect(n).toBe(1);
  });
  it("the Developer reads in audited oversight; a Super Admin without the owner flag does not", async () => {
    const id = await conv("faculty");
    await q`UPDATE msg_members SET removed = true WHERE conversation_id = ${id} AND user_id = ${dev.id}`;
    const a = await access(dev, id);
    expect(a.oversight).toBe(true);
    await details(dev, a, ctx);
    const [{ n }] = await q`SELECT count(*)::int AS n FROM audit_logs WHERE action = 'messages.oversight_view' AND actor_id = ${dev.id}`;
    expect(n).toBe(1);
    await q`UPDATE msg_members SET removed = false WHERE conversation_id = ${id} AND user_id = ${dev.id}`;
    const priv = await openDirect(lec, lec2.id);
    await expect(access(sa, priv)).rejects.toThrow(/not found/i);
  });
});

describe("posting", () => {
  it("staff post in the College Assembly; learners read and react", async () => {
    const id = await conv("assembly");
    await sendText(lec, await access(lec, id), { text: "Chapel holds at 9:00 on Friday." }, ctx);
    const a = await access(stu, id);
    expect(await postBlock(stu, a)).toMatch(/Only staff post/);
    const m = (await messages(stu, a)).messages.find((x) => x.body.startsWith("Chapel"))!;
    await react(stu, a, m.id, "🙏");
    expect((await messages(lec, await access(lec, id))).messages.find((x) => x.id === m.id)!.reactions[0]).toMatchObject({ emoji: "🙏", n: 1 });
  });
  it("students post in their course group; content rules refuse contacts and flirting, and log it", async () => {
    const a = await access(stu, await conv(`course:${courseId}`));
    await sendText(stu, a, { text: "Sir, is Romans 8 in Thursday's test?" }, ctx);
    await expect(sendText(stu, a, { text: "call me on 0803 123 4567" }, ctx)).rejects.toThrow(/Phone numbers/);
    await expect(sendText(stu, a, { text: "I love you" }, ctx)).rejects.toThrow();
    const [{ n }] = await q`SELECT count(*)::int AS n FROM msg_flags WHERE user_id = ${stu.id}`;
    expect(n).toBe(2);
  });
  it("repeated refusals pause the sender across the whole Community, discussion posts included", async () => {
    const a = await access(stu, await conv(`course:${courseId}`));
    for (let i = 0; i < 3; i++) await expect(sendText(stu, a, { text: "follow me @ada_cool" }, ctx)).rejects.toThrow();
    expect(await activePause(stu)).not.toBeNull();
    expect(await postBlock(stu, a)).toMatch(/paused/);
    await expect(createPost(stu, { scope: "STUDENT", body: "Hello everyone" }, ctx)).rejects.toThrow(/paused/);
    await q`UPDATE community_suspensions SET lifted_at = now() WHERE user_id = ${stu.id}`;
  });
  it("Community discussion posts pass the same content rules", async () => {
    await expect(createPost(stu2, { scope: "STUDENT", body: "add me on whatsapp 08031234567" }, ctx)).rejects.toThrow();
    expect(await createPost(stu2, { scope: "STUDENT", body: "Let us pray for the outreach on Saturday." }, ctx)).toBeTruthy();
  });
  it("edit and delete follow the windows; reports reach the moderators", async () => {
    const a = await access(lec, await conv("faculty"));
    const { id } = await sendText(lec, a, { text: "Staff meeting moved to 3pm" }, ctx);
    await editMessage(lec, a, id, "Staff meeting moved to 4pm", ctx);
    const other = await access(lec2, await conv("faculty"));
    await expect(editMessage(lec2, other, id, "hijack", ctx)).rejects.toThrow(/your own/);
    await report(lec2, other, id, "Wrong time", ctx);
    const [{ n }] = await q`SELECT count(*)::int AS n FROM notifications WHERE user_id = ${dev.id} AND title = 'A message was reported'`;
    expect(n).toBe(1);
    await deleteMessage(lec, a, id, ctx);
    expect((await messages(lec2, other)).messages.find((x) => x.id === id)!.deleted).toBe(true);
  });
});

describe("private chats", () => {
  it("students cannot open chats with other students; they can reach staff", async () => {
    await expect(openDirect(stu, stu2.id)).rejects.toThrow(/not allowed/);
    const people = await directory(stu, "");
    expect(people.every((p) => p.role !== "Student" && p.role !== "Alumnus")).toBe(true);
    const id = await openDirect(stu, lec.id);
    await sendText(stu, await access(stu, id), { text: "Good afternoon sir, may I see you after class?" }, ctx);
    expect(await unreadTotal(lec)).toBeGreaterThan(0);
    expect((await search(lec, "after class")).length).toBe(1);
    expect((await search(stu2, "after class")).length).toBe(0);
  });
  it("attachments are readable only by the conversation's members", async () => {
    const id = await openDirect(stu, lec.id);
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
    await sendFile(stu, await access(stu, id), { data: pdf, name: "essay.pdf", mime: "application/pdf", kind: "pdf", size: pdf.length, originalSize: pdf.length, method: "none", voice: false, duration: null }, "", null, ctx);
    const [f] = await q`SELECT id FROM msg_files ORDER BY created_at DESC LIMIT 1`;
    expect(await fileFor(lec, f.id)).not.toBeNull();
    expect(await fileFor(stu2, f.id)).toBeNull();
    expect(await fileFor(dev, f.id)).not.toBeNull();
  });
  it("the inbox lists only the user's own conversations", async () => {
    await prepareFor(stu2);
    const box = await inbox(stu2);
    const names = box.conversations.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["College Assembly", "Student Body", "Ministry Fellowship"]));
    expect(names).not.toContain("Faculty & Staff");
    expect(names).not.toContain("Alumni");
    expect(box.me.developer).toBe(false);
    expect((await inbox(dev)).me.developer).toBe(true);
  });
});
