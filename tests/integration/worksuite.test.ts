import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { seedStructure } from "@/server/seed";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { hashPassword } from "@/server/auth/password";
import { loadPermissions } from "@/server/auth/session";
import type { Actor } from "@/server/audit";
import { putSetting } from "@/server/settings";
import { overviewStats } from "@/server/services/worksuite/common";
import { createRecord, listRecords, moveRecord, convertLead, getRecord } from "@/server/services/worksuite/records";
import { applyForLeave, decideLeave, leaveBalances, personnelFile, savePersonnelFile, staffDirectory } from "@/server/services/worksuite/hr";
import { approvePayroll, myPayslips, payPayroll, preparePayroll } from "@/server/services/worksuite/payroll";
import { postFeePayments, postManualJournal, postProjectExpense, reverseJournal, statements } from "@/server/services/worksuite/finance";

const ctx = { ip: "10.0.0.1", userAgent: "vitest" };
let close: () => Promise<void>;
let dev: Actor, sa: Actor, hr: Actor, bursar: Actor, approver: Actor, payer: Actor, lec: Actor, stu: Actor;

async function mk(email: string, type: "SUPER_ADMIN" | "STAFF" | "STUDENT", name: string, perms: string[] = [], developer = false): Promise<Actor> {
  const db = getDb();
  const [u] = await db.insert(s.users).values({ email, passwordHash: await hashPassword("Str0ng!Passw0rd#42"), userType: type, firstName: name, lastName: "Tester", isDeveloper: developer }).returning();
  if (perms.length) {
    const [r] = await db.insert(s.roles).values({ key: `r_${name.toLowerCase()}`, name: `${name} role` }).returning();
    await db.insert(s.rolePermissions).values(perms.map((permissionKey) => ({ roleId: r.id, permissionKey })));
    await db.insert(s.userRoles).values({ userId: u.id, roleId: r.id });
  }
  return { id: u.id, userType: type, permissions: await loadPermissions(u.id), name: `${name} Tester`, email };
}

beforeAll(async () => {
  const f = await freshDb();
  close = f.close;
  await seedStructure(f.db);
  dev = await mk("dev@t.com", "SUPER_ADMIN", "Dev", [], true);
  sa = await mk("sa@t.com", "SUPER_ADMIN", "Super");
  hr = await mk("hr@t.com", "STAFF", "Hannah", ["hr.view", "hr.manage", "leave.approve", "payroll.prepare", "crm.view", "crm.manage", "projects.view", "projects.manage"]);
  bursar = await mk("bursar@t.com", "STAFF", "Bola", ["accounts.view", "accounts.post", "payroll.prepare", "projects.view", "projects.manage"]);
  approver = await mk("appr@t.com", "STAFF", "Ade", ["payroll.approve"]);
  payer = await mk("payer@t.com", "STAFF", "Pat", ["payroll.pay"]);
  lec = await mk("lec@t.com", "STAFF", "Lecturer", ["teaching.own"]);
  stu = await mk("stu@t.com", "STUDENT", "Ada");
}, 180000);
afterAll(async () => { await close?.(); });

describe("HRMS", () => {
  it("opens personnel files with staff numbers; pay is hidden from HR officers without payroll rights", async () => {
    await savePersonnelFile(hr, lec.id, { position: "Lecturer", employmentType: "full_time", hiredOn: "2026-01-05", biodata: { gender: "Male" }, qualifications: ["MDiv"], skills: ["Greek"], workHistory: [], nextOfKin: { name: "Mary" }, emergencyContact: {},
      pay: { basicMinor: 200_000_00, allowances: [{ name: "Housing", amountMinor: 80_000_00 }, { name: "Transport", amountMinor: 20_000_00 }], bank: { bankName: "Bank", accountNumber: "0123456789" } } }, ctx);
    await savePersonnelFile(hr, hr.id, { position: "HR officer", employmentType: "full_time", managerId: sa.id, biodata: {}, qualifications: [], skills: [], workHistory: [], nextOfKin: {}, emergencyContact: {}, pay: { basicMinor: 150_000_00, allowances: [], bank: {} } }, ctx);
    const f = await personnelFile(hr, lec.id);
    expect(f!.e!.staffNo).toMatch(/^FCGBS\/STF\/\d{4}$/);
    expect(f!.e!.basicMinor).toBe(200_000_00);
    const viewer = await mk("viewer@t.com", "STAFF", "Vera", ["hr.view"]);
    const g = await personnelFile(viewer, lec.id);
    expect(g!.e!.basicMinor).toBeNull();
    expect(g!.e!.bank).toEqual({});
    await expect(savePersonnelFile(viewer, lec.id, { position: "x", employmentType: "full_time", biodata: {}, qualifications: [], skills: [], workHistory: [], nextOfKin: {}, emergencyContact: {} })).rejects.toThrow(/permission/);
    const dir = await staffDirectory(hr, { search: "Lecturer" });
    expect(dir.some((p) => p.userId === lec.id)).toBe(true);
    const [log] = await getDb().select().from(s.auditLogs).where(eq(s.auditLogs.action, "hr.file_create")).limit(1);
    expect(JSON.stringify(log.metadata)).not.toContain("20000000"); // pay never written to the audit trail
  });
  it("students and people without HR rights cannot open files", async () => {
    await expect(personnelFile(lec, hr.id)).rejects.toThrow(/permission/);
    await expect(staffDirectory(stu)).rejects.toThrow();
  });
  it("leave: balance checks, no clashes, manager or approver decides, never the applicant", async () => {
    await expect(applyForLeave(stu, { type: "Annual", startDate: "2026-12-07", endDate: "2026-12-11", reason: "" }, ctx)).rejects.toThrow(/staff/);
    await expect(applyForLeave(lec, { type: "Annual", startDate: "2026-12-07", endDate: "2027-02-26", reason: "" }, ctx)).rejects.toThrow(/left this year/);
    const r = await applyForLeave(lec, { type: "Annual", startDate: "2026-12-07", endDate: "2026-12-11", reason: "Rest" }, ctx);
    expect(r.days).toBe(5);
    await expect(applyForLeave(lec, { type: "Sick", startDate: "2026-12-09", endDate: "2026-12-09", reason: "" }, ctx)).rejects.toThrow(/already/);
    await expect(decideLeave(lec, r.id, "approved", "", ctx)).rejects.toThrow();
    await decideLeave(hr, r.id, "approved", "Enjoy", ctx);
    expect((await leaveBalances(lec.id, 2026)).find((b) => b.type === "Annual")!.left).toBe(16);
    // The HR officer's own leave goes to their manager (the Super Admin), not to themselves.
    const own = await applyForLeave(hr, { type: "Annual", startDate: "2026-12-14", endDate: "2026-12-14", reason: "" }, ctx);
    await expect(decideLeave(hr, own.id, "approved", "", ctx)).rejects.toThrow(/your own/);
    await decideLeave(sa, own.id, "approved", "", ctx);
  });
});

describe("payroll and finance", () => {
  let runId = "";
  it("one person prepares, another approves, a third pays; payment posts a balanced journal", async () => {
    const run = await preparePayroll(hr, "2026-11", {}, ctx);
    runId = run.id;
    await expect(approvePayroll(hr, run.id, ctx)).rejects.toThrow(); // no approve permission
    await approvePayroll(approver, run.id, ctx);
    await expect(payPayroll(approver, run.id, ctx)).rejects.toThrow();
    expect(await myPayslips(lec)).toHaveLength(0); // not released before payment
    const j = await payPayroll(payer, run.id, ctx);
    expect(j.no).toMatch(/^JV-/);
    const mine = await myPayslips(lec);
    expect(mine).toHaveLength(1);
    expect(mine[0].p.grossMinor).toBe(300_000_00);
    const st = await statements(bursar, "2026-01-01", "2026-12-31");
    expect(st.balanced).toBe(true);
    expect(st.totalExpenses).toBe(300_000_00 + 150_000_00 + 24_000_00 * 10 / 8 + 12_000_00 * 10 / 8);
  });
  it("a paid payroll cannot be prepared again", async () => {
    await expect(preparePayroll(hr, "2026-11", {}, ctx)).rejects.toThrow(/already paid/);
    expect(runId).not.toBe("");
  });
  it("manual journals must balance; reversal posts the mirror once only", async () => {
    await expect(postManualJournal(bursar, { memo: "Bad", lines: [{ accountCode: "1010", debit: 100, credit: 0 }, { accountCode: "4100", debit: 0, credit: 90 }] }, ctx)).rejects.toThrow(/must be equal/);
    await expect(postManualJournal(bursar, { memo: "Unknown", lines: [{ accountCode: "1010", debit: 100, credit: 0 }, { accountCode: "9999", debit: 0, credit: 100 }] }, ctx)).rejects.toThrow(/does not exist/);
    await expect(postManualJournal(hr, { memo: "No rights", lines: [{ accountCode: "1010", debit: 100, credit: 0 }, { accountCode: "4100", debit: 0, credit: 100 }] }, ctx)).rejects.toThrow(/permission/);
    const j = await postManualJournal(bursar, { date: "2026-11-15", memo: "Sunday offering", lines: [{ accountCode: "1010", debit: 50_000_00, credit: 0 }, { accountCode: "4100", debit: 0, credit: 50_000_00 }] }, ctx);
    const rev = await reverseJournal(bursar, j.id, "Entered twice", ctx);
    expect(rev.memo).toContain(j.no);
    await expect(reverseJournal(bursar, j.id, "again", ctx)).rejects.toThrow(/already/);
    await expect(reverseJournal(bursar, rev.id, "undo", ctx)).rejects.toThrow(/cannot itself/);
    const st = await statements(bursar, "2026-01-01", "2026-12-31");
    expect(st.income.find((r) => r.code === "4100")?.amount ?? 0).toBe(0);
    expect(st.balanced).toBe(true);
  });
  it("confirmed fee receipts post to the ledger once", async () => {
    const db = getDb();
    const [inv] = await db.insert(s.invoices).values({ number: "INV-T-1", userId: stu.id, kind: "TUITION", description: "Tuition", amount: 25000, status: "PAID" }).returning();
    await db.insert(s.payments).values({ invoiceId: inv.id, receiptNo: "RCT-T-1", amount: 25000, method: "BANK_TRANSFER", paidAt: new Date("2026-11-20T10:00:00Z") });
    expect(await postFeePayments(bursar, ctx)).toBe(1);
    expect(await postFeePayments(bursar, ctx)).toBe(0);
    const st = await statements(bursar, "2026-01-01", "2026-12-31");
    expect(st.income.find((r) => r.code === "4000")!.amount).toBe(25_000_00);
    expect(st.balanced).toBe(true);
  });
});

describe("CRM and projects", () => {
  it("records get reference numbers, follow their workflow, and a lead converts without retyping", async () => {
    const lead = await createRecord(hr, "lead", { title: "Grace Chapel, Ibadan", amount: "500000", data: { kind: "Church / ministry", phone: "0803", source: "Church visit" } }, ctx);
    expect(lead.ref).toMatch(/^LD-\d{4}-\d{4}$/);
    await expect(moveRecord(hr, lead.id, "converted", "", ctx)).rejects.toThrow(/cannot move/);
    await moveRecord(hr, lead.id, "contacted", "Called", ctx);
    await moveRecord(hr, lead.id, "qualified", "", ctx);
    const opp = await convertLead(hr, lead.id, "opportunity", ctx);
    expect(opp.parentId).toBe(lead.id);
    expect(opp.amountMinor).toBe(500_000_00);
    expect((await getRecord(hr, lead.id))!.r.status).toBe("converted");
    await expect(createRecord(lec, "lead", { title: "x", data: { kind: "Partner" } }, ctx)).rejects.toThrow(/permission/);
    await expect(listRecords(stu, "lead")).rejects.toThrow();
  });
  it("project expenses: no self-approval; once approved they post to the ledger once", async () => {
    const p = await createRecord(hr, "project", { title: "Ogbomoso crusade", amount: "2000000", data: { category: "Missions & outreach" } }, ctx);
    const ex = await createRecord(hr, "project_expense", { title: "Sound hire", amount: "150000", data: { project: p.id, description: "PA system for 3 nights" } }, ctx);
    await expect(moveRecord(hr, ex.id, "approved", "", ctx)).rejects.toThrow(/submitted/);
    await moveRecord(bursar, ex.id, "approved", "OK", ctx);
    const j = await postProjectExpense(bursar, ex.id, "5600", "1010", ctx);
    expect(j.source).toBe("project_expense");
    await expect(postProjectExpense(bursar, ex.id, "5600", "1010", ctx)).rejects.toThrow();
    const children = (await getRecord(hr, p.id))!.children;
    expect(children.map((c) => c.id)).toContain(ex.id);
  });
  it("a switched-off module refuses everyone except the Developer, and keeps its data", async () => {
    await putSetting("worksuite", { hr: true, payroll: true, finance: true, crm: false, projects: true }, sa.id);
    await expect(listRecords(hr, "lead")).rejects.toThrow(/switched off/);
    expect((await listRecords(dev, "lead")).total).toBeGreaterThan(0);
    await putSetting("worksuite", { hr: true, payroll: true, finance: true, crm: true, projects: true }, sa.id);
    expect((await listRecords(hr, "lead")).total).toBeGreaterThan(0);
  });
});

describe("overview", () => {
  it("adds up the headline figures", async () => {
    const c = await overviewStats();
    expect(c.staff).toBeGreaterThanOrEqual(2);
    expect(c.projects).toBe(1);
    expect(c.leads).toBe(0); // the only lead was converted
    // Cash and bank must equal the asset balances of accounts 1000, 1010 and 1020 in the statements.
    const st = await statements(bursar, "2000-01-01", "2100-12-31");
    expect(c.cash).toBe(st.assets.filter((a) => ["1000", "1010", "1020"].includes(a.code)).reduce((t, a) => t + a.amount, 0));
    expect(c.cash).toBeLessThan(0); // salaries and the crusade expense exceed the one fee received
  });
});
