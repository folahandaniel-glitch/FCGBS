/**
 * WORKSUITE: the college's enterprise modules (HRMS, Payroll, Finance & Accounting, CRM, Projects), ported from the
 * Fodan Softnet Worksuite and fitted to FODAN Christian Global Bible School. Pure definitions and maths only (no
 * database), so every rule here is unit-tested. The Learning Management System is the college's existing academic
 * area (programmes, courses, offerings, results, certificates) and is listed here so it appears on the switchboard map.
 *
 * Rule: every new Worksuite area gets an entry in WORKSUITE_MODULES and a switch on the Developer switchboard.
 */
import type { Permission } from "./permissions";

/* ------------------------------------------------------------------ modules */

export type WorksuiteModuleKey = "hr" | "payroll" | "finance" | "crm" | "projects";
export interface WorksuiteModule { key: WorksuiteModuleKey; label: string; description: string; home: string; perms: Permission[] }

export const WORKSUITE_MODULES: WorksuiteModule[] = [
  { key: "hr", label: "Human Resources (HRMS)", description: "Personnel files, departments and reporting lines, contracts, onboarding, leave, appraisals, training, discipline and exits.", home: "/admin/worksuite/hr", perms: ["hr.view", "hr.manage", "leave.approve"] },
  { key: "payroll", label: "Payroll & payslips", description: "Salary grades, allowances and deductions, versioned statutory rules, preparation, approval and payment by three different people, payslips.", home: "/admin/worksuite/payroll", perms: ["payroll.prepare", "payroll.approve", "payroll.pay"] },
  { key: "finance", label: "Finance & accounting", description: "Chart of accounts, double-entry journals with reversal only, general ledger, budgets, trial balance, income and expenditure, balance sheet and cash flow.", home: "/admin/worksuite/finance", perms: ["accounts.view", "accounts.post"] },
  { key: "crm", label: "CRM", description: "Prospective students, partners, sponsors and churches: enquiries, follow-ups, pipeline, agreements, complaints and feedback.", home: "/admin/worksuite/r/lead", perms: ["crm.view", "crm.manage"] },
  { key: "projects", label: "Projects", description: "Missions, outreach, building and ministry projects: tasks, milestones, risks, budgets and expenses, completion reports.", home: "/admin/worksuite/r/project", perms: ["projects.view", "projects.manage"] },
];
export const DEFAULT_WORKSUITE_SWITCHES: Record<WorksuiteModuleKey, boolean> = { hr: true, payroll: true, finance: true, crm: true, projects: true };

/** Which module a Worksuite path belongs to (for the switchboard). */
export function moduleOfPath(path: string): WorksuiteModuleKey | null {
  const m = /^\/admin\/worksuite\/(hr|payroll|finance|r)(?:\/([a-z_]+))?/.exec(path);
  if (!m) return null;
  if (m[1] !== "r") return m[1] as WorksuiteModuleKey;
  return (m[2] && entityDef(m[2])?.module) || null;
}

/* ------------------------------------------------------------------ business records */

export type FieldType = "text" | "textarea" | "number" | "money" | "date" | "select" | "email" | "phone" | "user" | "department" | "parent";
export interface Field { name: string; label: string; type: FieldType; options?: string[]; required?: boolean; list?: boolean; hint?: string; parentEntity?: string }
export interface EntityDef {
  key: string; module: WorksuiteModuleKey; label: string; plural: string; prefix: string; view: Permission; manage: Permission;
  statuses: string[]; flow: Record<string, string[]>; fields: Field[];
  titleLabel?: string; board?: boolean; amountLabel?: string; dueLabel?: string; help?: string;
}

/** A straight workflow: each status may move to the next one (plus any listed extras). */
export const linear = (s: string[], extra: Record<string, string[]> = {}) =>
  Object.fromEntries(s.map((x, i) => [x, [...(s[i + 1] ? [s[i + 1]] : []), ...(extra[x] ?? [])]])) as Record<string, string[]>;

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export const ENTITIES: EntityDef[] = [
  /* CRM: the college's relationships */
  { key: "lead", module: "crm", label: "Enquiry / lead", plural: "Enquiries & leads", prefix: "LD", view: "crm.view", manage: "crm.manage", titleLabel: "Name (person, church or organisation)",
    help: "A prospective student, church, partner or sponsor. When a lead is won, convert it into a partner or an applicant without typing again.",
    statuses: ["new", "contacted", "qualified", "converted", "lost"], flow: { new: ["contacted", "lost"], contacted: ["qualified", "lost"], qualified: ["converted", "lost"], converted: [], lost: ["new"] },
    fields: [
      { name: "kind", label: "Type", type: "select", options: ["Prospective student", "Church / ministry", "Partner", "Sponsor", "Government / institution", "Other"], list: true, required: true },
      { name: "contactName", label: "Contact person", type: "text", list: true }, { name: "email", label: "E-mail", type: "email" }, { name: "phone", label: "Phone", type: "phone", list: true },
      { name: "source", label: "Source", type: "select", options: ["Website", "Referral", "Church visit", "Event", "Social media", "Phone", "Walk-in", "Other"], list: true },
      { name: "interest", label: "Programme or interest", type: "text" }, { name: "owner", label: "Handled by", type: "user", list: true }, { name: "notes", label: "Notes", type: "textarea" }],
    amountLabel: "Estimated value (₦)" },
  { key: "opportunity", module: "crm", label: "Opportunity", plural: "Pipeline (opportunities)", prefix: "OP", view: "crm.view", manage: "crm.manage", board: true,
    help: "Sponsorships, partnerships and group enrolments being negotiated.",
    statuses: ["prospecting", "discussion", "proposal", "negotiation", "won", "lost"], flow: linear(["prospecting", "discussion", "proposal", "negotiation", "won"], { prospecting: ["lost"], discussion: ["lost"], proposal: ["lost"], negotiation: ["lost"], lost: ["prospecting"] }),
    fields: [{ name: "lead", label: "From lead", type: "parent", parentEntity: "lead", list: true }, { name: "probability", label: "Probability %", type: "number" }, { name: "nextStep", label: "Next step", type: "text", list: true }, { name: "owner", label: "Handled by", type: "user", list: true }, { name: "notes", label: "Notes", type: "textarea" }],
    amountLabel: "Value (₦)", dueLabel: "Expected close" },
  { key: "activity", module: "crm", label: "Follow-up", plural: "Follow-ups, calls & meetings", prefix: "FU", view: "crm.view", manage: "crm.manage",
    statuses: ["planned", "done", "cancelled"], flow: { planned: ["done", "cancelled"], done: [], cancelled: ["planned"] },
    fields: [{ name: "type", label: "Type", type: "select", options: ["Call", "Meeting", "Visit", "E-mail", "Follow-up"], list: true, required: true }, { name: "lead", label: "Lead", type: "parent", parentEntity: "lead", list: true }, { name: "owner", label: "By", type: "user", list: true }, { name: "outcome", label: "Outcome", type: "textarea" }],
    dueLabel: "Date" },
  { key: "agreement", module: "crm", label: "Agreement", plural: "Agreements & MoUs", prefix: "AG", view: "crm.view", manage: "crm.manage",
    statuses: ["draft", "sent", "active", "completed", "ended"], flow: { draft: ["sent"], sent: ["active", "draft"], active: ["completed", "ended"], completed: [], ended: [] },
    fields: [{ name: "lead", label: "Partner / lead", type: "parent", parentEntity: "lead", list: true }, { name: "startDate", label: "Start date", type: "date", list: true }, { name: "terms", label: "Key terms", type: "textarea", required: true }],
    amountLabel: "Value (₦)", dueLabel: "End date" },
  { key: "complaint", module: "crm", label: "Complaint or feedback", plural: "Complaints & feedback", prefix: "CM", view: "crm.view", manage: "crm.manage",
    statuses: ["received", "investigating", "resolved", "closed"], flow: linear(["received", "investigating", "resolved", "closed"]),
    fields: [{ name: "kind", label: "Kind", type: "select", options: ["Complaint", "Feedback", "Suggestion", "Commendation"], list: true, required: true }, { name: "from", label: "From (name)", type: "text", list: true }, { name: "details", label: "Details", type: "textarea", required: true }, { name: "satisfaction", label: "Satisfaction (1-5)", type: "number", list: true }, { name: "resolution", label: "Resolution", type: "textarea" }] },

  /* Projects: missions, outreach, building, ministry */
  { key: "project", module: "projects", label: "Project", plural: "Projects", prefix: "PJ", view: "projects.view", manage: "projects.manage",
    statuses: ["planning", "active", "on_hold", "closing", "completed", "cancelled"], flow: { planning: ["active", "cancelled"], active: ["on_hold", "closing"], on_hold: ["active", "cancelled"], closing: ["completed", "active"], completed: [], cancelled: [] },
    fields: [
      { name: "category", label: "Category", type: "select", options: ["Missions & outreach", "Crusade / conference", "Building & facilities", "Academic", "Media & publishing", "Technology", "Welfare", "Other"], list: true, required: true },
      { name: "manager", label: "Project manager", type: "user", list: true }, { name: "department", label: "Department", type: "department" }, { name: "location", label: "Location", type: "text" },
      { name: "startDate", label: "Start date", type: "date" }, { name: "progress", label: "Progress %", type: "number", list: true }, { name: "description", label: "Description and objectives", type: "textarea" }, { name: "completionReport", label: "Completion report", type: "textarea" }],
    amountLabel: "Budget (₦)", dueLabel: "Deadline" },
  { key: "task", module: "projects", label: "Task", plural: "Tasks", prefix: "TK", view: "projects.view", manage: "projects.manage", board: true,
    statuses: ["todo", "in_progress", "review", "done"], flow: { todo: ["in_progress"], in_progress: ["review", "todo"], review: ["done", "in_progress"], done: ["in_progress"] },
    fields: [{ name: "project", label: "Project", type: "parent", parentEntity: "project", list: true }, { name: "owner", label: "Assigned to", type: "user", list: true }, { name: "startDate", label: "Start", type: "date" }, { name: "details", label: "Details", type: "textarea" }], dueLabel: "Due" },
  { key: "milestone", module: "projects", label: "Milestone", plural: "Milestones & deliverables", prefix: "MS", view: "projects.view", manage: "projects.manage",
    statuses: ["pending", "achieved", "missed"], flow: { pending: ["achieved", "missed"], achieved: [], missed: ["pending"] },
    fields: [{ name: "project", label: "Project", type: "parent", parentEntity: "project", list: true, required: true }, { name: "deliverable", label: "Deliverable", type: "textarea" }, { name: "approvedBy", label: "Approved by (name)", type: "text" }], dueLabel: "Target date" },
  { key: "project_risk", module: "projects", label: "Risk or issue", plural: "Risks & issues", prefix: "RK", view: "projects.view", manage: "projects.manage",
    statuses: ["open", "mitigated", "closed"], flow: { open: ["mitigated", "closed"], mitigated: ["closed", "open"], closed: [] },
    fields: [{ name: "project", label: "Project", type: "parent", parentEntity: "project", list: true }, { name: "type", label: "Type", type: "select", options: ["Risk", "Issue"], list: true }, { name: "impact", label: "Impact", type: "select", options: ["Low", "Medium", "High"], list: true }, { name: "mitigation", label: "Mitigation / action", type: "textarea" }] },
  { key: "project_expense", module: "projects", label: "Project expense", plural: "Project expenses", prefix: "PX", view: "projects.view", manage: "projects.manage",
    help: "Approved expenses can be posted to the general ledger from Finance.",
    statuses: ["submitted", "approved", "rejected"], flow: { submitted: ["approved", "rejected"], approved: [], rejected: ["submitted"] },
    fields: [{ name: "project", label: "Project", type: "parent", parentEntity: "project", list: true, required: true }, { name: "description", label: "Description", type: "textarea", required: true }], amountLabel: "Amount (₦)" },

  /* HR records beyond the personnel file */
  { key: "onboarding", module: "hr", label: "Onboarding", plural: "Onboarding", prefix: "ONB", view: "hr.view", manage: "hr.manage",
    statuses: ["started", "documents", "orientation", "complete"], flow: linear(["started", "documents", "orientation", "complete"]),
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "checklist", label: "Checklist (letter, ID, documents, orientation, IT account)", type: "textarea" }] },
  { key: "contract", module: "hr", label: "Contract or letter", plural: "Contracts & appointment letters", prefix: "CTR", view: "hr.view", manage: "hr.manage",
    statuses: ["draft", "issued", "accepted", "ended"], flow: { draft: ["issued"], issued: ["accepted", "draft"], accepted: ["ended"], ended: [] },
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "type", label: "Type", type: "select", options: ["Appointment letter", "Employment contract", "Visiting lecturer agreement", "Volunteer agreement", "Promotion letter", "Transfer letter"], list: true, required: true }, { name: "startDate", label: "Start date", type: "date", list: true }, { name: "text", label: "Letter or contract text", type: "textarea" }], dueLabel: "End date" },
  { key: "movement", module: "hr", label: "Promotion or transfer", plural: "Promotions, transfers & suspensions", prefix: "MOV", view: "hr.view", manage: "hr.manage",
    statuses: ["proposed", "approved", "effective", "declined"], flow: { proposed: ["approved", "declined"], approved: ["effective"], effective: [], declined: [] },
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "kind", label: "Kind", type: "select", options: ["Promotion", "Transfer", "Suspension", "Re-designation"], list: true, required: true }, { name: "from", label: "From (position / department)", type: "text" }, { name: "to", label: "To (position / department)", type: "text", list: true }, { name: "reason", label: "Reason", type: "textarea" }], dueLabel: "Effective date" },
  { key: "appraisal", module: "hr", label: "Appraisal", plural: "Performance appraisals", prefix: "APR", view: "hr.view", manage: "hr.manage",
    statuses: ["draft", "self_review", "manager_review", "completed"], flow: linear(["draft", "self_review", "manager_review", "completed"]),
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "period", label: "Period", type: "text", list: true }, { name: "score", label: "Score (1-5)", type: "number", list: true }, { name: "strengths", label: "Strengths", type: "textarea" }, { name: "improvements", label: "Areas to improve", type: "textarea" }] },
  { key: "staff_training", module: "hr", label: "Training", plural: "Training & development", prefix: "TRN", view: "hr.view", manage: "hr.manage",
    statuses: ["planned", "in_progress", "completed"], flow: linear(["planned", "in_progress", "completed"]),
    fields: [{ name: "employee", label: "Employee", type: "user", list: true }, { name: "programme", label: "Programme", type: "text", list: true }, { name: "provider", label: "Provider", type: "text" }], amountLabel: "Cost (₦)", dueLabel: "Date" },
  { key: "disciplinary", module: "hr", label: "Disciplinary case", plural: "Disciplinary records", prefix: "DSC", view: "hr.disciplinary", manage: "hr.disciplinary",
    help: "Restricted. A query and a fair hearing come before any sanction.",
    statuses: ["query_issued", "hearing", "decided", "closed"], flow: linear(["query_issued", "hearing", "decided", "closed"]),
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "allegation", label: "Allegation", type: "textarea", required: true }, { name: "response", label: "Employee's response", type: "textarea" }, { name: "outcome", label: "Outcome", type: "textarea" }] },
  { key: "staff_document", module: "hr", label: "Staff document", plural: "Staff documents register", prefix: "DOC", view: "hr.view", manage: "hr.manage",
    help: "Register of certificates, IDs and other documents seen. Store the scan under Files & links and paste its link here.",
    statuses: ["received", "verified", "expired"], flow: { received: ["verified"], verified: ["expired"], expired: ["received"] },
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "kind", label: "Document", type: "select", options: ["Certificate", "Ordination / licence", "ID card", "CV", "Reference letter", "Medical", "Other"], list: true, required: true }, { name: "link", label: "Link to the file", type: "text" }], dueLabel: "Expires" },
  { key: "exit", module: "hr", label: "Exit", plural: "Exit management", prefix: "EX", view: "hr.view", manage: "hr.manage",
    statuses: ["notice", "clearance", "settled"], flow: linear(["notice", "clearance", "settled"]),
    fields: [{ name: "employee", label: "Employee", type: "user", list: true, required: true }, { name: "reason", label: "Reason", type: "select", options: ["Resignation", "End of contract", "Termination", "Retirement", "Other"], list: true }, { name: "clearance", label: "Clearance checklist", type: "textarea" }], dueLabel: "Last working day" },
];

export const entityDef = (key: string) => ENTITIES.find((e) => e.key === key);
export const entitiesOf = (module: WorksuiteModuleKey) => ENTITIES.filter((e) => e.module === module);

/** May a record move from one status to another under its entity's workflow? */
export function canMove(def: EntityDef, from: string, to: string) {
  return (def.flow[from] ?? []).includes(to);
}

/** Naira text ("12,500.50", "₦12500") to kobo; null when empty or not a number. */
export function toMinor(v: unknown): number | null {
  const s = String(v ?? "").replace(/[,₦\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
export const naira = (minor: number | null | undefined) => (minor == null ? "" : `₦${(minor / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/** Validates submitted values against an entity's fields; unknown keys are dropped and required fields enforced. */
export function cleanData(def: EntityDef, input: Record<string, string>) {
  const data: Record<string, unknown> = {};
  for (const f of def.fields) {
    const raw = String(input[f.name] ?? "").trim();
    if (f.required && !raw) throw new Error(`${f.label} is required.`);
    if (!raw) continue;
    if (f.type === "number") { const n = Number(raw); if (!Number.isFinite(n)) throw new Error(`${f.label} must be a number.`); data[f.name] = n; }
    else if (f.type === "money") data[f.name] = toMinor(raw);
    else if (f.type === "email") { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) throw new Error(`${f.label} is not a valid e-mail.`); data[f.name] = raw.toLowerCase(); }
    else if (f.type === "date") { if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${f.label} must be a date.`); data[f.name] = raw; }
    else if (f.type === "select") { if (f.options && !f.options.includes(raw)) throw new Error(`${f.label}: choose one of the options.`); data[f.name] = raw; }
    else if (f.type === "user" || f.type === "department" || f.type === "parent") { if (!/^[0-9a-f-]{36}$/i.test(raw)) throw new Error(`${f.label}: choose from the list.`); data[f.name] = raw; }
    else data[f.name] = raw.slice(0, f.type === "textarea" ? 20_000 : 500);
  }
  return data;
}

/* ------------------------------------------------------------------ finance: double entry */

export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
export const ACCOUNT_TYPES: AccountType[] = ["asset", "liability", "equity", "income", "expense"];

/** The college's standard chart of accounts. System accounts are used by automatic postings and cannot be removed. */
export const CHART: [string, string, AccountType][] = [
  ["1000", "Cash on hand", "asset"], ["1010", "Bank: main account", "asset"], ["1020", "Online payments clearing", "asset"], ["1100", "Fees receivable", "asset"], ["1200", "Bookstore stock", "asset"],
  ["1300", "Prepayments", "asset"], ["1400", "Staff advances", "asset"], ["1500", "Buildings", "asset"], ["1510", "Furniture and fittings", "asset"], ["1520", "Computers and media equipment", "asset"], ["1530", "Motor vehicles", "asset"], ["1590", "Accumulated depreciation", "asset"],
  ["2000", "Accounts payable", "liability"], ["2100", "PAYE payable", "liability"], ["2110", "Pension payable", "liability"], ["2120", "NHF payable", "liability"], ["2130", "Salary deductions payable", "liability"],
  ["2200", "Fees received in advance", "liability"], ["2300", "Restricted funds (designated gifts)", "liability"], ["2400", "Loans", "liability"],
  ["3000", "General fund", "equity"], ["3100", "Accumulated surplus", "equity"],
  ["4000", "Tuition fees", "income"], ["4010", "Application and registration fees", "income"], ["4020", "Examination and graduation fees", "income"], ["4100", "Offerings and donations", "income"],
  ["4110", "Partnership and sponsorship income", "income"], ["4200", "Bookstore and publications sales", "income"], ["4300", "Grants", "income"], ["4900", "Other income", "income"],
  ["5000", "Cost of books sold", "expense"], ["5100", "Salaries and wages", "expense"], ["5110", "Employer pension contribution", "expense"], ["5120", "Honoraria to visiting lecturers", "expense"],
  ["5200", "Rent", "expense"], ["5300", "Electricity and fuel", "expense"], ["5400", "Internet and communication", "expense"], ["5500", "Transport", "expense"], ["5600", "Missions and outreach", "expense"],
  ["5650", "Scholarships and bursaries", "expense"], ["5700", "Printing and teaching materials", "expense"], ["5750", "Repairs and maintenance", "expense"], ["5800", "Depreciation", "expense"], ["5900", "Bank charges", "expense"], ["5990", "Miscellaneous expenses", "expense"],
];
export const CASH_ACCOUNTS = ["1000", "1010", "1020"];

export interface JournalLine { accountCode: string; debit: number; credit: number; description?: string }

/** Checks a journal before posting: at least two lines, whole kobo, one side per line, debits equal credits. Returns the cleaned lines. */
export function checkJournal(lines: JournalLine[]) {
  const ls = lines.filter((l) => l.debit > 0 || l.credit > 0);
  if (ls.length < 2) throw new Error("A journal needs at least two lines.");
  for (const l of ls) {
    if (!Number.isInteger(l.debit) || !Number.isInteger(l.credit) || l.debit < 0 || l.credit < 0 || (l.debit > 0 && l.credit > 0)) throw new Error("Each line must be a positive debit or a positive credit, not both.");
    if (!/^\d{3,6}$/.test(l.accountCode)) throw new Error(`“${l.accountCode}” is not an account code.`);
  }
  const dr = ls.reduce((s, l) => s + l.debit, 0), cr = ls.reduce((s, l) => s + l.credit, 0);
  if (dr !== cr) throw new Error(`Debits (${naira(dr)}) and credits (${naira(cr)}) must be equal.`);
  return ls;
}

export interface Balance { code: string; name: string; type: string; dr: number; cr: number }

/** Income and expenditure, balance sheet, cash flow and trial balance from account balances (pure). */
export function buildStatements(period: Balance[], cumulative: Balance[]) {
  const net = (r: Balance) => r.dr - r.cr;
  const credit = (r: Balance) => r.cr - r.dr;
  const income = period.filter((r) => r.type === "income").map((r) => ({ ...r, amount: credit(r) }));
  const expenses = period.filter((r) => r.type === "expense").map((r) => ({ ...r, amount: net(r) }));
  const totalIncome = income.reduce((s, r) => s + r.amount, 0), totalExpenses = expenses.reduce((s, r) => s + r.amount, 0);
  const surplusToDate = cumulative.filter((r) => r.type === "income").reduce((s, r) => s + credit(r), 0) - cumulative.filter((r) => r.type === "expense").reduce((s, r) => s + net(r), 0);
  const assets = cumulative.filter((r) => r.type === "asset").map((r) => ({ ...r, amount: net(r) }));
  const liabilities = cumulative.filter((r) => r.type === "liability").map((r) => ({ ...r, amount: credit(r) }));
  const equity = cumulative.filter((r) => r.type === "equity").map((r) => ({ ...r, amount: credit(r) }));
  const totalAssets = assets.reduce((s, r) => s + r.amount, 0), totalLiabilities = liabilities.reduce((s, r) => s + r.amount, 0), totalEquity = equity.reduce((s, r) => s + r.amount, 0) + surplusToDate;
  const cash = period.filter((r) => CASH_ACCOUNTS.includes(r.code));
  const cashIn = cash.reduce((s, r) => s + r.dr, 0), cashOut = cash.reduce((s, r) => s + r.cr, 0);
  const trial = cumulative.filter((r) => r.dr || r.cr);
  const trialDr = trial.reduce((s, r) => s + r.dr, 0), trialCr = trial.reduce((s, r) => s + r.cr, 0);
  return { income, expenses, totalIncome, totalExpenses, surplus: totalIncome - totalExpenses, assets, liabilities, equity, totalAssets, totalLiabilities, totalEquity, surplusToDate,
    cashIn, cashOut, trial, trialDr, trialCr, balanced: totalAssets === totalLiabilities + totalEquity && trialDr === trialCr };
}

/* ------------------------------------------------------------------ payroll */

export interface Allowance { name: string; amountMinor: number }
export interface PayrollRules { taxBands: { upTo: number | null; rate: number }[]; pensionEmployeePct: number; pensionEmployerPct: number; pensionBase: string[]; nhfPct: number; nhfBase: string[]; applyNhf: boolean; rentReliefPct: number; rentReliefCapMinor: number }

/**
 * Nigerian payroll rule set version 1, as data. Personal income tax bands of the Nigeria Tax Act 2025 (effective 1 January 2026),
 * Pension Reform Act 2014 contributions and NHF (off by default). The bursar must confirm the figures with a tax adviser before the
 * first live run and can publish a new version at any time; old runs keep the version they used.
 */
export const PAYROLL_RULES_V1: PayrollRules & { currency: string } = {
  currency: "NGN",
  taxBands: [{ upTo: 800_000_00, rate: 0 }, { upTo: 3_000_000_00, rate: 15 }, { upTo: 12_000_000_00, rate: 18 }, { upTo: 25_000_000_00, rate: 21 }, { upTo: 50_000_000_00, rate: 23 }, { upTo: null, rate: 25 }],
  pensionEmployeePct: 8, pensionEmployerPct: 10, pensionBase: ["basic", "housing", "transport"], nhfPct: 2.5, nhfBase: ["basic"], applyNhf: false,
  rentReliefPct: 20, rentReliefCapMinor: 500_000_00,
};

/** Progressive annual tax on taxable income (kobo) using the configured bands. */
export function annualTax(taxable: number, bands: PayrollRules["taxBands"]) {
  let tax = 0, floor = 0;
  for (const b of bands) {
    const top = b.upTo ?? Infinity;
    if (taxable > floor) tax += ((Math.min(taxable, top) - floor) * b.rate) / 100;
    floor = top;
    if (taxable <= top) break;
  }
  return Math.round(tax);
}

/** A monthly payslip for one employee. The rule set is data, never hard-coded rates. */
export function computePayslip(basicMinor: number, allowances: Allowance[], rules: PayrollRules, extras: { bonusMinor?: number; arrearsMinor?: number; otherDeductionsMinor?: number; annualRentMinor?: number } = {}) {
  const earnings = [{ name: "Basic salary", amountMinor: basicMinor }, ...allowances.filter((a) => a.amountMinor > 0),
    ...(extras.bonusMinor ? [{ name: "Bonus", amountMinor: extras.bonusMinor }] : []), ...(extras.arrearsMinor ? [{ name: "Arrears", amountMinor: extras.arrearsMinor }] : [])];
  const gross = earnings.reduce((s, e) => s + e.amountMinor, 0);
  const baseOf = (names: string[]) => names.reduce((s, n) => s + (n === "basic" ? basicMinor : allowances.filter((a) => a.name.toLowerCase().includes(n)).reduce((x, a) => x + a.amountMinor, 0)), 0);
  const pension = Math.round((baseOf(rules.pensionBase) * rules.pensionEmployeePct) / 100);
  const employerPension = Math.round((baseOf(rules.pensionBase) * rules.pensionEmployerPct) / 100);
  const nhf = rules.applyNhf ? Math.round((baseOf(rules.nhfBase) * rules.nhfPct) / 100) : 0;
  const rentRelief = Math.min(Math.round(((extras.annualRentMinor ?? 0) * rules.rentReliefPct) / 100), rules.rentReliefCapMinor);
  const taxableAnnual = Math.max(0, gross * 12 - (pension + nhf) * 12 - rentRelief);
  const paye = Math.round(annualTax(taxableAnnual, rules.taxBands) / 12);
  const deductions = [{ name: "PAYE", amountMinor: paye }, { name: "Pension (employee)", amountMinor: pension }, ...(nhf ? [{ name: "NHF", amountMinor: nhf }] : []),
    ...(extras.otherDeductionsMinor ? [{ name: "Other deductions", amountMinor: extras.otherDeductionsMinor }] : [])];
  const totalDeductions = deductions.reduce((s, d) => s + d.amountMinor, 0);
  return { earnings, deductions, gross, totalDeductions, net: gross - totalDeductions, paye, pension, employerPension, nhf };
}

/** Separation of duties: the preparer cannot approve, and the payer must be neither preparer nor approver (the Developer may override). */
export function payrollStepAllowed(step: "approve" | "pay", run: { preparedBy: string | null; approvedBy: string | null }, userId: string, isDeveloper: boolean) {
  if (isDeveloper) return true;
  if (step === "approve") return run.preparedBy !== userId;
  return run.preparedBy !== userId && run.approvedBy !== userId;
}

/* ------------------------------------------------------------------ leave */

export const LEAVE_TYPES = ["Annual", "Sick", "Maternity", "Paternity", "Compassionate", "Study", "Unpaid"] as const;
export const DEFAULT_LEAVE_ENTITLEMENT: Record<string, number> = { Annual: 21, Sick: 12, Maternity: 84, Paternity: 14, Compassionate: 5, Study: 10, Unpaid: 0 };

/** Working days (Monday to Friday) between two ISO dates, inclusive. */
export function workingDays(start: string, end: string) {
  const a = new Date(`${start}T00:00:00Z`), b = new Date(`${end}T00:00:00Z`);
  if (!(a <= b)) return 0;
  let n = 0;
  for (const d = new Date(a); d <= b; d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}
