import { api } from "@/server/http";
import { AppError } from "@/server/errors";
import { prepareAttachment } from "@/server/attachments";
import { access, requireMessagesUser, sendFile } from "@/server/services/messages";

export const maxDuration = 60;
// Vercel accepts request bodies up to about 4.5 MB; every attachment must end up at 2 MB or less.
const MAX_UPLOAD = 4_400_000;
const TOO_BIG = "This file is too large to upload (over 4.4 MB). Attachments must end up at 2 MB or less.";

/** Attachment or voice note: checked, optimised without loss where needed, and refused with a reason if it cannot fit 2 MB. */
export const POST = api<{ id: string }>({ auth: "any" }, async ({ req, params, actor, ctx }) => {
  await requireMessagesUser(actor!);
  const a = await access(actor!, params.id, ctx);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 100_000) throw new AppError("VALIDATION", TOO_BIG);
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION", "Choose a file.");
  if (file.size > MAX_UPLOAD) throw new AppError("VALIDATION", TOO_BIG);
  const voice = fd.get("voice") === "1";
  const name = voice ? `voice-note.${(file.name.split(".").pop() || "webm").toLowerCase()}` : file.name;
  const p = await prepareAttachment(name, Buffer.from(await file.arrayBuffer()), { voiceNote: voice });
  if (!p.ok) throw new AppError("VALIDATION", p.error);
  const duration = voice ? Math.max(0, Math.min(600, Math.round(Number(fd.get("duration")) || 0))) : null;
  const r = await sendFile(actor!, a, { data: p.data, name: p.name, mime: p.mime, kind: p.kind, size: p.finalSize, originalSize: p.originalSize, method: p.method, voice, duration }, String(fd.get("caption") ?? ""), fd.get("replyTo"), ctx);
  return { ...r, originalSize: p.originalSize, finalSize: p.finalSize, method: p.method, compressed: p.finalSize !== p.originalSize };
});
