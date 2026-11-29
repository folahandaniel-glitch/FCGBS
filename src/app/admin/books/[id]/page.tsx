import Link from "next/link";
import { notFound } from "next/navigation";
import { Confirm, Do } from "@/components/admin/row-actions";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { Badge, Card, CardHeader, inputClass, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { Markdown } from "@/components/markdown";
import { previewOf, splitChapters } from "@/core/books";
import { requireStaffPage } from "@/server/http";
import { bookById, codesFor, openQuotes } from "@/server/services/books";
import { downloadToggleAction, generateCodesAction, revokeCodeAction } from "../actions";
import { BookForm } from "../book-form";

export default async function AdminBook({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const sess = await requireStaffPage("super.accounts");
  const { id } = await params;
  const b = /^[0-9a-f-]{36}$/i.test(id) ? await bookById(id) : null;
  if (!b) notFound();
  const codes = await codesFor(sess.actor, b.id);
  const chapters = splitChapters(b.manuscript);
  const done = (await searchParams).done;
  const quotes = openQuotes(b.manuscript);
  const preview = previewOf(b.manuscript);
  return (
    <>
      <PageHeader title={b.title} breadcrumbs={[{ href: "/admin/books", label: "Books" }, { label: b.title }]} description={`${chapters.length} chapters · ${codes.filter((c) => c.status === "USED").length} sold · ${codes.filter((c) => c.status === "UNUSED").length} unused codes`}
        actions={<><Link href={`/admin/books/${b.id}/edit`} className="rounded-xl bg-gradient-to-r from-royal-600 to-violet-600 px-4 py-2 text-sm font-bold text-white">Edit the text</Link><Link href={`/books/${b.slug}`} className="rounded-xl bg-white px-4 py-2 text-sm font-bold ring-1 ring-line">Preview the book</Link></>} />
      {done && <p className="mb-4 rounded-xl bg-success-50 p-3 text-sm font-semibold text-success-600">Automatic edit: {done.slice(0, 300)}</p>}
      {quotes.length > 0 && (
        <details className="mb-4 rounded-xl bg-warn-50 p-3 text-sm text-warn-600">
          <summary className="cursor-pointer font-bold">{quotes.length} quotation(s) still differ from the King James text — check before selling</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{quotes.slice(0, 80).map((q, i) => <li key={i}>{q}</li>)}</ul>
        </details>
      )}
      <Card className="p-5"><BookForm book={b} /></Card>

      {preview && (
        <Card className="mt-6">
          <CardHeader title="Free preview" description="Made automatically from the opening of the book. This is all that people without a code can read." />
          <div className="p-5"><h3 className="mb-2 font-display text-lg font-bold text-navy-800">{preview.title}</h3><Markdown source={preview.body} /></div>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader title="Purchase codes" description="Create a code after a buyer has paid. Each code works once, for this book only." />
        <div className="p-5">
          <ActionForm action={generateCodesAction} resetOnSuccess successMessage="Codes created." className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="bookId" value={b.id} />
            <label className="text-sm font-semibold">How many<input name="count" type="number" min={1} max={200} defaultValue={1} className={`${inputClass} mt-1 w-28`} /></label>
            <label className="flex-1 text-sm font-semibold">Note (buyer, receipt number)<input name="note" className={`${inputClass} mt-1`} /></label>
            <SubmitButton pendingText="Creating…">Create codes</SubmitButton>
          </ActionForm>
        </div>
        {codes.length > 0 && (
          <Table><thead><tr><Th>Code</Th><Th>Status</Th><Th>Buyer</Th><Th>Note</Th><Th>Download</Th><Th /></tr></thead><tbody>
            {codes.map((c) => (
              <tr key={c.id}>
                <Td className="select-all whitespace-nowrap font-mono text-xs">{c.code}</Td>
                <Td><StatusBadge status={c.status} /></Td>
                <Td className="text-xs">{c.buyer ?? "—"}{c.buyerEmail && <span className="block text-muted">{c.buyerEmail}</span>}</Td>
                <Td className="text-xs">{c.note ?? "—"}</Td>
                <Td>{c.download ? <Badge tone="green">on</Badge> : <Badge>off</Badge>}</Td>
                <Td className="space-x-2 whitespace-nowrap">
                  {c.status !== "REVOKED" && <Do label={c.download ? "Block download" : "Allow download"} run={async () => { "use server"; return downloadToggleAction(c.id, !c.download); }} />}
                  {c.status !== "REVOKED" && <Confirm label="Revoke" variant="danger-outline" title="Revoke this code?" description="The buyer, if any, loses access to the book." run={async () => { "use server"; return revokeCodeAction(c.id); }} />}
                </Td>
              </tr>
            ))}
          </tbody></Table>
        )}
      </Card>
    </>
  );
}
