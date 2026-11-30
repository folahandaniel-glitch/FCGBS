import { getWording } from "@/server/services/content";
import { SubjectIcon } from "@/components/ui/subject-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Checklist, Hero, InfoCard, Section } from "@/components/site/blocks";
import { Alert, ButtonLink } from "@/components/ui/primitives";
import { getBrand } from "@/server/brand";
import { getContent, seoMetadata } from "@/server/services/content";
import { PartnerForm } from "./partner-form";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("partner"); }

export default async function PartnerPage() {
  const tx = await getWording("Partner pages");
  const [c, b] = await Promise.all([getContent("partner"), getBrand()]);
  return (
    <>
      <Hero eyebrow={c.kicker} title={c.title}>
        <p>{c.intro}</p>
        <p className="mt-3 italic text-gold-400">{c.scripture}</p>
        <div className="mt-6"><ButtonLink href="#join" variant="gold" size="lg">{c.homeButton}</ButtonLink></div>
      </Hero>
      <Section title={c.projectsTitle} subtitle={c.status} tone="white">
        <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {c.projects.map((p, i) => (
            <li key={p.slug} className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
              <span className="mb-3 flex items-center justify-between"><SubjectIcon title={p.title} size="lg" /><span className="text-xs font-bold text-gold-600">S/N {i + 1}</span></span>
              <h3 className="mt-1 text-lg font-bold text-navy-800">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{p.summary}</p>
              <Link href={`/partner/${p.slug}`} className="mt-auto pt-4 text-sm font-bold text-royal-700 hover:underline">{tx("Read the vision and partner →")}</Link>
            </li>
          ))}
        </ol>
      </Section>
      <Section title={c.mandateTitle}><div className="grid gap-4 md:grid-cols-2">{c.mandate.map((m) => <InfoCard key={m.title} title={m.title} text={m.text} />)}</div></Section>
      <Section title={c.hebraicTitle} subtitle={c.hebraicNote} tone="white"><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{c.hebraic.map((m) => <InfoCard key={m.title} title={m.title} text={m.text} />)}</div></Section>
      <Section title={c.waysTitle}><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{c.ways.map((w) => <InfoCard key={w.title} title={w.title} text={w.text} />)}</div></Section>
      <Section tone="white"><p className="max-w-3xl text-lg leading-relaxed text-navy-800">{c.charge}</p><p className="mt-4 max-w-3xl italic text-muted">{c.prayer}</p></Section>
      <Section title={c.accountabilityTitle}><Checklist items={c.accountability} /></Section>
      <Section tone="white">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div data-copyable className="space-y-4">
            <Alert tone="info" title={c.givingTitle}>{c.givingNote}</Alert>
            {c.givingAccounts.map((a) => <div key={a.label} className="rounded-2xl border border-line bg-surface p-4"><p className="font-bold text-navy-800">{a.label}</p><p className="whitespace-pre-line text-sm">{a.details}</p></div>)}
            <p className="text-sm"><span className="font-semibold">{tx("Phone:")}</span> <a className="text-royal-700 underline" href={`tel:${b.phone.replace(/\s/g, "")}`}>{b.phone}</a><br /><span className="font-semibold">{tx("Email:")}</span> <a className="break-all text-royal-700 underline" href={`mailto:${b.email}`}>{b.email}</a></p>
          </div>
          <PartnerForm c={c} />
        </div>
      </Section>
    </>
  );
}
