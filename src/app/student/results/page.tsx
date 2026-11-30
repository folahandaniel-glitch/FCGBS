import { getWording } from "@/server/services/content";
import { Alert, Badge, Card, CardHeader, EmptyState, PageHeader, Stat, Table, Td, Th } from "@/components/ui/primitives";
import { Confirm } from "@/components/admin/row-actions";
import { requireLearnerPage } from "@/server/http";
import { enrolmentSummary } from "@/server/services/academics";
import { learnerContext } from "@/server/services/learner";
import { appealAction } from "../actions";

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const tx = await getWording("Student portal");
  const sess = await requireLearnerPage();
  const lc = await learnerContext(sess.user.id);
  if (!lc?.primary) return <EmptyState title={tx("No active enrolment.")} />;
  const sum = await enrolmentSummary(lc.primary.e.id);
  const sp = await searchParams;
  return (
    <>
      <PageHeader title={tx("Results, GPA & CGPA")} description={tx("Only results that have been reviewed, approved and published appear here. Calculations are made on the server.")} />
      {sp.submitted && <Alert tone="success" className="mb-4">{tx("Your examination was submitted. Results appear here after your lecturer and the Registrar publish them.")}</Alert>}
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label={tx("CGPA")} value={sum.records.some((r) => r.graded) ? sum.cgpa.toFixed(2) : "—"} tone="gold" hint={sum.classification ?? undefined} />
        <Stat label={tx("Credits earned")} value={sum.creditsEarned} />
        <Stat label={tx("Standing")} value={sum.standing.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())} tone="green" />
        <Stat label={tx("Courses graded")} value={sum.records.filter((r) => r.graded).length} tone="navy" />
      </div>
      {sum.terms.length === 0 && <Card className="mt-6"><EmptyState title={tx("No examination results are available.")} /></Card>}
      {sum.terms.map((t) => (
        <Card key={t.name} className="mt-6">
          <CardHeader title={t.name} description={`Semester GPA ${t.gpa.toFixed(2)} · ${t.credits} credits earned`} />
          <Table><thead><tr><Th>{tx("Code")}</Th><Th>{tx("Course")}</Th><Th>{tx("Credits")}</Th><Th>{tx("Total")}</Th><Th>{tx("Grade")}</Th><Th /></tr></thead><tbody>
            {t.records.map((r) => <tr key={r.courseId + r.order}><Td className="font-mono text-xs">{r.code}</Td><Td>{r.title}</Td><Td>{r.credits}</Td><Td>{r.total ?? "—"}</Td><Td><Badge tone={r.passed ? "green" : "red"}>{r.grade}</Badge></Td><Td>{r.graded && <Confirm label={tx("Appeal")} title={`Appeal ${r.code}`} description={tx("Explain why you believe this result should be reviewed. The Academic Board will consider it.")} reason run={async ({ reason }) => { "use server"; const { dbResultId } = await import("@/server/services/appeal-lookup"); return appealAction(await dbResultId(r.courseId), reason); }} variant="secondary" confirmVariant="primary" confirmLabel={tx("Submit appeal")} />}</Td></tr>)}
          </tbody></Table>
        </Card>
      ))}
    </>
  );
}
