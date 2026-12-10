"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ChevronUp, Plus, X } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { BalanceSheetRow } from "@/src/services/operations.service";
import { saveBalanceSheetAction } from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type StatusFilter = "todos" | "pendente" | "recebido" | "enviado" | "atrasado";

const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente",
  recebido: "Recebido",
  enviado: "Enviado",
  atrasado: "Atrasado",
};

export function BalanceSheetsManager({
  initialItems,
  condominiums,
}: {
  initialItems: BalanceSheetRow[];
  condominiums: CondominiumRow[];
}) {
  const [items, setItems] = useState(initialItems);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const counts = {
    todos: items.length,
    pendente: items.filter((i) => i.status === "pendente").length,
    recebido: items.filter((i) => i.status === "recebido").length,
    enviado: items.filter((i) => i.status === "enviado").length,
    atrasado: items.filter((i) => i.status === "atrasado").length,
  };

  const visible =
    statusFilter === "todos"
      ? items
      : items.filter((i) => i.status === statusFilter);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveBalanceSheetAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao salvar balancete.",
        });
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const next: BalanceSheetRow = {
        ...res.data,
        condominium_name: condo?.name ?? "-",
      };
      setItems((prev) => {
        const exists = prev.some((p) => p.id === next.id);
        return exists
          ? prev.map((p) => (p.id === next.id ? next : p))
          : [next, ...prev];
      });
      form.reset();
      setShowCreateForm(false);
      setFeedback({ type: "ok", text: "Balancete salvo com sucesso." });
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 border-b border-slate-200 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto px-0.5 py-1 sm:flex-wrap">
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "pendente", label: "Pendente" },
              { key: "recebido", label: "Recebido" },
              { key: "enviado", label: "Enviado" },
              { key: "atrasado", label: "Atrasado" },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:py-1.5 ${
                  active
                    ? "bg-orange-500 text-white shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    active
                      ? "bg-orange-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          size="sm"
          variant={showCreateForm ? "outline" : "default"}
          onClick={() => setShowCreateForm((prev) => !prev)}
        >
          {showCreateForm ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Ocultar Cadastro
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Registrar Balancete
            </>
          )}
        </Button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Label
                htmlFor="bs-condo"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Condomínio
              </Label>
              <select
                id="bs-condo"
                name="condominium_id"
                required
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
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

            <div className="lg:col-span-2">
              <Label
                htmlFor="bs-month"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Mês Ref.
              </Label>
              <Input
                id="bs-month"
                name="reference_month"
                type="month"
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="bs-status"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Status
              </Label>
              <select
                id="bs-status"
                name="status"
                defaultValue="pendente"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="pendente">Pendente</option>
                <option value="recebido">Recebido</option>
                <option value="enviado">Enviado</option>
                <option value="atrasado">Atrasado</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="bs-rec"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Recebimento
              </Label>
              <Input id="bs-rec" name="received_on" type="date" className="h-9" />
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="bs-sent"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Data de Envio
              </Label>
              <Input id="bs-sent" name="sent_on" type="date" className="h-9" />
            </div>

            <div className="flex justify-end sm:col-span-2 lg:col-span-12">
              <Button type="submit" size="sm" disabled={isPending}>
                <Plus className="h-4 w-4" />
                {isPending ? "Salvando..." : "Salvar Balancete"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700"
              : "flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
          }
        >
          <span className="flex items-center gap-1.5">
            {feedback.type === "ok" && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Lista Mobile em Cards (sem scroll horizontal) */}
      <div className="space-y-2.5 md:hidden">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
            Nenhum balancete registrado.
          </div>
        ) : (
          visible.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">
                    {row.condominium_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Mês Ref.: {row.reference_month}
                  </div>
                </div>
                <Badge
                  variant={
                    row.status === "enviado"
                      ? "success"
                      : row.status === "atrasado"
                        ? "danger"
                        : "default"
                  }
                >
                  {STATUS_LABELS[row.status] ?? row.status}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <span className="text-slate-400">Recebimento: </span>
                  <span className="font-medium text-slate-700">
                    {row.received_on
                      ? formatDateBR(`${row.received_on}T12:00:00Z`)
                      : "—"}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400">Envio: </span>
                  <span className="font-medium text-slate-700">
                    {row.sent_on
                      ? formatDateBR(`${row.sent_on}T12:00:00Z`)
                      : "—"}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabela Desktop */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Condomínio</th>
                <th className="px-4 py-2.5">Mês</th>
                <th className="px-4 py-2.5">Recebimento</th>
                <th className="px-4 py-2.5">Envio</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Nenhum balancete registrado.
                  </td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {row.condominium_name}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                      {row.reference_month}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {row.received_on
                        ? formatDateBR(`${row.received_on}T12:00:00Z`)
                        : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {row.sent_on
                        ? formatDateBR(`${row.sent_on}T12:00:00Z`)
                        : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          row.status === "enviado"
                            ? "success"
                            : row.status === "atrasado"
                              ? "danger"
                              : "default"
                        }
                      >
                        {STATUS_LABELS[row.status] ?? row.status}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
