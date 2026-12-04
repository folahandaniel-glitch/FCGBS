import { api, readJson } from "@/server/http";
import { AppError } from "@/server/errors";
import {
  access, deleteMessage, details, editMessage, forward, messages, pin, react, report, requireMessagesUser, sendText, setMuted, typing,
} from "@/server/services/messages";

/** One conversation: messages since `after` (or before `before`), with details when `info=1`. Members only. */
export const GET = api<{ id: string }>({ auth: "any" }, async ({ req, params, actor, ctx }) => {
  await requireMessagesUser(actor!);
  const a = await access(actor!, params.id, ctx);
  const sp = req.nextUrl.searchParams;
  const data = await messages(actor!, a, { after: sp.get("after"), before: sp.get("before") });
  return sp.get("info") === "1" ? { ...data, info: await details(actor!, a, ctx) } : data;
});

export const POST = api<{ id: string }>({ auth: "any" }, async ({ req, params, actor, ctx }) => {
  await requireMessagesUser(actor!);
  const a = await access(actor!, params.id, ctx);
  const b = (await readJson(req, 16_000)) as Record<string, unknown>;
  switch (b.op) {
    case "send": return sendText(actor!, a, { text: b.text, replyTo: b.replyTo }, ctx);
    case "edit": await editMessage(actor!, a, b.id, b.text, ctx); break;
    case "delete": await deleteMessage(actor!, a, b.id, ctx); break;
    case "react": await react(actor!, a, b.id, b.emoji); break;
    case "pin": await pin(actor!, a, b.id, b.on !== false); break;
    case "typing": await typing(actor!, a); break;
    case "forward": return forward(actor!, a, b.id, b.to, ctx);
    case "report": await report(actor!, a, b.id, b.reason, ctx); break;
    case "mute": await setMuted(actor!, a, b.on !== false); break;
    default: throw new AppError("VALIDATION", "Unknown action.");
  }
  return { done: true };
});
