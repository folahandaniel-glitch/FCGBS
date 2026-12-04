import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WORKSUITE_MODULES } from "@/core/worksuite";
import { ActionForm, CheckboxField, SubmitButton } from "@/components/ui/form";
import { Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { requireStaffPage } from "@/server/http";
import { getSetting } from "@/server/settings";
import { isDeveloper } from "@/server/services/developer";
import { saveSwitchesAction } from "./actions";

export const metadata: Metadata = { title: "Modules switchboard" };
export const dynamic = "force-dynamic";

export default async function SwitchboardPage() {
  const sess = await requireStaffPage("super.accounts");
  if (!(await isDeveloper(sess.user.id))) notFound();
  const sw = await getSetting("worksuite");
  return (
    <>
      <PageHeader eyebrow="Developer" title="Modules switchboard" description="Switch each Worksuite module on or off for everyone else. A module that is off disappears from the menus and its pages refuse to open; its records are kept and return when you switch it on. You keep access to switched-off modules." breadcrumbs={[{ href: "/admin/developer", label: "Developer console" }, { label: "Modules" }]} />
      <Card>
        <CardHeader title="Worksuite modules" />
        <ActionForm action={saveSwitchesAction} className="space-y-4 p-5">
          {WORKSUITE_MODULES.map((m) => <CheckboxField key={m.key} name={m.key} label={m.label} hint={m.description} defaultChecked={sw[m.key] !== false} />)}
          <SubmitButton>Save switchboard</SubmitButton>
        </ActionForm>
      </Card>
      <p className="mt-4 text-sm text-muted">Other features (online exams, community, library, research, alumni, payments …) are switched under Settings → Feature flags.</p>
    </>
  );
}
