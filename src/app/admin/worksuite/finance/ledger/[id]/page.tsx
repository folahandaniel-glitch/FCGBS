import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { ledger } from "@/server/services/worksuite/finance";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../../../ws";
import { FinanceTabs } from "../../tabs";

export const metadata: Metadata = { title: "General ledger" };
export const dynamic = "force-dynamic";

export default async function LedgerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { a, sw, dev, on } = await wsPage("finance", ["accounts.view", "accounts.post"]);
  if (!on) return <SwitchedOff label="Finance & accounting" />;
  const sp = await searchParams;
  const d = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const x = await ledger(a, id, d(sp.from), d(sp.to));
  if (!x) notFound();
  const normal = ["asset", "expense"].includes(x.acct.type) ? 1 : -1;
  // Running balance computed before rendering.
  const running = x.rows.reduce<number[]>((acc, { l }) => [...acc, (acc[acc.length - 1] ?? 0) + normal * (l.debitMinor - l.creditMinor)], []);
  return (
    <>
      <PageHeader eyebrow="General ledger" title={`${x.acct.code} · ${x.acct.name}`} description={label(x.acct.type)} breadcrumbs={[{ href: "/admin/worksuite/finance/accounts", label: "Chart of accounts" }, { label: x.acct.code }]} />
      <WsTabs a={a} sw={sw} dev={dev} active="finance" />
      <FinanceTabs active="accounts" />
      <form className="mb-4 flex flex-wrap gap-2 text-sm"><label>From <input type="date" name="from" defaultValue={sp.from} className="rounded-lg border border-line px-2 py-1" /></label><label>To <input type="date" name="to" defaultValue={sp.to} className="rounded-lg border border-line px-2 py-1" /></label><button className="rounded-lg bg-royal-600 px-3 py-1 font-semibold text-white">Show</button></form>
      <Card>
        <Table>
          <thead><tr><Th>Date</Th><Th>Journal</Th><Th>Memo</Th><Th>Debit</Th><Th>Credit</Th><Th>Running balance</Th></tr></thead>
          <tbody>{x.rows.map(({ l, j }, i) => {
            const run = running[i];
            return <tr key={l.id}><Td className="whitespace-nowrap text-xs">{j.date}</Td><Td className="whitespace-nowrap text-xs">{j.no}</Td><Td className="text-sm">{j.memo}{l.description ? ` (${l.description})` : ""}</Td><Td className="text-sm">{l.debitMinor ? money(l.debitMinor) : ""}</Td><Td className="text-sm">{l.creditMinor ? money(l.creditMinor) : ""}</Td><Td className="text-sm font-bold">{money(run)}</Td></tr>;
          })}</tbody>
        </Table>
        {!x.rows.length && <p className="p-5 text-sm text-muted">No entries in this period.</p>}
      </Card>
    </>
  );
}
