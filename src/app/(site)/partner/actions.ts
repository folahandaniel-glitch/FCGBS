"use server";

import { toPublicError } from "@/server/errors";
import { reqCtx, type ActionResult } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { getContent } from "@/server/services/content";
import { createEnquiry } from "@/server/services/partners";

export async function partnerAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const ctx = await reqCtx();
    await rateLimit("partner", ctx.ip ?? "unknown", ctx);
    const message = (await getContent("partner")).success;
    // a filled hidden box means a robot: say thank you and keep nothing
    if (form.get("website")) return { ok: true, message };
    const text = (k: string) => form.get(k)?.toString() ?? "";
    await createEnquiry({ name: text("name"), email: text("email"), phone: text("phone"), country: text("country"), organisation: text("organisation"), ways: form.getAll("ways").map(String), project: text("project"), message: text("message"), consent: text("consent") }, ctx);
    return { ok: true, message };
  } catch (e) {
    const p = toPublicError(e);
    return { ok: false, error: p.message, fields: p.fields };
  }
}
