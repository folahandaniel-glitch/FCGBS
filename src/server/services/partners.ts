import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { ENQUIRY_STATUSES, csvCell } from "@/core/partners";
import { getDb } from "../db";
import * as s from "../db/schema";
import { audit, type Actor, type ReqCtx } from "../audit";
import { AppError } from "../errors";
import { getSetting } from "../settings";
import { queueEmail } from "./notifications";

const optional = (max: number) => z.string().trim().max(max).optional();
export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(160),
  phone: optional(40),
  country: z.string().trim().min(2, "Enter your country.").max(80),
  organisation: optional(120),
  ways: z.array(z.string().max(60)).max(10).default([]),
  project: optional(120),
  message: optional(3000),
  consent: z.literal("on", { message: "Please tick the box so that we may reply to you." }),
});

export async function createEnquiry(input: unknown, ctx: ReqCtx) {
  const d = enquirySchema.parse(input);
  const [row] = await getDb().insert(s.partnerEnquiries).values({ name: d.name, email: d.email, phone: d.phone || null, country: d.country, organisation: d.organisation || null, ways: d.ways.join(", "), project: d.project || null, message: d.message || null }).returning({ id: s.partnerEnquiries.id });
  const to = (await getSetting("institution")).email;
  // the details stay in the BackEnd; the email only says that someone is waiting
  await queueEmail(to, "[Partnership] A new enquiry has arrived", `A new partnership enquiry from ${d.country} is waiting in the BackEnd under Partners & sponsors.`);
  await audit({ action: "partner.enquiry", entityType: "partner_enquiry", entityId: row.id, summary: d.country }, ctx);
  return row.id;
}

export const listEnquiries = () => getDb().select().from(s.partnerEnquiries).orderBy(desc(s.partnerEnquiries.createdAt)).limit(2000);

export async function updateEnquiry(actor: Actor, id: string, status: string, note: string, ctx: ReqCtx) {
  if (!(ENQUIRY_STATUSES as readonly string[]).includes(status)) throw new AppError("VALIDATION", "Choose a status.");
  const rows = await getDb().update(s.partnerEnquiries).set({ status, note: note.trim().slice(0, 1000) || null, updatedAt: new Date() }).where(eq(s.partnerEnquiries.id, id)).returning({ id: s.partnerEnquiries.id });
  if (!rows.length) throw new AppError("NOT_FOUND", "That enquiry no longer exists.");
  await audit({ actor, action: "partner.updated", entityType: "partner_enquiry", entityId: id, summary: status }, ctx);
}

export async function deleteEnquiry(actor: Actor, id: string, ctx: ReqCtx) {
  await getDb().delete(s.partnerEnquiries).where(eq(s.partnerEnquiries.id, id));
  await audit({ actor, action: "partner.deleted", entityType: "partner_enquiry", entityId: id }, ctx);
}

export async function enquiriesCsv() {
  const head = ["S/N", "Date", "Name", "Email", "Phone", "Country", "Organisation", "Ways", "Project", "Message", "Status", "Note"];
  const rows = (await listEnquiries()).map((e, i) => [i + 1, e.createdAt.toISOString().slice(0, 10), e.name, e.email, e.phone, e.country, e.organisation, e.ways, e.project, e.message, e.status, e.note]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
