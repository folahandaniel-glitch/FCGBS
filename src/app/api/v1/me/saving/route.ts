import { accessContact } from "@/server/gate";
import { api, getSession } from "@/server/http";
import { maySave } from "@/server/services/access";

/** Whether this visitor may print or save. Signed-out visitors may not. */
export const GET = api({ auth: "none" }, async () => {
  const sess = await getSession();
  const user = sess && !sess.mfaPending ? sess.user : null;
  const { contact } = await accessContact();
  return { allowed: user ? await maySave(user.id, user.userType) : false, name: user ? `${user.firstName} ${user.lastName}` : "", contact: contact || "08067578112" };
});
