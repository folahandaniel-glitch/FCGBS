import Link from "next/link";
import { Confirm } from "@/components/admin/row-actions";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Alert, Card, CardHeader, PageHeader, Table, Td, Th, inputClass } from "@/components/ui/primitives";
import { ENQUIRY_STATUSES } from "@/core/partners";
import { requireStaffPage } from "@/server/http";
import { getSetting } from "@/server/settings";
import { listEnquiries } from "@/server/services/partners";
import { deleteEnquiryAction, updateEnquiryAction } from "./actions";

export default async function SponsorsPage() {
  await requireStaffPage("partners.manage");
  const rows = await listEnquiries();
  const mailOn = Boolean(process.env.RESEND_API_KEY);
  const inbox = (await getSetting("institution")).email;
  return (
    <>
      <PageHeader title="Partners & sponsors" description="Everyone who has written from the Partner With Us page. These are personal details: use them only to reply."
        actions={<a href="/api/v1/partners/export" className="rounded-xl bg-navy-800 px-4 py-2 text-sm font-bold text-white">Download list (CSV)</a>} />
      <p className="mb-4 text-sm text-muted">Edit the public page, projects and giving accounts under <Link href="/admin/content/partner" className="font-semibold text-royal-700 underline">Website content → Partners & sponsors</Link>.</p>
      <div className="mb-4"><Alert tone={mailOn ? "info" : "warning"} title={mailOn ? "Email alerts are on" : "Email alerts are off"}>
        {mailOn ? `A short notice goes to ${inbox} for each new enquiry.` : "Nothing is emailed yet, so check this page often. To switch alerts on, add RESEND_API_KEY and EMAIL_FROM to the project's settings on Vercel."}
      </Alert></div>
      <Card>
        <CardHeader title={`Enquiries (${rows.length})`} />
        {rows.length === 0 ? <p className="p-5 text-sm text-muted">No enquiries yet.</p> : (
          <Table><thead><tr><Th>Date</Th><Th>Person</Th><Th>Interest</Th><Th>Message</Th><Th>Follow-up</Th></tr></thead><tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap">{e.createdAt.toISOString().slice(0, 10)}</Td>
                <Td><p className="font-semibold">{e.name}</p><p><a className="text-royal-700 underline" href={`mailto:${e.email}`}>{e.email}</a></p><p className="text-xs text-muted">{[e.phone, e.country, e.organisation].filter(Boolean).join(" · ")}</p></Td>
                <Td><p>{e.project || "Where the need is greatest"}</p><p className="text-xs text-muted">{e.ways}</p></Td>
                <Td className="max-w-xs whitespace-pre-line text-xs">{e.message}</Td>
                <Td>
                  <ActionForm action={updateEnquiryAction} className="flex min-w-56 flex-col gap-2">
                    <input type="hidden" name="id" value={e.id} />
                    <select name="status" defaultValue={e.status} aria-label="Status" className={inputClass}>{ENQUIRY_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                    <input name="note" defaultValue={e.note ?? ""} placeholder="Note" aria-label="Note" className={inputClass} />
                    <SubmitButton pendingText="Saving…">Save</SubmitButton>
                  </ActionForm>
                  <div className="mt-2"><Confirm label="Delete" variant="danger-outline" title="Delete this enquiry?" description="The person's details are removed permanently." run={async () => { "use server"; return deleteEnquiryAction(e.id); }} /></div>
                </Td>
              </tr>
            ))}
          </tbody></Table>
        )}
      </Card>
    </>
  );
}
