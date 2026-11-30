import { accessContact } from "@/server/gate";
import { api, getSession } from "@/server/http";
import { maySave } from "@/server/services/access";

/** The owner's contact line may be a whole sentence; the message only needs the number or address in it. */
const phone = (line: string) => /[+\d][\d ]{8,}\d/.exec(line)?.[0] ?? (line || "08067578112");

/** Whether this visitor may print or save. Signed-out visitors may not. */
export const GET = api({ auth: "none" }, async () => {
  const sess = await getSession();
  const user = sess && !sess.mfaPending ? sess.user : null;
  const { contact } = await accessContact();
  return { allowed: user ? await maySave(user.id, user.userType) : false, name: user ? `${user.firstName} ${user.lastName}` : "", contact: phone(contact) };
});
