import Link from "next/link";
import { can, type Permission } from "@/core/permissions";
import { entitiesOf, WORKSUITE_MODULES, type WorksuiteModuleKey } from "@/core/worksuite";
import { Alert } from "@/components/ui/primitives";
import { requireStaffPage } from "@/server/http";
import { getSetting } from "@/server/settings";
import { isDeveloper } from "@/server/services/developer";
import type { Actor } from "@/server/audit";

/** Page guard for every Worksuite page: staff session, the module's switch, and (when given) one of the permissions. */
export async function wsPage(module: WorksuiteModuleKey | null, perms?: Permission[]) {
  const s = await requireStaffPage(perms);
  const [sw, dev] = await Promise.all([getSetting("worksuite"), isDeveloper(s.user.id)]);
  const on = !module || sw[module] !== false || dev;
  return { s, a: s.actor, on, dev, sw };
}

export function SwitchedOff({ label }: { label: string }) {
  return <Alert tone="warning" title={`${label} is switched off`}>The Developer has switched this module off. Its records are kept and come back when it is switched on again.</Alert>;
}

/** The module menu shown on top of every Worksuite page (each module with its own sections). */
export function WsTabs({ a, sw, dev, active }: { a: Actor; sw: Record<string, boolean>; dev: boolean; active: string }) {
  const links: { href: string; label: string; key: string }[] = [{ href: "/admin/worksuite", label: "Overview", key: "overview" }, { href: "/admin/worksuite/me", label: "My HR & payslips", key: "me" }];
  for (const m of WORKSUITE_MODULES) {
    if (sw[m.key] === false && !dev) continue;
    if (!m.perms.some((p) => can(a, p))) continue;
    links.push({ href: m.home, label: m.label.replace(" (HRMS)", ""), key: m.key });
  }
  return (
    <nav aria-label="Worksuite modules" className="mb-5 flex flex-wrap gap-2">
      {links.map((l) => (
        <Link key={l.key} href={l.href} aria-current={active === l.key ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${active === l.key ? "bg-navy-800 text-white ring-navy-800" : "bg-white text-navy-800 ring-line hover:bg-royal-50"}`}>{l.label}</Link>
      ))}
    </nav>
  );
}

/** Sections inside a records module (e.g. CRM: Enquiries, Pipeline, Follow-ups ...). */
export function SectionTabs({ module, active, extra = [] }: { module: WorksuiteModuleKey; active: string; extra?: { href: string; label: string; key: string }[] }) {
  const items = [...extra, ...entitiesOf(module).map((e) => ({ href: `/admin/worksuite/r/${e.key}`, label: e.plural, key: e.key }))];
  return (
    <div className="mb-4 flex flex-wrap gap-1.5 border-b border-line pb-3">
      {items.map((i) => <Link key={i.key} href={i.href} className={`rounded-lg px-3 py-1.5 text-sm ${active === i.key ? "bg-royal-100 font-bold text-royal-800" : "text-muted hover:bg-slate-50"}`}>{i.label}</Link>)}
    </div>
  );
}

export const money = (minor: number | null | undefined) => (minor == null ? "" : `₦${(Number(minor) / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const label = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
