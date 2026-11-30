import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { freshDb } from "../support/db";
import { backfillBooks, seedStructure } from "@/server/seed";
import { getDb } from "@/server/db";
import * as s from "@/server/db/schema";

let close: () => Promise<void>;
beforeAll(async () => { const f = await freshDb(); close = f.close; await seedStructure(f.db); }, 120000);
afterAll(async () => { await close?.(); });

it("reprices every existing book once, then keeps the owner's own price", async () => {
  const db = getDb();
  await db.delete(s.settings).where(eq(s.settings.key, "bookPrice2500b"));
  const [{ id }] = await db.insert(s.books).values({ slug: "priced", title: "Spiritual Warfare", author: "A", manuscript: "# One\n\nText.", price: "₦5,000" }).returning({ id: s.books.id });
  const price = async () => (await db.select({ p: s.books.price }).from(s.books).where(eq(s.books.id, id)))[0].p;
  await backfillBooks(db);
  expect(await price()).toBe("₦2,500");
  await db.update(s.books).set({ price: "₦3,000" }).where(eq(s.books.id, id));
  await backfillBooks(db);
  expect(await price()).toBe("₦3,000");
});
