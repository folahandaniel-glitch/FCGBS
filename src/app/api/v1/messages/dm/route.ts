import { api, readJson } from "@/server/http";
import { openDirect, requireMessagesUser } from "@/server/services/messages";

/** Opens (or finds) a private chat, if the college's policy allows it. */
export const POST = api({ auth: "any" }, async ({ req, actor }) => {
  await requireMessagesUser(actor!);
  const b = (await readJson(req, 2_000)) as { userId?: string };
  return { id: await openDirect(actor!, b.userId) };
});
