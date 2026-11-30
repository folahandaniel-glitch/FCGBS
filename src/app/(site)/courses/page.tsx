import { getWording } from "@/server/services/content";
import { SubjectIcon } from "@/components/ui/subject-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Hero, Section } from "@/components/site/blocks";
import { getContent, seoMetadata } from "@/server/services/content";
import { inputClass } from "@/components/ui/primitives";
import { listCourses, listDepartments } from "@/server/services/catalog";
import { Foundation } from "@/components/site/foundation";

export async function generateMetadata(): Promise<Metadata> { return seoMetadata("courses"); }

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ q?: string; dept?: string; level?: string }> }) {
  const tx = await getWording("Courses");
  const sp = await searchParams;
  const h = (await getContent("pageHeadings")).courses;
  const [courses, depts] = await Promise.all([listCourses({ q: sp.q?.slice(0, 60), dept: sp.dept, level: sp.level ? Number(sp.level) : undefined }), listDepartments()]);
  return (
    <>
      <Hero eyebrow={h.kicker} title={h.title}>{h.intro}</Hero>
      <Section tone="white">
        <form className="mb-6 grid gap-3 sm:grid-cols-[1fr_14rem_9rem_auto]" role="search">
          <input name="q" defaultValue={sp.q} placeholder={tx("Search courses…")} aria-label="Search courses" className={inputClass} />
          <select name="dept" defaultValue={sp.dept ?? ""} aria-label="Department" className={inputClass}><option value="">{tx("All departments")}</option>{depts.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}</select>
          <select name="level" defaultValue={sp.level ?? ""} aria-label="Level" className={inputClass}><option value="">{tx("All levels")}</option><option value="1">{tx("Level 1")}</option><option value="2">{tx("Level 2")}</option><option value="3">{tx("Level 3")}</option></select>
          <button className="h-11 rounded-xl bg-navy-800 px-5 text-sm font-semibold text-white hover:bg-navy-700">{tx("Search")}</button>
        </form>
        <p className="mb-3 text-sm text-muted">{courses.length}{" "}{tx("course")}{courses.length === 1 ? "" : "s"}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Link key={c.id} href={`/courses/${c.code}`} className="rounded-2xl border border-line bg-white p-4 shadow-card transition hover:shadow-lift">
              <p className="font-mono text-xs font-bold text-royal-700">{c.code} · {c.credits}{" "}{tx("credits · Level")}{" "}{c.levelRank}</p>
              <span className="mt-2 block"><SubjectIcon title={c.title} /></span>
              <h3 className="mt-1 font-bold text-navy-800">{c.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>
              <p className="mt-2 text-xs font-semibold text-gold-600">{c.department}</p>
            </Link>
          ))}
        </div>
        {courses.length === 0 && <p className="py-10 text-center text-muted">{tx("No courses match your search.")}</p>}
      </Section>
      <Foundation page="courses" />
    </>
  );
}
