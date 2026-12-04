import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@/core/permissions";
import { WORKSUITE_MODULES } from "@/core/worksuite";
import { Badge, Card, CardHeader, PageHeader, Stat } from "@/components/ui/primitives";
import { overviewStats } from "@/server/services/worksuite/common";
import { money, wsPage, WsTabs } from "./ws";

export const metadata: Metadata = { title: "Worksuite" };
export const dynamic = "force-dynamic";

export default async function WorksuitePage() {
  const { a, sw, dev } = await wsPage(null);
  const c = await overviewStats();
  const show = (k: "hr" | "payroll" | "finance" | "crm" | "projects") => (sw[k] !== false || dev) && WORKSUITE_MODULES.find((m) => m.key === k)!.perms.some((p) => can(a, p));
  return (
    <>
      <PageHeader eyebrow="Worksuite" title="Enterprise modules" description="Human resources, payroll, finance and accounting, CRM and projects for the college, each with its own menu, records, permissions, settings and reports. Learning is run from Academics." />
      <WsTabs a={a} sw={sw} dev={dev} active="overview" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {show("hr") && <Stat label="Staff on file" value={c.staff} hint={`${c.leave} leave request(s) waiting`} tone="royal" />}
        {show("crm") && <Stat label="Open leads" value={c.leads} hint={`Pipeline ${money(Number(c.pipeline))}`} tone="gold" />}
        {show("projects") && <Stat label="Live projects" value={c.projects} hint={`${c.overdue} overdue task(s)`} tone="green" />}
        {show("finance") && <Stat label="Cash and bank" value={money(Number(c.cash))} hint={`${c.payroll} payroll run(s) in progress`} tone="navy" />}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {WORKSUITE_MODULES.map((m) => {
          const off = sw[m.key] === false;
          const allowed = m.perms.some((p) => can(a, p));
          return (
            <Card key={m.key}>
              <CardHeader title={<span className="flex items-center gap-2">{m.label} {off && <Badge tone="amber">switched off</Badge>}</span>} description={m.description}
                action={allowed && (!off || dev) ? <Link href={m.home} className="text-sm font-bold text-royal-700 underline">Open</Link> : <span className="text-xs text-muted">{allowed ? "Off" : "No access"}</span>} />
            </Card>
          );
        })}
        <Card>
          <CardHeader title="Learning management (LMS)" description="Programmes, courses, lessons, assignments, CBT examinations, results, transcripts, certificates and verification." action={<Link href="/admin/r/courses" className="text-sm font-bold text-royal-700 underline">Open</Link>} />
        </Card>
      </div>
    </>
  );
}
