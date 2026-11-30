"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const PROTECTED_LINK = /\/api\/v1\/(materials\/|books\/[^/]+\/download)/;

/**
 * Printing and saving stay switched off until the server says this person holds a download code. The server checks every file
 * download itself; this part covers the browser's own Print and Save commands. A screen can still be photographed.
 */
export function ContentGuard() {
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
    const menu = (e: MouseEvent) => { if ((e.target as Element | null)?.closest("main article, audio, video, [data-protected]")) stop(e); };
    const click = (e: MouseEvent) => { const a = (e.target as Element | null)?.closest("a[href]"); if (a && (PROTECTED_LINK.test(a.getAttribute("href") ?? "") || a.hasAttribute("download"))) stop(e); };
    window.addEventListener("keydown", key, true);
    document.addEventListener("contextmenu", menu, true);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("keydown", key, true); document.removeEventListener("contextmenu", menu, true); document.removeEventListener("click", click, true); };
  }, [state.allowed]);

  return (
    <>
      {/* shown only on paper, on every page */}
      <div className="print-mark" aria-hidden />
      {state.allowed && <style>{`@media print { @page { @bottom-left { content: "FCGBS · Printed for ${state.name.replace(/[^\p{L}\p{N} .'-]/gu, "")} · Not for redistribution"; font-size: 8pt; color: #55617f; } } }`}</style>}
      <p className="print-denied" aria-hidden>Printing and saving need a download code. Contact FCGBS on {state.contact} to get yours.</p>
      {notice && (
        <div role="alertdialog" aria-label="Download code needed" className="no-print fixed inset-0 z-[100] grid place-items-center bg-navy-900/60 p-4">
          <div className="max-w-sm rounded-3xl bg-white p-6 text-center shadow-lift">
            <h2 className="font-display text-xl font-bold text-navy-800">Download code needed</h2>
            <p className="mt-2 text-sm">Download, Print and Save work only with a download code. Contact the ministry on <strong>{state.contact}</strong>, then enter the code on the Access page.</p>
            <div className="mt-4 flex justify-center gap-3">
              <a href="/access" className="rounded-xl bg-navy-800 px-4 py-2 text-sm font-bold text-white">Enter my code</a>
              <button type="button" onClick={() => setNotice(false)} className="rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-line">Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
