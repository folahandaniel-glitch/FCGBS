export const ENQUIRY_STATUSES = ["NEW", "CONTACTED", "PARTNER", "CLOSED"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/** A spreadsheet must never run what a stranger typed into a form. */
export const csvCell = (v: unknown) => {
  const s = String(v ?? "").replace(/\r?\n/g, " ");
  return `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};
