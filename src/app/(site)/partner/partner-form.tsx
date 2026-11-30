import { getWording } from "@/server/services/content";
import { ActionForm, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { inputClass } from "@/components/ui/primitives";
import type { PARTNER } from "@/content/partner";
import { partnerAction } from "./actions";

export async function PartnerForm({ c, project }: { c: typeof PARTNER; project?: string }) {
  const tx = await getWording("Partner pages");
  return (
    <div id="join" className="scroll-mt-32 rounded-3xl bg-white p-6 shadow-card ring-1 ring-line sm:p-8">
      <h2 className="font-display text-2xl font-bold text-navy-800">{c.formTitle}</h2>
      <p className="mt-2 text-sm text-muted">{c.formIntro}</p>
      <ActionForm action={partnerAction} resetOnSuccess className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={tx("Your name")} name="name" required autoComplete="name" />
          <TextField label={tx("Email")} name="email" type="email" required autoComplete="email" />
          <TextField label={tx("Phone or WhatsApp (optional)")} name="phone" autoComplete="tel" />
          <TextField label={tx("Country")} name="country" required autoComplete="country-name" />
          <TextField label={tx("Church or organisation (optional)")} name="organisation" autoComplete="organization" />
          <label className="text-sm font-semibold text-navy-800">{tx("Project of interest")}
            <select name="project" defaultValue={project ?? ""} className={`${inputClass} mt-1.5`}><option value="">{tx("Where the need is greatest")}</option>{c.projects.map((p) => <option key={p.slug} value={p.title}>{p.title}</option>)}</select>
          </label>
        </div>
        <fieldset><legend className="text-sm font-semibold text-navy-800">{tx("How would you like to partner?")}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">{c.ways.map((w) => <label key={w.title} className="flex items-center gap-2 text-sm"><input type="checkbox" name="ways" value={w.title} className="size-4" />{w.title}</label>)}</div>
        </fieldset>
        <TextAreaField label={tx("Message (optional)")} name="message" rows={4} />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" required className="mt-1 size-4" /><span>{c.consent}</span></label>
        <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
        <SubmitButton pendingText={tx("Sending…")}>{tx("Send")}</SubmitButton>
      </ActionForm>
    </div>
  );
}
