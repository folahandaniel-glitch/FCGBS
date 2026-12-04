import { api } from "@/server/http";
import { inbox, prepareFor, requireMessagesUser } from "@/server/services/messages";

/** The signed-in user's conversations with unread counts. Also keeps automatic group membership current. */
export const GET = api({ auth: "any" }, async ({ actor }) => {
  await requireMessagesUser(actor!);
  await prepareFor(actor!);
  return inbox(actor!);
});
