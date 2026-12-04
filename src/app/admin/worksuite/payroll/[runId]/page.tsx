import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/core/permissions";
import { payrollStepAllowed } from "@/core/worksuite";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Alert, Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { runSlips } from "@/server/services/worksuite/payroll";
import { approvePayrollAction, payPayrollAction } from "../../actions";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../../ws";

export const metadata: Metadata = { title: "Payroll run" };
export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(runId)) notFound();
  const { a, sw, dev, on } = await wsPage("payroll", ["payroll.prepare", "payroll.approve", "payroll.pay"]);
  if (!on) return <SwitchedOff label="Payroll" />;
  const x = await runSlips(a, runId);
  if (!x) notFound();
  const { run, slips } = x;
  const canApprove = run.status === "prepared" && can(a, "payroll.approve") && payrollStepAllowed("approve", run, a.id, dev);
  const canPay = run.status === "approved" && can(a, "payroll.pay") && payrollStepAllowed("pay", run, a.id, dev);
  return (
    <>
      <PageHeader eyebrow="Worksuite · Payroll" title={`Payroll ${run.period}`} breadcrumbs={[{ href: "/admin/worksuite/payroll", label: "Payroll" }, { label: run.period }]} actions={<Badge tone={run.status === "paid" ? "green" : "amber"}>{label(run.status)}</Badge>} />
      <WsTabs a={a} sw={sw} dev={dev} active="payroll" />
      {run.status === "prepared" && !canApprove && <Alert className="mb-4">Waiting for approval by someone other than the preparer (needs “Approve payroll”).</Alert>}
      {run.status === "approved" && !canPay && <Alert className="mb-4">Waiting for payment authorisation by someone who neither prepared nor approved it (needs “Authorise payment”).</Alert>}
      <div className="mb-4 flex flex-wrap gap-3">
        {canApprove && <ActionForm action={approvePayrollAction}><input type="hidden" name="_id" value={run.id} /><SubmitButton>Approve this payroll</SubmitButton></ActionForm>}
        {canPay && <ActionForm action={payPayrollAction}><input type="hidden" name="_id" value={run.id} /><SubmitButton>Authorise payment and post to the ledger</SubmitButton></ActionForm>}
      </div>
      <Card>
        <CardHeader title={`${slips.length} payslip(s)`} description={`Gross ${money(run.totalGrossMinor)} · Net ${money(run.totalNetMinor)}`} />
        <Table>
          <thead><tr><Th>Staff</Th><Th>Gross</Th><Th>PAYE</Th><Th>Pension</Th><Th>Deductions</Th><Th>Net</Th><Th /></tr></thead>
          <tbody>{slips.map(({ p, name }) => {
            const l = p.lines as Record<string, number>;
            return <tr key={p.id}><Td>{name}</Td><Td className="text-sm">{money(p.grossMinor)}</Td><Td className="text-sm">{money(l.paye)}</Td><Td className="text-sm">{money(l.pension)}</Td><Td className="text-sm">{money(p.deductionsMinor)}</Td><Td className="text-sm font-bold">{money(p.netMinor)}</Td><Td><Link className="text-sm text-royal-700 underline" href={`/admin/worksuite/me/payslip/${p.id}`}>Payslip</Link></Td></tr>;
          })}</tbody>
        </Table>
      </Card>
    </>
  );
}
