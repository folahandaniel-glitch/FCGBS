/**
 * Automatic production edit for uploaded manuscripts (pure and unit-tested): removes AI-assistant chat, emoji, stray contact
 * lines and repeated paragraphs, tidies headings, and corrects quotations that carry a Bible reference to the King James text.
 * Anything it cannot correct with confidence is listed for the author, never guessed.
 */

export interface PolishReport { aiRemoved: string[]; emoji: number; duplicates: number; contacts: number; headings: number; quotesCorrected: number; quotesUnresolved: string[] }

const AI = /\(?\s*(?:Shall I (?:now )?(?:continue|proceed|move on|expand|generate|create|write|begin (?:chapter|the next))\b[^?\n]*\?|(?:(?:If you(?:'d| would)? (?:want|wish|like|need|prefer)[^.?!)\n]{0,40}?,? I (?:can|will|could|shall)|Would you like me|Let me know if|Do you want me|I can (?:also |now )?(?:proceed|create|upgrade|expand|generate|prepare|turn|continue|produce|write|draft)|As an AI\b|Certainly! Here|Here(?:'s| is) (?:the|your) (?:revised|rewritten|expanded|upgraded|full))[^.?!\n]*[.?!:)]?\)?))/gi;
const OPENER = /^(?:[A-Z][A-Z ]{2,20},\s*)?(?:certainly|absolutely|sure|of course)[!,.]\s*(?:here|below|i)\b.*$/i;
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]|➡️?/gu;
const CONTACT = /^(?:phone|e-?mail|website|tel|whatsapp)\s*[:：]|[\w.+-]+@[\w-]+\.\w{2,}|bit\.ly\//i;
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

const NUMBER: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const chapterNumber = (t: string) => { const m = /^chapter\s+(\d+|[a-z]+)/i.exec(t); return m ? Number(m[1]) || NUMBER[m[1].toLowerCase()] || 0 : 0; };

const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "of", "on", "or", "the", "to", "with"]);
export function titleCase(t: string) {
  if (t !== t.toUpperCase() || !/[A-Z]{3}/.test(t)) return t;
  return t.toLowerCase().split(" ").map((w, i) => (i > 0 && SMALL.has(w) ? w : w.replace(/^([("“]*)([a-z])/, (_m, p, c) => p + c.toUpperCase()))).join(" ")
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Fgo|Fcgbs)\b/g, (x) => x.toUpperCase()).replace(/([:—–-]\s+)([a-z])/g, (_m, p, c) => p + c.toUpperCase());
}

/* A manuscript pasted out of an assistant chat keeps the owner's replies ("Yes", "Go ahead") and the assistant's promises. */
const ASSENT = /^\s*(?:yes|yed|go ahead|(?:okay|ok)[.,]?\s*go ahead|yes[,.]?\s*(?:go ahead|continue|surepal))\s*[.!]*\s*$/i;
const PROMISE = /^(?:the next (?:chapters?|sections?)\b|next chapter\b|that chapter\b|this completes the core\b).*\bwill\b/i;
const OUTLINE = /^this chapter will (?:explore|examine|address|cover)\b/i;

function dropChatTurns(lines: string[], removed: string[]) {
  if (!lines.some((l) => ASSENT.test(l))) return lines;
  const out: string[] = [];
  const last = () => { let i = out.length - 1; while (i >= 0 && !out[i].trim()) i--; return i; };
  let outline = false;
  for (const line of lines) {
    const t = line.trim();
    if (outline && (!t || /^(?:[-•*]|#{1,3}\s*$)/.test(t))) continue;
    outline = false;
    if (ASSENT.test(t)) { removed.push(t); continue; }
    if (OUTLINE.test(t)) {
      // the preview heading just above belongs to the chat, not to the book
      const i = last();
      if (i >= 0 && /^#{1,3}\s+chapter\b/i.test(out[i])) out.splice(i);
      removed.push(t.slice(0, 160));
      outline = true;
      continue;
    }
    if (PROMISE.test(t)) {
      const i = last();
      if (i >= 0 && /^[“"][^“”"]+[”"]\.?$/.test(out[i].trim())) out.splice(i);
      removed.push(t.slice(0, 160));
      continue;
    }
    out.push(line);
  }
  return out;
}

/** Removes machine and formatting debris from Markdown ("# " chapter, "## " section, "- " list). */
export function cleanText(markdown: string): { text: string; report: Omit<PolishReport, "quotesCorrected" | "quotesUnresolved"> } {
  const report = { aiRemoved: [] as string[], emoji: 0, duplicates: 0, contacts: 0, headings: 0 };
  const seen = new Set<string>();
  const out: string[] = [];
  let highest = 0, part = 1;
  for (const raw of dropChatTurns(markdown.replace(/\r/g, "").split("\n"), report.aiRemoved)) {
    let line = raw.trimEnd();
    const em = line.match(EMOJI);
    if (em) { report.emoji += em.length; line = line.replace(EMOJI, " ").replace(/ {2,}/g, " "); }
    const hits = line.match(AI);
    if (hits) { report.aiRemoved.push(...hits.map((h) => h.trim().slice(0, 160))); line = line.replace(AI, " ").replace(/ {2,}/g, " "); }
    line = line.trim();
    if (OPENER.test(line)) { report.aiRemoved.push(line.slice(0, 160)); continue; }
    if (!line) { out.push(""); continue; }
    if (/^(?:#{1,3}|-)?\s*[-–—_*=•·]*\s*$/.test(line)) continue;
    if (CONTACT.test(line)) { report.contacts++; continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      let title = titleCase(h[2].replace(/\*\*/g, "").replace(/\s*[:–—-]\s*$/, ""));
      if (title !== h[2]) report.headings++;
      if (h[1] === "#") {
        const n = chapterNumber(title);
        if (n === 1 && highest > 1) { part++; highest = 1; } else if (n) highest = Math.max(highest, n);
        if (part > 1 && n && !/^part /i.test(title)) { title = `Part ${part}, ${title}`; report.headings++; }
      }
      if (out.filter(Boolean).at(-1) === `${h[1]} ${title}`) continue;
      out.push(`${h[1]} ${title}`);
      continue;
    }
    // authors repeat Scripture on purpose, so quotations are never treated as duplicates
    if (words(line) >= 12 && !/^[“"'‘]/.test(line)) { if (seen.has(line)) { report.duplicates++; continue; } seen.add(line); }
    out.push(line.replace(/\s+([,.;:!?])/g, "$1"));
  }
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n").trim(), report };
}

/* ------------------------------------------------------------ quotations */

const QUOTE = /([“"])([^“”"\n]{15,600}?)([”"])(\s*[.,]?\s*[–—-]?\s*\(?\s*)((?:[1-3]\s)?[A-Z][a-z]+(?:\sof\s[A-Z][a-z]+)?\.?\s\d{1,3}:\d{1,3}(?:\s?[–-]\s?\d{1,3})?)(\s*,?\s*\(?(?:KJV|NKJV|NIV|ESV|NLT|AMP|AMPC|MSG|TPT|NASB|CEV|GNT)\)?)?(\s*\))?/g;
const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

function overlap(a: string[], b: string[]) {
  const have = new Map<string, number>();
  for (const w of b) have.set(w, (have.get(w) ?? 0) + 1);
  let n = 0;
  for (const w of a) { const c = have.get(w) ?? 0; if (c > 0) { n++; have.set(w, c - 1); } }
  return n;
}

/** The King James wording that a quotation is closest to: the whole passage or a stretch of it; null when unsure. */
export function matchKjv(quote: string, passage: string): string | null {
  const q = bare(quote).split(" ");
  const tokens = passage.split(/\s+/).filter(Boolean);
  const whole = bare(passage).split(" ");
  const ratio = q.length / whole.length;
  if (ratio >= 0.7 && ratio <= 1.45 && overlap(q, whole) / q.length >= 0.45) return passage.trim();
  if (ratio >= 0.7 || q.length < 4) return null;
  let best = { score: 0, from: 0, to: 0 };
  for (let size = Math.max(4, Math.floor(q.length * 0.75)); size <= Math.min(tokens.length, Math.ceil(q.length * 1.35)); size++) {
    for (let i = 0; i + size <= tokens.length; i++) {
      const w = bare(tokens.slice(i, i + size).join(" ")).split(" ");
      let score = overlap(q, w) / Math.max(q.length, w.length);
      if (w[0] === q[0]) score += 0.05;
      if (w.at(-1) === q.at(-1)) score += 0.05;
      if (score > best.score) best = { score, from: i, to: i + size };
    }
  }
  return best.score >= 0.62 ? tokens.slice(best.from, best.to).join(" ").replace(/^[;:,.()]+|[;:,()]+$/g, "") : null;
}

/** True when every part of the quotation (split at ellipses) is found word for word in the passage. */
const matches = (quote: string, passage: string) => { const p = bare(passage); return quote.split(/…|\.\.\./).map(bare).filter((s) => s.length > 3).every((s) => p.includes(s)); };

/** lookup returns the King James text for a reference such as "John 3:16" or "Romans 8:1-2", or null. */
export function correctQuotes(text: string, lookup: (ref: string) => string | null) {
  let corrected = 0;
  const unresolved: string[] = [];
  const out = text.replace(QUOTE, (all: string, open: string, quote: string, close: string, gap: string, ref: string, version: string | undefined, paren: string | undefined) => {
    const passage = lookup(ref.replace(/\./g, "").replace(/\s?[–]\s?/g, "-"));
    if (!passage || matches(quote, passage)) return all;
    const right = matchKjv(quote, passage);
    if (!right) { unresolved.push(`${ref}: “${quote.slice(0, 110)}”`); return all; }
    corrected++;
    const inParens = gap.includes("(");
    // the version group may have swallowed the closing bracket
    const closing = inParens && !paren && version?.trimEnd().endsWith(")") ? ")" : "";
    const label = inParens ? `, KJV${closing}` : " (KJV)";
    return `${open}${right.replace(/["“”]/g, "'")}${close}${gap}${ref}${label}${paren ?? ""}`;
  });
  return { text: out, corrected, unresolved };
}

export function polish(markdown: string, lookup: (ref: string) => string | null): { text: string; report: PolishReport } {
  const cleaned = cleanText(markdown);
  const quoted = correctQuotes(cleaned.text, lookup);
  return { text: quoted.text, report: { ...cleaned.report, quotesCorrected: quoted.corrected, quotesUnresolved: quoted.unresolved } };
}

export const summarise = (r: PolishReport) =>
  [`${r.aiRemoved.length} AI remark(s) removed`, `${r.emoji} symbol(s) removed`, `${r.duplicates} repeat(s) removed`, `${r.quotesCorrected} quotation(s) corrected to the King James text`, `${r.quotesUnresolved.length} left for you to check`].join(" · ");
