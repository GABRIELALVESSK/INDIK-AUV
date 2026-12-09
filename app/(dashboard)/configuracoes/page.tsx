import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listReportRecipients } from "@/src/services/report.service";
import { listNotificationRules } from "@/src/services/settings.service";
import { listCouriers } from "@/src/services/shipments.service";
import { RecipientsManager } from "@/src/components/configuracoes/recipients-manager";
import { NotificationRulesManager } from "@/src/components/configuracoes/notification-rules-manager";
import { CouriersManager } from "@/src/components/configuracoes/couriers-manager";

export default async function SettingsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");
  if (session.profile.role !== "admin") redirect("/");

  const [recRes, rulesRes, couriersRes] = await Promise.all([
    listReportRecipients(),
    listNotificationRules(),
    listCouriers(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#262626]">
          Configurações
        </h1>
        <p className="text-sm text-neutral-500">
          Entregadores, destinatários de relatório e regras de avisos da
          organização {session.organization.name}.
        </p>
      </div>

      <CouriersManager initialCouriers={couriersRes.data ?? []} />
      <RecipientsManager initialRecipients={recRes.data ?? []} />
      <NotificationRulesManager initialRules={rulesRes.data ?? []} />
    </div>
  );
}
