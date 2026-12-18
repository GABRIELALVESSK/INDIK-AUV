"use client";

import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileBarChart,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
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
  const [searchTerm, setSearchTerm] = useState("");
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

  const statusFiltered =
    statusFilter === "todos"
      ? items
      : statusFilter === "nao_tem"
        ? items.filter((i) => isNaoTemRow(i))
        : statusFilter === "pendente"
          ? items.filter((i) => i.status === "pendente" && !isNaoTemRow(i))
          : items.filter((i) => i.status === statusFilter);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const visible = normalizedSearch
    ? statusFiltered.filter((i) =>
        i.condominium_name.toLowerCase().includes(normalizedSearch),
      )
    : statusFiltered;

  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = visible.slice(startIndex, startIndex + pageSize);

  const awaitingItems = items
    .filter(
      (i) =>
        i.status === "atrasado" ||
        (i.status === "pendente" && !isNaoTemRow(i)) ||
        i.status === "recebido",
    )
    .sort((a, b) => {
      const rank = (r: BalanceSheetRow) =>
        r.status === "atrasado" ? 0 : r.status === "pendente" ? 1 : 2;
      return rank(a) - rank(b);
    })
    .slice(0, 5);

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

  const totalBase = Math.max(1, counts.todos);
  const pctEnviado = Math.round((counts.enviado / totalBase) * 100);
  const pctRecebido = Math.round((counts.recebido / totalBase) * 100);
  const pctPendente = Math.round((counts.pendente / totalBase) * 100);
  const pctAtrasado = Math.round((counts.atrasado / totalBase) * 100);
  const pctNaoTem = Math.max(
    0,
    100 - pctEnviado - pctRecebido - pctPendente - pctAtrasado,
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Coluna Esquerda (8 cols): Cabeçalho + Tabela */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]">
                <FileBarChart className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    Controle de Balancetes
                  </h1>
                  <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                    {counts.todos} registros
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Acompanhamento de recebimento e envio de balancetes por condomínio.
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant={showCreateForm ? "outline" : "default"}
              className={
                showCreateForm
                  ? undefined
                  : "bg-[#C2410C] text-white hover:bg-[#EA580C]"
              }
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
          </section>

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

      {/* Card da Tabela */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 sm:flex-wrap">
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
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#C2410C] text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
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

          <div className="relative min-w-[210px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              placeholder="Filtrar condomínio..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="h-8 bg-slate-50/70 pl-9 text-xs"
            />
          </div>
        </div>

        {/* Lista Mobile em Cards (sem scroll horizontal) */}
        <div className="space-y-2.5 p-3.5 md:hidden">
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
      <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Condomínio</th>
                <th className="px-4 py-3">Mês</th>
                <th className="px-4 py-3">Recebimento</th>
                <th className="px-4 py-3">Envio</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    Nenhum balancete registrado.
                  </td>
                </tr>
              ) : (
                paginated.map((row) => {
                  const naoTem = isNaoTemRow(row);
                  return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      {row.condominium_name}
                      {row.notes && !naoTem && (
                        <div className="text-[11px] font-normal text-slate-400">
                          {row.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      {row.reference_month}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                      {row.received_on
                        ? formatDateBR(`${row.received_on}T12:00:00Z`)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                      {row.sent_on
                        ? formatDateBR(`${row.sent_on}T12:00:00Z`)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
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
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        title="Editar balancete"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-[#F97316] hover:text-[#C2410C]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-5 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              Mostrando <strong>{startIndex + 1}</strong>–
              <strong>
                {Math.min(startIndex + pageSize, visible.length)}
              </strong>{" "}
              de <strong>{visible.length}</strong> registros · Página {safePage} de {totalPages}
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

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      </section>
        </div>

        {/* Coluna Direita (4 cols): KPI Hero + Distribuição por Etapa + Aguardando Baixa */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <article
            className="flex flex-col gap-4 rounded-2xl p-5 text-white shadow-xs"
            style={{
              background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/90">
                Taxa de Conclusão
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                {counts.atrasado} atrasados
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-3xl font-bold tracking-tight tabular-nums">
                  {donePct}%
                </p>
                <span className="text-xs text-white/85 tabular-nums">
                  {doneCount} recebidos ou enviados
                </span>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#C2410C]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${donePct}%`,
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-white/85 tabular-nums">
                <span>{counts.todos} registros totais</span>
                <span>{counts.nao_tem} Não tem</span>
              </div>
            </div>
          </article>

          <article className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Distribuição por Etapa
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  Visão consolidada dos {counts.todos} registros
                </p>
              </div>
              <Badge variant={counts.atrasado === 0 ? "success" : "danger"}>
                {counts.atrasado === 0 ? "Em dia" : `${counts.atrasado} atrasado(s)`}
              </Badge>
            </div>

            <div className="flex h-3.5 w-full gap-1 overflow-hidden rounded-full bg-slate-100 p-0.5">
              {pctEnviado > 0 && (
                <div
                  className="h-full rounded-l-full bg-[#05875F]"
                  style={{ width: `${pctEnviado}%` }}
                  title={`Enviados: ${counts.enviado}`}
                />
              )}
              {pctRecebido > 0 && (
                <div
                  className="h-full bg-[#C2410C]"
                  style={{ width: `${pctRecebido}%` }}
                  title={`Recebidos: ${counts.recebido}`}
                />
              )}
              {pctPendente > 0 && (
                <div
                  className="h-full bg-[#B36205]"
                  style={{ width: `${pctPendente}%` }}
                  title={`Pendentes: ${counts.pendente}`}
                />
              )}
              {pctAtrasado > 0 && (
                <div
                  className="h-full bg-[#DC2626]"
                  style={{ width: `${pctAtrasado}%` }}
                  title={`Atrasados: ${counts.atrasado}`}
                />
              )}
              {pctNaoTem > 0 && (
                <div
                  className="h-full rounded-r-full bg-slate-300"
                  style={{ width: `${pctNaoTem}%` }}
                  title={`Não tem: ${counts.nao_tem}`}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                <span className="text-xs text-slate-500">Recebidos</span>
                <span className="text-xs font-bold text-[#C2410C] tabular-nums">
                  {counts.recebido}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                <span className="text-xs text-slate-500">Enviados</span>
                <span className="text-xs font-bold text-[#05875F] tabular-nums">
                  {counts.enviado}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                <span className="text-xs text-slate-500">Pendentes</span>
                <span className="text-xs font-bold text-[#B36205] tabular-nums">
                  {counts.pendente}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                <span className="text-xs text-slate-500">Não tem</span>
                <span className="text-xs font-bold text-slate-700 tabular-nums">
                  {counts.nao_tem}
                </span>
              </div>
            </div>
          </article>

          <article className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Aguardando Baixa
              </h2>
              <span className="text-xs font-semibold text-[#B36205] tabular-nums">
                {counts.pendente} pendentes
              </span>
            </div>

            {awaitingItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Nenhum balancete aguardando baixa.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {awaitingItems.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => openEditModal(row)}
                      className="flex w-full items-center justify-between gap-2 py-2.5 text-left transition-colors hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {row.condominium_name}
                        </div>
                        <div className="truncate font-mono text-[11px] text-slate-500 tabular-nums">
                          Ref. {row.reference_month} ·{" "}
                          {row.received_on
                            ? `Rec. ${formatDateBR(`${row.received_on}T12:00:00Z`)}`
                            : "Sem envio"}
                        </div>
                      </div>
                      <Badge
                        variant={
                          row.status === "atrasado"
                            ? "danger"
                            : row.status === "pendente"
                              ? "warning"
                              : "default"
                        }
                      >
                        {STATUS_LABELS[row.status] ?? row.status}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </aside>
      </div>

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
