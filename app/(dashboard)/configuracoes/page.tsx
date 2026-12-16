import { Settings } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listReportRecipients } from "@/src/services/report.service";
import { listNotificationRules } from "@/src/services/settings.service";
import { listRecentAlertDispatches } from "@/src/services/notifications.service";
import { listCouriers } from "@/src/services/shipments.service";
import { listUserAccounts } from "@/src/services/users.service";
import { SettingsTabs } from "@/src/components/configuracoes/settings-tabs";
import { PageHeader } from "@/src/components/layout/page-header";

export default async function SettingsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");
  if (session.profile.role !== "admin" && session.profile.role !== "gestor") {
    redirect("/");
  }

  const [condosRes, accountsRes, recRes, rulesRes, couriersRes, dispatches] =
    await Promise.all([
      listCondominiums(),
      listUserAccounts(),
      listReportRecipients(),
      listNotificationRules(),
      listCouriers(),
      listRecentAlertDispatches(),
    ]);

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Configurações"
        description="Cadastro de condomínios, contas de usuários, entregadores, destinatários e regras de avisos."
        icon={Settings}
      />

      <SettingsTabs
        initialCondominiums={condosRes.data ?? []}
        initialAccounts={accountsRes.data ?? []}
        initialCouriers={couriersRes.data ?? []}
        initialRecipients={recRes.data ?? []}
        initialRules={rulesRes.data ?? []}
        initialDispatches={dispatches}
        canManageCondos={true}
        currentUserId={session.userId}
      />
    </div>
  );
}
