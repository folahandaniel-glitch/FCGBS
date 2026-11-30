import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import Link from "next/link";
import { Award, CheckCircle2, Clock, GraduationCap } from "lucide-react";
import { Confirm } from "@/components/admin/row-actions";
import { requireLearnerPage } from "@/server/http";
import { allProgrammes, certificateProgrammes, selfState } from "@/server/services/selfservice";
import { chooseFreeCertificateAction, openAllAction, openProgrammeAction } from "../self-actions";

export const metadata: Metadata = { title: "Choose your free certificate" };
const TONES = ["from-royal-500 to-navy-800", "from-emerald-500 to-teal-700", "from-violet-500 to-violet-800", "from-amber-500 to-orange-700", "from-rose-500 to-rose-800", "from-sky-500 to-royal-700"];

export default async function StartPage() {
  const tx = await getWording("Student portal");
  const sess = await requireLearnerPage();
  const state = await selfState(sess.user.id);
  const open = state.cfg.openAll;
  const programmes = open ? await allProgrammes() : await certificateProgrammes();
  const free = state.enrolments.filter((e) => e.note === "SELF:FREE");
  return (
    <div className="space-y-6">
      <header className="rounded-3xl bg-gradient-to-br from-navy-900 via-royal-700 to-emerald-600 p-6 text-white shadow-card sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">{tx("Welcome,")}{" "}{sess.user.firstName}</p>
        <h1 className="mt-1 font-display text-3xl font-bold">{open ? tx("Start your studies — everything is open to you") : tx("Choose your free certificate programme")}</h1>
        <p className="mt-2 max-w-2xl text-white/90">{open ? tx("Your access code opens every course and every feature. Open a whole programme below, or open every course at once and study in any order.") : <>{tx("Your access code already opens every feature. Pick")}{" "}<strong>{tx("one certificate programme")}</strong>{" "}{tx("to study free of charge. Every other programme or course is yours to request — the school approves them after you contact the office on")}{" "}<strong className="text-gold-300">{state.cfg.approvalContact}</strong>.</>}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
          {open && <Confirm label={tx("Open ALL courses")} variant="primary" confirmVariant="primary" confirmLabel={tx("Open everything")} title={tx("Open every course?")} description={tx("All published courses are added to My courses for this semester. You can study in any order and drop any you do not need.")} run={async () => { "use server"; return openAllAction(); }} />}
          <Link href="/student/courses/explore" className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25">{tx("See all programmes and courses")}</Link>
          <Link href="/bible" className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25">{tx("Open the Bible Hub")}</Link>
        </div>
      </header>

      {!open && free.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
          <div><p className="font-bold text-emerald-900">{tx("You have chosen:")}{" "}{free.map((f) => f.programme).join(", ")}</p><p className="text-sm text-emerald-900/80">{tx("Open")}{" "}<Link className="font-semibold underline" href="/student/courses">{tx("My courses")}</Link>{" "}{tx("to begin. To study something more,")}{" "}<Link className="font-semibold underline" href="/student/courses/explore">{tx("send a request")}</Link>.</p></div>
        </div>
      )}

      <section aria-label={tx("Certificate programmes")}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {programmes.map((p, i) => {
            const mine = state.enrolments.some((e) => e.programmeId === p.id);
            return (
              <article key={p.id} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line">
                <div className={`bg-gradient-to-br ${TONES[i % TONES.length]} p-5 text-white`}>
                  <Award className="size-7 text-gold-200" aria-hidden />
                  <h2 className="mt-2 text-lg font-extrabold leading-snug">{p.name}</h2>
                  <p className="mt-1 flex flex-wrap gap-3 text-xs font-semibold text-white/85"><span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden /> {p.months}{" "}{tx("months")}</span><span className="inline-flex items-center gap-1"><GraduationCap className="size-3.5" aria-hidden /> {p.credits}{" "}{tx("credit units")}</span></p>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="flex-1 text-sm leading-relaxed text-ink/80">{p.description}</p>
                  <div className="mt-4">
                    {mine ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-bold text-emerald-800">{tx("Open — see My courses")}</p>
                      : open ? <Confirm label={tx("Open this programme")} variant="primary" confirmVariant="primary" confirmLabel={tx("Open it")} title={`Open ${p.name}?`} description={tx("Its core courses are added to My courses for this semester.")} run={async () => { "use server"; return openProgrammeAction(p.id); }} />
                      : state.freeLeft > 0 ? <Confirm label={tx("Choose this free programme")} variant="primary" confirmVariant="primary" confirmLabel={tx("Yes, choose it")} title={`Choose ${p.name}?`} description={tx("You can have one free certificate programme. After you choose, you cannot swap it; other programmes need approval from the school office.")} run={async () => { "use server"; return chooseFreeCertificateAction(p.id); }} />
                      : <Link href="/student/courses/explore" className="block rounded-xl bg-surface px-3 py-2 text-center text-sm font-bold text-royal-700 ring-1 ring-line hover:bg-royal-50">{tx("Request this programme")}</Link>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
