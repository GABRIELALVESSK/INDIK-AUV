"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, BellRing, Mail, ShieldAlert } from "lucide-react";
import type { NotificationRuleRow } from "@/src/services/settings.service";
import type { AlertDispatchRow } from "@/src/services/notifications.service";
import type { ReportRecipientRow } from "@/src/services/report.service";
import { saveNotificationRuleAction } from "@/app/(dashboard)/configuracoes/actions";
import { normalizeRecipientTopics, type EmailTopic } from "@/src/lib/email-topics";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

const EVENT_LABELS: Record<string, string> = {
  insurance_due: "Vencimento de Seguro",
  sindico_mandate: "Mandato de Síndico",
  assembly_notice: "Prazo de Edital de Assembleia",
  ago_expected: "Próxima AGO Esperada",
  quota_overdue: "Cota Atrasada",
  certificate_expiring: "Vencimento de Certificado Digital",
  digital_certificate: "Certificado Digital (Legado)",
};

const DEFAULT_DAYS_BY_EVENT: Record<string, string> = {
  insurance_due: "60, 30, 15, 0",
  sindico_mandate: "45, 30, 15, 0, -7",
  assembly_notice: "15, 7, 3, 0",
  ago_expected: "60, 30, 15, 0",
  quota_overdue: "5, 0",
  certificate_expiring: "30",
};

export function NotificationRulesManager({
  initialRules,
  initialDispatches = [],
  recipients = [],
}: {
  initialRules: NotificationRuleRow[];
  initialDispatches?: AlertDispatchRow[];
  recipients?: ReportRecipientRow[];
}) {
  const [rules, setRules] = useState(initialRules);
  const [selectedEvent, setSelectedEvent] = useState("insurance_due");
  const [daysInput, setDaysInput] = useState(
    initialRules.find((r) => r.event_type === "insurance_due")?.days_before.join(", ") ??
      DEFAULT_DAYS_BY_EVENT.insurance_due,
  );
  const [targetRole, setTargetRole] = useState<string>(
    initialRules.find((r) => r.event_type === "insurance_due")?.target_role ?? "seguros",
  );
  const [activeRule, setActiveRule] = useState<boolean>(
    initialRules.find((r) => r.event_type === "insurance_due")?.active ?? true,
  );
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [isPending, startTransition] = useTransition();

  const failedDispatches = initialDispatches.filter((d) => d.status === "failed");

  function handleSelectEvent(eventType: string) {
    setSelectedEvent(eventType);
    const existing = rules.find((r) => r.event_type === eventType);
    setDaysInput(
      existing
        ? existing.days_before.join(", ")
        : DEFAULT_DAYS_BY_EVENT[eventType] ?? "30, 15, 0",
    );
    setTargetRole(
      existing?.target_role ??
        (eventType === "insurance_due" ? "seguros" : "gestor"),
    );
    setActiveRule(existing?.active ?? true);
  }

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
    const parsedDays = daysInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n) && n >= -30);

    if (parsedDays.length === 0) {
      setFeedback({
        type: "error",
        text: "Informe pelo menos um prazo válido em dias (ex.: 60, 30, 15).",
      });
      return;
    }

    const fd = new FormData(e.currentTarget);
    fd.set("active", activeRule ? "true" : "false");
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
                E-mail único consolidado por destinatário e controle anti-duplicidade.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {rules.length} regra(s)
          </span>
        </div>

        {failedDispatches.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">
                {failedDispatches.length} falha(s) recente(s) no disparo de alertas
              </p>
              <p className="mt-0.5 text-[11px] text-red-700">
                {failedDispatches[0]?.error_message ??
                  "Verifique os destinatários ou configuração SMTP."}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="nr-event" className="text-xs text-slate-600">
              Tipo de Alerta
            </Label>
            <select
              id="nr-event"
              name="event_type"
              value={selectedEvent}
              onChange={(e) => handleSelectEvent(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#ea4c00] focus:outline-none"
            >
              <option value="insurance_due">Vencimento de Seguro</option>
              <option value="sindico_mandate">Mandato de Síndico</option>
              <option value="assembly_notice">Prazo de Edital de Assembleia</option>
              <option value="ago_expected">Próxima AGO Esperada</option>
              <option value="quota_overdue">Cota Atrasada</option>
              <option value="certificate_expiring">
                Vencimento de Certificado Digital
              </option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-role" className="text-xs text-slate-600">
              Perfil Destino (fallback: gestor/admin)
            </Label>
            <select
              id="nr-role"
              name="target_role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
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
              Marcos em dias (negativo = após vencer)
            </Label>
            <Input
              id="nr-days"
              name="days_before"
              value={daysInput}
              onChange={(e) => setDaysInput(e.target.value)}
              required
            />
          </div>
          <div className="flex items-end gap-2">
            <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={activeRule}
                onChange={(e) => setActiveRule(e.target.checked)}
                className="h-4 w-4 accent-[#ea4c00]"
              />
              Ativa
            </label>
            <Button type="submit" className="flex-1" disabled={isPending}>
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
            <p className="p-4 text-center text-xs text-slate-400">
              Nenhuma regra personalizada salva ainda (usando padrões automáticos).
            </p>
          ) : (
            rules.map((r) => {
              const subscribed = recipients.filter((rec) =>
                normalizeRecipientTopics(rec.topics).includes(
                  r.event_type as EmailTopic,
                ),
              );
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelectEvent(r.event_type)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-orange-50/25"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {EVENT_LABELS[r.event_type] ?? r.event_type}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Marcos: {r.days_before.join(", ")} dias ·{" "}
                      {subscribed.length > 0 ? (
                        <span className="font-medium text-[#c2410c]">
                          {subscribed.length} destinatário(s) selecionado(s)
                        </span>
                      ) : (
                        <>
                          Fallback:{" "}
                          <span className="font-medium text-slate-700">
                            {r.target_role}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <Badge variant={r.active ? "success" : "muted"}>
                    {r.active ? "Ativa" : "Inativa"}
                  </Badge>
                </button>
              );
            })
          )}

          {/* Stub explícito da Prioridade 2 */}
          <div className="flex items-center justify-between gap-3 bg-slate-50/60 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-700">
                  Certificado Digital
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  Stub reservado · tabela nasce na Prioridade 2
                </p>
              </div>
            </div>
            <Badge variant="muted">Stub P2</Badge>
          </div>
        </div>

        {initialDispatches.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Últimos Disparos (alert_dispatches)
            </p>
            <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100 text-xs">
              {initialDispatches.slice(0, 8).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-slate-800">
                      {EVENT_LABELS[d.alert_type] ?? d.alert_type}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-400">
                      {formatDateBR(d.dispatch_date)} · D{d.milestone_days >= 0 ? `-${d.milestone_days}` : `+${Math.abs(d.milestone_days)}`}
                    </span>
                    {d.fallback_used && (
                      <span className="ml-1.5 text-[10px] font-medium text-amber-600">
                        (fallback)
                      </span>
                    )}
                    {d.error_message && (
                      <p className="truncate text-[10px] text-red-600">
                        {d.error_message}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant={
                      d.status === "sent"
                        ? "success"
                        : d.status === "skipped"
                          ? "muted"
                          : "danger"
                    }
                  >
                    {d.status === "sent"
                      ? "Enviado"
                      : d.status === "skipped"
                        ? "Backfill"
                        : "Falhou"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
