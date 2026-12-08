"use client";

import { useState, useTransition } from "react";
import { ExternalLink, Plus, Upload } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { InsurancePolicyWithCondo } from "@/src/services/insurance.service";
import { createPolicyAction } from "@/app/(dashboard)/seguros/actions";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface InsuranceManagerProps {
  initialPolicies: InsurancePolicyWithCondo[];
  condominiums: CondominiumRow[];
}

export function InsuranceManager({
  initialPolicies,
  condominiums,
}: InsuranceManagerProps) {
  const [policies, setPolicies] = useState(initialPolicies);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await createPolicyAction(formData);
      if (!res.ok || !res.data) {
        setFeedback({ type: "error", text: res.error ?? "Erro ao cadastrar apólice." });
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setPolicies((prev) =>
        [
          ...prev,
          {
            ...res.data!,
            premium: Number(res.data!.premium),
            condominium_name: condo?.name ?? "-",
          },
        ].sort((a, b) => a.effective_due_date.localeCompare(b.effective_due_date)),
      );
      form.reset();
      setFeedback({ type: "ok", text: "Apólice cadastrada com sucesso." });
    });
  }

  async function handleFileUpload(policyId: string, file: File) {
    setFeedback(null);
    const fd = new FormData();
    fd.set("policy_id", policyId);
    fd.set("file", file);

    const res = await fetch("/api/nextcloud/upload", {
      method: "POST",
      body: fd,
    });
    const data = (await res.json()) as {
      ok: boolean;
      attachment_status?: "ok" | "pendente_anexo" | "sem_anexo";
      attachment_share_url?: string | null;
      message?: string;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      setFeedback({ type: "error", text: data.error ?? "Falha no upload." });
      return;
    }

    setPolicies((prev) =>
      prev.map((p) =>
        p.id === policyId
          ? {
              ...p,
              attachment_status: data.attachment_status ?? p.attachment_status,
              attachment_share_url: data.attachment_share_url ?? p.attachment_share_url,
            }
          : p,
      ),
    );
    setFeedback({
      type: "ok",
      text: data.message ?? "Anexo processado.",
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nova Apólice de Seguro</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ins-condo">Condomínio</Label>
              <select
                id="ins-condo"
                name="condominium_id"
                required
                className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Selecione...</option>
                {condominiums
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-insurer">Seguradora</Label>
              <Input id="ins-insurer" name="insurer" placeholder="Porto Seguro" required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-number">Nº Apólice</Label>
              <Input id="ins-number" name="policy_number" required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-start">Início Vigência</Label>
              <Input id="ins-start" name="start_date" type="date" required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-end">Fim Vigência</Label>
              <Input id="ins-end" name="end_date" type="date" required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-premium">Prêmio (R$)</Label>
              <Input id="ins-premium" name="premium" type="number" step="0.01" min="0" required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ins-inst">Parcelas</Label>
              <Input id="ins-inst" name="installments_count" type="number" min="1" defaultValue="1" required />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <Button type="submit" disabled={isPending}>
                <Plus className="h-4 w-4" />
                {isPending ? "Salvando..." : "Cadastrar Apólice"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              : "rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          }
        >
          {feedback.text}
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Seguradora / Apólice</th>
                  <th className="px-4 py-3">Vencimento Efetivo</th>
                  <th className="px-4 py-3 text-right">Prêmio</th>
                  <th className="px-4 py-3">Anexo (Nextcloud)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {policies.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma apólice cadastrada.
                    </td>
                  </tr>
                ) : (
                  policies.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {p.condominium_name}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{p.insurer}</div>
                        <div className="text-xs text-slate-500">
                          Nº {p.policy_number} · {p.installments_count}x
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-900">
                        {formatDateBR(`${p.effective_due_date}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrencyBRL(p.premium)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              p.attachment_status === "ok"
                                ? "success"
                                : p.attachment_status === "pendente_anexo"
                                  ? "danger"
                                  : "muted"
                            }
                          >
                            {p.attachment_status === "ok"
                              ? "Anexado"
                              : p.attachment_status === "pendente_anexo"
                                ? "Pendente"
                                : "Sem anexo"}
                          </Badge>

                          {p.attachment_share_url && (
                            <a
                              href={p.attachment_share_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 underline"
                            >
                              Abrir PDF
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}

                          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50">
                            <Upload className="h-3 w-3" />
                            PDF
                            <input
                              type="file"
                              accept="application/pdf,image/png,image/jpeg"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleFileUpload(p.id, file);
                              }}
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
