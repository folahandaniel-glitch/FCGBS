import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Checklist, Hero, Prose, Section } from "@/components/site/blocks";
import { Alert } from "@/components/ui/primitives";
import { getContent } from "@/server/services/content";
import { PartnerForm } from "../partner-form";

type Props = { params: Promise<{ slug: string }> };
const find = async (params: Props["params"]) => {
  const slug = (await params).slug;
  const c = await getContent("partner");
  return { c, p: c.projects.find((x) => x.slug === slug) };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { p } = await find(params);
  if (!p) return { title: "Partner With Us" };
  const title = `Sponsor: ${p.title}`, url = `/partner/${p.slug}`;
  return { title, description: p.summary, alternates: { canonical: url }, openGraph: { title, description: p.summary, url, type: "article" } };
}

export default async function ProjectPage({ params }: Props) {
  const tx = await getWording("Partner pages");
  const { c, p } = await find(params);
  if (!p) notFound();
  return (
    <>
      <Hero eyebrow={c.kicker} title={p.title}><p>{p.summary}</p><p className="mt-3 italic text-gold-400">{p.scripture}</p></Hero>
      <Section tone="white"><Prose paragraphs={p.teaching} /></Section>
      <Section title={tx("What is needed")}><Checklist items={p.needs} /><div className="mt-6"><Alert tone="info">{c.status}</Alert></div></Section>
      <Section tone="white">
        <div className="mx-auto max-w-3xl space-y-4"><Alert tone="info" title={c.givingTitle}>{c.givingNote}</Alert><PartnerForm c={c} project={p.title} />
          <p><Link href="/partner" className="font-bold text-royal-700 underline">{tx("← All projects")}</Link></p></div>
      </Section>
    </>
  );
}
