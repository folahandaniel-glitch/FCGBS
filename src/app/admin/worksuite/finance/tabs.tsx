import Link from "next/link";

const TABS = [["/admin/worksuite/finance", "Journals", "journals"], ["/admin/worksuite/finance/accounts", "Chart of accounts", "accounts"], ["/admin/worksuite/finance/reports", "Financial statements", "reports"], ["/admin/worksuite/finance/budgets", "Budgets", "budgets"], ["/admin/finance", "Fees & invoices", "fees"]] as const;

export function FinanceTabs({ active }: { active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1.5 border-b border-line pb-3">
      {TABS.map(([href, l, k]) => <Link key={k} href={href} className={`rounded-lg px-3 py-1.5 text-sm ${active === k ? "bg-royal-100 font-bold text-royal-800" : "text-muted hover:bg-slate-50"}`}>{l}</Link>)}
    </div>
  );
}
