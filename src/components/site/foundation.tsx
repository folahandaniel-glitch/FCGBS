import { getWording } from "@/server/services/content";
import { SubjectIcon } from "@/components/ui/subject-icon";
import type { FoundationPage } from "@/content/foundations";
import { getContent } from "@/server/services/content";

/** The page's biblical foundation, edited in Admin → Website content → Biblical foundations. */
export async function Foundation({ page }: { page: FoundationPage }) {
  const tx = await getWording("Shared");
  const block = (await getContent("foundations"))[page];
  if (!block?.passages?.length) return null;
  return (
    <section data-sec="plain" aria-labelledby={`foundation-${page}`}>
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-gold-600">{tx("Biblical foundation")}</p>
        <h2 id={`foundation-${page}`} className="mt-1 font-display text-2xl font-bold text-navy-800">{block.title}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {block.passages.map((p) => (
            <article key={p.reference} className="rounded-2xl border border-line bg-white p-5 shadow-card">
              <div className="flex items-center gap-3"><SubjectIcon title={p.text} /><h3 className="text-sm font-bold text-royal-700">{p.reference}</h3></div>
              <p className="mt-2 text-sm leading-relaxed text-ink/85">{p.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
