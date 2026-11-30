import { getWording } from "@/server/services/content";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { ActionForm, NewPasswordPair, PasswordField, SubmitButton, TextField } from "@/components/ui/form";
import { getSession } from "@/server/http";
import { ownerEmail, superAdminExists } from "@/server/services/auth";
import { backendLoginAction, setupAction } from "../actions";

export const metadata: Metadata = { title: "Staff portal", robots: { index: false } };

export default async function BackendPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const tx = await getWording("Sign-in screens");
  const sp = await searchParams;
  const s = await getSession();
  if (s && !s.mfaPending && (s.user.userType === "STAFF" || s.user.userType === "SUPER_ADMIN")) redirect("/admin");
  const needsSetup = !(await superAdminExists());
  if (needsSetup) {
    return (
      <AuthShell title={tx("First-time setup")} subtitle={tx("Create the Super Admin account. Only the owner e-mail and the setup key from the server can do this.")} wide tone="staff">
        <ActionForm action={setupAction} className="space-y-4">
          <TextField label={tx("Owner email")} name="email" type="email" defaultValue={process.env.NODE_ENV === "production" ? "" : ownerEmail()} required />
          <PasswordField label={tx("Setup key")} name="setupToken" autoComplete="one-time-code" hint="The SETUP_TOKEN value from the server environment." />
          <div className="grid gap-4 sm:grid-cols-2"><TextField label={tx("First name")} name="firstName" /><TextField label={tx("Last name")} name="lastName" /></div>
          <NewPasswordPair />
          <SubmitButton className="w-full" size="lg" pendingText={tx("Creating…")}>{tx("Create Super Admin")}</SubmitButton>
        </ActionForm>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={tx("Faculty & Administration")} subtitle={tx("Staff sign-in.")} tone="staff">
      <ActionForm action={backendLoginAction} className="space-y-4">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        <TextField label={tx("Email")} name="identifier" type="email" autoComplete="username" required />
        <PasswordField label={tx("Password")} name="password" autoComplete="current-password" />
        <SubmitButton className="w-full" size="lg" pendingText={tx("Signing in…")}>{tx("Sign in")}</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-center text-sm"><Link href="/forgot-password" className="font-semibold text-royal-700 hover:underline">{tx("Forgot password?")}</Link></p>
    </AuthShell>
  );
}
