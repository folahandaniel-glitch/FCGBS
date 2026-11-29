import { describe, expect, it } from "vitest";
import { cleanText, correctQuotes, matchKjv, polish, titleCase } from "@/core/manuscript";

const JOHN = "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.";
const PSALM = "Whither shall I go from thy spirit? or whither shall I flee from thy presence?";
const lookup = (ref: string) => (ref.startsWith("John 3:16") ? JOHN : ref.startsWith("Psalm 139:7") ? PSALM : null);

describe("manuscript clean-up", () => {
  it("removes assistant chat but keeps Scripture that sounds similar", () => {
    const { text, report } = cleanText("# CHAPTER ONE\nGrace is real.\nShall I continue to Chapter Two?\n(If you want, I can generate the full table.)\n“Whither shall I go from Thy Spirit?” Shall I go up?\nShall I fear? No.");
    expect(report.aiRemoved.length).toBe(2);
    expect(text).toContain("Whither shall I go from Thy Spirit");
    expect(text).toContain("Shall I go up?");
    expect(text).toContain("Shall I fear?");
    expect(text).not.toMatch(/Shall I continue|I can generate/);
    expect(text.startsWith("# Chapter One")).toBe(true);
  });
  it("removes emoji, contact lines and repeated paragraphs, and separates restarted chapter numbers", () => {
    const p = "This paragraph has more than twelve words in it so that repeating it counts.";
    const { text, report } = cleanText(`# Chapter One\n🔥 ${p}\n${p}\nEmail: someone@example.com\n# Chapter Two\nMore.\n# Chapter One\nAgain.`);
    expect(report.emoji).toBe(1);
    expect(report.duplicates).toBe(1);
    expect(report.contacts).toBe(1);
    expect(text).toContain("# Part 2, Chapter One");
    expect(titleCase("THE THRONE AND THE CROWN")).toBe("The Throne and the Crown");
  });
});

describe("quotation correction", () => {
  it("replaces another translation with the King James text and labels it", () => {
    const r = correctQuotes('"For God so loved the world that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life." (John 3:16, NIV)', lookup);
    expect(r.corrected).toBe(1);
    expect(r.text).toContain("only begotten Son");
    expect(r.text).toContain("(John 3:16, KJV)");
  });
  it("corrects a partial quotation to the matching stretch only", () => {
    expect(matchKjv("God so loved the world that he gave his only Son", JOHN)).toMatch(/^God so loved the world, that he gave his only/);
  });
  it("leaves exact quotations alone and never guesses", () => {
    expect(correctQuotes('“that whosoever believeth in him should not perish” (John 3:16)', lookup).corrected).toBe(0);
    const bad = correctQuotes('"Money answers every question that a pilgrim could ever think to ask" (John 3:16)', lookup);
    expect(bad.corrected).toBe(0);
    expect(bad.unresolved.length).toBe(1);
    expect(polish("# A\ntext", lookup).report.quotesCorrected).toBe(0);
  });
});

describe("chat transcripts pasted into a manuscript", () => {
  const pasted = [
    "# Chapter Two", "", "The covenant received must become the covenant transmitted.", "",
    "Next chapter will develop one of the most powerful themes in your book.", "",
    "# Chapter Three Reopening the Wells", "", "This chapter will explore", "", "• the symbolism of wells", "",
    "Yes, Surepal.", "", "# Chapter Three", "", "Isaac digged again the wells of water.", "", "Yed",
  ].join("\n");
  it("removes the replies, promises and previews but keeps the book", () => {
    const { text } = cleanText(pasted);
    expect(text).not.toMatch(/Surepal|Yed|Next chapter|This chapter will|symbolism|Reopening/);
    expect(text).toContain("covenant transmitted.");
    expect(text).toContain("Isaac digged again");
    expect(text.match(/^# /gm)?.length).toBe(2);
  });
  it("leaves an ordinary book's chapter signposts alone", () => {
    const { text } = cleanText("# One\n\nThe next chapter will examine the covenant in detail.");
    expect(text).toContain("The next chapter will examine");
  });
});

it("keeps a Bible quotation the author repeats", () => {
  const verse = '“For we wrestle not against flesh and blood, but against principalities, against powers.”';
  expect(cleanText(["# One", "", verse, "", "# Two", "", verse].join("\n")).text.split("wrestle not").length).toBe(3);
});
