/** Pure helpers for e-books: purchase-code format and splitting a manuscript into chapters. */
import { CODE_ALPHABET } from "./access-engine";

export const BOOK_CODE_PREFIX = "BK";

/** BK-XXXX-XXXX-XXXX from an unbiased-enough random byte source. */
export function formatBookCode(bytes: number[]) {
  const chars = bytes.slice(0, 12).map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return `${BOOK_CODE_PREFIX}-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Forgives case, spaces and missing dashes. */
export function normaliseBookCode(input: string) {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.startsWith(BOOK_CODE_PREFIX) ? s : BOOK_CODE_PREFIX + s;
}

export interface Chapter { title: string; body: string }

/** A line starting "# " begins a chapter; "## " and "### " stay inside it. */
export function splitChapters(manuscript: string): Chapter[] {
  const out: Chapter[] = [];
  for (const line of manuscript.replace(/\r/g, "").split("\n")) {
    const h = /^#\s+(.*)$/.exec(line);
    if (h) out.push({ title: h[1].trim(), body: "" });
    else if (out.length) out[out.length - 1].body += line + "\n";
    else if (line.trim()) out.push({ title: "Introduction", body: line + "\n" });
  }
  return out.map((c) => ({ title: c.title, body: c.body.trim() })).filter((c) => c.title || c.body);
}

export const joinChapters = (chapters: Chapter[]) => chapters.filter((c) => c.title.trim() || c.body.trim()).map((c) => `# ${c.title.trim() || "Untitled"}\n\n${c.body.trim()}`).join("\n\n");

/** The free sample shown to everyone: the opening of the first chapter, never more than a small part of the book. */
export function previewOf(manuscript: string, maxWords = 400): Chapter | null {
  const first = splitChapters(manuscript)[0];
  if (!first) return null;
  const total = manuscript.split(/\s+/).length;
  const limit = Math.max(40, Math.min(maxWords, Math.floor(total * 0.1)));
  const out: string[] = [];
  let count = 0;
  for (const line of first.body.split("\n")) {
    const words = line.split(/\s+/).filter(Boolean);
    if (count + words.length > limit) { if (limit - count > 10) out.push(words.slice(0, limit - count).join(" ") + " …"); break; }
    out.push(line);
    count += words.length;
  }
  return { title: first.title, body: out.join("\n").trim() };
}
