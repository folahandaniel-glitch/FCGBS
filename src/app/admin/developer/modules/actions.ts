"use server";

import { revalidatePath } from "next/cache";
import { WORKSUITE_MODULES } from "@/core/worksuite";
import { audit } from "@/server/audit";
import { AppError } from "@/server/errors";
import { action, type ActionResult } from "@/server/http";
import { getSetting, putSetting } from "@/server/settings";
import { isDeveloper } from "@/server/services/developer";

/** Only the Developer switches Worksuite modules. Switching off hides a module and refuses its pages; its data is kept. */
export async function saveSwitchesAction(_: ActionResult | null, f: FormData) {
  return action({ role: "staff", perm: "super.accounts" }, async (a, ctx) => {
    if (!(await isDeveloper(a.id))) throw new AppError("FORBIDDEN", "Only the Developer can switch modules.");
    const before = await getSetting("worksuite");
    const next = Object.fromEntries(WORKSUITE_MODULES.map((m) => [m.key, f.get(m.key) === "on"]));
    await putSetting("worksuite", next, a.id);
    await audit({ actor: a, action: "developer.modules", entityType: "settings", entityId: "worksuite", metadata: { before, after: next } }, ctx);
    revalidatePath("/", "layout");
  }, "Switchboard saved.");
}
