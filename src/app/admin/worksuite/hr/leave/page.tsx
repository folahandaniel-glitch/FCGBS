import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { leaveQueue } from "@/server/services/worksuite/hr";
import { decideLeaveAction } from "../../actions";
import { label, SectionTabs, SwitchedOff, wsPage, WsTabs } from "../../ws";

export const metadata: Metadata = { title: "Leave" };
export const dynamic = "force-dynamic";

/** Leave approvals: holders of "leave.approve" see everyone; a manager sees the people who report to them. */
export default async function LeavePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { a, sw, dev, on } = await wsPage("hr");
  if (!on) return <SwitchedOff label="Human resources" />;
  const status = ["pending", "approved", "declined", "cancelled", "all"].includes((await searchParams).status ?? "") ? (await searchParams).status! : "pending";
  const rows = await leaveQueue(a, status);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Human resources" title="Leave requests" description="Approve or decline leave. Managers see the people who report to them; leave approvers see everyone. Nobody decides their own leave." />
      <WsTabs a={a} sw={sw} dev={dev} active="hr" />
      <SectionTabs module="hr" active="leave" extra={[{ href: "/admin/worksuite/hr", label: "Staff directory", key: "dir" }, { href: "/admin/worksuite/hr/leave", label: "Leave", key: "leave" }]} />
      <div className="mb-4 flex gap-2 text-sm">{["pending", "approved", "declined", "all"].map((s) => <Link key={s} href={`?status=${s}`} className={`rounded-full px-3 py-1 ring-1 ring-line ${status === s ? "bg-navy-800 text-white" : "bg-white"}`}>{label(s)}</Link>)}</div>
      {rows.length ? (
        <Card>
          <Table>
            <thead><tr><Th>Staff</Th><Th>Type</Th><Th>Dates</Th><Th>Days</Th><Th>Reason</Th><Th>Decision</Th></tr></thead>
            <tbody>
              {rows.map(({ r, name }) => (
                <tr key={r.id}>
                  <Td><Link href={`/admin/worksuite/hr/${r.userId}`} className="font-bold text-royal-700 underline">{name}</Link></Td>
                  <Td>{r.type}</Td><Td className="whitespace-nowrap text-xs">{r.startDate} to {r.endDate}</Td><Td>{r.days}</Td><Td className="max-w-xs text-sm">{r.reason}</Td>
                  <Td>
                    {r.status === "pending" && r.userId !== a.id ? (
                      <ActionForm action={decideLeaveAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="_id" value={r.id} />
                        <input name="note" placeholder="Note (optional)" aria-label="Note" className="w-36 rounded-lg border border-line px-2 py-1 text-sm" />
                        <SubmitButton size="sm" name="decision" value="approved">Approve</SubmitButton>
                        <SubmitButton size="sm" variant="secondary" name="decision" value="declined">Decline</SubmitButton>
                      </ActionForm>
                    ) : <span className="text-sm">{label(r.status)}{r.decisionNote ? `: ${r.decisionNote}` : ""}</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : <EmptyState title="Nothing here" description="Requests appear here when staff apply from “My HR & payslips”." />}
    </>
  );
}
