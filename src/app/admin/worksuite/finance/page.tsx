import type { Metadata } from "next";
import { can } from "@/core/permissions";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { chart, journals, unpostedFeePayments } from "@/server/services/worksuite/finance";
import { postFeesAction, postJournalAction, reverseJournalAction } from "../actions";
import { money, SwitchedOff, wsPage, WsTabs } from "../ws";
import { FinanceTabs } from "./tabs";

export const metadata: Metadata = { title: "Finance & accounting" };
export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const { a, sw, dev, on } = await wsPage("finance", ["accounts.view", "accounts.post"]);
  if (!on) return <SwitchedOff label="Finance & accounting" />;
  const post = can(a, "accounts.post");
  const [accts, js, fees] = await Promise.all([chart(a), journals(a, 60), unpostedFeePayments()]);
  const active = accts.filter((x) => x.active);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Finance & accounting" title="General journal" description="Double-entry bookkeeping: every journal balances, and a mistake is corrected by a reversal, never by editing or deleting. Payroll, fee receipts and project expenses post here automatically with their own references." />
      <WsTabs a={a} sw={sw} dev={dev} active="finance" />
      <FinanceTabs active="journals" />
      {post && fees.length > 0 && (
        <Card className="mb-6">
          <CardHeader title={`${fees.length} confirmed fee receipt(s) not yet in the ledger`} description={`Total ${money(fees.reduce((t, f) => t + Math.round(Number(f.amount) * 100), 0))}. Posting records Dr cash/bank, Cr tuition fees, once per receipt.`}
            action={<ActionForm action={postFeesAction}><SubmitButton size="sm">Post them now</SubmitButton></ActionForm>} />
        </Card>
      )}
      {post && (
        <Card className="mb-6">
          <CardHeader title="Post a journal" description="Enter amounts in naira. Each line is either a debit or a credit. Debits must equal credits." />
          <ActionForm action={postJournalAction} resetOnSuccess className="space-y-3 p-5">
            <div className="grid gap-3 sm:grid-cols-3"><TextField label="Date" name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /><TextField label="Description (memo)" name="memo" required className="sm:col-span-2" /></div>
            <datalist id="ws-accounts">{active.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</datalist>
            <div className="overflow-x-auto">
              <table className="w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted"><th className="pb-1">Account code</th><th>Debit (₦)</th><th>Credit (₦)</th><th>Line note</th></tr></thead>
                <tbody>{Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-2"><input name={`acct_${i}`} list="ws-accounts" aria-label={`Line ${i + 1} account`} className="w-32 rounded-lg border border-line px-2 py-1.5" /></td>
                    <td className="pr-2"><input name={`dr_${i}`} inputMode="decimal" aria-label={`Line ${i + 1} debit`} className="w-32 rounded-lg border border-line px-2 py-1.5" /></td>
                    <td className="pr-2"><input name={`cr_${i}`} inputMode="decimal" aria-label={`Line ${i + 1} credit`} className="w-32 rounded-lg border border-line px-2 py-1.5" /></td>
                    <td><input name={`desc_${i}`} aria-label={`Line ${i + 1} note`} className="w-full rounded-lg border border-line px-2 py-1.5" /></td>
                  </tr>
                ))}</tbody></table>
            </div>
            <SubmitButton>Post journal</SubmitButton>
          </ActionForm>
        </Card>
      )}
      <Card>
        <CardHeader title="Recent journals" />
        <Table>
          <thead><tr><Th>No.</Th><Th>Date</Th><Th>Memo</Th><Th>Lines</Th><Th>Source</Th><Th /></tr></thead>
          <tbody>{js.map((j) => (
            <tr key={j.id} className={j.status === "reversed" ? "opacity-60" : ""}>
              <Td className="whitespace-nowrap text-xs font-bold">{j.no}</Td><Td className="whitespace-nowrap text-xs">{j.date}</Td><Td className="text-sm">{j.memo}</Td>
              <Td className="text-xs">{j.lines.map((x) => <span key={x.l.id} className="block">{x.code} {x.name}: {x.l.debitMinor ? `Dr ${money(x.l.debitMinor)}` : `Cr ${money(x.l.creditMinor)}`}</span>)}</Td>
              <Td><Badge tone={j.status === "reversed" ? "red" : "neutral"}>{j.status === "reversed" ? "reversed" : j.source.replace(/_/g, " ")}</Badge></Td>
              <Td>{post && j.status === "posted" && !j.reversalOf && (
                <ActionForm action={reverseJournalAction} className="flex gap-1"><input type="hidden" name="_id" value={j.id} /><input name="reason" required placeholder="Reason" aria-label="Reason for reversal" className="w-28 rounded-lg border border-line px-2 py-1 text-xs" /><SubmitButton size="sm" variant="secondary">Reverse</SubmitButton></ActionForm>
              )}</Td>
            </tr>
          ))}</tbody>
        </Table>
        {!js.length && <p className="px-5 pb-5 text-sm text-muted">No journals yet.</p>}
      </Card>
    </>
  );
}
