import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { retireDuplicateBooks, seedStructure } from "@/server/seed";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";
import { allBooks, publishedBooks } from "@/server/services/books";

let close: () => Promise<void>;
beforeAll(async () => { const f = await freshDb(); close = f.close; await seedStructure(f.db); }, 120000);
afterAll(async () => { await close?.(); });

it("keeps one listing of each book, alphabetically, and moves its codes to it", async () => {
  const db = getDb();
  const add = async (slug: string, title: string) => (await db.insert(s.books).values({ slug, title, author: "A", manuscript: "# One\\n\\nText.", status: "PUBLISHED" }).returning({ id: s.books.id }))[0].id;
  const full = await add("t", "Theology, Church Management and Administration");
  const hyphen = await add("t-2", "Theology-Church-Management-and-Administration");
  await add("theology-source", "theology-source");
  await add("alone", "The Altar and the Home");
  await db.insert(s.bookCodes).values({ bookId: hyphen, codeHash: "h1", codeEnc: "e1" });
  await retireDuplicateBooks(db);
  const onSale = await db.select({ slug: s.books.slug }).from(s.books).where(eq(s.books.status, "PUBLISHED"));
  expect(onSale.map((b) => b.slug).sort()).toEqual(["alone", "t"]);
  expect((await db.select({ b: s.bookCodes.bookId }).from(s.bookCodes))[0].b).toBe(full);
  expect((await db.select().from(s.books)).length).toBe(4);
  expect((await allBooks()).map((b) => b.title)).toEqual(["The Altar and the Home", "Theology, Church Management and Administration"]);
  // a spare switched back on is still listed only once, and the next deploy archives it again
  await db.update(s.books).set({ status: "PUBLISHED" }).where(eq(s.books.id, hyphen));
  expect((await publishedBooks()).map((b) => b.slug)).toEqual(["alone", "t"]);
  await retireDuplicateBooks(db);
  expect((await db.select({ s: s.books.status }).from(s.books).where(eq(s.books.id, hyphen)))[0].s).toBe("ARCHIVED");
});
