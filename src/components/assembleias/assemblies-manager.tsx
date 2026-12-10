"use client";

import { useState, useTransition } from "react";
import {
  Ban,
  CheckCircle2,
  ChevronUp,
  History,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { AssemblyRow } from "@/src/services/operations.service";
import {
  createAssemblyAction,
  deleteAssemblyAction,
  updateAssemblyAction,
} from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type StatusFilter = "todos" | "agendada" | "realizada" | "cancelada" | "restantes";

function addOneYearIso(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y + 1, m - 1, 1));
  const lastDay = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
  ).getUTCDate();
  dt.setUTCDate(Math.min(d, lastDay));
  return dt.toISOString().slice(0, 10);
}

function subtractDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return dt.toISOString().slice(0, 10);
}

function getNowSaoPaulo(): { date: string; time: string } {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return { date, time };
}

function parseAssemblyNotes(raw: string | null): {
  representative: "com" | "sem";
  time: string;
  observation: string;
} {
  if (!raw) return { representative: "com", time: "", observation: "" };

  const text = raw;
  let representative: "com" | "sem" = "com";
  if (text.includes("[SEM_REP]") || text === "Sem representante") {
    representative = "sem";
  }

  const timeMatch = text.match(/\[HORA:(\d{2}:\d{2})\]/);
  const time = timeMatch?.[1] ?? "";

  const observation = text
    .replace(/\[SEM_REP\]/g, "")
    .replace(/\[COM_REP\]/g, "")
    .replace(/\[HORA:\d{2}:\d{2}\]/g, "")
    .replace(/^(Sem representante|Com representante)$/g, "")
    .trim();

  return { representative, time, observation };
}

function formatAssemblyNotes(
  representative: string,
  time: string,
  observation: string,
): string {
  const parts: string[] = [
    representative === "sem" ? "[SEM_REP]" : "[COM_REP]",
  ];
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    parts.push(`[HORA:${time}]`);
  }
  const cleanObs = observation.trim();
  if (cleanObs) {
    parts.push(cleanObs);
  }
  return parts.join(" ");
}

function getEffectiveStatus(
  row: AssemblyRow,
  parsedTime: string,
  nowSp: { date: string; time: string },
): "agendada" | "realizada" | "cancelada" {
  if (row.status === "cancelada") return "cancelada";
  if (row.status === "realizada") return "realizada";

  const targetTime = parsedTime || "23:59";
  if (
    nowSp.date > row.assembly_date ||
    (nowSp.date === row.assembly_date && nowSp.time >= targetTime)
  ) {
    return "realizada";
  }
  return "agendada";
}

const STATUS_LABELS: Record<string, string> = {
  agendada: "Agendada",
  convocada: "Convocada",
  realizada: "Realizada",
  cancelada: "Cancelada",
};

export function AssembliesManager({
  initialItems,
  condominiums,
}: {
  initialItems: AssemblyRow[];
  condominiums: CondominiumRow[];
}) {
  const nowSp = getNowSaoPaulo();
  const todayIso = nowSp.date;

  const [items, setItems] = useState(initialItems);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [historyCondo, setHistoryCondo] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [editingAssembly, setEditingAssembly] = useState<AssemblyRow | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Estado controlado do formulário de cadastro
  const [createCondoId, setCreateCondoId] = useState("");
  const [createType, setCreateType] = useState<"AGO" | "AGE">("AGO");
  const [createNoticeDate, setCreateNoticeDate] = useState(todayIso);
  const [createAssemblyDate, setCreateAssemblyDate] = useState(todayIso);

  const itemsWithComputed = items.map((row) => {
    const parsed = parseAssemblyNotes(row.notes);
    const effectiveStatus = getEffectiveStatus(row, parsed.time, nowSp);
    return { row, parsed, effectiveStatus };
  });

  // Condomínios restantes (sem AGO agendada no momento) + previsão de 1 ano da última AGO realizada
  const remainingCondos = condominiums
    .filter((c) => c.active)
    .map((condo) => {
      const condoAgos = itemsWithComputed.filter(
        (i) =>
          i.row.condominium_id === condo.id &&
          i.row.type === "AGO" &&
          i.effectiveStatus !== "cancelada",
      );
      const hasScheduledAgo = condoAgos.some(
        (i) => i.effectiveStatus === "agendada",
      );
      const lastRealizedAgo = condoAgos
        .filter((i) => i.effectiveStatus === "realizada")
        .sort((a, b) => b.row.assembly_date.localeCompare(a.row.assembly_date))[0];

      const nextAgoLimit = lastRealizedAgo
        ? addOneYearIso(lastRealizedAgo.row.assembly_date)
        : null;

      return {
        condo,
        hasScheduledAgo,
        lastRealizedDate: lastRealizedAgo?.row.assembly_date ?? null,
        nextAgoLimit,
      };
    })
    .filter((entry) => !entry.hasScheduledAgo)
    .sort((a, b) => a.condo.name.localeCompare(b.condo.name));

  const counts = {
    todos: itemsWithComputed.length,
    agendada: itemsWithComputed.filter((i) => i.effectiveStatus === "agendada")
      .length,
    realizada: itemsWithComputed.filter(
      (i) => i.effectiveStatus === "realizada",
    ).length,
    cancelada: itemsWithComputed.filter(
      (i) => i.effectiveStatus === "cancelada",
    ).length,
    restantes: remainingCondos.length,
  };

  const visible =
    statusFilter === "todos"
      ? itemsWithComputed
      : statusFilter === "restantes"
        ? []
        : itemsWithComputed.filter((i) => i.effectiveStatus === statusFilter);

  const countByCondo = items.reduce<Record<string, number>>((acc, item) => {
    acc[item.condominium_id] = (acc[item.condominium_id] ?? 0) + 1;
    return acc;
  }, {});

  const condoHistoryItems = historyCondo
    ? items
        .filter((i) => i.condominium_id === historyCondo.id)
        .sort((a, b) => b.assembly_date.localeCompare(a.assembly_date))
    : [];

  function handleScheduleForCondo(
    condoId: string,
    suggestedDate?: string,
    type: "AGO" | "AGE" = "AGO",
  ) {
    const targetDate = suggestedDate || todayIso;
    const noticeDate =
      suggestedDate && suggestedDate > todayIso
        ? subtractDaysIso(suggestedDate, 10)
        : todayIso;
    setCreateCondoId(condoId);
    setCreateType(type);
    setCreateNoticeDate(noticeDate);
    setCreateAssemblyDate(targetDate);
    setHistoryCondo(null);
    setShowCreateForm(true);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const rawFd = new FormData(form);
    const rep = String(rawFd.get("representative") ?? "com");
    const time = String(rawFd.get("assembly_time") ?? "");
    const obs = String(rawFd.get("observation") ?? "");

    const fd = new FormData();
    fd.set("condominium_id", String(rawFd.get("condominium_id") ?? ""));
    fd.set("type", String(rawFd.get("type") ?? "AGO"));
    fd.set("status", String(rawFd.get("status") ?? "agendada"));
    fd.set("notice_deadline", String(rawFd.get("notice_deadline") ?? ""));
    fd.set("assembly_date", String(rawFd.get("assembly_date") ?? ""));
    fd.set("notes", formatAssemblyNotes(rep, time, obs));

    setFeedback(null);

    startTransition(async () => {
      const res = await createAssemblyAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao registrar assembleia.",
        });
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setItems((prev) =>
        [...prev, { ...res.data!, condominium_name: condo?.name ?? "-" }].sort(
          (a, b) => a.assembly_date.localeCompare(b.assembly_date),
        ),
      );
      form.reset();
      setCreateCondoId("");
      setCreateType("AGO");
      setCreateNoticeDate(todayIso);
      setCreateAssemblyDate(todayIso);
      setShowCreateForm(false);
      setFeedback({ type: "ok", text: "Assembleia registrada com sucesso." });
    });
  }

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingAssembly) return;

    const rawFd = new FormData(e.currentTarget);
    const rep = String(rawFd.get("representative") ?? "com");
    const time = String(rawFd.get("assembly_time") ?? "");
    const obs = String(rawFd.get("observation") ?? "");

    const fd = new FormData();
    fd.set("condominium_id", String(rawFd.get("condominium_id") ?? ""));
    fd.set("type", String(rawFd.get("type") ?? "AGO"));
    fd.set("status", String(rawFd.get("status") ?? "agendada"));
    fd.set("notice_deadline", String(rawFd.get("notice_deadline") ?? ""));
    fd.set("assembly_date", String(rawFd.get("assembly_date") ?? ""));
    fd.set("notes", formatAssemblyNotes(rep, time, obs));

    setFeedback(null);

    startTransition(async () => {
      const res = await updateAssemblyAction(editingAssembly.id, fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível atualizar a assembleia.",
        });
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setItems((prev) =>
        prev
          .map((item) =>
            item.id === editingAssembly.id
              ? {
                  ...res.data!,
                  condominium_name:
                    condo?.name ?? editingAssembly.condominium_name,
                }
              : item,
          )
          .sort((a, b) => a.assembly_date.localeCompare(b.assembly_date)),
      );
      setEditingAssembly(null);
      setFeedback({ type: "ok", text: "Assembleia atualizada com sucesso." });
    });
  }

  function handleCancelAssembly(row: AssemblyRow) {
    if (!window.confirm(`Cancelar a assembleia de ${row.condominium_name}?`)) {
      return;
    }
    const fd = new FormData();
    fd.set("condominium_id", row.condominium_id);
    fd.set("type", row.type);
    fd.set("status", "cancelada");
    fd.set("notice_deadline", row.notice_deadline);
    fd.set("assembly_date", row.assembly_date);
    fd.set("notes", row.notes ?? "");

    setFeedback(null);
    startTransition(async () => {
      const res = await updateAssemblyAction(row.id, fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível cancelar a assembleia.",
        });
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...res.data!, condominium_name: row.condominium_name }
            : item,
        ),
      );
      setFeedback({ type: "ok", text: "Assembleia cancelada." });
    });
  }

  function handleDelete(assemblyId: string) {
    if (!window.confirm("Deseja excluir este registro de assembleia?")) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAssemblyAction(assemblyId);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível excluir a assembleia.",
        });
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== assemblyId));
      setFeedback({ type: "ok", text: "Assembleia excluída." });
    });
  }

  const editingParsed = editingAssembly
    ? parseAssemblyNotes(editingAssembly.notes)
    : null;

  return (
    <div className="space-y-4">
      {/* Barra superior: Abas de Status + Botão de Cadastro Recolhível */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto px-0.5 py-1 sm:flex-wrap">
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "agendada", label: "Agendadas" },
              { key: "realizada", label: "Realizadas" },
              { key: "cancelada", label: "Canceladas" },
              { key: "restantes", label: "Restantes" },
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
              Nova Assembleia
            </>
          )}
        </Button>
      </div>

      {/* Formulário recolhível compacto */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Label
                htmlFor="as-condo"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Condomínio
              </Label>
              <select
                id="as-condo"
                name="condominium_id"
                value={createCondoId}
                onChange={(e) => setCreateCondoId(e.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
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
                htmlFor="as-type"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Tipo
              </Label>
              <select
                id="as-type"
                name="type"
                value={createType}
                onChange={(e) => setCreateType(e.target.value as "AGO" | "AGE")}
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="AGO">AGO (Ordinária)</option>
                <option value="AGE">AGE (Extraordinária)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-rep"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Representante
              </Label>
              <select
                id="as-rep"
                name="representative"
                defaultValue="com"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="com">Com representante</option>
                <option value="sem">Sem representante</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-status"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Status
              </Label>
              <select
                id="as-status"
                name="status"
                defaultValue="agendada"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="agendada">Agendada</option>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label
                  htmlFor="as-notice"
                  className="text-[11px] font-medium text-slate-500"
                >
                  Prazo Edital
                </Label>
                <button
                  type="button"
                  onClick={() => setCreateNoticeDate(todayIso)}
                  className="text-[10px] font-semibold text-orange-600 hover:underline"
                >
                  Hoje
                </button>
              </div>
              <Input
                id="as-notice"
                name="notice_deadline"
                type="date"
                value={createNoticeDate}
                onChange={(e) => setCreateNoticeDate(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label
                  htmlFor="as-date"
                  className="text-[11px] font-medium text-slate-500"
                >
                  Data Assembleia
                </Label>
                <button
                  type="button"
                  onClick={() => setCreateAssemblyDate(todayIso)}
                  className="text-[10px] font-semibold text-orange-600 hover:underline"
                >
                  Hoje
                </button>
              </div>
              <Input
                id="as-date"
                name="assembly_date"
                type="date"
                value={createAssemblyDate}
                onChange={(e) => setCreateAssemblyDate(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-time"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Horário (1ª Chamada)
              </Label>
              <Input
                id="as-time"
                name="assembly_time"
                type="time"
                defaultValue="19:00"
                className="h-9"
                required
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <Label
                htmlFor="as-obs"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Observação (opcional)
              </Label>
              <Input
                id="as-obs"
                name="observation"
                placeholder="Ex.: Observações gerais sobre a assembleia..."
                className="h-9"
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
                {isPending ? "Salvando..." : "Agendar"}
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

      {/* Aba Restantes: Condomínios sem AGO agendada + prazo de 1 ano */}
      {statusFilter === "restantes" ? (
        <>
          <div className="space-y-2.5 md:hidden">
            {remainingCondos.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Todos os condomínios ativos já possuem AGO agendada.
              </div>
            ) : (
              remainingCondos.map(({ condo, lastRealizedDate, nextAgoLimit }) => {
                const isOverdue = Boolean(
                  nextAgoLimit && todayIso > nextAgoLimit,
                );
                return (
                  <div
                    key={condo.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({ id: condo.id, name: condo.name })
                        }
                        className="text-left font-semibold text-slate-900 hover:text-orange-600 hover:underline"
                      >
                        {condo.name}
                      </button>
                      {nextAgoLimit ? (
                        <Badge variant={isOverdue ? "danger" : "default"}>
                          Até {formatDateBR(`${nextAgoLimit}T12:00:00Z`)}
                        </Badge>
                      ) : (
                        <Badge variant="danger">Pendente de AGO</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                      <span>
                        Última AGO:{" "}
                        {lastRealizedDate
                          ? formatDateBR(`${lastRealizedDate}T12:00:00Z`)
                          : "Nenhuma"}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleScheduleForCondo(
                            condo.id,
                            nextAgoLimit ?? todayIso,
                            "AGO",
                          )
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agendar AGO
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Condomínio</th>
                  <th className="px-4 py-2.5">Última AGO Realizada</th>
                  <th className="px-4 py-2.5">Próxima AGO (até 1 ano)</th>
                  <th className="px-4 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {remainingCondos.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-sm text-slate-400"
                    >
                      Todos os condomínios ativos já possuem AGO agendada.
                    </td>
                  </tr>
                ) : (
                  remainingCondos.map(
                    ({ condo, lastRealizedDate, nextAgoLimit }) => {
                      const isOverdue = Boolean(
                        nextAgoLimit && todayIso > nextAgoLimit,
                      );
                      return (
                        <tr key={condo.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryCondo({
                                  id: condo.id,
                                  name: condo.name,
                                })
                              }
                              className="text-left hover:text-orange-600 hover:underline"
                            >
                              {condo.name}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {lastRealizedDate ? (
                              formatDateBR(`${lastRealizedDate}T12:00:00Z`)
                            ) : (
                              <span className="text-xs text-slate-400">
                                Nenhuma AGO registrada
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {nextAgoLimit ? (
                              <Badge variant={isOverdue ? "danger" : "default"}>
                                Até {formatDateBR(`${nextAgoLimit}T12:00:00Z`)}
                              </Badge>
                            ) : (
                              <Badge variant="danger">Pendente de AGO</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleScheduleForCondo(
                                  condo.id,
                                  nextAgoLimit ?? todayIso,
                                  "AGO",
                                )
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Agendar AGO
                            </Button>
                          </td>
                        </tr>
                      );
                    },
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      ) : (
        <>
          {/* Lista Mobile em Cards de Assembleias */}
          <div className="space-y-2.5 md:hidden">
            {visible.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Nenhuma assembleia encontrada para este filtro.
              </div>
            ) : (
              visible.map(({ row, parsed, effectiveStatus }) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({
                            id: row.condominium_id,
                            name: row.condominium_name,
                          })
                        }
                        className="text-left font-semibold text-slate-900 hover:text-orange-600 hover:underline"
                      >
                        {row.condominium_name}
                      </button>
                      {parsed.observation && (
                        <div className="text-xs text-slate-500">
                          {parsed.observation}
                        </div>
                      )}
                    </div>
                    <Badge
                      variant={
                        effectiveStatus === "realizada"
                          ? "success"
                          : effectiveStatus === "cancelada"
                            ? "muted"
                            : "default"
                      }
                    >
                      {STATUS_LABELS[effectiveStatus]}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{row.type}</Badge>
                    <Badge
                      variant={
                        parsed.representative === "sem" ? "muted" : "default"
                      }
                    >
                      {parsed.representative === "sem"
                        ? "Sem representante"
                        : "Com representante"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <div>
                      <strong className="text-slate-900">
                        {formatDateBR(`${row.assembly_date}T12:00:00Z`)}
                        {parsed.time ? ` · ${parsed.time}` : ""}
                      </strong>
                      <div className="text-[11px] text-slate-400">
                        Edital: {formatDateBR(`${row.notice_deadline}T12:00:00Z`)}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1">
                      {effectiveStatus === "agendada" && (
                        <button
                          type="button"
                          onClick={() => handleCancelAssembly(row)}
                          disabled={isPending}
                          title="Cancelar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({
                            id: row.condominium_id,
                            name: row.condominium_name,
                          })
                        }
                        title="Histórico"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <History className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAssembly(row)}
                        disabled={isPending}
                        title="Editar"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        disabled={isPending}
                        title="Excluir"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tabela principal de Assembleias (Desktop) */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Condomínio</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Representante</th>
                <th className="px-4 py-2.5">Prazo Edital</th>
                <th className="px-4 py-2.5">Data / 1ª Chamada</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Nenhuma assembleia encontrada para este filtro.
                  </td>
                </tr>
              ) : (
                visible.map(({ row, parsed, effectiveStatus }) => {
                  const totalForCondo = countByCondo[row.condominium_id] ?? 1;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() =>
                            setHistoryCondo({
                              id: row.condominium_id,
                              name: row.condominium_name,
                            })
                          }
                          className="text-left hover:text-orange-600 hover:underline"
                          title="Ver histórico de assembleias deste condomínio"
                        >
                          {row.condominium_name}
                        </button>
                        {parsed.observation && (
                          <div className="text-xs font-normal text-slate-500">
                            {parsed.observation}
                          </div>
                        )}
                        {totalForCondo > 1 && (
                          <div className="text-[11px] font-normal text-slate-400">
                            {totalForCondo} assembleias no histórico
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge>{row.type}</Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            parsed.representative === "sem"
                              ? "muted"
                              : "default"
                          }
                        >
                          {parsed.representative === "sem"
                            ? "Sem representante"
                            : "Com representante"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {formatDateBR(`${row.notice_deadline}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {formatDateBR(`${row.assembly_date}T12:00:00Z`)}
                        {parsed.time && (
                          <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                            {parsed.time}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            effectiveStatus === "realizada"
                              ? "success"
                              : effectiveStatus === "cancelada"
                                ? "muted"
                                : "default"
                          }
                        >
                          {STATUS_LABELS[effectiveStatus]}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {effectiveStatus === "agendada" && (
                            <button
                              type="button"
                              onClick={() => handleCancelAssembly(row)}
                              disabled={isPending}
                              title="Cancelar assembleia"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-700"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryCondo({
                                id: row.condominium_id,
                                name: row.condominium_name,
                              })
                            }
                            title="Histórico de assembleias do condomínio"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAssembly(row)}
                            disabled={isPending}
                            title="Editar assembleia"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id)}
                            disabled={isPending}
                            title="Excluir assembleia"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Modal: Histórico de Assembleias por Condomínio */}
      {historyCondo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="h-4 w-4 text-orange-500" />
                  Histórico de Assembleias — {historyCondo.name}
                </div>
                <p className="text-xs text-slate-500">
                  {condoHistoryItems.length} assembleia(s) registrada(s) para
                  este condomínio.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleScheduleForCondo(historyCondo.id)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova Assembleia
                </Button>
                <button
                  type="button"
                  onClick={() => setHistoryCondo(null)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5">
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Data</th>
                      <th className="px-3.5 py-2">Tipo</th>
                      <th className="px-3.5 py-2">Representante</th>
                      <th className="px-3.5 py-2">Prazo Edital</th>
                      <th className="px-3.5 py-2">Status</th>
                      <th className="px-3.5 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {condoHistoryItems.map((hi) => {
                      const hiParsed = parseAssemblyNotes(hi.notes);
                      const hiStatus = getEffectiveStatus(
                        hi,
                        hiParsed.time,
                        nowSp,
                      );
                      return (
                        <tr key={hi.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-medium text-slate-900">
                            {formatDateBR(`${hi.assembly_date}T12:00:00Z`)}
                            {hiParsed.time && (
                              <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                                {hiParsed.time}
                              </span>
                            )}
                            {hiParsed.observation && (
                              <div className="text-xs font-normal text-slate-500">
                                {hiParsed.observation}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge>{hi.type}</Badge>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge
                              variant={
                                hiParsed.representative === "sem"
                                  ? "muted"
                                  : "default"
                              }
                            >
                              {hiParsed.representative === "sem"
                                ? "Sem representante"
                                : "Com representante"}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {formatDateBR(`${hi.notice_deadline}T12:00:00Z`)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge
                              variant={
                                hiStatus === "realizada"
                                  ? "success"
                                  : hiStatus === "cancelada"
                                    ? "muted"
                                    : "default"
                              }
                            >
                              {STATUS_LABELS[hiStatus]}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryCondo(null);
                                setEditingAssembly(hi);
                              }}
                              title="Editar"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar Assembleia */}
      {editingAssembly && editingParsed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                Editar Assembleia
              </div>
              <button
                type="button"
                onClick={() => setEditingAssembly(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-3 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit-as-condo" className="text-xs">
                  Condomínio
                </Label>
                <select
                  id="edit-as-condo"
                  name="condominium_id"
                  defaultValue={editingAssembly.condominium_id}
                  required
                  className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                >
                  {condominiums.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-as-type" className="text-xs">
                    Tipo
                  </Label>
                  <select
                    id="edit-as-type"
                    name="type"
                    defaultValue={editingAssembly.type}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="AGO">AGO</option>
                    <option value="AGE">AGE</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-rep" className="text-xs">
                    Representante
                  </Label>
                  <select
                    id="edit-as-rep"
                    name="representative"
                    defaultValue={editingParsed.representative}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="com">Com representante</option>
                    <option value="sem">Sem representante</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="edit-as-status"
                    name="status"
                    defaultValue={
                      editingAssembly.status === "cancelada"
                        ? "cancelada"
                        : editingAssembly.status === "realizada"
                          ? "realizada"
                          : "agendada"
                    }
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="agendada">Agendada</option>
                    <option value="realizada">Realizada</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-as-notice" className="text-xs">
                    Prazo Edital
                  </Label>
                  <Input
                    id="edit-as-notice"
                    name="notice_deadline"
                    type="date"
                    defaultValue={editingAssembly.notice_deadline}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-date" className="text-xs">
                    Data Assembleia
                  </Label>
                  <Input
                    id="edit-as-date"
                    name="assembly_date"
                    type="date"
                    defaultValue={editingAssembly.assembly_date}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-time" className="text-xs">
                    Horário (1ª Ch.)
                  </Label>
                  <Input
                    id="edit-as-time"
                    name="assembly_time"
                    type="time"
                    defaultValue={editingParsed.time || "19:00"}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-as-obs" className="text-xs">
                  Observação (opcional)
                </Label>
                <Input
                  id="edit-as-obs"
                  name="observation"
                  defaultValue={editingParsed.observation}
                  placeholder="Observação opcional..."
                  className="h-9"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingAssembly(null)}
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
