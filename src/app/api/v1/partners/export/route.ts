import { can } from "@/core/permissions";
import { getSession } from "@/server/http";
import { enquiriesCsv } from "@/server/services/partners";

export async function GET() {
  const s = await getSession();
  if (!s || s.mfaPending || !can(s.actor, "partners.manage")) return new Response("Not allowed", { status: 403 });
  return new Response(await enquiriesCsv(), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="partners.csv"', "cache-control": "no-store" } });
}
