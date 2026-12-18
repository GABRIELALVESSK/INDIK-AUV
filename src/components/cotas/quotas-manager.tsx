"use client";

import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ChevronUp,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { QuotaRow } from "@/src/services/operations.service";
import {
  deleteQuotaAction,
  saveQuotaAction,
} from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { PaginationBar } from "@/src/components/ui/pagination-bar";

type StatusFilter = "todos" | "pendente" | "recebidas";

function getTodayIsoSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  const dt = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

interface MonthlyCondoQuotaView {
  condominium: CondominiumRow;
  record: QuotaRow | null;
  isReceived: boolean;
}

export function QuotasManager({
  initialItems,
  condominiums,
}: {
  initialItems: QuotaRow[];
  condominiums: CondominiumRow[];
}) {
  const todayIso = getTodayIsoSaoPaulo();
  const defaultTargetMonth = todayIso.slice(0, 7);

  const [items, setItems] = useState(initialItems);
  const [selectedMonth, setSelectedMonth] = useState(defaultTargetMonth);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<5 | 10 | 15>(10);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Modal de edição / registro rápido de um condomínio
  const [modalTarget, setModalTarget] = useState<{
    condominiumId: string;
    condominiumName: string;
    record: QuotaRow | null;
  } | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Estado do formulário recolhível
  const [createCondoId, setCreateCondoId] = useState("");
  const [createReceived, setCreateReceived] = useState("1");
  const [createDueDate, setCreateDueDate] = useState(todayIso);

  const activeCondos = condominiums.filter((c) => c.active);

  function getPresetForCondo(condoId: string, ym: string): {
    qty: number;
    dueDate: string;
  } {
    const previous = items
      .filter((i) => i.condominium_id === condoId)
      .sort((a, b) => b.reference_month.localeCompare(a.reference_month))[0];

    if (!previous) {
      return { qty: 1, dueDate: todayIso };
    }
    const day = previous.due_date.slice(8, 10) || "10";
    return {
      qty: previous.expected_qty || previous.received_qty || 1,
      dueDate: `${ym}-${day}`,
    };
  }

  const monthItems = items.filter((i) => i.reference_month === selectedMonth);
  const recordByCondo = new Map(
    monthItems.map((r) => [r.condominium_id, r]),
  );

  const allCondoViews: MonthlyCondoQuotaView[] = activeCondos.map((condo) => {
    const rec = recordByCondo.get(condo.id) ?? null;
    const isReceived = Boolean(rec && rec.received_qty > 0);
    return {
      condominium: condo,
      record: rec,
      isReceived,
    };
  });

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const searchedViews = normalizedSearch
    ? allCondoViews.filter((v) =>
        v.condominium.name.toLowerCase().includes(normalizedSearch),
      )
    : allCondoViews;

  const counts = {
    todos: searchedViews.length,
    pendente: searchedViews.filter((v) => !v.isReceived).length,
    recebidas: searchedViews.filter((v) => v.isReceived).length,
  };

  const visible =
    statusFilter === "todos"
      ? searchedViews
      : statusFilter === "recebidas"
        ? searchedViews.filter((v) => v.isReceived)
        : searchedViews.filter((v) => !v.isReceived);

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = visible.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  function handleSaveNew(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveQuotaAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao salvar cota.",
        });
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const next: QuotaRow = {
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
      setCreateCondoId("");
      setCreateReceived("1");
      setCreateDueDate(todayIso);
      setShowCreateForm(false);
      setFeedback({ type: "ok", text: "Cota registrada como recebida." });
    });
  }

  function handleSaveModal(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modalTarget) return;

    const fd = new FormData(e.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveQuotaAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao atualizar cota.",
        });
        return;
      }
      const next: QuotaRow = {
        ...res.data,
        condominium_name: modalTarget.condominiumName,
      };
      setItems((prev) => {
        const exists = prev.some((p) => p.id === next.id);
        return exists
          ? prev.map((p) => (p.id === next.id ? next : p))
          : [next, ...prev];
      });
      setModalTarget(null);
      setFeedback({ type: "ok", text: "Cota atualizada com sucesso." });
    });
  }

  function handleDelete(quotaId: string) {
    if (!window.confirm("Deseja remover este recebimento e voltar para pendente?")) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteQuotaAction(quotaId);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível excluir o registro.",
        });
        return;
      }
      setItems((prev) => prev.filter((p) => p.id !== quotaId));
      setFeedback({ type: "ok", text: "Registro removido (voltou para pendente)." });
    });
  }

  const receivedPct =
    counts.todos > 0 ? Math.round((counts.recebidas / counts.todos) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Banner Hero Laranja */}
      <section
        className="grid grid-cols-1 items-center gap-6 rounded-2xl p-6 text-white shadow-xs lg:grid-cols-12"
        style={{
          background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
        }}
      >
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#C2410C]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">
                  Controle de Cotas Mensais
                </h1>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                  {counts.todos} condomínios
                </span>
              </div>
              <p className="text-xs text-white/90">
                Cotas recebidas e pendentes por condomínio (mês vigente).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <label className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-900">
              <span className="text-slate-500">Cotas de:</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedMonth(e.target.value);
                    setCurrentPage(1);
                  }
                }}
                aria-label="Mês de referência das cotas"
                className="border-0 bg-transparent p-0 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-0"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#FFF7ED]"
            >
              {showCreateForm ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  Ocultar
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Registrar Recebimento
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5 lg:border-l lg:border-white/20 lg:pl-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-white/85">No Mês</span>
              <p className="text-3xl font-bold text-white tabular-nums">
                {counts.todos}
              </p>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-white/85">Recebidas</span>
              <p className="text-3xl font-bold text-white tabular-nums">
                {counts.recebidas}
              </p>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-white/85">Pendentes</span>
              <p className="text-3xl font-bold text-white tabular-nums">
                {counts.pendente}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white/90">
              <span>Progresso da gráfica</span>
              <span className="tabular-nums">{receivedPct}% recebidas</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${receivedPct}%`,
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Formulário recolhível compacto */}
      {showCreateForm && (
        <form
          onSubmit={handleSaveNew}
          className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
          <input type="hidden" name="reference_month" value={selectedMonth} />
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Label
                htmlFor="q-condo"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Condomínio ({formatMonthLabel(selectedMonth)})
              </Label>
              <select
                id="q-condo"
                name="condominium_id"
                value={createCondoId}
                onChange={(e) => setCreateCondoId(e.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="">Selecione...</option>
                {activeCondos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="q-rec"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Qtd. Recebida
              </Label>
              <Input
                id="q-rec"
                name="received_qty"
                type="number"
                min="0"
                value={createReceived}
                onChange={(e) => setCreateReceived(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-3">
              <div className="mb-1 flex items-center justify-between">
                <Label
                  htmlFor="q-due"
                  className="text-[11px] font-medium text-slate-500"
                >
                  Vencimento
                </Label>
                <button
                  type="button"
                  onClick={() => setCreateDueDate(todayIso)}
                  className="text-[10px] font-semibold text-orange-600 hover:underline"
                >
                  Hoje
                </button>
              </div>
              <Input
                id="q-due"
                name="due_date"
                type="date"
                value={createDueDate}
                onChange={(e) => setCreateDueDate(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="flex items-end lg:col-span-2">
              <Button
                type="submit"
                size="sm"
                className="h-9 w-full"
                disabled={isPending}
              >
                <Plus className="h-4 w-4" />
                {isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>

            <div className="sm:col-span-2 lg:col-span-12">
              <Input
                id="q-notes"
                name="notes"
                placeholder="Observação opcional (ex.: entregue ao prédio via malote...)"
                className="h-8 text-xs"
              />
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

      {/* Card Principal: Toolbar + Tabela + Rodapé */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5">
          <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto py-0.5 sm:flex-wrap">
            {(
              [
                { key: "todos", label: "Todos" },
                { key: "pendente", label: "Pendente" },
                { key: "recebidas", label: "Recebidas" },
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
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#C2410C] text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      active
                        ? "bg-white text-[#C2410C]"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                placeholder="Filtrar condomínio..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 bg-slate-50/70 pl-9 text-sm"
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              Mostrando {paginated.length} de {visible.length} condomínios
            </span>
          </div>
        </div>

        {/* Lista Mobile em Cards (sem scroll horizontal) */}
        <div className="space-y-2.5 p-3.5 md:hidden">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
            Nenhum condomínio encontrado para este filtro.
          </div>
        ) : (
          paginated.map(({ condominium, record, isReceived }) => (
            <div
              key={condominium.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {condominium.name}
                  </div>
                  {record?.notes && (
                    <div className="text-xs text-slate-500">{record.notes}</div>
                  )}
                </div>
                <Badge variant={isReceived ? "success" : "danger"}>
                  {isReceived ? "Recebidas" : "Pendente"}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-slate-600">
                  <span>
                    Mês: <strong className="text-slate-800">{selectedMonth}</strong>
                  </span>
                  <span>
                    Recebidas:{" "}
                    <strong className="font-mono text-slate-900">
                      {record ? record.received_qty : 0}
                    </strong>
                  </span>
                  {record && (
                    <span>
                      Venc. {formatDateBR(`${record.due_date}T12:00:00Z`)}
                    </span>
                  )}
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setModalTarget({
                        condominiumId: condominium.id,
                        condominiumName: condominium.name,
                        record,
                      })
                    }
                    disabled={isPending}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-600"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {record ? "Editar" : "Receber"}
                  </button>
                  {record && (
                    <button
                      type="button"
                      onClick={() => handleDelete(record.id)}
                      disabled={isPending}
                      title="Remover"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabela limpa (Desktop) */}
      <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Condomínio</th>
                <th className="px-4 py-3">Mês Ref.</th>
                <th className="px-4 py-3 text-center">Recebidas</th>
                <th className="px-4 py-3 text-center">Vencimento</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-slate-400"
                  >
                    Nenhum condomínio encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                paginated.map(({ condominium, record, isReceived }) => (
                  <tr key={condominium.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {condominium.name}
                      {record?.notes && (
                        <div className="text-xs font-normal text-slate-500">
                          {record.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                      {selectedMonth}
                    </td>
                    <td className="px-4 py-3.5 text-center font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {record ? record.received_qty : 0}
                    </td>
                    <td className="px-4 py-3.5 text-center text-slate-600 tabular-nums">
                      {record
                        ? formatDateBR(`${record.due_date}T12:00:00Z`)
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={isReceived ? "success" : "danger"}>
                        {isReceived ? "Recebidas" : "Pendente"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setModalTarget({
                              condominiumId: condominium.id,
                              condominiumName: condominium.name,
                              record,
                            })
                          }
                          disabled={isPending}
                          title={
                            record
                              ? "Editar recebimento"
                              : "Registrar recebimento"
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#F97316] hover:text-[#C2410C]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {record ? "Editar" : "Receber"}
                        </button>
                        {record && (
                          <button
                            type="button"
                            onClick={() => handleDelete(record.id)}
                            disabled={isPending}
                            title="Remover recebimento"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {visible.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50/50 px-5 py-2.5">
          <PaginationBar
            totalItems={visible.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}
      </section>

      {/* Modal rápido de registro / edição */}
      {modalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                {modalTarget.condominiumName} ({selectedMonth})
              </div>
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3 p-5">
              <input
                type="hidden"
                name="condominium_id"
                value={modalTarget.condominiumId}
              />
              <input
                type="hidden"
                name="reference_month"
                value={selectedMonth}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-q-rec" className="text-xs">
                    Qtd. Recebida
                  </Label>
                  <Input
                    id="edit-q-rec"
                    name="received_qty"
                    type="number"
                    min="0"
                    defaultValue={
                      modalTarget.record
                        ? modalTarget.record.received_qty
                        : getPresetForCondo(
                            modalTarget.condominiumId,
                            selectedMonth,
                          ).qty
                    }
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-q-due" className="text-xs">
                    Vencimento
                  </Label>
                  <Input
                    id="edit-q-due"
                    name="due_date"
                    type="date"
                    defaultValue={
                      modalTarget.record?.due_date ??
                      getPresetForCondo(
                        modalTarget.condominiumId,
                        selectedMonth,
                      ).dueDate
                    }
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-q-notes" className="text-xs">
                  Observação
                </Label>
                <Input
                  id="edit-q-notes"
                  name="notes"
                  defaultValue={modalTarget.record?.notes ?? ""}
                  placeholder="Observação opcional..."
                  className="h-9"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalTarget(null)}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
