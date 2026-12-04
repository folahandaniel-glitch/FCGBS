import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@/core/permissions";
import type { PayrollRules } from "@/core/worksuite";
import { ActionForm, CheckboxField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { annualSummary, grades, ruleSets, runs } from "@/server/services/worksuite/payroll";
import { preparePayrollAction, publishRulesAction, saveGradeAction } from "../actions";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../ws";

export const metadata: Metadata = { title: "Payroll" };
export const dynamic = "force-dynamic";

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { a, sw, dev, on } = await wsPage("payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  if (!on) return <SwitchedOff label="Payroll" />;
  const year = Number((await searchParams).year) || new Date().getFullYear();
  const [rs, gs, rn, annual] = await Promise.all([ruleSets(a), grades(a), runs(a), annualSummary(a, year)]);
  const cur = rs[0], rules = cur?.rules as unknown as PayrollRules | undefined;
  const prep = can(a, "payroll.prepare");
  const thisMonth = new Date().toISOString().slice(0, 7);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Payroll" title="Payroll and payslips" description="Three different people prepare, approve and pay each payroll. Paying posts the salary journal to the ledger and releases the payslips to staff. Pay is set on each personnel file under HR." />
      <WsTabs a={a} sw={sw} dev={dev} active="payroll" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Payroll runs" />
          <Table>
            <thead><tr><Th>Period</Th><Th>Staff</Th><Th>Gross</Th><Th>Net</Th><Th>Prepared</Th><Th>Approved</Th><Th>Paid</Th><Th>Status</Th></tr></thead>
            <tbody>{rn.map(({ r, n, prep: p1, appr, paid }) => (
              <tr key={r.id}><Td><Link href={`/admin/worksuite/payroll/${r.id}`} className="font-bold text-royal-700 underline">{r.period}</Link></Td><Td>{n}</Td><Td className="text-sm">{money(r.totalGrossMinor)}</Td><Td className="text-sm">{money(r.totalNetMinor)}</Td>
                <Td className="text-xs">{p1}</Td><Td className="text-xs">{appr ?? ""}</Td><Td className="text-xs">{paid ?? ""}</Td><Td><Badge tone={r.status === "paid" ? "green" : r.status === "approved" ? "blue" : "amber"}>{label(r.status)}</Badge></Td></tr>
            ))}</tbody>
          </Table>
          {!rn.length && <p className="px-5 pb-5 text-sm text-muted">No payroll yet.</p>}
          {prep && (
            <ActionForm action={preparePayrollAction} className="flex flex-wrap items-end gap-3 border-t border-line p-5">
              <TextField label="Prepare payroll for (YYYY-MM)" name="period" defaultValue={thisMonth} pattern="\d{4}-\d{2}" required />
              <SubmitButton>Prepare</SubmitButton>
              <p className="w-full text-xs text-muted">Re-preparing a period that is not yet approved recomputes it from the files and the latest rules.</p>
            </ActionForm>
          )}
        </Card>
        <Card>
          <CardHeader title="Salary grades" description="A grade fills basic pay and allowances on a personnel file." />
          <Table><tbody>{gs.map((g) => <tr key={g.id}><Td className="font-bold">{g.code}</Td><Td>{g.name}</Td><Td className="text-sm">{money(g.basicMinor)}</Td></tr>)}</tbody></Table>
          {prep && (
            <ActionForm action={saveGradeAction} resetOnSuccess className="space-y-3 border-t border-line p-5">
              <div className="grid grid-cols-2 gap-3"><TextField label="Code" name="code" required /><TextField label="Name" name="name" required /></div>
              <TextField label="Monthly basic (₦)" name="basic" inputMode="decimal" required />
              <TextAreaField label="Allowances (“Housing: 50000”)" name="allowances" rows={3} />
              <SubmitButton size="sm">Save grade</SubmitButton>
            </ActionForm>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title={`Annual summary ${year}`} description="Totals per person from paid payrolls (for annual returns and P9-style certificates)." action={<span className="text-sm"><Link className="underline" href={`?year=${year - 1}`}>{year - 1}</Link> · <Link className="underline" href={`?year=${year + 1}`}>{year + 1}</Link></span>} />
          <Table><thead><tr><Th>Staff</Th><Th>Months</Th><Th>Gross</Th><Th>PAYE</Th><Th>Pension</Th><Th>Net</Th></tr></thead>
            <tbody>{annual.map((x) => <tr key={x.userId}><Td>{x.name}</Td><Td>{x.months}</Td><Td className="text-sm">{money(Number(x.gross))}</Td><Td className="text-sm">{money(Number(x.paye))}</Td><Td className="text-sm">{money(Number(x.pension))}</Td><Td className="text-sm">{money(Number(x.net))}</Td></tr>)}</tbody></Table>
        </Card>
        <Card>
          <CardHeader title={`Statutory rules (version ${cur?.version ?? 1})`} description={cur ? `${cur.name}, effective ${cur.effectiveFrom}. ${cur.notes}` : ""} />
          {rules && (
            <ActionForm action={publishRulesAction} className="space-y-3 p-5">
              <TextField label="Name of the new version" name="name" defaultValue={cur.name} required disabled={!prep} />
              <TextField label="Effective from" name="effectiveFrom" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required disabled={!prep} />
              <TextAreaField label="Annual tax bands (“upper limit: rate”, last “none: rate”)" name="bands" rows={6} defaultValue={rules.taxBands.map((b) => `${b.upTo === null ? "none" : b.upTo / 100}: ${b.rate}`).join("\n")} disabled={!prep} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Pension, employee %" name="pensionEmployeePct" defaultValue={String(rules.pensionEmployeePct)} disabled={!prep} />
                <TextField label="Pension, employer %" name="pensionEmployerPct" defaultValue={String(rules.pensionEmployerPct)} disabled={!prep} />
                <TextField label="Rent relief %" name="rentReliefPct" defaultValue={String(rules.rentReliefPct)} disabled={!prep} />
                <TextField label="Rent relief cap (₦)" name="rentReliefCap" defaultValue={String(rules.rentReliefCapMinor / 100)} disabled={!prep} />
                <TextField label="NHF %" name="nhfPct" defaultValue={String(rules.nhfPct)} disabled={!prep} />
              </div>
              <TextField label="Pension base (comma-separated)" name="pensionBase" defaultValue={rules.pensionBase.join(", ")} disabled={!prep} />
              <CheckboxField label="Deduct NHF" name="applyNhf" defaultChecked={rules.applyNhf} />
              <TextAreaField label="Notes" name="notes" rows={2} disabled={!prep} />
              {prep && <SubmitButton size="sm">Publish as a new version</SubmitButton>}
              <p className="text-xs text-muted">Old versions are never changed; each payroll keeps the version it used. Confirm figures with a tax adviser.</p>
            </ActionForm>
          )}
        </Card>
      </div>
    </>
  );
}
