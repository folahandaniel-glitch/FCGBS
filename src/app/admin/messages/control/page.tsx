import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@/core/permissions";
import { requireStaffPage } from "@/server/http";
import { getSetting } from "@/server/settings";
import { q } from "@/server/raw-sql";
import { ensureGroups, isDeveloper } from "@/server/services/messages";
import type { AutoRule } from "@/core/messages-policy";
import { ActionForm, CheckboxField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Badge, buttonClass, Card, EmptyState, inputClass, PageHeader, Stat, Table, Td, Th } from "@/components/ui/primitives";
import {
  addMemberAction, archiveGroupAction, createGroupAction, deleteGroupAction, groupIconAction, liftPauseAction, memberAction, pauseAction, purgeAction,
  reportAction, saveMessagesSettingsAction, syncAction, updateGroupAction,
} from "./actions";

export const metadata: Metadata = { title: "Messages control centre" };
export const dynamic = "force-dynamic";

const TABS = [["groups", "Groups"], ["reports", "Reports"], ["flags", "Blocked messages"], ["pauses", "Paused accounts"], ["settings", "Rules & settings"]] as const;
const when = (d: unknown) => new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }).format(new Date(String(d)));
const ROLE: Record<string, string> = { SUPER_ADMIN: "Super Admin", STAFF: "Staff", STUDENT: "Student", ALUMNI: "Alumnus", APPLICANT: "Applicant" };

function ruleText(r: AutoRule, courses: Map<string, string>) {
  switch (r.kind) {
    case "staff": return "Automatic: all staff";
    case "everyone": return "Automatic: all staff, students and alumni";
    case "students": return "Automatic: all students, with the staff";
    case "ministry": return "Automatic: students, alumni and staff";
    case "alumni": return "Automatic: alumni, with the staff";
    case "course": return `Automatic: ${courses.get(r.courseId) ?? "course"} lecturers and registered students`;
    default: return "Members added by hand";
  }
}

function RuleFields({ rule, courses }: { rule?: AutoRule; courses: { id: string; name: string }[] }) {
  const k = rule?.kind ?? "manual";
  return (
    <fieldset className="rounded-2xl border border-line p-3 text-sm">
      <legend className="px-2 font-bold text-navy-800">Who belongs</legend>
      {[["manual", "Only people added by hand"], ["staff", "All staff, automatically"], ["everyone", "All staff, students and alumni, automatically"], ["students", "All students and the staff, automatically"], ["ministry", "Students, alumni and staff, automatically"], ["alumni", "Alumni and the staff, automatically"], ["course", "One course (its lecturers and registered students), automatically"]].map(([v, l]) => (
        <label key={v} className="flex items-center gap-2 py-0.5"><input type="radio" name="rule" value={v} defaultChecked={k === v} className="accent-royal-600" /> {l}</label>
      ))}
      <label className="mt-2 block">Course
        <select name="courseId" className={`${inputClass} mt-1`} defaultValue={rule?.kind === "course" ? rule.courseId : ""}><option value="">Choose a course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </label>
    </fieldset>
  );
}

function Hidden(p: Record<string, string>) {
  return <>{Object.entries(p).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;
}

export default async function MessagesControl({ searchParams }: { searchParams: Promise<{ tab?: string; group?: string }> }) {
  const s = await requireStaffPage("messages.moderate");
  const sp = await searchParams;
  const dev = await isDeveloper(s.actor);
  const rulesAccess = can(s.actor, "super.settings");
  await ensureGroups();
  const groupId = sp.group && /^[0-9a-f-]{36}$/i.test(sp.group) ? sp.group : null;
  const tab = groupId ? "group" : (TABS.find(([k]) => k === sp.tab)?.[0] ?? "groups");
  const courses = (await q`SELECT id, code || ': ' || title AS name FROM courses ORDER BY code`).map((c) => ({ id: c.id as string, name: c.name as string }));
  const courseMap = new Map(courses.map((c) => [c.id, c.name]));
  const [c] = await q`SELECT (SELECT count(*)::int FROM msg_reports WHERE status = 'OPEN') AS reports,
                             (SELECT count(*)::int FROM msg_flags WHERE created_at > now() - interval '24 hours') AS flags,
                             (SELECT count(*)::int FROM msg_messages m WHERE m.created_at > now() - interval '24 hours') AS today,
                             (SELECT count(DISTINCT user_id)::int FROM community_suspensions WHERE lifted_at IS NULL AND (until IS NULL OR until > now())) AS paused`;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Communication" title="Messages control centre" description="Groups, membership, reports and the rules for Messages. The Developer and the Super Admins set the rules; moderators are members of staff given the “Moderate Messages” permission in Roles & Permissions." actions={<Link href="/admin/messages" className={buttonClass("secondary")}>Open Messages</Link>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Messages (24 hours)" value={c.today} />
        <Stat label="Refused by the rules (24 hours)" value={c.flags} tone="gold" />
        <Stat label="Open reports" value={c.reports} tone={c.reports ? "red" : "royal"} />
        <Stat label="Paused accounts" value={c.paused} tone="green" />
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Sections">
        {TABS.filter(([k]) => rulesAccess || k !== "settings").map(([k, l]) => (
          <Link key={k} href={`?tab=${k}`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? "bg-royal-600 text-white" : "bg-royal-50 text-navy-800"}`}>{l}</Link>
        ))}
      </nav>
      {tab === "group" && groupId && <GroupPage id={groupId} dev={dev} courses={courses} courseMap={courseMap} />}
      {tab === "groups" && <Groups courses={courses} courseMap={courseMap} />}
      {tab === "reports" && <Reports />}
      {tab === "flags" && <Flags />}
      {tab === "pauses" && <Pauses />}
      {tab === "settings" && rulesAccess && <Settings />}
    </div>
  );
}

async function Groups({ courses, courseMap }: { courses: { id: string; name: string }[]; courseMap: Map<string, string> }) {
  const groups = await q`SELECT c.*, (SELECT count(*)::int FROM msg_members m WHERE m.conversation_id = c.id AND NOT m.removed) AS members, (SELECT count(*)::int FROM msg_messages z WHERE z.conversation_id = c.id) AS msgs
                         FROM msg_conversations c WHERE c.kind = 'GROUP' ORDER BY c.archived, (c.key LIKE 'course:%'), c.name`;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-navy-800">Groups ({groups.length})</h2>
          <ActionForm action={syncAction}><SubmitButton size="sm" variant="secondary" pendingText="Updating…">Update automatic membership</SubmitButton></ActionForm>
        </div>
        <p className="mt-1 text-sm text-muted">Staff, students and alumni join their groups automatically when they open Messages, and course groups follow registrations and lecturer assignments. The button updates everyone at once.</p>
        <ul className="mt-3 divide-y divide-line">
          {groups.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0"><Link href={`?group=${g.id}`} className="font-semibold text-royal-700 hover:underline">{g.name}</Link> {g.archived && <Badge tone="amber">Archived</Badge>} {g.admins_only_post && <Badge tone="blue">Staff post</Badge>}
                <p className="text-xs text-muted">{ruleText(g.rule as AutoRule, courseMap)} · {g.members} members · {g.msgs} messages</p></div>
              <Link href={`?group=${g.id}`} className={buttonClass("secondary", "sm")}>Manage</Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-5">
        <h2 className="text-lg font-bold text-navy-800">Create a group</h2>
        <ActionForm action={createGroupAction} resetOnSuccess className="mt-3 space-y-3">
          <TextField label="Name" name="name" required maxLength={80} />
          <TextAreaField label="Purpose" name="description" rows={2} maxLength={400} />
          <RuleFields courses={courses} />
          <CheckboxField label="Only staff post (announcement group)" name="adminsOnly" />
          <SubmitButton>Create group</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

async function GroupPage({ id, dev, courses, courseMap }: { id: string; dev: boolean; courses: { id: string; name: string }[]; courseMap: Map<string, string> }) {
  const [g] = await q`SELECT * FROM msg_conversations WHERE id = ${id} AND kind = 'GROUP'`;
  if (!g) return <Card><EmptyState title="Group not found" /></Card>;
  const members = await q`SELECT u.id, u.first_name, u.last_name, u.email, u.user_type, m.role, m.source, m.removed FROM msg_members m JOIN users u ON u.id = m.user_id
                          WHERE m.conversation_id = ${id} ORDER BY m.removed, (u.user_type IN ('SUPER_ADMIN','STAFF')) DESC, m.role, u.first_name LIMIT 3000`;
  const active = members.filter((m) => !m.removed), removed = members.filter((m) => m.removed);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-navy-800">{g.name} {g.archived && <Badge tone="amber">Archived</Badge>}</h2><Link href="?tab=groups" className={buttonClass("secondary", "sm")}>All groups</Link></div>
        <p className="text-sm text-muted">{ruleText(g.rule as AutoRule, courseMap)} · {active.length} members</p>
        <Table>
          <thead><tr><Th>Member</Th><Th>Role</Th><Th>How</Th><Th className="text-right">Action</Th></tr></thead>
          <tbody>{active.map((m) => (
            <tr key={m.id}>
              <Td>{m.first_name} {m.last_name}<span className="block text-xs text-muted">{m.email}</span></Td>
              <Td>{ROLE[m.user_type]}{m.role === "ADMIN" && <> · <Badge tone="blue">Group admin</Badge></>}</Td>
              <Td>{m.source === "AUTO" ? "Automatic" : "Added"}</Td>
              <Td className="text-right"><div className="flex justify-end gap-1">
                {["STAFF", "SUPER_ADMIN"].includes(m.user_type) && <ActionForm action={memberAction}><Hidden id={id} user={m.id} what={m.role === "ADMIN" ? "member" : "admin"} /><SubmitButton size="sm" variant="secondary">{m.role === "ADMIN" ? "Remove admin" : "Make admin"}</SubmitButton></ActionForm>}
                {(m.user_type !== "SUPER_ADMIN" || dev) && <ActionForm action={memberAction}><Hidden id={id} user={m.id} what="remove" /><SubmitButton size="sm" variant="danger-outline">Remove</SubmitButton></ActionForm>}
              </div></Td>
            </tr>))}</tbody>
        </Table>
        {removed.length > 0 && <>
          <h3 className="mt-5 text-sm font-bold text-navy-800">Removed (automatic rules will not add them back)</h3>
          <ul className="mt-1 divide-y divide-line text-sm">{removed.map((m) => <li key={m.id} className="flex items-center justify-between py-1.5"><span>{m.first_name} {m.last_name}</span><ActionForm action={memberAction}><Hidden id={id} user={m.id} what="restore" /><SubmitButton size="sm" variant="secondary">Restore</SubmitButton></ActionForm></li>)}</ul>
        </>}
      </Card>
      <div className="space-y-5">
        <Card className="p-5">
          <h3 className="font-bold text-navy-800">Group details</h3>
          <ActionForm action={updateGroupAction} className="mt-3 space-y-3">
            <Hidden id={id} />
            <TextField label="Name" name="name" defaultValue={g.name} required maxLength={80} />
            <TextAreaField label="Purpose" name="description" defaultValue={g.description} rows={2} maxLength={400} />
            <RuleFields rule={g.rule as AutoRule} courses={courses} />
            <CheckboxField label="Only staff post" name="adminsOnly" defaultChecked={g.admins_only_post} />
            <SubmitButton>Save</SubmitButton>
          </ActionForm>
        </Card>
        <Card className="p-5">
          <h3 className="font-bold text-navy-800">Add a member</h3>
          <ActionForm action={addMemberAction} resetOnSuccess className="mt-2 space-y-2"><Hidden id={id} /><TextField label="E-mail address" name="email" type="email" required /><SubmitButton size="sm">Add</SubmitButton></ActionForm>
        </Card>
        <Card className="p-5">
          <h3 className="font-bold text-navy-800">Icon</h3>
          <ActionForm action={groupIconAction} className="mt-2 space-y-2"><Hidden id={id} /><input type="file" name="icon" accept=".png,.jpg,.jpeg,.webp" className={inputClass} /><SubmitButton size="sm" variant="secondary">Upload icon</SubmitButton></ActionForm>
        </Card>
        <Card className="p-5">
          <h3 className="font-bold text-navy-800">{g.archived ? "Restore" : "Archive"}</h3>
          <p className="text-sm text-muted">{g.archived ? "Members can post again." : "Archiving keeps every message and makes the group read-only."}</p>
          <ActionForm action={archiveGroupAction} className="mt-2"><Hidden id={id} on={g.archived ? "0" : "1"} /><SubmitButton size="sm" variant="secondary">{g.archived ? "Restore group" : "Archive group"}</SubmitButton></ActionForm>
        </Card>
        {dev && <Card className="p-5">
          <h3 className="font-bold text-danger-600">Delete group</h3>
          <p className="text-sm text-muted">Permanently deletes the group and all its messages. A deleted default group is not recreated.</p>
          <ActionForm action={deleteGroupAction} redirectTo="/admin/messages/control?tab=groups" className="mt-2 space-y-2"><Hidden id={id} /><TextField label="Type DELETE to confirm" name="confirm" /><SubmitButton size="sm" variant="danger">Delete permanently</SubmitButton></ActionForm>
        </Card>}
      </div>
    </div>
  );
}

async function Reports() {
  const rows = await q`SELECT r.*, u.first_name, u.last_name, c.name AS conv, c.kind, m.sender_id, su.first_name AS s_first, su.last_name AS s_last, su.user_type AS s_type, m.deleted_at
                       FROM msg_reports r LEFT JOIN users u ON u.id = r.reporter_id LEFT JOIN msg_conversations c ON c.id = r.conversation_id
                       LEFT JOIN msg_messages m ON m.id = r.message_id LEFT JOIN users su ON su.id = m.sender_id
                       ORDER BY (r.status = 'OPEN') DESC, r.created_at DESC LIMIT 200`;
  if (!rows.length) return <Card><EmptyState title="No reports" description="Messages that members report appear here." /></Card>;
  return (
    <Card className="p-5"><ul className="divide-y divide-line">{rows.map((r) => (
      <li key={r.id} className="py-3">
        <p className="text-xs text-muted">{when(r.created_at)} · reported by {r.first_name} {r.last_name} · in {r.kind === "DIRECT" ? "a private chat" : r.conv} · <Badge tone={r.status === "OPEN" ? "red" : "green"}>{r.status}</Badge></p>
        <p className="mt-1 text-sm"><b>{r.s_first} {r.s_last}</b> <span className="text-xs text-muted">({ROLE[r.s_type] ?? ""})</span>: {r.snapshot || "(attachment)"} {r.deleted_at && <Badge tone="amber">deleted</Badge>}</p>
        <p className="text-sm text-muted">Reason: {r.reason}</p>
        {r.status === "OPEN" && <div className="mt-2 flex flex-wrap gap-2">
          <ActionForm action={reportAction}><Hidden id={r.id} what="delete" /><SubmitButton size="sm" variant="danger">Remove message</SubmitButton></ActionForm>
          <ActionForm action={reportAction}><Hidden id={r.id} what="dismiss" /><SubmitButton size="sm" variant="secondary">Dismiss</SubmitButton></ActionForm>
          {r.sender_id && r.s_type !== "SUPER_ADMIN" && <ActionForm action={pauseAction}><Hidden user={r.sender_id} hours="24" reason="Paused after a reported message." /><SubmitButton size="sm" variant="danger-outline">Pause sender 24 hours</SubmitButton></ActionForm>}
          {r.conversation_id && <Link className={buttonClass("secondary", "sm")} href={`/admin/messages?c=${r.conversation_id}&m=${r.message_id ?? ""}`}>Open conversation</Link>}
        </div>}
      </li>))}</ul></Card>
  );
}

async function Flags() {
  const rows = await q`SELECT f.*, u.first_name, u.last_name, u.user_type FROM msg_flags f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT 300`;
  if (!rows.length) return <Card><EmptyState title="Nothing refused yet" description="Messages refused by the rules (foul language, insults, flirting, contact details, addresses, links) are listed here. They were never delivered." /></Card>;
  return (
    <Card className="p-5">
      <p className="text-sm text-muted">These messages were refused before delivery. Repeated refusals pause the sender automatically (see Rules & settings).</p>
      <Table><thead><tr><Th>When</Th><Th>Who</Th><Th>Rule</Th><Th>Text</Th></tr></thead>
        <tbody>{rows.map((f) => <tr key={f.id}><Td className="whitespace-nowrap">{when(f.created_at)}</Td><Td>{f.first_name} {f.last_name}<span className="block text-xs text-muted">{ROLE[f.user_type] ?? ""}</span></Td><Td><Badge tone="red">{f.category}</Badge></Td><Td className="max-w-md">{f.excerpt}</Td></tr>)}</tbody></Table>
    </Card>
  );
}

async function Pauses() {
  const rows = await q`SELECT DISTINCT ON (s.user_id) s.user_id, s.reason, s.until, s.created_at, u.first_name, u.last_name, u.user_type FROM community_suspensions s JOIN users u ON u.id = s.user_id
                       WHERE s.lifted_at IS NULL AND (s.until IS NULL OR s.until > now()) ORDER BY s.user_id, s.created_at DESC`;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <Card className="p-5"><h2 className="text-lg font-bold text-navy-800">Paused accounts</h2>
        <p className="text-sm text-muted">A pause covers the whole Community: discussion posts and Messages. Paused people can still read.</p>
        {rows.length === 0 ? <p className="mt-3 text-sm text-muted">Nobody is paused.</p> : <ul className="mt-3 divide-y divide-line text-sm">{rows.map((r) => (
          <li key={r.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><b>{r.first_name} {r.last_name}</b> <span className="text-xs text-muted">{ROLE[r.user_type]}</span><span className="block text-xs text-muted">{r.until ? `until ${when(r.until)}` : "until lifted"} · {r.reason}</span></span>
            <ActionForm action={liftPauseAction}><Hidden user={r.user_id} /><SubmitButton size="sm" variant="secondary">Lift</SubmitButton></ActionForm></li>))}</ul>}
      </Card>
      <Card className="p-5"><h2 className="text-lg font-bold text-navy-800">Pause someone</h2>
        <ActionForm action={pauseAction} resetOnSuccess className="mt-3 space-y-3"><TextField label="E-mail address" name="email" type="email" required /><TextField label="Hours (0 = until lifted)" name="hours" type="number" defaultValue={24} min={0} /><TextField label="Reason (shown to them)" name="reason" maxLength={200} /><SubmitButton variant="danger">Pause</SubmitButton></ActionForm>
      </Card>
    </div>
  );
}

async function Settings() {
  const s = await getSetting("messages");
  const mods = await q`SELECT u.first_name, u.last_name, u.email FROM users u WHERE u.status = 'ACTIVE' AND u.user_type <> 'SUPER_ADMIN'
                       AND EXISTS (SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id WHERE ur.user_id = u.id AND rp.permission_key = 'messages.moderate') ORDER BY u.first_name`;
  return (
    <div className="space-y-5">
      <ActionForm action={saveMessagesSettingsAction} className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-3 p-5"><h2 className="text-lg font-bold text-navy-800">Who can talk to whom</h2>
            <CheckboxField label="Messages switched on" name="enabled" defaultChecked={s.enabled} />
            <CheckboxField label="Members of staff can message each other privately" name="staffStaff" defaultChecked={s.staffStaff} />
            <label className="block text-sm font-medium text-navy-800">Students and staff
              <select name="learnerStaff" defaultValue={s.learnerStaff} className={`${inputClass} mt-1`}><option value="ALL_STAFF">Students and alumni can message any member of staff privately</option><option value="OFF">Students and alumni can message only the Super Admins and moderators</option></select></label>
            <CheckboxField label="Students and alumni can message one another privately" name="learnerLearner" defaultChecked={s.learnerLearner} hint="Off by default. Content rules apply in every chat." />
            <CheckboxField label="Students and alumni can post in their groups" name="learnersPostInGroups" defaultChecked={s.learnersPostInGroups} hint="Off: staff post and everyone else reads and reacts. The College Assembly is always staff-only unless you change that group." />
            <p className="text-xs text-muted">Applicants never have Messages. Anyone can always reach the Super Admins and the moderators.</p>
          </Card>
          <Card className="space-y-3 p-5"><h2 className="text-lg font-bold text-navy-800">Features and retention</h2>
            <CheckboxField label="Attachments (PDF, Office, images; 2 MB after lossless optimisation)" name="attachments" defaultChecked={s.attachments} />
            <CheckboxField label="Voice notes (up to 3 minutes, 2 MB)" name="voiceNotes" defaultChecked={s.voiceNotes} />
            <CheckboxField label="Show online status and last seen" name="showLastSeen" defaultChecked={s.showLastSeen} />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Edit window (minutes)" name="editWindowMin" type="number" min={0} defaultValue={s.editWindowMin} />
              <TextField label="Delete window (minutes)" name="deleteWindowMin" type="number" min={0} defaultValue={s.deleteWindowMin} />
              <TextField label="Keep deleted messages (days)" name="retentionDays" type="number" min={30} defaultValue={s.retentionDays} />
              <TextField label="Refusals in 24 hours before an automatic pause (0 = never)" name="autoPauseAfter" type="number" min={0} defaultValue={s.autoPauseAfter} />
            </div>
          </Card>
        </div>
        <Card className="space-y-3 p-5"><h2 className="text-lg font-bold text-navy-800">Content rules</h2>
          <p className="text-sm text-muted">Always refused: foul language and insults (English, Pidgin and Yoruba), romantic or sexual advances, phone numbers, e-mail addresses, home addresses and locations, social-media handles and other apps, and links outside the approved websites. The blocked words below also apply to Community discussion posts.</p>
          <TextAreaField label="Blocked words (one per line or comma-separated)" name="blockedWords" defaultValue={s.blockedWords} rows={4} />
          <div className="grid gap-3 md:grid-cols-2">
            <TextAreaField label="Allowed exceptions (words wrongly refused in your context)" name="allowedWords" defaultValue={s.allowedWords} rows={4} />
            <TextAreaField label="Approved websites (links to these are allowed)" name="allowedDomains" defaultValue={s.allowedDomains} rows={4} hint="Comma or line separated, e.g. youtube.com. The college's own site is always allowed." />
          </div>
          <p className="text-sm text-muted">Attachments are checked by type and content; Office files with macros, ActiveX, embedded programs or remote templates, and PDFs with scripts, launch actions or embedded files are refused. No commercial antivirus engine is connected.</p>
        </Card>
        <SubmitButton>Save rules</SubmitButton>
      </ActionForm>
      <Card className="p-5"><h2 className="text-lg font-bold text-navy-800">Moderators</h2>
        <p className="text-sm text-muted">Give a member of staff a role with the “Moderate Messages” permission in <Link href="/admin/roles" className="font-semibold text-royal-600 hover:underline">Roles & Permissions</Link>. Moderators manage groups, reports and pauses; they cannot change these rules or delete groups.</p>
        {mods.length ? <ul className="mt-2 text-sm">{mods.map((m) => <li key={m.email}>{m.first_name} {m.last_name} <span className="text-muted">({m.email})</span></li>)}</ul> : <p className="mt-2 text-sm text-muted">Only the Developer and the Super Admins control Messages at the moment.</p>}
      </Card>
      <Card className="p-5"><h2 className="text-lg font-bold text-navy-800">Erase expired deleted messages</h2><p className="text-sm text-muted">Runs automatically; use this to run it now.</p>
        <ActionForm action={purgeAction} className="mt-2"><SubmitButton size="sm" variant="secondary">Run now</SubmitButton></ActionForm></Card>
    </div>
  );
}
