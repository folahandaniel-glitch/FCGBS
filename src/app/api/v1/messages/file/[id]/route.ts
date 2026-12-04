import { api } from "@/server/http";
import { fileFor, requireMessagesUser } from "@/server/services/messages";

/** Attachment download: members of a conversation carrying it, the Developer, and moderators for reported messages. */
export const GET = api<{ id: string }>({ auth: "any" }, async ({ req, params, actor }) => {
  await requireMessagesUser(actor!);
  const f = await fileFor(actor!, params.id);
  if (!f) return new Response("Not found", { status: 404 });
  const inline = f.kind === "image" || f.kind === "audio" || (f.kind === "pdf" && req.nextUrl.searchParams.get("view") === "1");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "content-type": String(f.mime),
      "content-length": String(f.size),
      "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(String(f.name))}`,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      // Browsers' PDF viewers do not run under a sandbox policy; PDFs are checked for scripts on upload.
      ...(f.kind === "pdf" ? {} : { "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" }),
    },
  });
});
