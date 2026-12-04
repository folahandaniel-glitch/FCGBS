import { api } from "@/server/http";
import { requireMessagesUser, search } from "@/server/services/messages";

/** Searches the user's own conversations only. */
export const GET = api({ auth: "any" }, async ({ req, actor }) => {
  await requireMessagesUser(actor!);
  return { results: await search(actor!, req.nextUrl.searchParams.get("q") ?? "") };
});
