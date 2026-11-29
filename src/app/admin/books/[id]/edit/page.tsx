import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Card, inputClass, PageHeader } from "@/components/ui/primitives";
import { splitChapters } from "@/core/books";
import { requireStaffPage } from "@/server/http";
import { bookById } from "@/server/services/books";
import { ChapterForm } from "./chapter-form";

export default async function EditText({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ch?: string; saved?: string }> }) {
  await requireStaffPage("super.accounts");
  const { id } = await params;
  const sp = await searchParams;
  const b = /^[0-9a-f-]{36}$/i.test(id) ? await bookById(id) : null;
  if (!b) notFound();
  const chapters = splitChapters(b.manuscript);
  const n = Math.min(Math.max(1, Number(sp.ch) || 1), Math.max(1, chapters.length));
  const c = chapters[n - 1] ?? { title: "", body: "" };
  return (
    <>
      <PageHeader title={`Edit: ${b.title}`} breadcrumbs={[{ href: "/admin/books", label: "Books" }, { href: `/admin/books/${b.id}`, label: b.title }, { label: "Edit the text" }]} description="Pick a chapter, change it and save. Use ## for a sub-heading, - for a list item and **word** for bold." />
      {sp.saved && <Alert tone="success" className="mb-4">Saved. Readers see the change immediately.</Alert>}
      <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
        <Card className="max-h-[70vh] overflow-y-auto p-3">
          <ol className="space-y-1 text-sm">
            {chapters.map((x, i) => <li key={i}><Link href={`/admin/books/${b.id}/edit?ch=${i + 1}`} aria-current={i + 1 === n ? "page" : undefined} className={`block rounded-lg px-3 py-2 ${i + 1 === n ? "bg-navy-800 font-bold text-white" : "hover:bg-royal-50"}`}>{i + 1}. {x.title}</Link></li>)}
          </ol>
        </Card>
        <Card className="p-5">
          <ChapterForm key={`${n}-${c.title}-${c.body.length}`} bookId={b.id} index={n - 1} title={c.title} body={c.body} count={chapters.length} inputClass={inputClass} />
        </Card>
      </div>
    </>
  );
}
