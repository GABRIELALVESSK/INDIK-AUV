"use client";

import { useState } from "react";
import { Building2, Mail, Truck, Users } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { CourierOption } from "@/src/services/shipments.service";
import type { ReportRecipientRow } from "@/src/services/report.service";
import type { NotificationRuleRow } from "@/src/services/settings.service";
import type { AlertDispatchRow } from "@/src/services/notifications.service";
import type { UserAccountRow } from "@/src/services/users.service";
import { CondominiumsManager } from "@/src/components/condominios/condominiums-manager";
import { AccountsManager } from "@/src/components/configuracoes/accounts-manager";
import { CouriersManager } from "@/src/components/configuracoes/couriers-manager";
import { RecipientsManager } from "@/src/components/configuracoes/recipients-manager";
import { NotificationRulesManager } from "@/src/components/configuracoes/notification-rules-manager";

type SettingsTab =
  | "contas"
  | "condominios"
  | "entregadores"
  | "destinatarios";

interface SettingsTabsProps {
  initialCondominiums: CondominiumRow[];
  initialAccounts: UserAccountRow[];
  initialCouriers: CourierOption[];
  initialRecipients: ReportRecipientRow[];
  initialRules: NotificationRuleRow[];
  initialDispatches: AlertDispatchRow[];
  canManageCondos: boolean;
  currentUserId: string;
}

export function SettingsTabs({
  initialCondominiums,
  initialAccounts,
  initialCouriers,
  initialRecipients,
  initialRules,
  initialDispatches,
  canManageCondos,
  currentUserId,
}: SettingsTabsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("contas");
  const [recipients, setRecipients] = useState(initialRecipients);

  const tabs: Array<{
    key: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      key: "contas",
      label: "Contas",
      icon: Users,
      count: initialAccounts.length,
    },
    {
      key: "condominios",
      label: "Condomínios",
      icon: Building2,
      count: initialCondominiums.length,
    },
    {
      key: "entregadores",
      label: "Entregadores",
      icon: Truck,
      count: initialCouriers.length,
    },
    {
      key: "destinatarios",
      label: "Destinatários & Avisos",
      icon: Mail,
      count: recipients.length,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-wrap sm:p-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:py-1.5 ${
                active
                  ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs shadow-orange-500/15"
                  : "border border-slate-200/90 bg-white text-slate-600 hover:border-[#ea4c00]/35 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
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

      {activeTab === "contas" && (
        <AccountsManager
          initialAccounts={initialAccounts}
          currentUserId={currentUserId}
        />
      )}
      {activeTab === "condominios" && (
        <CondominiumsManager
          initialItems={initialCondominiums}
          canManage={canManageCondos}
        />
      )}
      {activeTab === "entregadores" && (
        <CouriersManager initialCouriers={initialCouriers} />
      )}
      {activeTab === "destinatarios" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-6">
            <RecipientsManager
              recipients={recipients}
              onRecipientsChange={setRecipients}
              accounts={initialAccounts}
            />
          </div>
          <div className="min-w-0 xl:col-span-6">
            <NotificationRulesManager
              initialRules={initialRules}
              initialDispatches={initialDispatches}
              recipients={recipients}
            />
          </div>
        </div>
      )}
    </div>
  );
}
