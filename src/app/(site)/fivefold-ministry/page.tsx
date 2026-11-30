import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import { Alert } from "@/components/ui/primitives";
import { Checklist, Hero, InfoCard, Section } from "@/components/site/blocks";
import { getContent, seoMetadata } from "@/server/services/content";
import { Foundation } from "@/components/site/foundation";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("fivefold"); }

export default async function FivefoldPage() {
  const tx = await getWording("Fivefold Ministry");
  const hero = (await getContent("pageHeroes")).fivefold;
  const f = await getContent("fivefold");
  return (
    <>
      <Hero eyebrow={hero.kicker} title={f.title}><span className="italic">{f.intro}</span></Hero>
      <Section tone="white"><Alert tone="info" title={tx("How FCGBS teaches the fivefold ministry")}>{f.principle}</Alert></Section>
      <Section title={tx("Five studies, one framework")}><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{f.functions.map((x) => <InfoCard key={x.name} title={x.name} text={x.text} />)}</div></Section>
      <Section title={tx("Biblical foundation")} tone="white"><Checklist items={f.foundations} /></Section>
      <Section title={tx("What students study")}><Checklist items={f.topics} /></Section>
      <Foundation page="fivefold" />
    </>
  );
}
