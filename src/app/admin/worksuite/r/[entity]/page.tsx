import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/core/permissions";
import { entityDef, PRIORITIES, type EntityDef } from "@/core/worksuite";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Pagination, Table, Td, Th } from "@/components/ui/primitives";
import { listRecords, pickLists } from "@/server/services/worksuite/records";
import { createRecordAction } from "../../actions";
import { label, money, SectionTabs, SwitchedOff, wsPage, WsTabs } from "../../ws";
import { FieldInputs } from "../../fields";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ entity: string }> }): Promise<Metadata> {
  return { title: entityDef((await params).entity)?.plural ?? "Records" };
}

export default async function RecordsPage({ params, searchParams }: { params: Promise<{ entity: string }>; searchParams: Promise<{ status?: string; q?: string; page?: string; mine?: string; view?: string }> }) {
  const { entity } = await params;
  const def = entityDef(entity);
  if (!def) notFound();
  const { a, sw, dev, on } = await wsPage(def.module, [def.view, def.manage]);
  const mod = def.module;
  if (!on) return <><PageHeader eyebrow="Worksuite" title={def.plural} /><SwitchedOff label={def.plural} /></>;
  const sp = await searchParams;
  const data = await listRecords(a, entity, { status: sp.status, search: sp.q, page: Number(sp.page) || 1, mine: sp.mine === "1" });
  const manage = can(a, def.manage);
  const picks = manage || def.fields.some((f) => f.type === "parent") ? await pickLists([...new Set(def.fields.filter((f) => f.parentEntity).map((f) => f.parentEntity!))]) : { users: [], deps: [], parents: {} };
  const userName = new Map(picks.users.map((u) => [u.id, u.name])), parentName = new Map(Object.values(picks.parents).flat().map((p) => [p.id, p.name]));
  const listFields = def.fields.filter((f) => f.list).slice(0, 4);
  const show = (f: EntityDef["fields"][number], v: unknown) => (v == null || v === "" ? "" : f.type === "user" ? userName.get(String(v)) ?? "" : f.type === "parent" ? parentName.get(String(v)) ?? "" : f.type === "money" ? money(Number(v)) : String(v));
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ status: sp.status, q: sp.q, mine: sp.mine, view: sp.view, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const board = def.board && sp.view === "board";
  return (
    <>
      <PageHeader eyebrow={`Worksuite · ${mod === "crm" ? "CRM" : mod === "hr" ? "Human resources" : "Projects"}`} title={def.plural} description={def.help} />
      <WsTabs a={a} sw={sw} dev={dev} active={mod} />
      <SectionTabs module={mod} active={entity} extra={mod === "hr" ? [{ href: "/admin/worksuite/hr", label: "Staff directory", key: "dir" }, { href: "/admin/worksuite/hr/leave", label: "Leave", key: "leave" }] : []} />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={qs({ status: undefined, page: undefined })} className={`rounded-full px-3 py-1 ring-1 ring-line ${!sp.status ? "bg-navy-800 text-white" : "bg-white"}`}>All ({Object.values(data.counts).reduce((x, y) => x + y, 0)})</Link>
        {def.statuses.map((st) => <Link key={st} href={qs({ status: st, page: undefined })} className={`rounded-full px-3 py-1 ring-1 ring-line ${sp.status === st ? "bg-navy-800 text-white" : "bg-white"}`}>{label(st)} ({data.counts[st] ?? 0})</Link>)}
        <Link href={qs({ mine: sp.mine === "1" ? undefined : "1", page: undefined })} className="ml-auto rounded-full bg-white px-3 py-1 ring-1 ring-line">{sp.mine === "1" ? "Everyone's" : "Mine only"}</Link>
        {def.board && <Link href={qs({ view: board ? undefined : "board" })} className="rounded-full bg-white px-3 py-1 ring-1 ring-line">{board ? "List view" : "Board view"}</Link>}
        <form className="flex gap-2"><input name="q" defaultValue={sp.q} placeholder="Search" aria-label="Search" className="rounded-lg border border-line px-3 py-1.5" />{sp.status && <input type="hidden" name="status" value={sp.status} />}<button className="rounded-lg bg-royal-600 px-3 py-1.5 font-semibold text-white">Search</button></form>
      </div>

      {board ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {def.statuses.map((st) => (
            <div key={st} className="w-64 shrink-0 rounded-2xl bg-slate-50 p-2 ring-1 ring-line">
              <p className="px-1 pb-2 text-xs font-bold uppercase text-muted">{label(st)}</p>
              {data.rows.filter((x) => x.r.status === st).map(({ r, assignee }) => (
                <Link key={r.id} href={`/admin/worksuite/r/${entity}/${r.id}`} className="mb-2 block rounded-xl bg-white p-3 text-sm shadow-sm ring-1 ring-line hover:ring-royal-300">
                  <span className="block text-xs text-muted">{r.ref}</span><span className="font-semibold">{r.title}</span>
                  {(assignee || r.dueDate || r.amountMinor != null) && <span className="mt-1 block text-xs text-muted">{[assignee, r.dueDate, r.amountMinor != null ? money(r.amountMinor) : ""].filter(Boolean).join(" · ")}</span>}
                </Link>
              ))}
            </div>
          ))}
        </div>
      ) : data.rows.length ? (
        <Card>
          <Table>
            <thead><tr><Th>Reference</Th><Th>{def.titleLabel ?? "Title"}</Th>{listFields.map((f) => <Th key={f.name}>{f.label}</Th>)}{def.amountLabel && <Th>{def.amountLabel}</Th>}{def.dueLabel && <Th>{def.dueLabel}</Th>}<Th>Status</Th></tr></thead>
            <tbody>
              {data.rows.map(({ r }) => (
                <tr key={r.id}>
                  <Td className="whitespace-nowrap text-xs"><Link href={`/admin/worksuite/r/${entity}/${r.id}`} className="font-bold text-royal-700 underline">{r.ref}</Link></Td>
                  <Td>{r.title}{r.priority !== "normal" && <Badge tone={r.priority === "urgent" ? "red" : r.priority === "high" ? "amber" : "neutral"} className="ml-2">{r.priority}</Badge>}</Td>
                  {listFields.map((f) => <Td key={f.name} className="text-sm">{show(f, (r.data as Record<string, unknown>)[f.name])}</Td>)}
                  {def.amountLabel && <Td className="whitespace-nowrap text-sm">{money(r.amountMinor)}</Td>}
                  {def.dueLabel && <Td className="whitespace-nowrap text-sm">{r.dueDate ?? ""}</Td>}
                  <Td><Badge tone={["won", "converted", "done", "completed", "achieved", "approved", "active", "accepted", "effective", "verified", "complete", "resolved", "settled"].includes(r.status) ? "green" : ["lost", "cancelled", "rejected", "declined", "missed", "ended"].includes(r.status) ? "red" : "blue"}>{label(r.status)}</Badge></Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {data.amount != null && <p className="border-t border-line px-5 py-3 text-right text-sm font-semibold">Total {def.amountLabel?.replace(" (₦)", "").toLowerCase()}: {money(data.amount)}</p>}
          <div className="p-4"><Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={(p) => qs({ page: String(p) })} /></div>
        </Card>
      ) : (
        <EmptyState title={`No ${def.plural.toLowerCase()} yet`} description={manage ? "Add the first one below." : undefined} />
      )}

      {manage && (
        <Card className="mt-6">
          <CardHeader title={`New ${def.label.toLowerCase()}`} description={`A reference number (${def.prefix}-…) is issued automatically. It starts as “${label(def.statuses[0])}”.`} />
          <ActionForm action={createRecordAction} className="grid gap-4 p-5 sm:grid-cols-2">
            <input type="hidden" name="_entity" value={entity} />
            <TextField label={def.titleLabel ?? "Title"} name="title" required className="sm:col-span-2" />
            <FieldInputs def={def} picks={picks} />
            {def.amountLabel && <TextField label={def.amountLabel} name="amount" inputMode="decimal" />}
            {def.dueLabel && <TextField label={def.dueLabel} name="dueDate" type="date" />}
            <SelectField label="Priority" name="priority" defaultValue="normal" options={PRIORITIES.map((p) => ({ value: p, label: label(p) }))} />
            <div className="sm:col-span-2"><SubmitButton>Save</SubmitButton></div>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
