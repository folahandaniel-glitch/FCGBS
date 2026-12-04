import type { EntityDef } from "@/core/worksuite";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import type { pickLists } from "@/server/services/worksuite/records";

type Picks = Awaited<ReturnType<typeof pickLists>>;

/** The inputs for an entity's fields (shared by the create form here and the edit form on the record page). */
export function FieldInputs({ def, picks, values = {} }: { def: EntityDef; picks: Picks; values?: Record<string, unknown> }) {
  return (
    <>
      {def.fields.map((f) => {
        const name = `d_${f.name}`, v = values[f.name] == null ? "" : String(values[f.name]);
        if (f.type === "textarea") return <TextAreaField key={f.name} label={f.label} name={name} required={f.required} defaultValue={v} rows={3} className="sm:col-span-2" hint={f.hint} />;
        if (f.type === "select") return <SelectField key={f.name} label={f.label} name={name} required={f.required} defaultValue={v} placeholder="Choose" options={(f.options ?? []).map((o) => ({ value: o, label: o }))} />;
        if (f.type === "user") return <SelectField key={f.name} label={f.label} name={name} required={f.required} defaultValue={v} placeholder="Choose" options={picks.users.map((u) => ({ value: u.id, label: u.name }))} />;
        if (f.type === "department") return <SelectField key={f.name} label={f.label} name={name} required={f.required} defaultValue={v} placeholder="Choose" options={picks.deps.map((d) => ({ value: d.id, label: d.name }))} />;
        if (f.type === "parent") return <SelectField key={f.name} label={f.label} name={name} required={f.required} defaultValue={v} placeholder="Choose" options={(picks.parents[f.parentEntity!] ?? []).map((p) => ({ value: p.id, label: p.name }))} />;
        const type = f.type === "date" ? "date" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.type === "number" ? "number" : "text";
        return <TextField key={f.name} label={f.label} name={name} type={type} required={f.required} defaultValue={v} hint={f.hint} step={f.type === "number" ? "any" : undefined} />;
      })}
    </>
  );
}

