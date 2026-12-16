"use client";

import { useState, useTransition } from "react";
import { BellRing, Mail } from "lucide-react";
import type { NotificationRuleRow } from "@/src/services/settings.service";
import { saveNotificationRuleAction } from "@/app/(dashboard)/configuracoes/actions";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

const EVENT_LABELS: Record<string, string> = {
  insurance_due: "Vencimento de Seguro",
  quota_overdue: "Cota Atrasada",
  assembly_notice: "Prazo de Edital de Assembleia",
};

export function NotificationRulesManager({
  initialRules,
}: {
  initialRules: NotificationRuleRow[];
}) {
  const [rules, setRules] = useState(initialRules);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSendInsuranceAlerts() {
    setFeedback(null);
    startTransition(async () => {
      const res = await fetch("/api/notifications/insurance-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          custom_email: testEmail.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Erro ao disparar avisos de seguro.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text: data.message ?? "Avisos processados com sucesso.",
      });
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveNotificationRuleAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao salvar regra.",
        });
        return;
      }
      setRules((prev) => {
        const exists = prev.some((r) => r.id === res.data!.id);
        return exists
          ? prev.map((r) => (r.id === res.data!.id ? res.data! : r))
          : [...prev, res.data!];
      });
      setFeedback({ type: "ok", text: "Regra de aviso salva com sucesso." });
    });
  }

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ed] text-[#ea4c00] ring-1 ring-orange-200/70">
              <BellRing className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Regras de Avisos Automáticos (07h)
              </h2>
              <p className="text-[11px] text-slate-500">
                Defina os dias de antecedência e o perfil notificado.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {rules.length} regra(s)
          </span>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="nr-event" className="text-xs text-slate-600">
              Evento
            </Label>
            <select
              id="nr-event"
              name="event_type"
              className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#ea4c00] focus:outline-none"
            >
              <option value="insurance_due">Vencimento de Seguro</option>
              <option value="quota_overdue">Cota Atrasada</option>
              <option value="assembly_notice">Edital de Assembleia</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-role" className="text-xs text-slate-600">
              Perfil Destino
            </Label>
            <select
              id="nr-role"
              name="target_role"
              defaultValue="seguros"
              className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#ea4c00] focus:outline-none"
            >
              <option value="seguros">Seguros</option>
              <option value="gestor">Gestor</option>
              <option value="admin">Admin</option>
              <option value="operador">Operador</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-days" className="text-xs text-slate-600">
              Dias antes (separados por vírgula)
            </Label>
            <Input
              id="nr-days"
              name="days_before"
              defaultValue="60, 30, 15"
              required
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={isPending}>
              Salvar Regra
            </Button>
          </div>
        </form>

        {feedback && (
          <div
            className={
              feedback.type === "error"
                ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                : "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
            }
          >
            {feedback.text}
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="nr-test-email" className="text-[11px] text-slate-600">
              Disparo manual de Avisos de Seguro (opcional: e-mail específico)
            </Label>
            <Input
              id="nr-test-email"
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Deixe vazio para enviar ao perfil da regra"
              className="h-9 bg-white text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0"
            disabled={isPending}
            onClick={handleSendInsuranceAlerts}
          >
            <Mail className="h-4 w-4" />
            {isPending ? "Enviando..." : "Enviar Avisos"}
          </Button>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {rules.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-400">
              Nenhuma regra cadastrada ainda. Salve acima para ativar os avisos
              automáticos.
            </p>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-orange-50/25"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {EVENT_LABELS[r.event_type] ?? r.event_type}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Avisar com {r.days_before.join(", ")} dias · Perfil:{" "}
                    <span className="font-medium text-slate-700">
                      {r.target_role}
                    </span>
                  </p>
                </div>
                <Badge variant={r.active ? "success" : "muted"}>
                  {r.active ? "Ativa" : "Inativa"}
                </Badge>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
