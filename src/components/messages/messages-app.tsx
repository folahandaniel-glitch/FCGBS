"use client";
// Messages: WhatsApp-style internal chat. Messages live in the database; this screen polls for new ones
// (every few seconds while open), so nothing depends on the browser session to be kept.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { buttonClass, inputClass } from "@/components/ui/primitives";

const B = { ghost: buttonClass("secondary", "sm"), gold: buttonClass("gold", "sm"), primary: buttonClass("primary", "sm") };

type Conv = {
  id: string; kind: "GROUP" | "DIRECT"; name: string; description: string; icon: string | null; archived: boolean; adminsOnly: boolean; muted: boolean;
  myRole: string; members: number; isClass: boolean; isPta: boolean; otherId: string | null; otherRole: string | null; online: boolean; lastSeen: string | null;
  unread: number; mentions: number; preview: { at: string; who: string; text: string } | null;
};
type FileMeta = { id: string; name: string; mime: string; kind: string; size: number; original: number; duration: number | null };
type Msg = {
  id: string; kind: "TEXT" | "FILE" | "VOICE" | "SYSTEM"; at: string; mine: boolean; senderId: string | null; sender: string; senderRole: string | null;
  body: string; deleted: boolean; deletedVisibleToModerator: boolean; edited: boolean; forwarded: boolean; pinned: boolean; file: FileMeta | null;
  reply: { id: string; who: string; text: string } | null; reactions: { emoji: string; n: number; who: string[]; mine: boolean }[];
  status: "sent" | "delivered" | "read" | null; readBy?: number; canEdit: boolean; canDelete: boolean;
};
type Member = { id: string; name: string; role: string; groupRole: string; auto: boolean; online: boolean; lastSeen: string | null };
type Info = {
  id: string; kind: string; name: string; description: string; icon: string | null; archived: boolean; adminsOnly: boolean; isPta: boolean; isClass: boolean;
  oversight: boolean; groupAdmin: boolean; moderator: boolean; postBlock: string | null; muted: boolean; total: number; members: Member[]; pinned: { id: string; who: string; text: string }[];
};
type Inbox = {
  me: { id: string; name: string; userType: string; moderator: boolean; staff: boolean; developer: boolean };
  settings: { voiceNotes: boolean; attachments: boolean; editWindowMin: number; deleteWindowMin: number; reactions: string[] };
  pause: { until: string | null; reason: string } | null;
  conversations: Conv[];
};

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.txt,.csv";
const MB = 1048576;
const fmtSize = (n: number) => (n >= MB ? `${(n / MB).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
const shortWhen = (iso: string) => { const d = new Date(iso); return Date.now() - d.getTime() < 86400_000 && d.getDate() === new Date().getDate() ? time(iso) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }); };
const ago = (iso: string | null) => { if (!iso) return ""; const s = (Date.now() - new Date(iso).getTime()) / 1000; if (s < 60) return "just now"; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`; return shortWhen(iso); };
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("") || "?";
/** Role labels arrive ready from the server (Administration, Staff, Student, Alumnus). */
const roleLabel = (r: string | null) => r ?? "";

async function api<T>(url: string, init?: RequestInit & { body?: BodyInit | null }): Promise<T> {
  const r = await fetch(url, { cache: "no-store", ...init });
  const body = (await r.json().catch(() => ({}))) as { ok?: boolean; data?: T; error?: { message?: string } };
  if (!r.ok || body.ok === false) throw new Error(body.error?.message || `Request failed (${r.status})`);
  return body.data as T;
}
const post = <T,>(url: string, body: unknown) => api<T>(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Renders message text: mention markup becomes a bold @Name; line breaks are kept. React escapes everything else. */
function RichText({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  const re = /@\[([^\]]{1,80})\]\(([0-9a-f-]{36})\)/gi;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) { if (m.index > last) parts.push(text.slice(last, m.index)); parts.push(<b key={k++} className="text-royal-700">@{m[1]}</b>); last = m.index + m[0].length; }
  if (last < text.length) parts.push(text.slice(last));
  return <span className="whitespace-pre-wrap break-words">{parts}</span>;
}

function Avatar({ name, icon, online, group }: { name: string; icon?: string | null; online?: boolean; group?: boolean }) {
  return (
    <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-royal-100 text-sm font-bold text-royal-700">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by the authenticated Messages API */}
      {icon ? <img src={`/api/v1/messages/file/${icon}`} alt="" className="h-full w-full object-cover" /> : group ? <span aria-hidden>👥</span> : initials(name)}
      {online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-success-600" aria-label="online" />}
    </span>
  );
}

function Ticks({ s }: { s: Msg["status"] }) {
  if (!s) return null;
  const label = s === "read" ? "Read" : s === "delivered" ? "Delivered" : "Sent";
  return <span title={label} aria-label={label} className={`ml-1 text-[11px] font-bold ${s === "read" ? "text-royal-500" : "text-muted"}`}>{s === "sent" ? "✓" : "✓✓"}</span>;
}

export function MessagesApp({ initialConversation, initialMessage }: { initialConversation?: string; initialMessage?: string }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(initialConversation ?? null);
  const [tab, setTab] = useState<"all" | "groups" | "direct">("all");
  const [filter, setFilter] = useState("");
  const [panel, setPanel] = useState<"none" | "new" | "search">("none");

  const loadInbox = useCallback(async () => {
    try { setInbox(await api<Inbox>("/api/v1/messages/inbox")); setErr(null); } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = (wait: number) => { t = setTimeout(async () => { await loadInbox(); tick(document.hidden ? 20000 : 5000); }, wait); };
    tick(0);
    return () => clearTimeout(t);
  }, [loadInbox]);

  const convs = useMemo(() => (inbox?.conversations ?? []).filter((c) => (tab === "all" || (tab === "groups" ? c.kind === "GROUP" : c.kind === "DIRECT")) && (!filter || c.name.toLowerCase().includes(filter.toLowerCase()))), [inbox, tab, filter]);
  const current = inbox?.conversations.find((c) => c.id === active) ?? null;
  const totalUnread = (inbox?.conversations ?? []).reduce((n, c) => n + (c.muted ? 0 : c.unread), 0);

  useEffect(() => { document.title = totalUnread ? `(${totalUnread}) Messages` : "Messages"; }, [totalUnread]);

  if (err && !inbox) return <div className="rounded-2xl border border-line bg-white p-5 text-danger-600" role="alert">{err}</div>;
  if (!inbox) return <div className="rounded-2xl border border-line bg-white p-5 text-muted">Loading messages…</div>;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card" style={{ height: "calc(100dvh - 9rem)", minHeight: 520 }}>
      <div className="grid h-full md:grid-cols-[340px_1fr]">
        {/* Conversation list */}
        <aside className={`flex min-h-0 flex-col border-r border-line ${active ? "hidden md:flex" : "flex"}`} aria-label="Conversations">
          <div className="border-b border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg">Messages</h2>
              <div className="flex gap-1">
                <button className={B.ghost} onClick={() => setPanel(panel === "search" ? "none" : "search")} aria-label="Search messages">🔍</button>
                <button className={B.gold} onClick={() => setPanel(panel === "new" ? "none" : "new")}>New chat</button>
                {inbox.me.moderator && <Link className={B.ghost} href="/admin/messages/control" title="Groups, moderation and rules">⚙</Link>}
              </div>
            </div>
            <input className={`${inputClass} mt-2`} placeholder="Filter chats" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter chats" />
            <div className="mt-2 flex gap-1 text-sm" role="tablist">
              {(["all", "groups", "direct"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 ${tab === t ? "bg-royal-600 text-white" : "bg-royal-50 text-muted"}`}>{t === "all" ? "All" : t === "groups" ? "Groups" : "Private"}</button>
              ))}
            </div>
          </div>
          {inbox.pause && <p className="m-3 rounded-xl bg-danger-50 p-2 text-xs text-danger-600" role="status">Your messaging is paused{inbox.pause.until ? ` until ${new Date(inbox.pause.until).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}` : ""}. Reason: {inbox.pause.reason}</p>}
          {panel === "new" && <NewChat onOpen={(id) => { setPanel("none"); setActive(id); loadInbox(); }} />}
          {panel === "search" && <SearchPanel onOpen={(id) => { setPanel("none"); setActive(id); }} />}
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {convs.length === 0 && <li className="p-4 text-sm text-muted">No conversations yet.</li>}
            {convs.map((c) => (
              <li key={c.id}>
                <button onClick={() => setActive(c.id)} className={`flex w-full items-center gap-3 border-b border-line/60 px-3 py-2.5 text-left hover:bg-royal-50 ${active === c.id ? "bg-royal-50" : ""}`}>
                  <Avatar name={c.name} icon={c.icon} online={c.kind === "DIRECT" && c.online} group={c.kind === "GROUP"} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{c.name}{c.archived && <span className="ml-1 text-xs text-muted">(archived)</span>}</span>
                      {c.preview && <span className={`shrink-0 text-[11px] ${c.unread ? "font-bold text-success-600" : "text-muted"}`}>{shortWhen(c.preview.at)}</span>}
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted">{c.preview ? `${c.kind === "GROUP" && c.preview.who ? c.preview.who + ": " : ""}${c.preview.text}` : c.kind === "GROUP" ? `${c.members} member${c.members === 1 ? "" : "s"}` : roleLabel(c.otherRole)}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {c.muted && <span aria-label="muted" className="text-xs">🔕</span>}
                        {c.mentions > 0 && <span className="rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-ink">@</span>}
                        {c.unread > 0 && <span className={`rounded-full px-1.5 text-[11px] font-bold text-white ${c.muted ? "bg-muted" : "bg-success-600"}`}>{c.unread}</span>}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Conversation */}
        <section className={`min-h-0 ${active ? "flex" : "hidden md:flex"} flex-col`} aria-label="Conversation">
          {active ? (
            <Conversation key={active} id={active} inbox={inbox} conv={current} highlight={active === initialConversation ? initialMessage : undefined} onBack={() => setActive(null)} onChanged={loadInbox} openConv={(id) => setActive(id)} />
          ) : (
            <div className="m-auto max-w-sm p-6 text-center text-muted">
              <p className="text-4xl" aria-hidden>💬</p>
              <p className="mt-2 font-semibold text-ink">Choose a conversation</p>
              <p className="mt-1 text-sm">Messages are for study, ministry and college matters only. Foul language, flirting and sharing phone numbers, e-mails, addresses or outside links are blocked and logged.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function NewChat({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ id: string; name: string; role: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(async () => { try { setList((await api<{ people: typeof list }>(`/api/v1/messages/people?q=${encodeURIComponent(q)}`)).people); } catch (e) { setErr((e as Error).message); } }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const open = async (id: string) => { try { onOpen((await post<{ id: string }>("/api/v1/messages/dm", { userId: id })).id); } catch (e) { setErr((e as Error).message); } };
  return (
    <div className="border-b border-line bg-royal-50/50 p-3">
      <p className="text-xs text-muted">Start a private chat. Only people the college&apos;s policy allows are listed.</p>
      <input className={`${inputClass} mt-2`} autoFocus placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <p className="mt-1 text-xs text-danger-600">{err}</p>}
      <ul className="mt-2 max-h-56 overflow-y-auto">
        {list?.length === 0 && <li className="text-xs text-muted">Nobody found.</li>}
        {list?.map((p) => <li key={p.id}><button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white" onClick={() => open(p.id)}><Avatar name={p.name} /> <span>{p.name}<span className="block text-xs text-muted">{roleLabel(p.role)}</span></span></button></li>)}
      </ul>
    </div>
  );
}

function SearchPanel({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ id: string; conversationId: string; where: string; who: string; at: string; text: string }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => { try { setRes((await api<{ results: typeof res }>(`/api/v1/messages/search?q=${encodeURIComponent(q)}`)).results); } catch { /* ignore */ } }, 300);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="border-b border-line bg-royal-50/50 p-3">
      <input className={inputClass} autoFocus placeholder="Search your messages" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="mt-2 max-h-64 overflow-y-auto">
        {q.trim().length >= 2 && res.length === 0 && <li className="text-xs text-muted">No matches.</li>}
        {(q.trim().length >= 2 ? res : []).map((r) => <li key={r.id}><button className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white" onClick={() => onOpen(r.conversationId)}><span className="text-xs text-muted">{r.where} · {r.who} · {shortWhen(r.at)}</span><span className="block truncate">{r.text}</span></button></li>)}
      </ul>
    </div>
  );
}

function Conversation({ id, inbox, conv, highlight, onBack, onChanged, openConv }: { id: string; inbox: Inbox; conv: Conv | null; highlight?: string; onBack: () => void; onChanged: () => void; openConv: (id: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [info, setInfo] = useState<Info | null>(null);
  const [typing, setTyping] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [reply, setReply] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [fwd, setFwd] = useState<Msg | null>(null);
  const [older, setOlder] = useState(true);
  const since = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const merge = useCallback((incoming: Msg[]) => {
    setMsgs((cur) => {
      const map = new Map(cur.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.at.localeCompare(b.at));
    });
  }, []);

  const poll = useCallback(async (first = false) => {
    try {
      const q = first ? "?info=1" : `?after=${encodeURIComponent(since.current ?? "")}${Math.random() < 0.15 ? "&info=1" : ""}`;
      const d = await api<{ messages: Msg[]; typing: string[]; reactionsChanged: string[]; now: string; info?: Info }>(`/api/v1/messages/c/${id}${q}`);
      since.current = d.now;
      if (first) { setMsgs(d.messages); setOlder(d.messages.length >= 50); } else merge(d.messages);
      if (d.reactionsChanged.length) {
        // Refresh reactions on older messages by re-reading the latest page.
        const r = await api<{ messages: Msg[] }>(`/api/v1/messages/c/${id}`);
        merge(r.messages.filter((m) => d.reactionsChanged.includes(m.id)));
      }
      setTyping(d.typing);
      if (d.info) setInfo(d.info);
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }, [id, merge]);

  useEffect(() => {
    poll(true);
    let t: ReturnType<typeof setTimeout>;
    const tick = () => { t = setTimeout(async () => { await poll(); tick(); }, document.hidden ? 15000 : 2500); };
    tick();
    return () => clearTimeout(t);
  }, [poll]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (highlight) { const h = el.querySelector(`[data-mid="${highlight}"]`); if (h) { h.scrollIntoView({ block: "center" }); return; } }
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, highlight]);

  const loadOlder = async () => {
    if (!msgs.length) return;
    const el = listRef.current; const h = el?.scrollHeight ?? 0;
    const d = await api<{ messages: Msg[] }>(`/api/v1/messages/c/${id}?before=${encodeURIComponent(msgs[0].at)}`);
    setOlder(d.messages.length >= 50);
    stick.current = false;
    merge(d.messages);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
  };

  const act = async (body: Record<string, unknown>, ok?: string) => {
    setMenu(null);
    try { await post(`/api/v1/messages/c/${id}`, body); if (ok) setNote(ok); await poll(); onChanged(); } catch (e) { setErr((e as Error).message); }
  };

  const name = info?.name ?? conv?.name ?? "Conversation";
  const others = info?.members.filter((m) => m.id !== inbox.me.id) ?? [];
  const sub = info?.kind === "DIRECT" ? (others[0]?.online ? "online" : others[0]?.lastSeen ? `last seen ${ago(others[0].lastSeen)}` : roleLabel(others[0]?.role ?? null))
    : `${info?.total ?? conv?.members ?? 0} member${(info?.total ?? conv?.members ?? 0) === 1 ? "" : "s"}${info && inbox.me.staff ? ` · ${info.members.filter((m) => m.online).length} online` : ""}`;

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-3 py-2">
        <button className={`${B.ghost} md:hidden`} onClick={onBack} aria-label="Back to chats">←</button>
        <Avatar name={name} icon={info?.icon} group={info?.kind === "GROUP"} online={info?.kind === "DIRECT" && others[0]?.online} />
        <button className="min-w-0 flex-1 text-left" onClick={() => setShowInfo(!showInfo)}>
          <span className="block truncate font-semibold">{name}</span>
          <span className="block truncate text-xs text-muted">{typing.length ? <span className="text-success-600">{typing.join(", ")} {typing.length === 1 ? "is" : "are"} typing…</span> : sub}</span>
        </button>
        {info && !info.oversight && <button className={B.ghost} onClick={() => act({ op: "mute", on: !info.muted }, info.muted ? "Notifications on." : "Muted.")} aria-label={info.muted ? "Unmute" : "Mute"}>{info.muted ? "🔕" : "🔔"}</button>}
        <button className={B.ghost} onClick={() => setShowInfo(!showInfo)} aria-label="Conversation details">ⓘ</button>
      </header>
      {info?.oversight && <p className="bg-gold-100 px-3 py-1.5 text-xs text-ink">Developer oversight: you are reading this conversation without being a member. This view is recorded in the audit log.</p>}
      {info && info.pinned.length > 0 && (
        <div className="border-b border-line bg-royal-50/60 px-3 py-1.5 text-xs">
          📌 {info.pinned.map((p, i) => <button key={p.id} className="mr-3 truncate hover:underline" onClick={() => listRef.current?.querySelector(`[data-mid="${p.id}"]`)?.scrollIntoView({ block: "center" })}>{i === 0 ? "" : "· "}{p.who}: {p.text}</button>)}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1">
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto bg-surface px-3 py-3" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
          {older && msgs.length > 0 && <div className="mb-2 text-center"><button className={B.ghost} onClick={loadOlder}>Load earlier messages</button></div>}
          {msgs.length === 0 && <p className="mt-10 text-center text-sm text-muted">No messages yet. Say hello.</p>}
          {msgs.map((m, i) => {
            const d = day(m.at); const sep = i === 0 || d !== day(msgs[i - 1].at);
            if (m.kind === "SYSTEM") return <div key={m.id}>{sep && <DaySep d={d} />}<p className="my-2 text-center text-xs text-muted">{m.body}</p></div>;
            return (
              <div key={m.id} data-mid={m.id}>
                {sep && <DaySep d={d} />}
                <div className={`group my-1 flex ${m.mine ? "justify-end" : "justify-start"}`}>
                  <div className={`relative max-w-[82%] rounded-2xl px-3 py-1.5 shadow-sm ${m.mine ? "rounded-br-sm bg-royal-100" : "rounded-bl-sm bg-white"} ${highlight === m.id ? "ring-2 ring-gold-400" : ""}`}>
                    {!m.mine && info?.kind === "GROUP" && <p className="text-xs font-bold text-royal-700">{m.sender} <span className="font-normal text-muted">{roleLabel(m.senderRole)}</span></p>}
                    {m.forwarded && <p className="text-[11px] italic text-muted">↪ Forwarded</p>}
                    {m.reply && <button className="mb-1 block w-full rounded-lg border-l-4 border-royal-600 bg-royal-50 px-2 py-1 text-left text-xs" onClick={() => listRef.current?.querySelector(`[data-mid="${m.reply!.id}"]`)?.scrollIntoView({ block: "center" })}><b>{m.reply.who}</b><span className="block truncate text-muted">{m.reply.text}</span></button>}
                    {m.deleted && !m.deletedVisibleToModerator ? <p className="text-sm italic text-muted">🚫 This message was deleted</p> : (
                      <>
                        {m.deletedVisibleToModerator && <p className="text-[11px] font-bold text-danger-600">Deleted (visible to moderators only)</p>}
                        {m.file && <Attachment f={m.file} voice={m.kind === "VOICE"} />}
                        {m.body && <p className="text-sm"><RichText text={m.body} /></p>}
                      </>
                    )}
                    <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted">
                      {m.pinned && <span aria-label="pinned">📌</span>}{m.edited && !m.deleted && <span>edited</span>}<span>{time(m.at)}</span>
                      {m.mine && <Ticks s={m.status} />}{m.mine && m.readBy !== undefined && m.readBy > 0 && <span title="Read by">· {m.readBy}</span>}
                    </p>
                    {m.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">{m.reactions.map((r) => <button key={r.emoji} title={r.who.join(", ")} onClick={() => act({ op: "react", id: m.id, emoji: r.emoji })} className={`rounded-full border px-1.5 text-xs ${r.mine ? "border-royal-600 bg-royal-100" : "border-line bg-white"}`}>{r.emoji} {r.n}</button>)}</div>
                    )}
                    {!m.deleted && !info?.oversight && (
                      <button className="absolute -top-2 right-1 hidden rounded-full border border-line bg-white px-1.5 text-xs shadow group-hover:block focus:block" aria-label="Message options" onClick={() => setMenu(menu === m.id ? null : m.id)}>⋯</button>
                    )}
                    {menu === m.id && (
                      <div className={`absolute z-20 mt-1 w-52 rounded-xl border border-line bg-white p-1 text-sm shadow-lg ${m.mine ? "right-0" : "left-0"}`} role="menu">
                        <div className="flex flex-wrap gap-1 border-b border-line p-1">{inbox.settings.reactions.map((e) => <button key={e} className="rounded px-1 text-lg hover:bg-royal-50" onClick={() => act({ op: "react", id: m.id, emoji: e })} aria-label={`React ${e}`}>{e}</button>)}</div>
                        <MenuItem onClick={() => { setReply(m); setEditing(null); setMenu(null); }}>Reply</MenuItem>
                        {m.body && <MenuItem onClick={() => { navigator.clipboard?.writeText(m.body.replace(/@\[([^\]]+)\]\([^)]+\)/g, "@$1")); setMenu(null); setNote("Copied."); }}>Copy text</MenuItem>}
                        <MenuItem onClick={() => { setFwd(m); setMenu(null); }}>Forward</MenuItem>
                        {(info?.groupAdmin || info?.kind === "DIRECT" || inbox.me.staff) && <MenuItem onClick={() => act({ op: "pin", id: m.id, on: !m.pinned }, m.pinned ? "Unpinned." : "Pinned.")}>{m.pinned ? "Unpin" : "Pin"}</MenuItem>}
                        {m.canEdit && <MenuItem onClick={() => { setEditing(m); setReply(null); setMenu(null); }}>Edit</MenuItem>}
                        {m.canDelete && <MenuItem danger onClick={() => { if (confirmDelete()) act({ op: "delete", id: m.id }, "Message deleted."); else setMenu(null); }}>Delete for everyone</MenuItem>}
                        {!m.mine && <MenuItem danger onClick={() => { const r = window.prompt("Why are you reporting this message? (optional)") ; if (r !== null) act({ op: "report", id: m.id, reason: r }, "Reported to the moderators. Thank you."); else setMenu(null); }}>Report</MenuItem>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {showInfo && info && <InfoPanel info={info} me={inbox.me} onClose={() => setShowInfo(false)} openDirect={async (uid) => { try { const r = await post<{ id: string }>("/api/v1/messages/dm", { userId: uid }); openConv(r.id); onChanged(); } catch (e) { setErr((e as Error).message); } }} />}
      </div>
      {(err || note) && <p className={`px-3 py-1 text-xs ${err ? "bg-danger-50 text-danger-600" : "bg-success-50 text-success-600"}`} role={err ? "alert" : "status"} onClick={() => { setErr(null); setNote(null); }}>{err ?? note}</p>}
      {fwd && <ForwardPicker convs={inbox.conversations.filter((c) => c.id !== id && !c.archived)} onCancel={() => setFwd(null)} onPick={async (to) => { try { await post(`/api/v1/messages/c/${id}`, { op: "forward", id: fwd.id, to }); setNote("Forwarded."); onChanged(); } catch (e) { setErr((e as Error).message); } setFwd(null); }} />}
      {info && (info.postBlock ? <p className="border-t border-line bg-royal-50 px-3 py-3 text-center text-sm text-muted">{info.postBlock}</p> : (
        <Composer id={id} members={info.members.filter((m) => m.id !== inbox.me.id)} settings={inbox.settings} reply={reply} editing={editing}
          clear={() => { setReply(null); setEditing(null); }} onSent={async (msg) => { stick.current = true; setReply(null); setEditing(null); if (msg) setNote(msg); await poll(); onChanged(); }} onError={setErr} />
      ))}
    </>
  );
}

const confirmDelete = () => window.confirm("Delete this message for everyone? Moderators keep a record for the college's retention period.");

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return <button role="menuitem" className={`block w-full rounded-lg px-3 py-1.5 text-left hover:bg-royal-50 ${danger ? "text-danger-600" : ""}`} onClick={onClick}>{children}</button>;
}

function DaySep({ d }: { d: string }) {
  return <p className="my-3 text-center"><span className="rounded-full bg-white px-3 py-0.5 text-[11px] text-muted shadow-sm">{d}</span></p>;
}

function Attachment({ f, voice }: { f: FileMeta; voice: boolean }) {
  const url = `/api/v1/messages/file/${f.id}`;
  if (voice || f.kind === "audio") return <audio controls preload="none" src={url} className="my-1 h-10 w-64 max-w-full">Voice note</audio>;
  // eslint-disable-next-line @next/next/no-img-element -- served by the authenticated Messages API, not optimisable
  if (f.kind === "image") return <a href={url} target="_blank" rel="noopener"><img src={url} alt={f.name} loading="lazy" className="my-1 max-h-72 max-w-full rounded-xl" /></a>;
  const icon = f.kind === "pdf" ? "📕" : f.kind === "word" ? "📘" : f.kind === "excel" ? "📗" : f.kind === "powerpoint" ? "📙" : "📄";
  return (
    <div className="my-1 flex items-center gap-2 rounded-xl border border-line bg-royal-50/60 px-2 py-1.5 text-sm">
      <span className="text-2xl" aria-hidden>{icon}</span>
      <a href={url} download className="min-w-0 hover:underline"><span className="block truncate font-semibold">{f.name}</span>
        <span className="block text-[11px] text-muted">{fmtSize(f.size)}{f.original > f.size ? ` · compressed from ${fmtSize(f.original)}` : ""} · Download</span></a>
      {f.kind === "pdf" && <a href={`${url}?view=1`} target="_blank" rel="noopener" className="ml-auto shrink-0 text-xs text-royal-700 underline">View</a>}
    </div>
  );
}

function ForwardPicker({ convs, onPick, onCancel }: { convs: Conv[]; onPick: (to: string[]) => void; onCancel: () => void }) {
  const [sel, setSel] = useState<string[]>([]);
  return (
    <div className="border-t border-line bg-white p-3">
      <p className="text-sm font-semibold">Forward to (up to 5)</p>
      <ul className="mt-1 max-h-40 overflow-y-auto text-sm">{convs.map((c) => <li key={c.id}><label className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={sel.includes(c.id)} disabled={!sel.includes(c.id) && sel.length >= 5} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /> {c.name}</label></li>)}</ul>
      <div className="mt-2 flex gap-2"><button className={B.primary} disabled={!sel.length} onClick={() => onPick(sel)}>Forward</button><button className={B.ghost} onClick={onCancel}>Cancel</button></div>
    </div>
  );
}

function InfoPanel({ info, me, onClose, openDirect }: { info: Info; me: Inbox["me"]; onClose: () => void; openDirect: (id: string) => void }) {
  return (
    <aside className="absolute inset-0 z-30 flex w-full flex-col overflow-y-auto border-l border-line bg-white p-4 md:static md:w-80" aria-label="Details">
      <div className="flex items-center justify-between"><h3 className="text-lg">{info.kind === "GROUP" ? "Group info" : "Contact"}</h3><button className={B.ghost} onClick={onClose} aria-label="Close details">✕</button></div>
      <div className="mt-3 text-center"><Avatar name={info.name} icon={info.icon} group={info.kind === "GROUP"} /><p className="mt-1 font-semibold">{info.name}</p></div>
      {info.description && <p className="mt-2 text-sm text-muted">{info.description}</p>}
      {info.kind === "GROUP" && <p className="mt-2 text-xs text-muted">{info.isPta ? "Every member of staff, student and alumnus belongs automatically. Staff post the notices." : info.isClass ? "The course's lecturers and registered students belong automatically." : info.adminsOnly ? "Only staff post in this group." : ""}</p>}
      {info.moderator && info.kind === "GROUP" && <Link href={`/admin/messages/control?group=${info.id}`} className={`${B.ghost} mt-3`}>Manage group</Link>}
      <p className="mt-4 text-sm font-bold">{info.total} member{info.total === 1 ? "" : "s"}</p>
      {info.members.length < info.total && <p className="text-xs text-muted">For privacy, only the staff are listed.</p>}
      <ul className="mt-1 divide-y divide-line text-sm">
        {info.members.map((m) => (
          <li key={m.id} className="flex items-center gap-2 py-1.5">
            <Avatar name={m.name} online={m.online} />
            <span className="min-w-0 flex-1"><span className="block truncate">{m.name}{m.id === me.id && " (you)"}</span><span className="block text-xs text-muted">{roleLabel(m.role)}{m.groupRole === "ADMIN" ? " · group admin" : ""}{!m.online && m.lastSeen ? ` · ${ago(m.lastSeen)}` : ""}</span></span>
            {info.kind === "GROUP" && m.id !== me.id && (me.staff || m.role !== "Student" && m.role !== "Parent") && <button className="text-xs text-royal-700 underline" onClick={() => openDirect(m.id)}>Message</button>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Composer({ id, members, settings, reply, editing, clear, onSent, onError }: {
  id: string; members: Member[]; settings: Inbox["settings"]; reply: Msg | null; editing: Msg | null; clear: () => void; onSent: (note?: string) => void; onError: (e: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [mention, setMention] = useState<string | null>(null);
  // The recorder itself lives in a ref; state only holds when recording started (for the timer).
  const recRef = useRef<{ start: number; mr: MediaRecorder; chunks: Blob[] } | null>(null);
  const [rec, setRec] = useState<{ start: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const lastTyping = useRef(0);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Starting an edit puts the message in the box (adjusted during render, not in an effect).
  const [editingShown, setEditingShown] = useState<Msg | null>(null);
  if (editing !== editingShown) { setEditingShown(editing); if (editing) setText(editing.body); }
  useEffect(() => { if (editing) ta.current?.focus(); }, [editing]);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setElapsed(Math.round((Date.now() - rec.start) / 1000)), 500); return () => clearInterval(t); }, [rec]);

  const onChange = (v: string) => {
    setText(v);
    const m = v.slice(0, ta.current?.selectionStart ?? v.length).match(/(?:^|\s)@([\p{L}]{0,20})$/u);
    setMention(m ? m[1].toLowerCase() : null);
    if (Date.now() - lastTyping.current > 3000) { lastTyping.current = Date.now(); post(`/api/v1/messages/c/${id}`, { op: "typing" }).catch(() => {}); }
  };
  const pickMention = (m: Member) => {
    const pos = ta.current?.selectionStart ?? text.length;
    const before = text.slice(0, pos).replace(/@([\p{L}]{0,20})$/u, `@[${m.name}](${m.id}) `);
    setText(before + text.slice(pos)); setMention(null); ta.current?.focus();
  };
  const candidates = mention === null ? [] : members.filter((m) => m.name.toLowerCase().split(/\s+/).some((p) => p.startsWith(mention))).slice(0, 6);

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); onError(null);
    try {
      if (editing) await post(`/api/v1/messages/c/${id}`, { op: "edit", id: editing.id, text: t });
      else await post(`/api/v1/messages/c/${id}`, { op: "send", text: t, replyTo: reply?.id });
      setText(""); onSent(editing ? "Message edited." : undefined);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };

  const upload = async (file: File, voice = false, duration = 0) => {
    if (file.size > 4_400_000) { onError(`${file.name} is ${fmtSize(file.size)}. Files above 4.4 MB cannot be uploaded; every attachment must end up at 2 MB or less.`); return; }
    setBusy(true); onError(null);
    const fd = new FormData();
    fd.set("file", file); if (voice) { fd.set("voice", "1"); fd.set("duration", String(duration)); }
    if (!voice && text.trim() && !editing) fd.set("caption", text.trim());
    if (reply) fd.set("replyTo", reply.id);
    try {
      const r = await api<{ compressed: boolean; originalSize: number; finalSize: number; method: string }>(`/api/v1/messages/c/${id}/upload`, { method: "POST", body: fd });
      if (!voice) setText("");
      onSent(r.compressed ? `Sent. Reduced from ${fmtSize(r.originalSize)} to ${fmtSize(r.finalSize)} by ${r.method}.` : undefined);
    } catch (e) { onError((e as Error).message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); if (chunks.reduce((n, c) => n + c.size, 0) > 1_900_000) mr.stop(); };
      mr.start(1000);
      recRef.current = { start: Date.now(), mr, chunks };
      setRec({ start: recRef.current.start });
      setTimeout(() => { if (mr.state === "recording") mr.stop(); }, 180_000);
    } catch { onError("Microphone access was refused. Allow the microphone for this site to record voice notes."); }
  };
  const stopRec = (sendIt: boolean) => {
    const cur = recRef.current;
    if (!cur) return;
    recRef.current = null;
    const { mr, chunks, start } = cur;
    mr.onstop = () => {
      mr.stream.getTracks().forEach((t) => t.stop());
      setRec(null); setElapsed(0);
      if (!sendIt || !chunks.length) return;
      const mime = mr.mimeType || "audio/webm";
      const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
      upload(new File(chunks, `voice-note.${ext}`, { type: mime }), true, Math.round((Date.now() - start) / 1000));
    };
    if (mr.state === "recording") mr.stop(); else mr.onstop?.(new Event("stop"));
  };

  return (
    <div className="relative border-t border-line bg-white p-2">
      {(reply || editing) && (
        <div className="mb-1 flex items-center justify-between rounded-lg border-l-4 border-royal-600 bg-royal-50 px-2 py-1 text-xs">
          <span className="truncate">{editing ? "Editing your message" : <>Replying to <b>{reply!.sender}</b>: {reply!.body.replace(/@\[([^\]]+)\]\([^)]+\)/g, "@$1").slice(0, 80) || "attachment"}</>}</span>
          <button onClick={() => { clear(); if (editing) setText(""); }} aria-label="Cancel">✕</button>
        </div>
      )}
      {candidates.length > 0 && (
        <ul className="absolute bottom-full left-2 z-20 mb-1 w-64 rounded-xl border border-line bg-white p-1 shadow-lg" role="listbox">
          {candidates.map((m) => <li key={m.id}><button className="block w-full rounded-lg px-2 py-1 text-left text-sm hover:bg-royal-50" onClick={() => pickMention(m)}>@{m.name} <span className="text-xs text-muted">{roleLabel(m.role)}</span></button></li>)}
        </ul>
      )}
      {rec ? (
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 animate-pulse rounded-full bg-danger-600" aria-hidden />
          <span className="flex-1 text-sm">Recording {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")} (max 3:00)</span>
          <button className={B.ghost} onClick={() => stopRec(false)}>Cancel</button>
          <button className={B.primary} onClick={() => stopRec(true)}>Send</button>
        </div>
      ) : (
        <div className="flex items-end gap-1.5">
          {settings.attachments && !editing && <>
            <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
            <button className={B.ghost} onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Attach a file" title="Attach (PDF, Office, images; 2 MB limit after optimisation)">📎</button>
          </>}
          <textarea ref={ta} className={`${inputClass} max-h-40 min-h-[2.5rem] flex-1 resize-none py-2`} rows={1} value={text} maxLength={2000}
            placeholder={editing ? "Edit message" : "Type a message (@ to mention)"} aria-label="Message"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && candidates.length === 0) { e.preventDefault(); send(); } if (e.key === "Escape") { clear(); setMention(null); } }} />
          {text.trim() || editing || !settings.voiceNotes ? (
            <button className={B.primary} onClick={send} disabled={busy || !text.trim()} aria-label="Send">{busy ? "…" : "Send"}</button>
          ) : (
            <button className={B.primary} onClick={startRec} disabled={busy} aria-label="Record a voice note" title="Record a voice note">🎤</button>
          )}
        </div>
      )}
    </div>
  );
}
