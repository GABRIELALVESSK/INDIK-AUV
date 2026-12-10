import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listReportRecipients } from "@/src/services/report.service";
import { listNotificationRules } from "@/src/services/settings.service";
import { listCouriers } from "@/src/services/shipments.service";
import { listUserAccounts } from "@/src/services/users.service";
import { SettingsTabs } from "@/src/components/configuracoes/settings-tabs";

export default async function SettingsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");
  if (session.profile.role !== "admin" && session.profile.role !== "gestor") {
    redirect("/");
  }

  const [condosRes, accountsRes, recRes, rulesRes, couriersRes] =
    await Promise.all([
      listCondominiums(),
      listUserAccounts(),
      listReportRecipients(),
      listNotificationRules(),
      listCouriers(),
    ]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-[#262626]">
          Configurações
        </h1>
        <p className="text-xs text-neutral-500">
          Cadastro de condomínios, contas de usuários, entregadores,
          destinatários e regras de avisos.
        </p>
      </div>

      <SettingsTabs
        initialCondominiums={condosRes.data ?? []}
        initialAccounts={accountsRes.data ?? []}
        initialCouriers={couriersRes.data ?? []}
        initialRecipients={recRes.data ?? []}
        initialRules={rulesRes.data ?? []}
        canManageCondos={true}
        currentUserId={session.userId}
      />
    </div>
  );
}
