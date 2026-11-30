import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import { Hero, Section } from "@/components/site/blocks";
import { getContent, seoMetadata } from "@/server/services/content";
import { Markdown } from "@/components/markdown";
import { getPolicy } from "@/server/services/catalog";
import { Foundation } from "@/components/site/foundation";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("statementOfFaith"); }

export default async function FaithPage() {
  const tx = await getWording("Statement of Faith");
  const h = (await getContent("pageHeadings")).statementOfFaith;
  const p = await getPolicy("statement-of-faith");
  return (
    <>
      <Hero eyebrow={h.kicker} title={h.title}>{h.intro}</Hero>
      <Section tone="white">
        {p ? (
          <>
            <Markdown source={p.body} />
            <p className="mt-8 text-xs text-muted">{tx("Version")}{" "}{p.version}{" "}{tx("· effective")}{" "}{p.effectiveOn ?? "—"}{" "}{tx("· published under the authority of the Academic Board.")}</p>
          </>
        ) : <p className="text-muted">{tx("The Statement of Faith has not yet been published.")}</p>}
      </Section>
      <Foundation page="statementOfFaith" />
    </>
  );
}
