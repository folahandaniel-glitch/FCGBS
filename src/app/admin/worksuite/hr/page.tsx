import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, PageHeader, Stat, Table, Td, Th } from "@/components/ui/primitives";
import { hrSummary, staffDirectory } from "@/server/services/worksuite/hr";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { asc } from "drizzle-orm";
import { label, SectionTabs, SwitchedOff, wsPage, WsTabs } from "../ws";

export const metadata: Metadata = { title: "Human resources" };
export const dynamic = "force-dynamic";

export default async function HrPage({ searchParams }: { searchParams: Promise<{ q?: string; dept?: string; status?: string }> }) {
  const { a, sw, dev, on } = await wsPage("hr", ["hr.view", "hr.manage"]);
  if (!on) return <SwitchedOff label="Human resources" />;
  const sp = await searchParams;
  const [sum, people, deps] = await Promise.all([hrSummary(a), staffDirectory(a, { search: sp.q, departmentId: sp.dept, status: sp.status }), getDb().select({ id: s.departments.id, name: s.departments.name }).from(s.departments).orderBy(asc(s.departments.name))]);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Human resources" title="Staff directory and personnel files" description="Every member of staff (faculty, administration and support) with their digital personnel file. Departments are managed under Academics → Departments." />
      <WsTabs a={a} sw={sw} dev={dev} active="hr" />
      <SectionTabs module="hr" active="dir" extra={[{ href: "/admin/worksuite/hr", label: "Staff directory", key: "dir" }, { href: "/admin/worksuite/hr/leave", label: "Leave", key: "leave" }]} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Staff accounts" value={sum.staff} hint={`${sum.files} with an active file`} />
        <Stat label="On leave today" value={sum.onLeave} hint={`${sum.pendingLeave} request(s) waiting`} tone="gold" />
        <Stat label="Suspended" value={sum.suspended} tone="red" />
        <Stat label="Exited" value={sum.exited} tone="navy" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Directory" />
          <form className="flex flex-wrap gap-2 px-5 pb-3 text-sm">
            <input name="q" defaultValue={sp.q} placeholder="Name, e-mail or staff number" aria-label="Search staff" className="min-w-52 flex-1 rounded-lg border border-line px-3 py-2" />
            <select name="dept" defaultValue={sp.dept ?? ""} aria-label="Department" className="rounded-lg border border-line px-3 py-2"><option value="">All departments</option>{deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className="rounded-lg border border-line px-3 py-2"><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="exited">Exited</option></select>
            <button className="rounded-lg bg-royal-600 px-3 py-2 font-semibold text-white">Filter</button>
          </form>
          <Table>
            <thead><tr><Th>Name</Th><Th>Staff no.</Th><Th>Position</Th><Th>Department</Th><Th>Reports to</Th><Th>File</Th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.userId}>
                  <Td><Link href={`/admin/worksuite/hr/${p.userId}`} className="font-bold text-royal-700 underline">{p.first} {p.last}</Link><span className="block text-xs text-muted">{p.email}</span></Td>
                  <Td className="whitespace-nowrap text-xs">{p.e?.staffNo ?? ""}</Td>
                  <Td>{p.e?.position ?? ""}</Td>
                  <Td>{p.dept ?? ""}</Td>
                  <Td>{p.manager ?? ""}</Td>
                  <Td>{p.e ? <Badge tone={p.e.status === "active" ? "green" : p.e.status === "suspended" ? "amber" : "neutral"}>{label(p.e.status)}</Badge> : <Badge>No file yet</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Workforce analytics" />
          <div className="space-y-4 p-5 text-sm">
            <div><p className="mb-1 font-bold">By department</p>{sum.byDept.map((d) => <p key={d.dept} className="flex justify-between"><span>{d.dept}</span><b>{d.n}</b></p>)}</div>
            <div><p className="mb-1 font-bold">By type of employment</p>{sum.byType.map((d) => <p key={d.t} className="flex justify-between"><span>{label(d.t)}</span><b>{d.n}</b></p>)}</div>
            <p className="text-xs text-muted">New staff accounts are created by the Developer or a Super Admin; their personnel file is completed here.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
