import { AppError } from "@/server/errors";
import { api } from "@/server/http";
import { audit } from "@/server/audit";
import { getBrand } from "@/server/brand";
import { rateLimit } from "@/server/rate-limit";
import { bookBySlug, ownership } from "@/server/services/books";
import { bookDocx, bookPdf } from "@/server/services/book-export";
import { EXPORT_TYPES } from "@/server/services/export";
import { maySave, SAVE_DENIED } from "@/server/services/access";

export const dynamic = "force-dynamic";

/** A watermarked copy, only for a buyer whose download the Super Admin switched on (or a Super Admin). */
export const GET = api<{ slug: string }>({ auth: "any", access: false }, async ({ req, params, actor, ctx }) => {
  const book = await bookBySlug(params.slug);
  if (!book || !actor) throw new AppError("NOT_FOUND", "Not found.");
  // the buyer needs either the per-book download switch or a download code
  const owned = await ownership(actor.id, book.id);
  if (actor.userType !== "SUPER_ADMIN" && !(owned && (owned.download || (await maySave(actor.id, actor.userType))))) throw new AppError("FORBIDDEN", SAVE_DENIED);
  const format = req.nextUrl.searchParams.get("format") === "docx" ? "docx" : "pdf";
  await rateLimit("export", actor.id, ctx);
  const brand = await getBrand();
  const copy = { title: book.title, subtitle: book.subtitle, author: book.author, manuscript: book.manuscript, school: brand.name, licensee: actor.name };
  const bytes = await (format === "pdf" ? bookPdf(copy) : bookDocx(copy));
  await audit({ actor, action: "book.downloaded", entityType: "book", entityId: book.id, summary: `${book.title} (${format})` }, ctx);
  return new Response(new Uint8Array(bytes), { headers: { "content-type": EXPORT_TYPES[format].mime, "content-disposition": `attachment; filename="${book.slug}.${EXPORT_TYPES[format].ext}"`, "cache-control": "private, no-store" } });
});
