import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc } from "drizzle-orm";
import { can } from "@/core/permissions";
import { entityDef } from "@/core/worksuite";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { personnelFile } from "@/server/services/worksuite/hr";
import { pickLists } from "@/server/services/worksuite/records";
import { savePersonnelFileAction } from "../../actions";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../../ws";

export const metadata: Metadata = { title: "Personnel file" };
export const dynamic = "force-dynamic";

export default async function PersonnelFilePage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound();
  const { a, sw, dev, on } = await wsPage("hr", ["hr.view", "hr.manage"]);
  if (!on) return <SwitchedOff label="Human resources" />;
  const f = await personnelFile(a, userId);
  if (!f) notFound();
  const [picks, grades] = await Promise.all([pickLists([]), f.pay ? getDb().select().from(s.wsSalaryGrades).orderBy(asc(s.wsSalaryGrades.code)) : Promise.resolve([])]);
  const e = f.e, b = (e?.biodata ?? {}) as Record<string, string>, nok = e?.nextOfKin ?? {}, em = e?.emergencyContact ?? {};
  const manage = can(a, "hr.manage");
  return (
    <>
      <PageHeader eyebrow={`Personnel file${e ? ` · ${e.staffNo}` : ""}`} title={`${f.profile?.title ? `${f.profile.title} ` : ""}${f.u.firstName} ${f.u.lastName}`} description={`${f.u.email}${f.u.phone ? ` · ${f.u.phone}` : ""}`}
        breadcrumbs={[{ href: "/admin/worksuite/hr", label: "Staff directory" }, { label: "Personnel file" }]} actions={e ? <Badge tone={e.status === "active" ? "green" : "amber"}>{label(e.status)}</Badge> : <Badge>No file yet</Badge>} />
      <WsTabs a={a} sw={sw} dev={dev} active="hr" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={manage ? (e ? "Edit personnel file" : "Open a personnel file") : "Personnel file"} description="Biodata, qualifications, skills, work history, reporting line, next of kin and emergency contact." />
          <ActionForm action={savePersonnelFileAction} className="grid gap-4 p-5 sm:grid-cols-2">
            <input type="hidden" name="_userId" value={userId} />
            <TextField label="Position / designation" name="position" defaultValue={e?.position ?? f.profile?.rank ?? ""} required disabled={!manage} />
            <SelectField label="Department" name="departmentId" defaultValue={e?.departmentId ?? f.profile?.departmentId ?? ""} placeholder="None" options={picks.deps.map((d) => ({ value: d.id, label: d.name }))} disabled={!manage} />
            <SelectField label="Reports to" name="managerId" defaultValue={e?.managerId ?? ""} placeholder="Nobody" options={picks.users.filter((u) => u.id !== userId).map((u) => ({ value: u.id, label: u.name }))} disabled={!manage} />
            <SelectField label="Type of employment" name="employmentType" defaultValue={e?.employmentType ?? "full_time"} options={["full_time", "part_time", "contract", "visiting", "volunteer"].map((v) => ({ value: v, label: label(v) }))} disabled={!manage} />
            <TextField label="Date employed" name="hiredOn" type="date" defaultValue={e?.hiredOn ?? f.profile?.employedOn ?? ""} disabled={!manage} />
            <SelectField label="Status" name="status" defaultValue={e?.status ?? "active"} options={["active", "suspended", "exited"].map((v) => ({ value: v, label: label(v) }))} disabled={!manage} />
            <TextField label="Date of birth" name="dateOfBirth" type="date" defaultValue={b.dateOfBirth ?? ""} disabled={!manage} />
            <SelectField label="Gender" name="gender" defaultValue={b.gender ?? ""} placeholder="Not given" options={["Male", "Female"].map((v) => ({ value: v, label: v }))} disabled={!manage} />
            <TextField label="Marital status" name="maritalStatus" defaultValue={b.maritalStatus ?? ""} disabled={!manage} />
            <TextField label="State of origin" name="stateOfOrigin" defaultValue={b.stateOfOrigin ?? ""} disabled={!manage} />
            <TextField label="Nationality" name="nationality" defaultValue={b.nationality ?? ""} disabled={!manage} />
            <TextField label="Home address" name="address" defaultValue={b.address ?? ""} disabled={!manage} />
            <TextAreaField label="Qualifications (one per line)" name="qualifications" defaultValue={(e?.qualifications ?? f.profile?.qualifications ?? []).join("\n")} rows={3} disabled={!manage} />
            <TextAreaField label="Skills (one per line)" name="skills" defaultValue={(e?.skills ?? []).join("\n")} rows={3} disabled={!manage} />
            <TextAreaField label="Work history (one per line)" name="workHistory" defaultValue={(e?.workHistory ?? []).join("\n")} rows={3} className="sm:col-span-2" disabled={!manage} />
            <TextField label="Next of kin" name="nokName" defaultValue={nok.name ?? ""} disabled={!manage} />
            <TextField label="Relationship" name="nokRelationship" defaultValue={nok.relationship ?? ""} disabled={!manage} />
            <TextField label="Next of kin's phone" name="nokPhone" type="tel" defaultValue={nok.phone ?? ""} disabled={!manage} />
            <TextField label="Next of kin's address" name="nokAddress" defaultValue={nok.address ?? ""} disabled={!manage} />
            <TextField label="Emergency contact" name="emName" defaultValue={em.name ?? ""} disabled={!manage} />
            <TextField label="Emergency phone" name="emPhone" type="tel" defaultValue={em.phone ?? ""} disabled={!manage} />
            {f.pay && (
              <fieldset className="grid gap-4 rounded-2xl border border-line p-4 sm:col-span-2 sm:grid-cols-2">
                <legend className="px-2 text-sm font-bold">Pay and bank (payroll officers only)</legend>
                <input type="hidden" name="_withPay" value="1" />
                <SelectField label="Salary grade" name="gradeId" defaultValue={e?.gradeId ?? ""} placeholder="None" options={grades.map((g) => ({ value: g.id, label: `${g.code} · ${g.name} (${money(g.basicMinor)})` }))} />
                <TextField label="Monthly basic salary (₦)" name="basic" inputMode="decimal" defaultValue={e?.basicMinor != null ? String(e.basicMinor / 100) : ""} />
                <TextAreaField label="Monthly allowances (one per line, “Housing: 50000”)" name="allowances" rows={3} defaultValue={(e?.allowances ?? []).map((x) => `${x.name}: ${x.amountMinor / 100}`).join("\n")} className="sm:col-span-2" hint="Names containing “housing” or “transport” count towards pension." />
                <TextField label="Bank" name="bankName" defaultValue={e?.bank?.bankName ?? ""} />
                <TextField label="Account name" name="accountName" defaultValue={e?.bank?.accountName ?? ""} />
                <TextField label="Account number" name="accountNumber" inputMode="numeric" defaultValue={e?.bank?.accountNumber ?? ""} />
              </fieldset>
            )}
            {manage && <div className="sm:col-span-2"><SubmitButton>{e ? "Save file" : "Open file and issue staff number"}</SubmitButton></div>}
          </ActionForm>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Leave this year" />
            <ul className="space-y-1 p-5 text-sm">{f.balances.filter((x) => x.entitlement || x.used).map((x) => <li key={x.type} className="flex justify-between"><span>{x.type}</span><span>{x.used} used · <b>{x.left} left</b></span></li>)}</ul>
          </Card>
          <Card>
            <CardHeader title="HR records" description="Contracts, onboarding, promotions, appraisals, training, documents, exits." />
            <Table>
              <tbody>{f.records.map((r) => <tr key={r.id}><Td><Link className="font-bold text-royal-700 underline" href={`/admin/worksuite/r/${r.entity}/${r.id}`}>{r.ref}</Link><span className="block text-xs text-muted">{entityDef(r.entity)?.label}</span></Td><Td className="text-sm">{r.title}</Td><Td className="text-xs">{label(r.status)}</Td></tr>)}</tbody>
            </Table>
            {!f.records.length && <p className="px-5 pb-5 text-sm text-muted">None yet. Add them from the HR sections and choose this person as the employee.</p>}
          </Card>
          <Card>
            <CardHeader title="Recent leave" />
            <Table><thead><tr><Th>Type</Th><Th>Dates</Th><Th>Status</Th></tr></thead>
              <tbody>{f.leave.slice(0, 10).map((l) => <tr key={l.id}><Td>{l.type}</Td><Td className="text-xs">{l.startDate} to {l.endDate} ({l.days})</Td><Td>{label(l.status)}</Td></tr>)}</tbody></Table>
          </Card>
        </div>
      </div>
    </>
  );
}
