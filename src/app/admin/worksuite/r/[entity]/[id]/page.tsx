import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/core/permissions";
import { CHART, entityDef, PRIORITIES } from "@/core/worksuite";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui/primitives";
import { getDb } from "@/server/db";
import { getRecord, pickLists } from "@/server/services/worksuite/records";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { archiveRecordAction, commentRecordAction, convertLeadAction, moveRecordAction, postExpenseAction, updateRecordAction } from "../../../actions";
import { FieldInputs } from "../../../fields";
import { label, money, SwitchedOff, wsPage, WsTabs } from "../../../ws";

export const metadata: Metadata = { title: "Record" };
export const dynamic = "force-dynamic";

export default async function RecordPage({ params }: { params: Promise<{ entity: string; id: string }> }) {
  const { entity, id } = await params;
  const def = entityDef(entity);
  if (!def || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { a, sw, dev, on } = await wsPage(def.module, [def.view, def.manage]);
  if (!on) return <SwitchedOff label={def.plural} />;
  const x = await getRecord(a, id);
  if (!x || x.r.entity !== entity) notFound();
  const { r, events, children, canManage } = x;
  const picks = await pickLists([...new Set(def.fields.filter((f) => f.parentEntity).map((f) => f.parentEntity!))]);
  const userName = new Map(picks.users.map((u) => [u.id, u.name])), parentName = new Map(Object.values(picks.parents).flat().map((p) => [p.id, p.name]));
  const data = r.data as Record<string, unknown>;
  const next = def.flow[r.status] ?? [];
  const posted = entity === "project_expense" ? (await getDb().select({ no: s.wsJournals.no }).from(s.wsJournals).where(and(eq(s.wsJournals.source, "project_expense"), eq(s.wsJournals.sourceId, r.id))))[0] : undefined;
  return (
    <>
      <PageHeader eyebrow={`${def.label} · ${r.ref}`} title={r.title} breadcrumbs={[{ href: "/admin/worksuite", label: "Worksuite" }, { href: `/admin/worksuite/r/${entity}`, label: def.plural }, { label: r.ref }]}
        actions={<Badge tone="blue">{label(r.status)}</Badge>} />
      <WsTabs a={a} sw={sw} dev={dev} active={def.module} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" />
            <dl className="grid gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-2">
              {def.fields.map((f) => {
                const v = data[f.name];
                if (v == null || v === "") return null;
                const shown = f.type === "user" ? userName.get(String(v)) : f.type === "parent" ? <Link className="text-royal-700 underline" href={`/admin/worksuite/r/${f.parentEntity}/${v}`}>{parentName.get(String(v)) ?? "Open"}</Link> : f.type === "department" ? picks.deps.find((d) => d.id === v)?.name : String(v);
                return <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}><dt className="text-xs font-bold uppercase text-muted">{f.label}</dt><dd className="mt-0.5 whitespace-pre-wrap">{shown}</dd></div>;
              })}
              {def.amountLabel && r.amountMinor != null && <div><dt className="text-xs font-bold uppercase text-muted">{def.amountLabel}</dt><dd>{money(r.amountMinor)}</dd></div>}
              {def.dueLabel && r.dueDate && <div><dt className="text-xs font-bold uppercase text-muted">{def.dueLabel}</dt><dd>{r.dueDate}</dd></div>}
              <div><dt className="text-xs font-bold uppercase text-muted">Priority</dt><dd>{label(r.priority)}</dd></div>
            </dl>
          </Card>

          {children.length > 0 && (
            <Card>
              <CardHeader title="Linked records" />
              <Table>
                <thead><tr><Th>Reference</Th><Th>Type</Th><Th>Title</Th><Th>Status</Th></tr></thead>
                <tbody>{children.map((c) => <tr key={c.id}><Td><Link className="font-bold text-royal-700 underline" href={`/admin/worksuite/r/${c.entity}/${c.id}`}>{c.ref}</Link></Td><Td>{entityDef(c.entity)?.label}</Td><Td>{c.title}</Td><Td>{label(c.status)}</Td></tr>)}</tbody>
              </Table>
            </Card>
          )}

          {canManage && (
            <Card>
              <CardHeader title="Edit" />
              <ActionForm action={updateRecordAction} className="grid gap-4 p-5 sm:grid-cols-2">
                <input type="hidden" name="_id" value={r.id} />
                <TextField label={def.titleLabel ?? "Title"} name="title" required defaultValue={r.title} className="sm:col-span-2" />
                <FieldInputs def={def} picks={picks} values={data} />
                {def.amountLabel && <TextField label={def.amountLabel} name="amount" inputMode="decimal" defaultValue={r.amountMinor != null ? String(r.amountMinor / 100) : ""} />}
                {def.dueLabel && <TextField label={def.dueLabel} name="dueDate" type="date" defaultValue={r.dueDate ?? ""} />}
                <SelectField label="Priority" name="priority" defaultValue={r.priority} options={PRIORITIES.map((p) => ({ value: p, label: label(p) }))} />
                <div className="sm:col-span-2"><SubmitButton>Save changes</SubmitButton></div>
              </ActionForm>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {canManage && next.length > 0 && (
            <Card>
              <CardHeader title="Move to the next stage" description="Only the moves allowed for this record type are offered." />
              <ActionForm action={moveRecordAction} className="space-y-3 p-5">
                <input type="hidden" name="_id" value={r.id} />
                <SelectField label="New status" name="to" options={next.map((n) => ({ value: n, label: label(n) }))} />
                <TextAreaField label="Note (optional)" name="note" rows={2} />
                <SubmitButton>Update status</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {canManage && entity === "lead" && r.status !== "converted" && r.status !== "lost" && (
            <Card>
              <CardHeader title="Convert" description="Creates an opportunity or agreement from this lead, without typing again." />
              <ActionForm action={convertLeadAction} className="flex flex-wrap gap-2 p-5">
                <input type="hidden" name="_id" value={r.id} />
                <select name="to" aria-label="Convert to" className="rounded-lg border border-line px-3 py-2 text-sm"><option value="opportunity">Opportunity</option><option value="agreement">Agreement</option></select>
                <SubmitButton size="sm">Convert</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {entity === "project_expense" && r.status === "approved" && can(a, "accounts.post") && (
            <Card>
              <CardHeader title="Post to the ledger" description={posted ? `Posted as ${posted.no}.` : "Records this approved expense in Finance (once only)."} />
              {!posted && (
                <ActionForm action={postExpenseAction} className="space-y-3 p-5">
                  <input type="hidden" name="_id" value={r.id} />
                  <SelectField label="Expense account" name="account" defaultValue="5600" options={CHART.filter((c) => c[2] === "expense").map(([code, name]) => ({ value: code, label: `${code} · ${name}` }))} />
                  <SelectField label="Paid from" name="payFrom" defaultValue="1010" options={[{ value: "1010", label: "1010 · Bank" }, { value: "1000", label: "1000 · Cash" }]} />
                  <SubmitButton>Post</SubmitButton>
                </ActionForm>
              )}
            </Card>
          )}
          <Card>
            <CardHeader title="History and comments" />
            <ActionForm action={commentRecordAction} resetOnSuccess className="space-y-2 px-5 pt-4">
              <input type="hidden" name="_id" value={r.id} />
              <TextAreaField label="Add a comment" name="note" rows={2} />
              <SubmitButton size="sm">Add</SubmitButton>
            </ActionForm>
            <ol className="space-y-3 p-5 text-sm">
              {events.map(({ e, by }) => (
                <li key={e.id} className="border-l-2 border-royal-100 pl-3">
                  <span className="block text-xs text-muted">{e.createdAt.toISOString().slice(0, 16).replace("T", " ")} · {by ?? "System"}</span>
                  {e.kind === "status" ? <>Moved from <b>{label(e.fromStatus ?? "")}</b> to <b>{label(e.toStatus ?? "")}</b></> : e.kind === "created" ? "Created" : e.kind === "edited" ? "Edited" : e.kind === "archived" ? "Archived" : null}
                  {e.note && <span className="mt-1 block whitespace-pre-wrap">{e.note}</span>}
                </li>
              ))}
            </ol>
          </Card>
          {canManage && (
            <ActionForm action={archiveRecordAction} className="text-right">
              <input type="hidden" name="_id" value={r.id} /><input type="hidden" name="_entity" value={entity} />
              <SubmitButton variant="ghost" size="sm">Archive this record</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
    </>
  );
}
