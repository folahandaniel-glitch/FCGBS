import type { Metadata } from "next";
import Link from "next/link";
import { LEAVE_TYPES } from "@/core/worksuite";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { leaveBalances, myLeave } from "@/server/services/worksuite/hr";
import { myPayslips } from "@/server/services/worksuite/payroll";
import { applyLeaveAction, cancelLeaveAction } from "../actions";
import { label, money, wsPage, WsTabs } from "../ws";

export const metadata: Metadata = { title: "My HR & payslips" };
export const dynamic = "force-dynamic";

/** Employee self-service: leave balances and requests, and your own payslips (only once a payroll is paid). */
export default async function MePage() {
  const { a, sw, dev } = await wsPage(null);
  const [bal, leave, slips] = await Promise.all([leaveBalances(a.id), myLeave(a), myPayslips(a)]);
  return (
    <>
      <PageHeader eyebrow="Worksuite" title="My HR & payslips" description="Apply for leave, follow your requests and open your payslips. Only you can see your payslips here." />
      <WsTabs a={a} sw={sw} dev={dev} active="me" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="My leave this year" />
          <ul className="space-y-1 p-5 text-sm">{bal.filter((x) => x.entitlement).map((x) => <li key={x.type} className="flex justify-between"><span>{x.type}</span><span>{x.used} used · <b>{x.left} left</b></span></li>)}</ul>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Apply for leave" description="Working days (Monday to Friday) are counted. Your manager or a leave approver decides." />
          {sw.hr === false && !dev ? <p className="p-5 text-sm text-muted">Human resources is switched off at the moment.</p> : (
            <ActionForm action={applyLeaveAction} resetOnSuccess className="grid gap-4 p-5 sm:grid-cols-3">
              <SelectField label="Type" name="type" options={LEAVE_TYPES.map((t) => ({ value: t, label: t }))} />
              <TextField label="First day" name="startDate" type="date" required />
              <TextField label="Last day" name="endDate" type="date" required />
              <TextAreaField label="Reason" name="reason" rows={2} className="sm:col-span-3" />
              <div className="sm:col-span-3"><SubmitButton>Send request</SubmitButton></div>
            </ActionForm>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="My leave requests" />
          <Table>
            <thead><tr><Th>Type</Th><Th>Dates</Th><Th>Days</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>{leave.map((l) => (
              <tr key={l.id}><Td>{l.type}</Td><Td className="text-xs">{l.startDate} to {l.endDate}</Td><Td>{l.days}</Td><Td>{label(l.status)}{l.decisionNote ? `: ${l.decisionNote}` : ""}</Td>
                <Td>{l.status === "pending" && <ActionForm action={cancelLeaveAction}><input type="hidden" name="_id" value={l.id} /><SubmitButton size="sm" variant="secondary">Cancel</SubmitButton></ActionForm>}</Td></tr>
            ))}</tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="My payslips" />
          <ul className="divide-y divide-line">
            {slips.map(({ p, period }) => <li key={p.id} className="flex items-center justify-between px-5 py-2.5 text-sm"><Link href={`/admin/worksuite/me/payslip/${p.id}`} className="font-bold text-royal-700 underline">{period}</Link><span>Net {money(p.netMinor)}</span></li>)}
            {!slips.length && <li className="px-5 py-4 text-sm text-muted">No payslips yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
