import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { nameSpiritualWarfarePart1, seedStructure } from "@/server/seed";
import { bookKey } from "@/core/books";
import { publishedBooks } from "@/server/services/books";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";

let close: () => Promise<void>;
beforeAll(async () => { const f = await freshDb(); close = f.close; await seedStructure(f.db); }, 120000);
afterAll(async () => { await close?.(); });

it("names the first series Part 1, once, and lists its volumes in order", async () => {
  const db = getDb();
  const add = (n: number) => db.insert(s.books).values({ slug: `v${n}`, title: `Spiritual Warfare Volume ${n} - Title`, author: "A", manuscript: `# Introduction\n\nVolume ${n}: Title\n\nText.`, status: "PUBLISHED" });
  await add(2); await add(1);
  await nameSpiritualWarfarePart1(db);
  await nameSpiritualWarfarePart1(db);
  expect((await publishedBooks()).map((b) => b.title)).toEqual(["Spiritual Warfare Part 1, Volume 1 - Title", "Spiritual Warfare Part 1, Volume 2 - Title"]);
  expect((await db.select({ m: s.books.manuscript }).from(s.books).where(eq(s.books.slug, "v1")))[0].m).toContain("Part 1, Volume 1: Title");
  expect(bookKey("Spiritual-Warfare-Volume-1-Title")).toBe(bookKey("Spiritual Warfare Part 1, Volume 1 - Title"));
  expect(bookKey("Spiritual Warfare Part 2, Volume 1 - Title")).not.toBe(bookKey("Spiritual Warfare Part 1, Volume 1 - Title"));
});
