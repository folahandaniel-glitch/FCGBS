import "server-only";
import { AlignmentType, Document, Footer, Header, HeadingLevel, HorizontalPositionAlign, HorizontalPositionRelativeFrom, ImageRun, Packer, PageNumber, Paragraph, TextRun, VerticalPositionAlign, VerticalPositionRelativeFrom } from "docx";
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { splitChapters } from "@/core/books";
import { BRAND_LOGO_PNG_BASE64 } from "../brand-logo";
import { BRAND_WATERMARK } from "../brand-watermark";
import { parseBlocks } from "./export";

/**
 * Downloadable book copies. Every page carries the FCGBS name and logo as header, a footer with the page number and the
 * buyer's name, and the school's mark as a watermark.
 */
export interface BookCopy { title: string; subtitle?: string | null; author: string; manuscript: string; school: string; licensee: string }

const strip = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");

export async function bookPdf(b: BookCopy): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(b.title); pdf.setAuthor(b.author); pdf.setCreator(b.school);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(Buffer.from(BRAND_LOGO_PNG_BASE64, "base64"));
  const mark = await pdf.embedPng(Buffer.from(BRAND_WATERMARK.base64, "base64"));
  const NAVY = rgb(0.043, 0.165, 0.357), GOLD = rgb(0.79, 0.635, 0.153), INK = rgb(0.05, 0.09, 0.2), GREY = rgb(0.33, 0.38, 0.5);
  const W = 595.28, H = 841.89, M = 62, MAXW = W - M * 2, TOP = H - 84, BOTTOM = 66;
  const supported = new Set(serif.getCharacterSet());
  const clean = (t: string) => [...strip(t).replace(/→/g, "->").replace(/\s/g, " ")].map((c) => (supported.has(c.codePointAt(0)!) ? c : "?")).join("");
  const wrap = (text: string, font: PDFFont, size: number, max: number) => {
    const out: string[] = []; let line = "";
    for (const w of clean(text).split(/ +/)) { const t = line ? `${line} ${w}` : w; if (font.widthOfTextAtSize(t, size) > max && line) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line);
    return out;
  };
  const centre = (p: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK) => p.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });

  let page!: PDFPage;
  let y = TOP;
  let n = 0;
  const newPage = () => {
    page = pdf.addPage([W, H]); n++;
    // watermark first, so the words sit on top of it
    const mw = 360, mh = (mark.height / mark.width) * mw;
    page.drawImage(mark, { x: (W - mw) / 2, y: (H - mh) / 2, width: mw, height: mh });
    page.drawText("FCGBS", { x: 150, y: 190, size: 96, font: sans, color: NAVY, opacity: 0.05, rotate: degrees(40) });
    // header: logo and school name
    page.drawImage(logo, { x: M, y: H - 56, width: 30, height: 30 * (logo.height / logo.width) });
    page.drawText(clean(b.school), { x: M + 40, y: H - 40, size: 9.5, font: sans, color: NAVY });
    const t = clean(b.title).slice(0, 80);
    page.drawText(t, { x: M + 40, y: H - 52, size: 8, font: italic, color: GREY });
    page.drawLine({ start: { x: M, y: H - 64 }, end: { x: W - M, y: H - 64 }, thickness: 0.8, color: GOLD });
    // footer: school, buyer and page number
    page.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: 0.8, color: GOLD });
    page.drawText(clean(`FCGBS · Licensed to ${b.licensee} · Not for redistribution`), { x: M, y: 34, size: 7.5, font: serif, color: GREY });
    const num = String(n);
    page.drawText(num, { x: W - M - serif.widthOfTextAtSize(num, 9), y: 34, size: 9, font: serif, color: NAVY });
    y = TOP;
  };
  const room = (h: number) => { if (y - h < BOTTOM) newPage(); };
  const para = (text: string, font: PDFFont, size: number, o: { indent?: number; gap?: number; color?: ReturnType<typeof rgb> } = {}) => {
    const lead = size * 1.45;
    for (const line of wrap(text, font, size, MAXW - (o.indent ?? 0))) { room(lead); page.drawText(line, { x: M + (o.indent ?? 0), y: y - size, size, font, color: o.color ?? INK }); y -= lead; }
    y -= o.gap ?? 6;
  };

  // title page
  newPage();
  page.drawImage(logo, { x: (W - 130) / 2, y: H - 250, width: 130, height: 130 * (logo.height / logo.width) });
  let ty = H - 320;
  for (const line of wrap(b.title.toUpperCase(), bold, 28, MAXW)) { centre(page, line, ty, bold, 28, NAVY); ty -= 36; }
  if (b.subtitle) for (const line of wrap(b.subtitle, italic, 14, MAXW)) { centre(page, line, ty - 6, italic, 14, GREY); ty -= 20; }
  centre(page, clean(b.author), ty - 50, bold, 16);
  centre(page, clean(b.school), 150, sans, 11, NAVY);
  centre(page, clean(`© ${b.author}. All rights reserved. Scripture quotations are from the King James Version unless stated.`), 128, serif, 8.5, GREY);

  for (const c of splitChapters(b.manuscript)) {
    newPage();
    para(c.title, bold, 19, { color: NAVY, gap: 12 });
    for (const block of parseBlocks(c.body)) {
      if (block.t === "h2" || block.t === "h3") { room(40); y -= 6; para(block.text, bold, block.t === "h2" ? 14 : 12, { color: NAVY, gap: 4 }); }
      else if (block.t === "p") para(block.text, serif, 11.5, { gap: 7 });
      else if (block.t === "quote") para(block.text, italic, 11.5, { indent: 18, color: NAVY, gap: 9 });
      else block.items.forEach((item, i) => { room(16); page.drawText(block.t === "ul" ? "•" : `${i + 1}.`, { x: M + 4, y: y - 11.5, size: 11.5, font: serif, color: GOLD }); para(item, serif, 11.5, { indent: 22, gap: 3 }); });
    }
  }
  return Buffer.from(await pdf.save());
}

export async function bookDocx(b: BookCopy): Promise<Buffer> {
  const NAVY = "0B2A5B", GREY = "55617F";
  const logo = Buffer.from(BRAND_LOGO_PNG_BASE64, "base64");
  const mark = Buffer.from(BRAND_WATERMARK.base64, "base64");
  const header = new Header({ children: [
    new Paragraph({ border: { bottom: { style: "single", size: 6, color: "C9A227", space: 4 } }, children: [
      new ImageRun({ type: "png", data: logo, transformation: { width: 34, height: 28 } }),
      new TextRun({ text: `  ${b.school}`, bold: true, size: 18, color: NAVY }),
      new TextRun({ text: `  ·  ${b.title}`, italics: true, size: 16, color: GREY }),
      // watermark: floats behind the text, centred on every page
      new ImageRun({ type: "png", data: mark, transformation: { width: 400, height: Math.round(400 * (BRAND_WATERMARK.height / BRAND_WATERMARK.width)) }, floating: { behindDocument: true, horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, align: HorizontalPositionAlign.CENTER }, verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, align: VerticalPositionAlign.CENTER } } }),
    ] }),
  ] });
  const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `FCGBS · Licensed to ${b.licensee} · Not for redistribution · Page `, size: 15, color: GREY }), new TextRun({ children: [PageNumber.CURRENT], size: 15, color: GREY })] })] });
  const runs = (t: string) => t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).filter(Boolean).map((x) => (x.startsWith("**") ? new TextRun({ text: x.slice(2, -2), bold: true }) : x.startsWith("*") && x.endsWith("*") && x.length > 2 ? new TextRun({ text: x.slice(1, -1), italics: true }) : new TextRun(x)));
  const centred = (children: TextRun[], before = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before }, children });
  const body: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1600 }, children: [new ImageRun({ type: "png", data: logo, transformation: { width: 170, height: 140 } })] }),
    centred([new TextRun({ text: b.title.toUpperCase(), bold: true, size: 52, color: NAVY })], 600),
    ...(b.subtitle ? [centred([new TextRun({ text: b.subtitle, italics: true, size: 28, color: GREY })])] : []),
    centred([new TextRun({ text: b.author, size: 30, bold: true })], 600),
    centred([new TextRun({ text: b.school, size: 22, bold: true, color: NAVY })], 2400),
    centred([new TextRun({ text: `© ${b.author}. All rights reserved. Scripture quotations are from the King James Version unless stated.`, size: 16, color: GREY })]),
  ];
  for (const c of splitChapters(b.manuscript)) {
    body.push(new Paragraph({ text: c.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
    for (const block of parseBlocks(c.body)) {
      if (block.t === "h2" || block.t === "h3") body.push(new Paragraph({ text: strip(block.text), heading: HeadingLevel.HEADING_2 }));
      else if (block.t === "p" || block.t === "quote") body.push(new Paragraph({ spacing: { after: 160, line: 320 }, ...(block.t === "quote" ? { indent: { left: 400 } } : {}), children: runs(block.text) }));
      else block.items.forEach((item) => body.push(new Paragraph({ bullet: { level: 0 }, children: runs(item) })));
    }
  }
  const doc = new Document({ creator: b.author, title: b.title, styles: { default: { document: { run: { font: "Georgia", size: 22 } } } }, sections: [{ headers: { default: header }, footers: { default: footer }, children: body }] });
  return Packer.toBuffer(doc);
}
