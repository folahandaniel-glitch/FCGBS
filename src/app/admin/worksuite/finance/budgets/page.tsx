import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@/core/permissions";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/ui/form";
import { Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { budgetReport, chart } from "@/server/services/worksuite/finance";
import { pickLists } from "@/server/services/worksuite/records";
import { saveBudgetAction } from "../../actions";
import { money, SwitchedOff, wsPage, WsTabs } from "../../ws";
import { FinanceTabs } from "../tabs";

export const metadata: Metadata = { title: "Budgets" };
export const dynamic = "force-dynamic";

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { a, sw, dev, on } = await wsPage("finance", ["accounts.view", "accounts.post"]);
  if (!on) return <SwitchedOff label="Finance & accounting" />;
  const year = Number((await searchParams).year) || new Date().getFullYear();
  const [rows, accts, picks] = await Promise.all([budgetReport(a, year), chart(a), pickLists([])]);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Finance & accounting" title={`Budget ${year}`} description="Budget against actual for income and expenditure accounts, for the college or for a department." actions={<span className="text-sm"><Link className="underline" href={`?year=${year - 1}`}>{year - 1}</Link> · <Link className="underline" href={`?year=${year + 1}`}>{year + 1}</Link></span>} />
      <WsTabs a={a} sw={sw} dev={dev} active="finance" />
      <FinanceTabs active="budgets" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Table>
            <thead><tr><Th>Account</Th><Th>Department</Th><Th className="text-right">Budget</Th><Th className="text-right">Actual</Th><Th className="text-right">Used</Th></tr></thead>
            <tbody>{rows.map((r) => {
              const pct = r.b.amountMinor ? Math.round((r.actual / r.b.amountMinor) * 100) : 0;
              return <tr key={r.b.id}><Td className="text-sm">{r.code} · {r.name}</Td><Td className="text-sm">{r.dept ?? "Whole college"}</Td><Td className="text-right text-sm">{money(r.b.amountMinor)}</Td><Td className="text-right text-sm">{money(r.actual)}</Td><Td className={`text-right text-sm font-bold ${r.type === "expense" && pct > 100 ? "text-danger-600" : ""}`}>{pct}%</Td></tr>;
            })}</tbody>
          </Table>
          {!rows.length && <p className="p-5 text-sm text-muted">No budget lines for {year} yet.</p>}
        </Card>
        {can(a, "accounts.post") && (
          <Card>
            <CardHeader title="Set a budget line" description="Saving the same account and department again changes the amount." />
            <ActionForm action={saveBudgetAction} className="space-y-3 p-5">
              <input type="hidden" name="year" value={year} />
              <SelectField label="Account" name="accountId" options={accts.filter((x) => x.type === "income" || x.type === "expense").map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }))} />
              <SelectField label="Department (optional)" name="departmentId" placeholder="Whole college" options={picks.deps.map((d) => ({ value: d.id, label: d.name }))} />
              <TextField label={`Amount for ${year} (₦)`} name="amount" inputMode="decimal" required />
              <TextField label="Note" name="note" />
              <SubmitButton>Save</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
