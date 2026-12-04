import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getBrand } from "@/server/brand";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { requireStaffPage } from "@/server/http";
import { myPayslip } from "@/server/services/worksuite/payroll";
import { money } from "../../../ws";
import { PrintButton } from "../../../print-button";

export const metadata: Metadata = { title: "Payslip" };
export const dynamic = "force-dynamic";

type Line = { name: string; amountMinor: number };

/** A printable payslip (save as PDF from the print dialog). Staff see only their own; payroll officers may open any. */
export default async function PayslipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sess = await requireStaffPage();
  const r = await myPayslip(sess.actor, id);
  if (!r) notFound();
  const [brand, [u]] = await Promise.all([getBrand(), getDb().select({ first: s.users.firstName, last: s.users.lastName }).from(s.users).where(eq(s.users.id, r.p.userId))]);
  const l = r.p.lines as { earnings: Line[]; deductions: Line[]; employerPension: number; staffNo?: string; position?: string; ruleVersion: number };
  return (
    <div className="mx-auto max-w-2xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-line print:shadow-none print:ring-0">
      <div className="flex items-start justify-between border-b border-line pb-4">
        <div><p className="font-display text-xl font-bold text-navy-800">{brand.name}</p><p className="text-sm text-muted">{brand.address}</p></div>
        <div className="text-right"><p className="text-lg font-bold">Payslip</p><p className="text-sm">{r.period}</p></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <p><span className="text-muted">Name: </span><b>{u?.first} {u?.last}</b></p><p><span className="text-muted">Staff no.: </span>{l.staffNo}</p>
        <p><span className="text-muted">Position: </span>{l.position}</p><p><span className="text-muted">Status: </span>{r.status === "paid" ? "Paid" : `Not yet paid (${r.status})`}</p>
      </div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <table className="w-full text-sm"><thead><tr><th className="pb-1 text-left">Earnings</th><th /></tr></thead><tbody>{l.earnings.map((e) => <tr key={e.name}><td>{e.name}</td><td className="text-right">{money(e.amountMinor)}</td></tr>)}<tr className="border-t border-line font-bold"><td>Gross pay</td><td className="text-right">{money(r.p.grossMinor)}</td></tr></tbody></table>
        <table className="w-full text-sm"><thead><tr><th className="pb-1 text-left">Deductions</th><th /></tr></thead><tbody>{l.deductions.map((e) => <tr key={e.name}><td>{e.name}</td><td className="text-right">{money(e.amountMinor)}</td></tr>)}<tr className="border-t border-line font-bold"><td>Total deductions</td><td className="text-right">{money(r.p.deductionsMinor)}</td></tr></tbody></table>
      </div>
      <p className="mt-6 rounded-xl bg-navy-800 px-4 py-3 text-right text-lg font-bold text-white">Net pay {money(r.p.netMinor)}</p>
      <p className="mt-3 text-xs text-muted">Employer pension contribution (not deducted from you): {money(l.employerPension)}. Payroll rules version {l.ruleVersion}.</p>
      <div className="mt-6 print:hidden"><PrintButton /></div>
    </div>
  );
}
