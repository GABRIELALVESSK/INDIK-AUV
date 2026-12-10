"use client";

import { useState } from "react";
import { Bell, Building2, Mail, Truck, Users } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { CourierOption } from "@/src/services/shipments.service";
import type { ReportRecipientRow } from "@/src/services/report.service";
import type { NotificationRuleRow } from "@/src/services/settings.service";
import type { UserAccountRow } from "@/src/services/users.service";
import { CondominiumsManager } from "@/src/components/condominios/condominiums-manager";
import { AccountsManager } from "@/src/components/configuracoes/accounts-manager";
import { CouriersManager } from "@/src/components/configuracoes/couriers-manager";
import { RecipientsManager } from "@/src/components/configuracoes/recipients-manager";
import { NotificationRulesManager } from "@/src/components/configuracoes/notification-rules-manager";

type SettingsTab =
  | "condominios"
  | "contas"
  | "entregadores"
  | "destinatarios"
  | "avisos";

interface SettingsTabsProps {
  initialCondominiums: CondominiumRow[];
  initialAccounts: UserAccountRow[];
  initialCouriers: CourierOption[];
  initialRecipients: ReportRecipientRow[];
  initialRules: NotificationRuleRow[];
  canManageCondos: boolean;
  currentUserId: string;
}

export function SettingsTabs({
  initialCondominiums,
  initialAccounts,
  initialCouriers,
  initialRecipients,
  initialRules,
  canManageCondos,
  currentUserId,
}: SettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("condominios");

  const tabs: Array<{
    key: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      key: "condominios",
      label: "Condomínios",
      icon: Building2,
      count: initialCondominiums.length,
    },
    {
      key: "contas",
      label: "Contas",
      icon: Users,
      count: initialAccounts.length,
    },
    {
      key: "entregadores",
      label: "Entregadores",
      icon: Truck,
      count: initialCouriers.length,
    },
    {
      key: "destinatarios",
      label: "Destinatários",
      icon: Mail,
      count: initialRecipients.length,
    },
    {
      key: "avisos",
      label: "Regras de Avisos",
      icon: Bell,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-0.5 py-1 pb-3 sm:flex-wrap">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:py-1.5 ${
                active
                  ? "bg-orange-500 text-white shadow-sm"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    active
                      ? "bg-orange-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "condominios" && (
        <CondominiumsManager
          initialItems={initialCondominiums}
          canManage={canManageCondos}
        />
      )}

      {activeTab === "contas" && (
        <AccountsManager
          initialAccounts={initialAccounts}
          currentUserId={currentUserId}
        />
      )}

      {activeTab === "entregadores" && (
        <CouriersManager initialCouriers={initialCouriers} />
      )}

      {activeTab === "destinatarios" && (
        <RecipientsManager initialRecipients={initialRecipients} />
      )}

      {activeTab === "avisos" && (
        <NotificationRulesManager initialRules={initialRules} />
      )}
    </div>
  );
}
