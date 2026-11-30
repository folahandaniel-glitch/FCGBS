import { getWording } from "@/server/services/content";
import { Alert, Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ActionForm, PasswordField, SubmitButton } from "@/components/ui/form";
import { requireLearnerPage } from "@/server/http";
import { changePasswordAction } from "@/app/admin/actions";

export default async function StudentSecurity({ searchParams }: { searchParams: Promise<{ force?: string }> }) {
  const tx = await getWording("Student portal");
  await requireLearnerPage({ allowPasswordChange: true });
  const force = (await searchParams).force;
  return (
    <>
      <PageHeader title={tx("Security")} />
      {force && <Alert tone="warning" title={tx("Please choose a new password")} className="mb-4">{tx("You must change your password before continuing.")}</Alert>}
      <Card className="max-w-xl">
        <CardHeader title={tx("Change password")} />
        <ActionForm action={changePasswordAction} resetOnSuccess className="space-y-4 p-5">
          <PasswordField label={tx("Current password")} name="currentPassword" autoComplete="current-password" />
          <PasswordField label={tx("New password")} name="newPassword" autoComplete="new-password" showStrength />
          <PasswordField label={tx("Confirm new password")} name="confirmPassword" autoComplete="new-password" />
          <SubmitButton>{tx("Change password")}</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
