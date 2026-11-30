import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubPage } from "@/components/site/hub-page";
import { getBrand } from "@/server/brand";
import { getContent, seoMetadata } from "@/server/services/content";
import { Foundation } from "@/components/site/foundation";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("kingdomEnterprise"); }

export default async function KingdomHub() {
  const [b, c] = await Promise.all([getBrand(), getContent("kingdomEnterprise")]);
  if (!b.flags.kingdomHub) notFound();
  return (
    <>
      <HubPage title={c.title} intro={c.intro} principles={c.principles} pathways={c.pathways} note={c.caution} category="KINGDOM_ENTERPRISE" hub="KINGDOM_ENTERPRISE" />
      <Foundation page="kingdomEnterprise" />
    </>
  );
}
