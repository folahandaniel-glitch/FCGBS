"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/form";
import { inputClass } from "@/components/ui/primitives";
import type { ActionResult } from "@/server/http";
import { bulkUploadAction } from "./actions";

export function BulkUpload() {
  const [state, act] = useActionState<ActionResult | null, FormData>(bulkUploadAction, null);
  const lines = state?.ok ? (state.data as { lines: string[] } | undefined)?.lines : undefined;
  return (
    <form action={act} className="space-y-3">
      <label className="block rounded-2xl border-2 border-dashed border-royal-300 bg-royal-50/40 p-5 text-center text-sm font-bold text-navy-800">
        Choose all your book files (.docx). The file name becomes the title.
        <input type="file" name="files" multiple required accept=".docx,.md,.txt" className="mt-3 block w-full text-sm font-normal" />
      </label>
      <label className="block max-w-sm text-sm font-semibold text-navy-800">Author<input name="author" defaultValue="Banjo Folahan Daniel" className={`${inputClass} mt-1`} /></label>
      <p className="text-xs text-muted">About 4 MB can be uploaded at a time; send very large books in two or three goes.</p>
      <SubmitButton pendingText="Cleaning and saving…">Upload and clean</SubmitButton>
      {state && !state.ok && <p role="alert" className="rounded-xl bg-danger-50 p-3 text-sm font-semibold text-danger-600">{state.error}</p>}
      {lines && <ul className="space-y-1 rounded-xl bg-success-50 p-3 text-sm text-success-600">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </form>
  );
}
