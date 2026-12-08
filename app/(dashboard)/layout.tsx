import { redirect } from "next/navigation";
import {
  getCurrentSessionContext,
  ROLE_LABELS,
} from "@/src/services/auth.service";
import { AppShell } from "@/src/components/layout/app-shell";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getCurrentSessionContext();

  if (!session) {
    redirect("/login");
  }

  return (
    <AppShell
      organizationName={session.organization.name}
      userName={session.profile.full_name}
      role={session.profile.role}
      roleLabel={ROLE_LABELS[session.profile.role]}
    >
      {children}
    </AppShell>
  );
}
