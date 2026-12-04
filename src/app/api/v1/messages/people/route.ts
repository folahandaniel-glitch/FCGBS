import { api } from "@/server/http";
import { directory, requireMessagesUser } from "@/server/services/messages";

export const GET = api({ auth: "any" }, async ({ req, actor }) => {
  await requireMessagesUser(actor!);
  return { people: await directory(actor!, (req.nextUrl.searchParams.get("q") ?? "").trim()) };
});
