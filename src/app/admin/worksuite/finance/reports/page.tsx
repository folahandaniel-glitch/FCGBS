import type { Metadata } from "next";
import { Alert, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { statements } from "@/server/services/worksuite/finance";
import { money, SwitchedOff, wsPage, WsTabs } from "../../ws";
import { FinanceTabs } from "../tabs";
import { PrintButton } from "../../print-button";

export const metadata: Metadata = { title: "Financial statements" };
export const dynamic = "force-dynamic";

type Row = { code: string; name: string; amount: number };
function Section({ title, rows, total, totalLabel }: { title: string; rows: Row[]; total: number; totalLabel: string }) {
  return (
    <>
      <tr><Td className="pt-4 font-bold" colSpan={2}>{title}</Td></tr>
      {rows.filter((r) => r.amount).map((r) => <tr key={r.code}><Td className="pl-6 text-sm">{r.code} · {r.name}</Td><Td className="text-right text-sm">{money(r.amount)}</Td></tr>)}
      <tr className="border-t border-line"><Td className="text-sm font-bold">{totalLabel}</Td><Td className="text-right text-sm font-bold">{money(total)}</Td></tr>
    </>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { a, sw, dev, on } = await wsPage("finance", ["accounts.view", "accounts.post"]);
  if (!on) return <SwitchedOff label="Finance & accounting" />;
  const sp = await searchParams;
  const y = new Date().getFullYear();
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const from = ok(sp.from) ?? `${y}-01-01`, to = ok(sp.to) ?? new Date().toISOString().slice(0, 10);
  const st = await statements(a, from, to);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Finance & accounting" title="Financial statements" description={`Income and expenditure, balance sheet, cash flow and trial balance, from ${from} to ${to}.`} actions={<PrintButton label="Print or save as PDF" />} />
      <div className="print:hidden"><WsTabs a={a} sw={sw} dev={dev} active="finance" /><FinanceTabs active="reports" /></div>
      <form className="mb-4 flex flex-wrap gap-2 text-sm print:hidden"><label>From <input type="date" name="from" defaultValue={from} className="rounded-lg border border-line px-2 py-1" /></label><label>To <input type="date" name="to" defaultValue={to} className="rounded-lg border border-line px-2 py-1" /></label><button className="rounded-lg bg-royal-600 px-3 py-1 font-semibold text-white">Show</button></form>
      {!st.balanced && <Alert tone="danger" className="mb-4" title="The books do not balance">Check recent journals; every journal is balanced on posting, so this means an account type was changed or data was edited outside the system.</Alert>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Income and expenditure" description={`${from} to ${to}`} />
          <Table><tbody>
            <Section title="Income" rows={st.income} total={st.totalIncome} totalLabel="Total income" />
            <Section title="Expenditure" rows={st.expenses} total={st.totalExpenses} totalLabel="Total expenditure" />
            <tr className="border-t-2 border-navy-800"><Td className="font-bold">{st.surplus >= 0 ? "Surplus" : "Deficit"} for the period</Td><Td className="text-right font-bold">{money(st.surplus)}</Td></tr>
          </tbody></Table>
        </Card>
        <Card>
          <CardHeader title="Balance sheet" description={`As at ${to}`} />
          <Table><tbody>
            <Section title="Assets" rows={st.assets} total={st.totalAssets} totalLabel="Total assets" />
            <Section title="Liabilities" rows={st.liabilities} total={st.totalLiabilities} totalLabel="Total liabilities" />
            <Section title="Funds" rows={[...st.equity, { code: "—", name: "Accumulated surplus (from income and expenditure)", amount: st.surplusToDate }]} total={st.totalEquity} totalLabel="Total funds" />
            <tr className="border-t-2 border-navy-800"><Td className="font-bold">Liabilities and funds</Td><Td className="text-right font-bold">{money(st.totalLiabilities + st.totalEquity)}</Td></tr>
          </tbody></Table>
        </Card>
        <Card>
          <CardHeader title="Cash flow (cash and bank)" description={`${from} to ${to}`} />
          <Table><tbody>
            <tr><Td>Money received</Td><Td className="text-right">{money(st.cashIn)}</Td></tr>
            <tr><Td>Money paid out</Td><Td className="text-right">{money(st.cashOut)}</Td></tr>
            <tr className="border-t border-line font-bold"><Td>Net cash flow</Td><Td className="text-right">{money(st.cashIn - st.cashOut)}</Td></tr>
          </tbody></Table>
        </Card>
        <Card>
          <CardHeader title="Trial balance" description={`As at ${to}`} />
          <Table>
            <thead><tr><Th>Account</Th><Th className="text-right">Debit</Th><Th className="text-right">Credit</Th></tr></thead>
            <tbody>
              {st.trial.map((r) => <tr key={r.code}><Td className="text-sm">{r.code} · {r.name}</Td><Td className="text-right text-sm">{r.dr > r.cr ? money(r.dr - r.cr) : ""}</Td><Td className="text-right text-sm">{r.cr > r.dr ? money(r.cr - r.dr) : ""}</Td></tr>)}
              <tr className="border-t border-line font-bold"><Td>Totals</Td><Td className="text-right">{money(st.trial.reduce((t, r) => t + Math.max(0, r.dr - r.cr), 0))}</Td><Td className="text-right">{money(st.trial.reduce((t, r) => t + Math.max(0, r.cr - r.dr), 0))}</Td></tr>
            </tbody>
          </Table>
        </Card>
      </div>
    </>
  );
}
