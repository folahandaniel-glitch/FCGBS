import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { seedStructure } from "@/server/seed";
import { registerApplicant } from "@/server/services/auth";
import { activateCode, generateCodes, getAccessState, maySave, requireActiveAccess, requireSave } from "@/server/services/access";
import { exportDoc, stampPdf } from "@/server/services/export";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import type { Actor } from "@/server/audit";

const ctx = { ip: "10.0.0.10", userAgent: "vitest" };
const PW = "Str0ng!Passw0rd#42";
let close: () => Promise<void>;
let admin: Actor;
let learner: Actor;

const mk = async (email: string, type: "STUDENT" | "SUPER_ADMIN" = "STUDENT"): Promise<Actor> => {
  await registerApplicant({ firstName: "Test", lastName: email.split("@")[0], email, password: PW, confirmPassword: PW, acceptTerms: true }, ctx);
  const [u] = await getDb().update(users).set({ userType: type }).where(eq(users.email, email)).returning();
  return { id: u.id, userType: u.userType, permissions: new Set(), name: "T", email };
};

beforeAll(async () => {
  const f = await freshDb();
  close = f.close;
  await seedStructure(f.db);
  admin = await mk("boss@example.com", "SUPER_ADMIN");
  learner = await mk("saver@example.com");
}, 120000);
afterAll(async () => { await close?.(); });

it("a standard study code does not allow saving; a download code adds it without replacing study access", async () => {
  const [study] = (await generateCodes(admin, { count: 1, durationDays: 30 }, ctx)).codes;
  const [save] = (await generateCodes(admin, { count: 1, durationDays: 30, features: ["DOWNLOADS"] }, ctx)).codes;
  await activateCode(learner, study, ctx);
  expect(await maySave(learner.id)).toBe(false);
  await expect(requireSave(learner.id)).rejects.toThrow(/download code/i);
  await activateCode(learner, save, ctx);
  expect(await maySave(learner.id)).toBe(true);
  expect((await getAccessState(learner.id)).features).toContain("TEACHINGS");
});

it("a download code on its own opens no study material", async () => {
  const other = await mk("only@example.com");
  const [save] = (await generateCodes(admin, { count: 1, durationDays: 5, features: ["DOWNLOADS"] }, ctx)).codes;
  await activateCode(other, save, ctx);
  expect(await maySave(other.id)).toBe(true);
  await expect(requireActiveAccess(other.id)).rejects.toThrow();
});

it("saved files carry the school's name and the person's name, and uploaded PDFs are stamped", async () => {
  const doc = { title: "Lesson", body: "Pray without ceasing.", school: "FCGBS", licensee: "Test Saver" };
  const txt = (await exportDoc(doc, "txt")).toString();
  expect(txt).toContain("Licensed to Test Saver");
  const pdf = await exportDoc(doc, "pdf");
  const stamped = await stampPdf(pdf, "Test Saver");
  expect(stamped.length).toBeGreaterThan(pdf.length);
  expect((await exportDoc(doc, "docx")).length).toBeGreaterThan(10_000);
  expect((await exportDoc(doc, "pptx")).length).toBeGreaterThan(10_000);
  const notPdf = Buffer.from("plain words");
  expect(await stampPdf(notPdf, "x")).toBe(notPdf);
});
