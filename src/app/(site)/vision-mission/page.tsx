import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import { Checklist, Hero, InfoCard, Section } from "@/components/site/blocks";
import { getContent, seoMetadata } from "@/server/services/content";
import { Foundation } from "@/components/site/foundation";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("visionMission"); }

export default async function VisionPage() {
  const tx = await getWording("Vision and mission");
  const h = (await getContent("pageHeadings")).visionMission;
  const i = await getContent("identity");
  return (
    <>
      <Hero eyebrow={h.kicker} title={h.title}>{h.intro}</Hero>
      <Section title={tx("Our vision")} tone="white"><p className="max-w-3xl text-lg leading-relaxed text-ink/90">{i.vision}</p></Section>
      <Section title={tx("Our mission")} subtitle={tx("FCGBS exists to:")}><Checklist items={i.mission} /></Section>
      <Section title={tx("Core values")} tone="white">
        <div className="flex flex-wrap gap-2">
          {i.values.map((v) => <span key={v} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium text-navy-800">{v}</span>)}
        </div>
      </Section>
      <Section title={tx("What we emphasise")}><Checklist items={i.emphasis} /></Section>
      <Section title={tx("Academic philosophy")} subtitle={tx("Knowledge + Character + Spiritual Formation + Ministry Competence + Kingdom Service")} tone="white">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{i.philosophy.map((p) => <InfoCard key={p.title} title={p.title} text={p.text} />)}</div>
      </Section>
      <Foundation page="visionMission" />
    </>
  );
}
