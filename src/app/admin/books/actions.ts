"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { extOf, titleFromName } from "@/core/attachments";
import { summarise } from "@/core/manuscript";
import { titleKey } from "@/core/books";
import { action, type ActionResult } from "@/server/http";
import { AppError } from "@/server/errors";
import { storeAsset } from "@/server/services/assets";
import { allBooks, bookById, generateBookCodes, editChapter, manuscriptFromDocx, polishManuscript, revokeBookCode, saveBook, setDownloadAllowed } from "@/server/services/books";

const guard = { role: "staff" as const, perm: "super.accounts" as const };
const refresh = () => { revalidatePath("/admin/books"); revalidatePath("/books", "layout"); };

/** Reads an uploaded manuscript and applies the automatic production edit. */
async function readManuscript(f: File) {
  const bytes = Buffer.from(await f.arrayBuffer());
  let text: string;
  if (extOf(f.name) === "docx") text = await manuscriptFromDocx(bytes);
  else if (/\.(md|txt)$/i.test(f.name)) text = bytes.toString("utf8");
  else throw new AppError("VALIDATION", `"${f.name}": upload books as Word (.docx), .md or .txt files.`);
  return polishManuscript(text);
}

/** Several books at once: each file becomes a cleaned draft named after the file, ready to review and "Approve all". */
export async function bulkUploadAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return action(guard, async (a, ctx) => {
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
    if (!files.length) throw new AppError("VALIDATION", "Choose one or more book files.");
    const author = String(form.get("author") ?? "").trim() || "Banjo Folahan Daniel";
    const have = new Set((await allBooks()).map((b) => titleKey(b.title)));
    const lines: string[] = [];
    for (const f of files.slice(0, 20)) {
      let title = f.name.replace(/\.[a-z0-9]+$/i, "").trim() || titleFromName(f.name);
      if (!title.includes(" ")) title = title.replace(/[-_]+/g, " ").trim();
      if (have.has(titleKey(title))) { lines.push(`${title}: already there, skipped`); continue; }
      const done = await readManuscript(f);
      await saveBook(a, null, { title, author, manuscript: done.text, published: false }, ctx);
      have.add(titleKey(title));
      lines.push(`${title}: ${summarise(done.report)}`);
    }
    refresh();
    return { lines };
  }, "Uploaded as drafts.");
}

export async function chapterAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const bookId = String(form.get("bookId"));
  const index = Number(form.get("index"));
  const mode = String(form.get("mode") ?? "save") as "save" | "add" | "delete";
  let target = "";
  const res = await action(guard, async (a, ctx) => {
    await editChapter(a, bookId, index, { title: String(form.get("title") ?? ""), body: String(form.get("body") ?? ""), mode }, ctx);
    refresh();
    target = `/admin/books/${bookId}/edit?ch=${mode === "add" ? index + 2 : mode === "delete" ? Math.max(1, index) : index + 1}&saved=1`;
  }, "Saved.");
  if (res.ok && target) redirect(target);
  return res;
}

export async function saveBookAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const id = String(form.get("id") ?? "") || null;
  let target = "";
  const res = await action(guard, async (a, ctx) => {
    const g = (k: string) => String(form.get(k) ?? "");
    const file = form.get("manuscriptFile");
    let manuscript = "";
    let note = "";
    if (file && typeof file !== "string" && (file as File).size > 0) {
      const done = await readManuscript(file as File);
      manuscript = done.text;
      note = summarise(done.report);
    }
    let coverAssetId: string | undefined;
    const cover = form.get("cover");
    if (cover && typeof cover !== "string" && (cover as File).size > 0) coverAssetId = (await storeAsset(a, { name: (cover as File).name, bytes: Buffer.from(await (cover as File).arrayBuffer()) }, "SITE", ctx)).id;
    const saved = await saveBook(a, id, { title: g("title"), subtitle: g("subtitle"), author: g("author"), description: g("description"), price: g("price"), howToBuy: g("howToBuy"), manuscript, coverAssetId, published: form.get("published") === "on" }, ctx);
    refresh();
    target = `/admin/books/${saved}${note ? `?done=${encodeURIComponent(note)}` : ""}`;
  }, "Saved.");
  if (res.ok && target) redirect(target);
  return res;
}

export async function publishAllBooksAction() {
  return action(guard, async (a, ctx) => {
    let done = 0;
    const skipped: string[] = [];
    const books = await allBooks();
    const onSale = new Set(books.filter((b) => b.status === "PUBLISHED").map((b) => titleKey(b.title)));
    for (const card of books.filter((b) => b.status !== "PUBLISHED")) {
      const b = await bookById(card.id);
      // a spare copy of a book already on sale stays hidden
      if (!b?.manuscript.trim() || onSale.has(titleKey(b.title))) { skipped.push(card.title); continue; }
      onSale.add(titleKey(b.title));
      await saveBook(a, b.id, { title: b.title, subtitle: b.subtitle ?? "", author: b.author, description: b.description ?? "", price: b.price ?? "", howToBuy: b.howToBuy ?? "", published: true }, ctx);
      done++;
    }
    refresh();
    return { done, skipped };
  }, "All books with a manuscript are now published.");
}

export async function generateCodesAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return action(guard, async (a, ctx) => {
    await generateBookCodes(a, String(form.get("bookId")), Number(form.get("count")), String(form.get("note") ?? ""), ctx);
    refresh();
  }, "Codes created. They are listed below.");
}
export async function downloadToggleAction(codeId: string, allowed: boolean) {
  return action(guard, async (a, ctx) => { await setDownloadAllowed(a, codeId, allowed, ctx); refresh(); }, allowed ? "Download switched on." : "Download switched off.");
}
export async function revokeCodeAction(codeId: string) {
  return action(guard, async (a, ctx) => { await revokeBookCode(a, codeId, ctx); refresh(); }, "Code revoked.");
}
