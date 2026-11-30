"use client";

import { useTx } from "@/components/ui/wording";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const PROTECTED_LINK = /\/api\/v1\/(materials\/|books\/[^/]+\/download)/;

/** Places a visitor must still be able to copy from: typing boxes, contact and payment details. */
const FREE = "input, textarea, select, [contenteditable='true'], [data-copyable]";
const asElement = (n: EventTarget | Node | null) => (n instanceof Element ? n : n instanceof Node ? n.parentElement : null);

/**
 * Copying, printing and saving stay switched off until the server says this person holds a download code. The server checks every file
 * download itself; this part covers the browser's own Print and Save commands. A screen can still be photographed.
 */
export function ContentGuard() {
  const tx = useTx();
  const pathname = usePathname();
  const [state, setState] = useState<{ allowed: boolean; name: string; contact: string }>({ allowed: false, name: "", contact: "08067578112" });
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/v1/me/saving", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (live && j?.data) setState(j.data); })
      .catch(() => {});
    return () => { live = false; };
  }, [pathname]);

  useEffect(() => {
    document.documentElement.dataset.save = state.allowed ? "yes" : "no";
    if (state.allowed) return;
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); setNotice(true); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && ["p", "s"].includes(e.key.toLowerCase())) stop(e); };
    const menu = (e: MouseEvent) => { const el = asElement(e.target); if (!el?.closest(FREE) && el?.closest("main, audio, video, [data-protected]")) stop(e); };
    const copy = (e: Event) => { const from = asElement(window.getSelection()?.anchorNode ?? null) ?? asElement(e.target); if (!asElement(e.target)?.closest(FREE) && !from?.closest(FREE)) stop(e); };
    const drag = (e: Event) => { const el = asElement(e.target); if (el?.closest("main") && !el.closest(FREE)) e.preventDefault(); };
    const click = (e: MouseEvent) => { const a = (e.target as Element | null)?.closest("a[href]"); if (a && (PROTECTED_LINK.test(a.getAttribute("href") ?? "") || a.hasAttribute("download"))) stop(e); };
    window.addEventListener("keydown", key, true);
    document.addEventListener("contextmenu", menu, true);
    document.addEventListener("click", click, true);
    document.addEventListener("copy", copy, true);
    document.addEventListener("cut", copy, true);
    document.addEventListener("dragstart", drag, true);
    return () => { window.removeEventListener("keydown", key, true); document.removeEventListener("contextmenu", menu, true); document.removeEventListener("click", click, true); document.removeEventListener("copy", copy, true); document.removeEventListener("cut", copy, true); document.removeEventListener("dragstart", drag, true); };
  }, [state.allowed]);

  // those who hold a code may copy, and what they copy carries the ministry's header, footer and their name
  useEffect(() => {
    if (!state.allowed || /^\/(admin|teach)(\/|$)/.test(pathname)) return;
    const mark = (e: ClipboardEvent) => {
      const text = window.getSelection()?.toString() ?? "";
      const from = asElement(window.getSelection()?.anchorNode ?? null);
      if (text.length < 60 || !from?.closest("main") || from.closest(FREE) || !e.clipboardData) return;
      e.clipboardData.setData("text/plain", `FCGBS — Fodan Christian Global Bible School (Fodan Gospel Outreach)\n\n${text}\n\n— Copied by ${state.name} from ${location.href} · © FCGBS · Not for redistribution`);
      e.preventDefault();
    };
    document.addEventListener("copy", mark);
    return () => document.removeEventListener("copy", mark);
  }, [state.allowed, state.name, pathname]);

  // buttons that copy or print by code ask here first
  useEffect(() => {
    const ask = () => setNotice(true);
    window.addEventListener("fcgbs:save-denied", ask);
    return () => window.removeEventListener("fcgbs:save-denied", ask);
  }, []);

  return (
    <>
      {/* shown only on paper, on every page */}
      <div className="print-mark" aria-hidden />
      {state.allowed && <style>{`@media print { @page { @bottom-left { content: "FCGBS · Printed for ${state.name.replace(/[^\p{L}\p{N} .'-]/gu, "")} · Not for redistribution"; font-size: 8pt; color: #55617f; } } }`}</style>}
      <p className="print-denied" aria-hidden>{tx("Copying, printing and saving need a download code. Contact FCGBS on")}{" "}{state.contact}{" "}{tx("to get yours.")}</p>
      {notice && (
        <div role="alertdialog" aria-label={tx("Download code needed")} className="no-print fixed inset-0 z-[100] grid place-items-center bg-navy-900/60 p-4">
          <div className="max-w-sm rounded-3xl bg-white p-6 text-center shadow-lift">
            <h2 className="font-display text-xl font-bold text-navy-800">{tx("Download code needed")}</h2>
            <p className="mt-2 text-sm">{tx("Copy, Download, Print and Save work only with a download code. Contact the ministry on")}{" "}<strong>{state.contact}</strong>{tx(", then enter the code on the Access page.")}</p>
            <div className="mt-4 flex justify-center gap-3">
              <a href="/access" className="rounded-xl bg-navy-800 px-4 py-2 text-sm font-bold text-white">{tx("Enter my code")}</a>
              <button type="button" onClick={() => setNotice(false)} className="rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-line">{tx("Close")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
