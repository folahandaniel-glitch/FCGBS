/** Pure helpers for e-books: purchase-code format and splitting a manuscript into chapters. */
import { CODE_ALPHABET } from "./access-engine";

export const BOOK_CODE_PREFIX = "BK";

/** Filled in while a book's price box is empty; the owner changes it per book in the BackEnd. */
export const DEFAULT_PRICE = "₦2,500";
/** Two titles that differ only in hyphens, commas, spacing or capitals are the same book. */
export const titleKey = (title: string) => title.toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, "");

/** Working copies that were once uploaded under their file names, and the book each one belongs to. */
const WORKING_COPIES: Record<string, string> = {
  mandatory: "The Mandatory Resources of Kingdom Advancement",
  theology: "Theology, Church Management and Administration",
  theologysource: "Theology, Church Management and Administration",
};
/** The first Spiritual Warfare series is "Part 1"; the author is writing Part 2. */
export const seriesTitle = (title: string) => title.replace(/^\s*spiritual[ -]warfare[ -]volume[ -](\d+)\s*[-–:]?\s*/i, "Spiritual Warfare Part 1, Volume $1 - ");
/** Which book a title stands for. */
export const bookKey = (title: string) => titleKey(WORKING_COPIES[titleKey(title)] ?? seriesTitle(title));

/** Alphabetical, ignoring capitals, with Volume 2 before Volume 10. */
export const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, "en", { sensitivity: "base", numeric: true });

/**
 * One listing for each book. The copy that stays carries the book's own full, spaced title; then the one already on sale;
 * then the newest upload.
 */
export function onePerBook<T extends { title: string; status: string; createdAt: Date }>(books: T[]) {
  const score = (b: T) => (titleKey(b.title) === bookKey(b.title) ? 4 : 0) + (b.title.includes(" ") ? 2 : 0) + (b.status === "PUBLISHED" ? 1 : 0);
  const groups = new Map<string, T[]>();
  for (const b of books) groups.set(bookKey(b.title), [...(groups.get(bookKey(b.title)) ?? []), b]);
  return [...groups.values()].map((copies) => {
    const [keep, ...spare] = [...copies].sort((a, b) => score(b) - score(a) || b.createdAt.getTime() - a.createdAt.getTime());
    return { keep, spare };
  });
}

/** Filled in for every book that has none; the Super Admin can change it per book in the BackEnd. */
export const DEFAULT_HOW_TO_BUY = "Pay to Opay: 8067578112 (Banjo Folahan Daniel) and send your receipt to 08067578112 via WhatsApp.";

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

/** The chapter a reader should meet first: the preface or introduction, never the dedication or the contents list. */
function openingChapter(chapters: Chapter[]) {
  return chapters.find((c) => /^(preface|foreword|introduction)\b/i.test(c.title) && c.body)
    ?? chapters.find((c) => !/^(dedication|contents|table of contents|acknowledge?ments?|about)\b/i.test(c.title) && c.body)
    ?? chapters[0];
}

/** A description for the shop, taken from the book's own opening words and chapter titles. Nothing is invented. */
export function describeBook(manuscript: string): string {
  const chapters = splitChapters(manuscript);
  if (!chapters.length) return "";
  const paragraphs = openingChapter(chapters).body.split(/\n+/).map((l) => l.replace(/\*\*/g, "").replace(/\[\d+\]/g, "").trim())
    .filter((l) => l.length >= 60 && !/^([#\-*>"“—]|\d+\.)/.test(l));
  const sentences = paragraphs.join(" ").match(/[^.!?]+[.!?]+["”']?\s*/g) ?? [];
  let intro = "";
  for (const s of sentences) {
    if (intro && (intro + s).split(/\s+/).length > 70) break;
    intro += s;
  }
  const topics = chapters.map((c) => c.title.replace(/^(chapter|module|part)\s+\w+\s*[:—–-]\s*/i, "").replace(/^\d+\.\s*/, "").trim())
    .filter((t) => t && !/^(preface|foreword|introduction|dedication|contents|conclusion|bibliography|further reading|appendix|about|a closing|a prayer|notes)/i.test(t));
  const inside = topics.length ? `Inside: ${topics.slice(0, 6).join("; ")}${topics.length > 6 ? "; and more" : ""}.` : "";
  return [intro.trim(), inside].filter(Boolean).join("\n\n");
}

/** The free sample shown to everyone: the opening of the first chapter, never more than a small part of the book. */
export function previewOf(manuscript: string, maxWords = 400): Chapter | null {
  const chapters = splitChapters(manuscript);
  if (!chapters.length) return null;
  const first = openingChapter(chapters);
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
