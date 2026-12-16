"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileBarChart,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { BentoKpiGrid } from "@/src/components/ui/bento-kpi";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { BalanceSheetRow } from "@/src/services/operations.service";
import { saveBalanceSheetAction } from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type StatusFilter =
  | "todos"
  | "pendente"
  | "recebido"
  | "enviado"
  | "atrasado"
  | "nao_tem";

const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente",
  recebido: "Recebido",
  enviado: "Enviado",
  atrasado: "Atrasado",
  nao_tem: "Não tem",
};

function isNaoTemRow(row: BalanceSheetRow): boolean {
  return (row.notes ?? "").toUpperCase().includes("NÃO TEM");
}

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
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<5 | 10 | 15>(10);
  const [editingRow, setEditingRow] = useState<BalanceSheetRow | null>(null);
  const [editStatusChoice, setEditStatusChoice] = useState<string>("pendente");
  const [editNotes, setEditNotes] = useState<string>("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const counts = {
    todos: items.length,
    pendente: items.filter((i) => i.status === "pendente" && !isNaoTemRow(i))
      .length,
    recebido: items.filter((i) => i.status === "recebido").length,
    enviado: items.filter((i) => i.status === "enviado").length,
    atrasado: items.filter((i) => i.status === "atrasado").length,
    nao_tem: items.filter((i) => isNaoTemRow(i)).length,
  };

  const visible =
    statusFilter === "todos"
      ? items
      : statusFilter === "nao_tem"
        ? items.filter((i) => isNaoTemRow(i))
        : statusFilter === "pendente"
          ? items.filter((i) => i.status === "pendente" && !isNaoTemRow(i))
          : items.filter((i) => i.status === statusFilter);

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = visible.slice(startIndex, startIndex + pageSize);

  function openEditModal(row: BalanceSheetRow) {
    setEditingRow(row);
    setEditStatusChoice(isNaoTemRow(row) ? "nao_tem" : row.status);
    setEditNotes(row.notes ?? "");
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (String(fd.get("status") ?? "") === "nao_tem") {
      fd.set("status", "pendente");
      if (!String(fd.get("notes") ?? "").trim()) {
        fd.set("notes", "NÃO TEM");
      }
    }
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
      setEditingRow(null);
      setFeedback({ type: "ok", text: "Balancete salvo com sucesso." });
    });
  }

  const activeTotal = Math.max(0, counts.todos - counts.nao_tem);
  const doneCount = counts.recebido + counts.enviado;
  const donePct = activeTotal > 0 ? Math.round((doneCount / activeTotal) * 100) : 0;

  return (
    <div className="space-y-4">
      <BentoKpiGrid
        items={[
          {
            label: "Total de Registros",
            value: counts.todos,
            hint: `${counts.nao_tem} marcados como Não tem`,
            icon: FileBarChart,
            tone: "slate",
          },
          {
            label: "Recebidos / Enviados",
            value: doneCount,
            hint: `${donePct}% concluídos`,
            icon: CheckCircle2,
            tone: "orange",
            progressPct: donePct,
          },
          {
            label: "Pendentes",
            value: counts.pendente,
            hint: "Aguardando entrega/baixa",
            icon: Clock,
            tone: "amber",
          },
          {
            label: "Atrasados",
            value: counts.atrasado,
            hint: counts.atrasado > 0 ? "Requer atenção" : "Nenhum em atraso",
            icon: AlertTriangle,
            tone: counts.atrasado > 0 ? "red" : "emerald",
          },
        ]}
      />

      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto px-0.5 py-1 sm:flex-wrap">
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "pendente", label: "Pendente" },
              { key: "recebido", label: "Recebido" },
              { key: "enviado", label: "Enviado" },
              { key: "atrasado", label: "Atrasado" },
              { key: "nao_tem", label: "Não tem" },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:py-1.5 ${
                  active
                    ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs shadow-orange-500/15"
                    : "border border-slate-200/90 bg-white text-slate-600 hover:border-[#ea4c00]/35 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-white/20 text-white"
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
                <option value="nao_tem">Não tem</option>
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
          paginated.map((row) => {
            const naoTem = isNaoTemRow(row);
            return (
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
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={
                      naoTem
                        ? "muted"
                        : row.status === "enviado"
                          ? "success"
                          : row.status === "atrasado"
                            ? "danger"
                            : "default"
                    }
                  >
                    {naoTem
                      ? "Não tem"
                      : (STATUS_LABELS[row.status] ?? row.status)}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => openEditModal(row)}
                    title="Editar balancete"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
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
          );
          })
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
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Nenhum balancete registrado.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => {
                  const naoTem = isNaoTemRow(row);
                  return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {row.condominium_name}
                      {row.notes && !naoTem && (
                        <div className="text-[11px] font-normal text-slate-400">
                          {row.notes}
                        </div>
                      )}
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
                          naoTem
                            ? "muted"
                            : row.status === "enviado"
                              ? "success"
                              : row.status === "atrasado"
                                ? "danger"
                                : "default"
                        }
                      >
                        {naoTem
                          ? "Não tem"
                          : (STATUS_LABELS[row.status] ?? row.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        title="Editar balancete"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {visible.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm">
          <div className="flex items-center gap-3">
            <span>
              Mostrando <strong>{startIndex + 1}</strong>–
              <strong>
                {Math.min(startIndex + pageSize, visible.length)}
              </strong>{" "}
              de <strong>{visible.length}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) as 5 | 10 | 15);
                setCurrentPage(1);
              }}
              aria-label="Itens por página"
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700"
            >
              <option value={5}>5 por página</option>
              <option value={10}>10 por página</option>
              <option value={15}>15 por página</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-xs font-medium text-slate-700">
              Página {safePage} de {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                Editar Balancete — {editingRow.condominium_name}
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 p-5">
              <input
                type="hidden"
                name="condominium_id"
                value={editingRow.condominium_id}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-bs-month" className="text-xs">
                    Mês Ref.
                  </Label>
                  <Input
                    id="edit-bs-month"
                    name="reference_month"
                    type="month"
                    defaultValue={editingRow.reference_month}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-bs-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="edit-bs-status"
                    name="status"
                    value={editStatusChoice}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEditStatusChoice(next);
                      if (next === "nao_tem") {
                        setEditNotes("NÃO TEM");
                      } else if (editNotes.toUpperCase() === "NÃO TEM") {
                        setEditNotes("");
                      }
                    }}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="recebido">Recebido</option>
                    <option value="enviado">Enviado</option>
                    <option value="atrasado">Atrasado</option>
                    <option value="nao_tem">Não tem</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-bs-rec" className="text-xs">
                    Recebimento
                  </Label>
                  <Input
                    id="edit-bs-rec"
                    name="received_on"
                    type="date"
                    defaultValue={editingRow.received_on ?? ""}
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-bs-sent" className="text-xs">
                    Data de Envio
                  </Label>
                  <Input
                    id="edit-bs-sent"
                    name="sent_on"
                    type="date"
                    defaultValue={editingRow.sent_on ?? ""}
                    className="h-9"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-bs-notes" className="text-xs">
                  Observação
                </Label>
                <Input
                  id="edit-bs-notes"
                  name="notes"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Observação opcional..."
                  className="h-9"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingRow(null)}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
