import { describe, expect, it } from "vitest";
import { canDirect, checkMessage, DEFAULT_GROUPS, parseMentions, plainText, qualifies, type Person } from "@/core/messages-policy";
import { SETTING_DEFAULTS } from "@/server/settings";

const P = SETTING_DEFAULTS.messages;
const u = (id: string, userType: string) => ({ id, userType });
const who = (userType: string, o: Partial<Person> = {}): Person => ({ id: "x", userType, courses: [], teaches: [], ...o });
const rule = (k: string) => DEFAULT_GROUPS.find((g) => g.key === k)!.rule;
const opts = { blockedWords: P.blockedWords, allowedWords: "", allowedDomains: ["youtube.com"] };

describe("Messages groups at the Bible College", () => {
  it("creates Faculty & Staff, College Assembly, Student Body, Ministry Fellowship and Alumni", () =>
    expect(DEFAULT_GROUPS.map((g) => g.key)).toEqual(["faculty", "assembly", "students", "ministry", "alumni"]));
  it("puts every member of staff in Faculty & Staff and the College Assembly; learners only in the Assembly", () => {
    for (const t of ["STAFF", "SUPER_ADMIN"]) { expect(qualifies(who(t), rule("faculty")), t).toBe(true); expect(qualifies(who(t), rule("assembly")), t).toBe(true); }
    for (const t of ["STUDENT", "ALUMNI"]) { expect(qualifies(who(t), rule("faculty")), t).toBe(false); expect(qualifies(who(t), rule("assembly")), t).toBe(true); }
  });
  it("the College Assembly is a staff-posted announcement group", () => expect(DEFAULT_GROUPS.find((g) => g.key === "assembly")!.adminsOnlyPost).toBe(true));
  it("never admits applicants anywhere", () => {
    for (const g of DEFAULT_GROUPS) expect(qualifies(who("APPLICANT"), g.rule), g.key).toBe(false);
    expect(qualifies(who("APPLICANT", { courses: ["c1"] }), { kind: "course", courseId: "c1" })).toBe(false);
  });
  it("keeps alumni out of the Student Body and students out of Alumni", () => {
    expect(qualifies(who("ALUMNI"), rule("students"))).toBe(false);
    expect(qualifies(who("STUDENT"), rule("alumni"))).toBe(false);
  });
  it("course groups hold the course's lecturers and registered students, and the Super Admins", () => {
    const r = { kind: "course" as const, courseId: "c1" };
    expect(qualifies(who("STUDENT", { courses: ["c1"] }), r)).toBe(true);
    expect(qualifies(who("STUDENT", { courses: ["c2"] }), r)).toBe(false);
    expect(qualifies(who("STAFF", { teaches: ["c1"] }), r)).toBe(true);
    expect(qualifies(who("STAFF", { teaches: ["c2"] }), r)).toBe(false);
    expect(qualifies(who("SUPER_ADMIN"), r)).toBe(true);
    expect(qualifies(who("ALUMNI", { courses: ["c1"] }), r)).toBe(false);
  });
});

describe("private chat policy", () => {
  it("closes student-to-student chat by default; the Developer can open it", () => {
    expect(canDirect(u("a", "STUDENT"), u("b", "STUDENT"), P)).toBe(false);
    expect(canDirect(u("a", "STUDENT"), u("b", "ALUMNI"), P)).toBe(false);
    expect(canDirect(u("a", "STUDENT"), u("b", "STUDENT"), { ...P, learnerLearner: true })).toBe(true);
  });
  it("lets learners reach the staff, as the rules set", () => {
    expect(canDirect(u("s", "STUDENT"), u("l", "STAFF"), P)).toBe(true);
    expect(canDirect(u("s", "ALUMNI"), u("l", "STAFF"), P)).toBe(true);
    expect(canDirect(u("s", "STUDENT"), u("l", "STAFF"), { ...P, learnerStaff: "OFF" })).toBe(false);
  });
  it("Super Admins and moderators can always be reached; applicants never", () => {
    expect(canDirect(u("s", "STUDENT"), u("d", "SUPER_ADMIN"), { ...P, learnerStaff: "OFF" })).toBe(true);
    expect(canDirect(u("s", "STUDENT"), u("m", "STAFF"), { ...P, learnerStaff: "OFF" }, { b: true })).toBe(true);
    expect(canDirect(u("a", "APPLICANT"), u("d", "SUPER_ADMIN"), P)).toBe(false);
    expect(canDirect(u("a", "STAFF"), u("a", "STAFF"), P)).toBe(false);
  });
});

describe("one content check for Messages and Community posts", () => {
  const blocked = (t: string, o = opts) => { const r = checkMessage(t, o); return r.ok ? null : r.category; };
  it("allows ordinary college conversation and mentions", () => {
    expect(blocked(`Good evening @[Ada Okafor](11111111-1111-1111-1111-111111111111), the Hermeneutics test holds on 2026-12-12 at 10:00.`)).toBeNull();
    expect(blocked("Tuition for the term is ₦150,000; pay by 12/01/2027 at 09:30.")).toBeNull();
    expect(blocked("Watch https://www.youtube.com/watch?v=abc for the lecture.")).toBeNull();
  });
  it("refuses contact details, addresses, social handles and blocked words", () => {
    expect(blocked("my number is 0803 123 4567")).toBe("phone");
    expect(blocked("I live at 12 Ring Road")).toBe("address");
    expect(blocked("follow me @ade_cool")).toBe("social");
    expect(blocked("who wants to try betting tonight")).toBe("blocked_word");
  });
  it("refuses foul language, insults, flirting and unapproved links", () => {
    expect(blocked("you are stupid!")).toBe("insult");
    expect(blocked("I love you")).toBe("inappropriate");
    expect(blocked("see bit.ly/xyz")).toBe("link");
    expect(blocked("f u c k")).not.toBeNull();
  });
  it("honours the Developer's exceptions", () => expect(blocked("you are a fool", { ...opts, allowedWords: "fool" })).toBeNull());
  it("keeps only real members as mentions", () => {
    const a = "11111111-1111-1111-1111-111111111111", b = "22222222-2222-2222-2222-222222222222";
    expect(parseMentions(`hi @[Ada](${a}) @[Eve](${b})`, new Set([a]))).toEqual([a]);
    expect(plainText(`hi @[Ada](${a})`)).toBe("hi @Ada");
  });
});
