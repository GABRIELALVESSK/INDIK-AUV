"use client";

import { useState, useTransition } from "react";
import { BellRing, Mail } from "lucide-react";
import type { NotificationRuleRow } from "@/src/services/settings.service";
import { saveNotificationRuleAction } from "@/app/(dashboard)/configuracoes/actions";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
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
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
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
        setFeedback({ type: "error", text: res.error ?? "Erro ao salvar regra." });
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4" />
          Regras de Avisos Automáticos (07:00)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="nr-event">Evento</Label>
            <select id="nr-event" name="event_type" className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="insurance_due">Vencimento de Seguro</option>
              <option value="quota_overdue">Cota Atrasada</option>
              <option value="assembly_notice">Edital de Assembleia</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-days">Dias antes (vírgula)</Label>
            <Input id="nr-days" name="days_before" defaultValue="60, 30, 15" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="nr-role">Perfil Destino</Label>
            <select id="nr-role" name="target_role" defaultValue="seguros" className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="seguros">Seguros</option>
              <option value="gestor">Gestor</option>
              <option value="admin">Admin</option>
              <option value="operador">Operador</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={isPending}>
              Salvar Regra
            </Button>
          </div>
        </form>

        {feedback && (
          <p
            className={
              feedback.type === "error"
                ? "text-sm text-red-600"
                : "text-sm text-emerald-700"
            }
          >
            {feedback.text}
          </p>
        )}

        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="nr-test-email" className="text-xs">
              Testar / Disparar Avisos de Seguro Agora (opcional: informe e-mail ou deixe em branco para usar o perfil da regra)
            </Label>
            <Input
              id="nr-test-email"
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Deixe vazio para enviar ao perfil configurado na regra"
              className="h-9 bg-white"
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
            {isPending ? "Enviando..." : "Enviar Avisos de Seguro"}
          </Button>
        </div>

        <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {rules.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">
              Nenhuma regra cadastrada ainda. Salve acima para ativar os avisos
              padrão (ex.: 60, 30, 15 dias para Seguros).
            </p>
          ) : (
            rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900">
                    {EVENT_LABELS[r.event_type] ?? r.event_type}
                  </p>
                  <p className="text-xs text-slate-500">
                    Avisar com {r.days_before.join(", ")} dias · Perfil: {r.target_role}
                  </p>
                </div>
                <Badge variant={r.active ? "success" : "muted"}>
                  {r.active ? "Ativa" : "Inativa"}
                </Badge>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
