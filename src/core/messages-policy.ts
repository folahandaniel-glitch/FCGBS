/**
 * Messages rules for FODAN Christian Global Bible School. Pure helpers (no database), unit-tested.
 *
 * Messages sits inside the Community. Faculty and staff coordinate in their own group; the whole college meets
 * in the College Assembly (every member of staff, student and alumnus belongs automatically; staff post);
 * students, ministry and alumni have their own groups; each course with an open offering has a group for
 * its lecturers and registered students. Private chats always involve a member of staff unless the
 * Developer opens student-to-student chat. A Bible college has no parents, so it has no PTA.
 */
import { checkForumMessage, parseBlockedWords, BLOCK_MESSAGES } from "./forum-filter";
import { findLink, moderate } from "./moderation";

export type UserType = "SUPER_ADMIN" | "STAFF" | "STUDENT" | "ALUMNI" | "APPLICANT";
export const isStaff = (t: string) => t === "STAFF" || t === "SUPER_ADMIN";
export const isLearner = (t: string) => t === "STUDENT" || t === "ALUMNI";

export type AutoRule =
  | { kind: "manual" }
  | { kind: "staff" }
  | { kind: "everyone" }
  | { kind: "students" }
  | { kind: "ministry" }
  | { kind: "alumni" }
  | { kind: "course"; courseId: string };
export type DefaultGroup = { key: string; name: string; description: string; rule: AutoRule; adminsOnlyPost: boolean };

export const DEFAULT_GROUPS: DefaultGroup[] = [
  { key: "faculty", name: "Faculty & Staff", description: "Coordination for lecturers, administrators and every member of staff.", rule: { kind: "staff" }, adminsOnlyPost: false },
  { key: "assembly", name: "College Assembly", description: "The whole college: every member of staff, student and alumnus belongs automatically. Staff post the notices.", rule: { kind: "everyone" }, adminsOnlyPost: true },
  { key: "students", name: "Student Body", description: "Every student, with the staff who serve them.", rule: { kind: "students" }, adminsOnlyPost: false },
  { key: "ministry", name: "Ministry Fellowship", description: "Prayer, ministry and formation: students, alumni and staff.", rule: { kind: "ministry" }, adminsOnlyPost: false },
  { key: "alumni", name: "Alumni", description: "Graduates of the college, with the staff.", rule: { kind: "alumni" }, adminsOnlyPost: false },
];

export const courseGroupKey = (courseId: string) => `course:${courseId}`;

/** courses: courses the person is registered on now; teaches: courses the person lectures on now. */
export type Person = { id: string; userType: string; courses: string[]; teaches: string[] };

/** Does this person belong to a group with this automatic rule? */
export function qualifies(p: Person, rule: AutoRule): boolean {
  const staff = isStaff(p.userType);
  switch (rule.kind) {
    case "manual": return false;
    case "staff": return staff;
    case "everyone": return staff || isLearner(p.userType);
    case "students": return staff || p.userType === "STUDENT";
    case "ministry": return staff || isLearner(p.userType);
    case "alumni": return staff || p.userType === "ALUMNI";
    // Course groups: the course's lecturers and its registered students; Super Admins oversee every course.
    case "course": return p.userType === "SUPER_ADMIN" || p.teaches.includes(rule.courseId) || (p.userType === "STUDENT" && p.courses.includes(rule.courseId));
  }
}

export type DmPolicy = { staffStaff: boolean; learnerStaff: "OFF" | "ALL_STAFF"; learnerLearner: boolean };

/**
 * May `a` start (or keep using) a private chat with `b`? Learner-to-learner chat is closed unless the
 * Developer opens it; Super Admins and moderators can always be reached.
 */
export function canDirect(a: { id: string; userType: string }, b: { id: string; userType: string }, p: DmPolicy, mods: { a?: boolean; b?: boolean } = {}): boolean {
  if (a.id === b.id) return false;
  const known = (t: string) => isStaff(t) || isLearner(t);
  if (!known(a.userType) || !known(b.userType)) return false; // applicants never
  const sa = isStaff(a.userType), sb = isStaff(b.userType);
  if (!sa && !sb) return p.learnerLearner;
  if (sa && sb) return p.staffStaff || a.userType === "SUPER_ADMIN" || b.userType === "SUPER_ADMIN" || !!mods.a || !!mods.b;
  const other = sa ? a : b;
  const otherIsBoss = other.userType === "SUPER_ADMIN" || (sa ? !!mods.a : !!mods.b);
  return p.learnerStaff === "ALL_STAFF" || otherIsBoss;
}

export const MAX_ATTACHMENT = 2 * 1024 * 1024;
export const MAX_TEXT = 2000;
export const REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "👏", "✅"];

/** Mentions are written as @[Display Name](uuid) by the composer; only real members are kept. */
export function parseMentions(text: string, memberIds: Set<string>): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/@\[[^\]]{1,80}\]\(([0-9a-f-]{36})\)/gi)) if (memberIds.has(m[1].toLowerCase())) out.add(m[1].toLowerCase());
  return [...out];
}
export const plainText = (text: string) => text.replace(/@\[([^\]]{1,80})\]\([0-9a-f-]{36}\)/gi, "@$1");
/** For the content check, mentions become plain names so "@Ade" is not mistaken for a social-media handle. */
const forCheck = (text: string) => text.replace(/@\[([^\]]{1,80})\]\([0-9a-f-]{36}\)/gi, "$1");

export function withinWindow(createdAt: Date | string, minutes: number, now = Date.now()): boolean {
  return now - new Date(createdAt).getTime() <= minutes * 60_000;
}

export const listOf = (s: string) => s.split(/[\n,]/).map((x) => x.trim().toLowerCase()).filter(Boolean);

export type CheckResult = { ok: true; text: string } | { ok: false; category: string; reason: string; match: string };

/**
 * One check for every message: the Community filter (contacts, addresses, social handles and the
 * Developer's blocked words) plus the Messages rules (foul language, insults, flirting, links outside the
 * approved websites).
 */
export function checkMessage(raw: string, o: { blockedWords: string; allowedWords: string; allowedDomains: string[]; maxLength?: number }): CheckResult {
  const text = raw.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  if (!text) return { ok: false, category: "empty", reason: "Type a message first.", match: "" };
  if (text.length > (o.maxLength ?? MAX_TEXT)) return { ok: false, category: "length", reason: `Messages are limited to ${o.maxLength ?? MAX_TEXT} characters.`, match: "" };
  const plain = forCheck(text);
  const allowed = listOf(o.allowedWords);
  const link = findLink(plain, o.allowedDomains);
  if (link) return { ok: false, category: "link", match: link, reason: "Links to outside websites are not allowed here. Ask the administration if a website should be approved." };
  // Approved links are taken out before the forum filter, which refuses every link.
  // Dates, times and money are set aside too: the forum filter would read "2026-12-12 10:00" as a phone number.
  const withoutApproved = plain
    .replace(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:\/\S*)?/gi, " ")
    .replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/(?:₦|ngn\s?|\$|£)\s?\d[\d,]*(?:\.\d+)?/gi, " ")
    .replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g, " ");
  const blocked = parseBlockedWords(o.blockedWords).filter((w) => !allowed.includes(w));
  const f = checkForumMessage(withoutApproved || " .", { maxLength: 100_000, blockLinks: true, blockedWords: blocked });
  if (!f.ok && f.reason !== "EMPTY") return { ok: false, category: f.reason.toLowerCase(), match: f.reason, reason: BLOCK_MESSAGES[f.reason].replace("in the forum", "here") };
  const m = moderate(plain, { allowed, allowedDomains: o.allowedDomains });
  if (!m.ok) return { ok: false, category: m.category, match: m.match, reason: m.reason };
  return { ok: true, text };
}
