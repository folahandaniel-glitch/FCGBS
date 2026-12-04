import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@/core/permissions";
import { ACCOUNT_TYPES } from "@/core/worksuite";
import { ActionForm, CheckboxField, SelectField, SubmitButton, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { chart } from "@/server/services/worksuite/finance";
import { saveAccountAction } from "../../actions";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../../ws";
import { FinanceTabs } from "../tabs";

export const metadata: Metadata = { title: "Chart of accounts" };
export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const { a, sw, dev, on } = await wsPage("finance", ["accounts.view", "accounts.post"]);
  if (!on) return <SwitchedOff label="Finance & accounting" />;
  const rows = await chart(a);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Finance & accounting" title="Chart of accounts" description="Assets, liabilities, the general fund, income and expenditure. System accounts are used by automatic postings; they can be renamed but not removed. Open an account for its general ledger." />
      <WsTabs a={a} sw={sw} dev={dev} active="finance" />
      <FinanceTabs active="accounts" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <Table>
            <thead><tr><Th>Code</Th><Th>Account</Th><Th>Type</Th><Th>Debits</Th><Th>Credits</Th><Th>Balance</Th></tr></thead>
            <tbody>{rows.map((r) => {
              const bal = ["asset", "expense"].includes(r.type) ? r.dr - r.cr : r.cr - r.dr;
              return <tr key={r.id} className={r.active ? "" : "opacity-50"}><Td className="font-bold">{r.code}</Td><Td><Link className="text-royal-700 underline" href={`/admin/worksuite/finance/ledger/${r.id}`}>{r.name}</Link>{r.system && <Badge className="ml-2">system</Badge>}</Td><Td>{label(r.type)}</Td><Td className="text-sm">{money(r.dr)}</Td><Td className="text-sm">{money(r.cr)}</Td><Td className="text-sm font-bold">{money(bal)}</Td></tr>;
            })}</tbody>
          </Table>
        </Card>
        {can(a, "accounts.post") && (
          <Card>
            <CardHeader title="Add or edit an account" description="Use an existing code to rename or deactivate it." />
            <ActionForm action={saveAccountAction} className="space-y-3 p-5">
              <TextField label="Code (4 to 6 digits)" name="code" required inputMode="numeric" />
              <TextField label="Name" name="name" required />
              <SelectField label="Type" name="type" options={ACCOUNT_TYPES.map((t) => ({ value: t, label: label(t) }))} />
              <CheckboxField label="Active" name="active" defaultChecked />
              <SubmitButton>Save account</SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
