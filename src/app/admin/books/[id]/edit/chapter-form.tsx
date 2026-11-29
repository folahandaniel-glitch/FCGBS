"use client";

import { ActionForm } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/primitives";
import { chapterAction } from "../../actions";

export function ChapterForm({ bookId, index, title, body, count, inputClass }: { bookId: string; index: number; title: string; body: string; count: number; inputClass: string }) {
  return (
    <ActionForm action={chapterAction} successMessage="Saved." className="space-y-4">
      <input type="hidden" name="bookId" value={bookId} />
      <input type="hidden" name="index" value={index} />
      <label className="block text-sm font-semibold text-navy-800">Chapter title<input name="title" defaultValue={title} className={`${inputClass} mt-1`} /></label>
      <label className="block text-sm font-semibold text-navy-800">Chapter text<textarea name="body" rows={24} defaultValue={body} className={`${inputClass} mt-1 font-serif leading-relaxed`} /></label>
      <div className="flex flex-wrap gap-2">
        <button name="mode" value="save" className={buttonClass("primary")}>Save chapter {index + 1} of {count}</button>
        <button name="mode" value="add" className={buttonClass("secondary")}>Add a chapter after this</button>
        <button name="mode" value="delete" className={buttonClass("danger-outline")} onClick={(e) => { if (!window.confirm("Delete this whole chapter?")) e.preventDefault(); }}>Delete chapter</button>
      </div>
    </ActionForm>
  );
}
