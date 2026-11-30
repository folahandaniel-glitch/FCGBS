"use server";

import { revalidatePath } from "next/cache";
import { action, type ActionResult } from "@/server/http";
import { deleteEnquiry, updateEnquiry } from "@/server/services/partners";

const guard = { role: "staff" as const, perm: "partners.manage" as const };

export async function updateEnquiryAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  return action(guard, async (a, ctx) => {
    await updateEnquiry(a, String(form.get("id")), String(form.get("status")), String(form.get("note") ?? ""), ctx);
    revalidatePath("/admin/sponsors");
  }, "Saved.");
}
export async function deleteEnquiryAction(id: string) {
  return action(guard, async (a, ctx) => { await deleteEnquiry(a, id, ctx); revalidatePath("/admin/sponsors"); }, "Deleted.");
}
