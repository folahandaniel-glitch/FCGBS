import { describe, expect, it } from "vitest";
import {
  annualTax, buildStatements, canMove, checkJournal, cleanData, computePayslip, entityDef, ENTITIES, moduleOfPath, PAYROLL_RULES_V1, payrollStepAllowed, toMinor, workingDays, WORKSUITE_MODULES,
} from "@/core/worksuite";
import { PERMISSIONS } from "@/core/permissions";

describe("Worksuite modules and records", () => {
  it("covers HRMS, payroll, finance, CRM and projects, each with real permissions", () => {
    expect(WORKSUITE_MODULES.map((m) => m.key)).toEqual(["hr", "payroll", "finance", "crm", "projects"]);
    for (const m of WORKSUITE_MODULES) for (const p of m.perms) expect(PERMISSIONS, `${m.key}: ${p}`).toHaveProperty(p);
    for (const e of ENTITIES) { expect(PERMISSIONS).toHaveProperty(e.view); expect(PERMISSIONS).toHaveProperty(e.manage); }
  });
  it("every workflow only points at real statuses, and every parent field points at a real entity", () => {
    for (const e of ENTITIES) {
      for (const [from, tos] of Object.entries(e.flow)) { expect(e.statuses, `${e.key}.${from}`).toContain(from); for (const t of tos) expect(e.statuses, `${e.key}: ${from}→${t}`).toContain(t); }
      for (const f of e.fields.filter((x) => x.type === "parent")) expect(entityDef(f.parentEntity!), `${e.key}.${f.name}`).toBeTruthy();
    }
    expect(new Set(ENTITIES.map((e) => e.prefix)).size).toBe(ENTITIES.length);
  });
  it("enforces the workflow", () => {
    const lead = entityDef("lead")!;
    expect(canMove(lead, "new", "contacted")).toBe(true);
    expect(canMove(lead, "new", "converted")).toBe(false);
    expect(canMove(entityDef("disciplinary")!, "query_issued", "decided")).toBe(false); // a hearing comes first
  });
  it("validates fields", () => {
    const lead = entityDef("lead")!;
    expect(() => cleanData(lead, {})).toThrow(/Type is required/);
    expect(() => cleanData(lead, { kind: "Alien" })).toThrow(/choose one/);
    expect(() => cleanData(lead, { kind: "Partner", email: "not-an-email" })).toThrow(/e-mail/);
    expect(() => cleanData(lead, { kind: "Partner", owner: "x" })).toThrow(/choose from the list/);
    expect(cleanData(lead, { kind: "Partner", email: "A@B.org", junk: "dropped" })).toEqual({ kind: "Partner", email: "a@b.org" });
  });
  it("maps paths to modules for the switchboard", () => {
    expect(moduleOfPath("/admin/worksuite/payroll/abc")).toBe("payroll");
    expect(moduleOfPath("/admin/worksuite/r/task")).toBe("projects");
    expect(moduleOfPath("/admin/worksuite/r/appraisal")).toBe("hr");
    expect(moduleOfPath("/admin/worksuite/me")).toBeNull();
  });
  it("reads naira amounts as kobo", () => {
    expect(toMinor("₦12,500.50")).toBe(1_250_050);
    expect(toMinor("")).toBeNull();
    expect(toMinor("abc")).toBeNull();
  });
});

describe("double entry", () => {
  it("accepts a balanced journal and drops empty lines", () => {
    expect(checkJournal([{ accountCode: "1010", debit: 500, credit: 0 }, { accountCode: "4000", debit: 0, credit: 500 }, { accountCode: "5990", debit: 0, credit: 0 }])).toHaveLength(2);
  });
  it("refuses unbalanced, one-line, two-sided, negative and fractional journals", () => {
    expect(() => checkJournal([{ accountCode: "1010", debit: 500, credit: 0 }, { accountCode: "4000", debit: 0, credit: 400 }])).toThrow(/must be equal/);
    expect(() => checkJournal([{ accountCode: "1010", debit: 500, credit: 0 }])).toThrow(/two lines/);
    expect(() => checkJournal([{ accountCode: "1010", debit: 500, credit: 500 }, { accountCode: "4000", debit: 0, credit: 0 }])).toThrow();
    expect(() => checkJournal([{ accountCode: "1010", debit: -5, credit: 0 }, { accountCode: "4000", debit: 0, credit: -5 }])).toThrow();
    expect(() => checkJournal([{ accountCode: "1010", debit: 1.5, credit: 0 }, { accountCode: "4000", debit: 0, credit: 1.5 }])).toThrow();
  });
  it("builds statements that balance", () => {
    const b = (code: string, type: string, dr: number, cr: number) => ({ code, name: code, type, dr, cr });
    // Fees 100 received into bank; salaries 60 paid from bank; owner's fund 50 into cash.
    const rows = [b("1010", "asset", 100, 60), b("1000", "asset", 50, 0), b("3000", "equity", 0, 50), b("4000", "income", 0, 100), b("5100", "expense", 60, 0)];
    const st = buildStatements(rows, rows);
    expect(st.totalIncome).toBe(100);
    expect(st.totalExpenses).toBe(60);
    expect(st.surplus).toBe(40);
    expect(st.totalAssets).toBe(90);
    expect(st.totalEquity).toBe(90);
    expect(st.balanced).toBe(true);
    expect(st.cashIn - st.cashOut).toBe(90);
    expect(st.trialDr).toBe(st.trialCr);
  });
});

describe("payroll", () => {
  const R = PAYROLL_RULES_V1;
  it("applies the progressive bands", () => {
    expect(annualTax(800_000_00, R.taxBands)).toBe(0);
    expect(annualTax(3_000_000_00, R.taxBands)).toBe(330_000_00); // 2.2m at 15%
    expect(annualTax(12_000_000_00, R.taxBands)).toBe(330_000_00 + 1_620_000_00); // + 9m at 18%
  });
  it("computes a payslip whose figures add up", () => {
    const p = computePayslip(200_000_00, [{ name: "Housing", amountMinor: 80_000_00 }, { name: "Transport", amountMinor: 20_000_00 }], R);
    expect(p.gross).toBe(300_000_00);
    expect(p.pension).toBe(24_000_00); // 8% of basic + housing + transport
    expect(p.employerPension).toBe(30_000_00);
    expect(p.net).toBe(p.gross - p.totalDeductions);
    expect(p.paye).toBeGreaterThan(0);
  });
  it("pays nobody tax below the threshold", () => expect(computePayslip(60_000_00, [], R).paye).toBe(0));
  it("separates the duties of preparer, approver and payer", () => {
    const run = { preparedBy: "a", approvedBy: "b" };
    expect(payrollStepAllowed("approve", run, "a", false)).toBe(false);
    expect(payrollStepAllowed("approve", run, "b", false)).toBe(true);
    expect(payrollStepAllowed("pay", run, "a", false)).toBe(false);
    expect(payrollStepAllowed("pay", run, "b", false)).toBe(false);
    expect(payrollStepAllowed("pay", run, "c", false)).toBe(true);
    expect(payrollStepAllowed("pay", run, "a", true)).toBe(true);
  });
});

describe("leave", () => {
  it("counts working days only", () => {
    expect(workingDays("2026-12-07", "2026-12-11")).toBe(5); // Monday to Friday
    expect(workingDays("2026-12-05", "2026-12-06")).toBe(0); // weekend
    expect(workingDays("2026-12-11", "2026-12-07")).toBe(0);
  });
});
