import { afterAll, beforeAll, expect, it } from "vitest";
import { freshDb } from "../support/db";
import { seedStructure } from "@/server/seed";
import { createEnquiry, enquiriesCsv, listEnquiries } from "@/server/services/partners";

let close: () => Promise<void>;
beforeAll(async () => { const f = await freshDb(); close = f.close; await seedStructure(f.db); }, 120000);
afterAll(async () => { await close?.(); });

const good = { name: "Ada Partner", email: "ada@example.org", country: "Ghana", ways: ["Prayer partner"], message: "=HYPERLINK(1)", consent: "on" };

it("keeps a consented enquiry, refuses one without consent, and exports it safely", async () => {
  await expect(createEnquiry({ ...good, consent: "" }, {})).rejects.toThrow();
  await createEnquiry(good, {});
  const rows = await listEnquiries();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ country: "Ghana", status: "NEW", ways: "Prayer partner" });
  const csv = await enquiriesCsv();
  expect(csv).toContain('"S/N","Date"');
  expect(csv).toContain("\"'=HYPERLINK(1)\"");
});
