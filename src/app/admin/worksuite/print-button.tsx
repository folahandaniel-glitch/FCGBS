"use client";

/** Opens the browser's print dialog (choose "Save as PDF" for a PDF copy). */
export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="rounded-xl bg-royal-600 px-4 py-2 text-sm font-semibold text-white">{label}</button>;
}
