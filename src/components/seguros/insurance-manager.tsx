"use client";

import { useState, useTransition } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  History,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { InsurancePolicyWithCondo } from "@/src/services/insurance.service";
import {
  createPolicyAction,
  deletePolicyAction,
  updatePolicyAction,
} from "@/app/(dashboard)/seguros/actions";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import {
  extractBrokerFromNotes,
  formatBrokerLabel,
  type BrokerOrigin,
} from "@/src/lib/insurance-broker";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface InsuranceManagerProps {
  initialPolicies: InsurancePolicyWithCondo[];
  condominiums: CondominiumRow[];
}

type PolicyStatusKey = "vigente" | "alerta" | "vencido";
type StatusFilter = "todos" | PolicyStatusKey;

function getTodayIsoSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function subtractOneMonth(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 2, 1));
  const lastDay = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
  ).getUTCDate();
  dt.setUTCDate(Math.min(d, lastDay));
  return dt.toISOString().slice(0, 10);
}

function addMonthsIso(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
  ).getUTCDate();
  dt.setUTCDate(Math.min(d, lastDay));
  return dt.toISOString().slice(0, 10);
}

function suggestInstallmentsFromRange(startDate: string, endDate: string): number | null {
  if (!startDate || !endDate || endDate <= startDate) return null;
  const [sy, sm] = startDate.split("-").map(Number);
  const [ey, em] = endDate.split("-").map(Number);
  if (!sy || !sm || !ey || !em) return null;
  const diffMonths = (ey - sy) * 12 + (em - sm);
  return Math.max(1, Math.min(36, diffMonths || 1));
}

function getPolicyStatus(endDate: string, todayIso: string): {
  key: PolicyStatusKey;
  label: string;
  variant: "success" | "warning" | "danger";
} {
  if (todayIso > endDate) {
    return { key: "vencido", label: "Vencido", variant: "danger" };
  }

  const alertStartDate = subtractOneMonth(endDate);
  if (todayIso >= alertStartDate) {
    const endMs = Date.parse(`${endDate}T12:00:00Z`);
    const todayMs = Date.parse(`${todayIso}T12:00:00Z`);
    const daysLeft = Math.max(0, Math.round((endMs - todayMs) / 86400000));
    return {
      key: "alerta",
      label: daysLeft === 0 ? "Alerta · Vence hoje" : `Alerta · ${daysLeft}d`,
      variant: "warning",
    };
  }

  return { key: "vigente", label: "Vigente", variant: "success" };
}

export function InsuranceManager({
  initialPolicies,
  condominiums,
}: InsuranceManagerProps) {
  const [policies, setPolicies] = useState(initialPolicies);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<5 | 10 | 15>(10);
  const [historyCondo, setHistoryCondo] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [editingPolicy, setEditingPolicy] =
    useState<InsurancePolicyWithCondo | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSendInsuranceAlerts() {
    setFeedback(null);
    startTransition(async () => {
      const res = await fetch("/api/notifications/insurance-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error ?? "Não foi possível enviar os avisos de seguro.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text: data.message ?? "Avisos de seguro verificados.",
      });
    });
  }

  const todayIso = getTodayIsoSaoPaulo();

  // Estado controlado do formulário de cadastro (para sugestões automáticas de data/parcelas)
  const [createCondoId, setCreateCondoId] = useState("");
  const [createReceivedOn, setCreateReceivedOn] = useState(todayIso);
  const [createStartDate, setCreateStartDate] = useState(todayIso);
  const [createEndDate, setCreateEndDate] = useState(addMonthsIso(todayIso, 12));
  const [createPremium, setCreatePremium] = useState("");
  const [createInstallments, setCreateInstallments] = useState("12");
  const [createInstManual, setCreateInstManual] = useState(false);
  const [createBrokerType, setCreateBrokerType] = useState<BrokerOrigin | "">("");
  const [createBrokerName, setCreateBrokerName] = useState("");

  // Estado controlado do modal de edição
  const [editReceivedOn, setEditReceivedOn] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editPremium, setEditPremium] = useState("");
  const [editInstallments, setEditInstallments] = useState("1");
  const [editInstManual, setEditInstManual] = useState(false);
  const [editBrokerType, setEditBrokerType] = useState<BrokerOrigin | "">("");
  const [editBrokerName, setEditBrokerName] = useState("");

  function openEditModal(policy: InsurancePolicyWithCondo) {
    const broker = extractBrokerFromNotes(policy.notes);
    setEditingPolicy(policy);
    setEditReceivedOn(policy.received_on ?? "");
    setEditStartDate(policy.start_date);
    setEditEndDate(policy.end_date);
    setEditPremium(String(policy.premium));
    setEditInstallments(String(policy.installments_count));
    setEditInstManual(false);
    setEditBrokerType(broker.brokerType ?? "");
    setEditBrokerName(broker.brokerName ?? "");
  }

  function applyCreateDates(nextStart: string, nextEnd: string) {
    setCreateStartDate(nextStart);
    setCreateEndDate(nextEnd);
    const suggested = suggestInstallmentsFromRange(nextStart, nextEnd);
    if (suggested !== null && !createInstManual) {
      setCreateInstallments(String(suggested));
    }
  }

  function applyEditDates(nextStart: string, nextEnd: string) {
    setEditStartDate(nextStart);
    setEditEndDate(nextEnd);
    const suggested = suggestInstallmentsFromRange(nextStart, nextEnd);
    if (suggested !== null && !editInstManual) {
      setEditInstallments(String(suggested));
    }
  }

  const createSuggestedInst = suggestInstallmentsFromRange(
    createStartDate,
    createEndDate,
  );
  const createPremiumNum = Number(createPremium.replace(",", ".")) || 0;
  const createInstNum = Math.max(1, Number(createInstallments) || 1);
  const createInstallmentValue =
    createPremiumNum > 0 ? createPremiumNum / createInstNum : 0;

  const editSuggestedInst = suggestInstallmentsFromRange(
    editStartDate,
    editEndDate,
  );
  const editPremiumNum = Number(editPremium.replace(",", ".")) || 0;
  const editInstNum = Math.max(1, Number(editInstallments) || 1);
  const editInstallmentValue =
    editPremiumNum > 0 ? editPremiumNum / editInstNum : 0;
  const policiesWithStatus = policies.map((p) => ({
    ...p,
    computedStatus: getPolicyStatus(p.end_date, todayIso),
  }));

  const statusCounts = {
    todos: policiesWithStatus.length,
    vigente: policiesWithStatus.filter((p) => p.computedStatus.key === "vigente").length,
    alerta: policiesWithStatus.filter((p) => p.computedStatus.key === "alerta").length,
    vencido: policiesWithStatus.filter((p) => p.computedStatus.key === "vencido").length,
  };

  const filteredPolicies =
    statusFilter === "todos"
      ? policiesWithStatus
      : policiesWithStatus.filter((p) => p.computedStatus.key === statusFilter);

  const totalPages = Math.max(1, Math.ceil(filteredPolicies.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedPolicies = filteredPolicies.slice(
    startIndex,
    startIndex + pageSize,
  );

  const policyCountByCondo = policiesWithStatus.reduce<Record<string, number>>(
    (acc, p) => {
      acc[p.condominium_id] = (acc[p.condominium_id] ?? 0) + 1;
      return acc;
    },
    {},
  );

  const condoHistoryPolicies = historyCondo
    ? policiesWithStatus
        .filter((p) => p.condominium_id === historyCondo.id)
        .sort((a, b) => b.end_date.localeCompare(a.end_date))
    : [];

  function handleRenewForCondo(condoId: string, suggestedStart?: string) {
    const start = suggestedStart || todayIso;
    const end = addMonthsIso(start, 12);
    setCreateCondoId(condoId);
    setCreateReceivedOn(todayIso);
    setCreateStartDate(start);
    setCreateEndDate(end);
    setCreateInstallments("12");
    setCreateInstManual(false);
    setHistoryCondo(null);
    setShowCreateForm(true);
  }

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
      setCreateCondoId("");
      setCreateReceivedOn(todayIso);
      setCreateStartDate(todayIso);
      setCreateEndDate(addMonthsIso(todayIso, 12));
      setCreatePremium("");
      setCreateInstallments("12");
      setCreateInstManual(false);
      setCreateBrokerType("");
      setCreateBrokerName("");
      setShowCreateForm(false);
      setFeedback({ type: "ok", text: "Apólice cadastrada com sucesso." });
    });
  }

  function handleUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPolicy) return;

    const formData = new FormData(event.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      const res = await updatePolicyAction(editingPolicy.id, formData);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao atualizar apólice.",
        });
        return;
      }

      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setPolicies((prev) =>
        prev
          .map((p) =>
            p.id === editingPolicy.id
              ? {
                  ...res.data!,
                  premium: Number(res.data!.premium),
                  condominium_name: condo?.name ?? editingPolicy.condominium_name,
                }
              : p,
          )
          .sort((a, b) =>
            a.effective_due_date.localeCompare(b.effective_due_date),
          ),
      );
      setEditingPolicy(null);
      setFeedback({ type: "ok", text: "Apólice atualizada com sucesso." });
    });
  }

  function handleDelete(policyId: string) {
    if (!window.confirm("Deseja excluir esta apólice de seguro?")) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deletePolicyAction(policyId);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível excluir a apólice.",
        });
        return;
      }
      setPolicies((prev) => prev.filter((p) => p.id !== policyId));
      setFeedback({ type: "ok", text: "Apólice excluída com sucesso." });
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

  const totalPremium = policies.reduce(
    (sum, p) => sum + (Number(p.premium) || 0),
    0,
  );
  const validPct =
    statusCounts.todos > 0
      ? Math.round((statusCounts.vigente / statusCounts.todos) * 100)
      : 0;
  const criticalPolicies = policiesWithStatus
    .filter(
      (p) =>
        p.computedStatus.key === "vencido" ||
        p.computedStatus.key === "alerta",
    )
    .sort((a, b) => a.end_date.localeCompare(b.end_date));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Coluna Esquerda (8 cols): Cabeçalho, Filtros e Tabela */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900">
                    Seguros e Apólices
                  </h1>
                  <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                    {statusCounts.todos} apólices
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-slate-500">
                  Controle de vigência, parcelas, PDF no Nextcloud e alertas automáticos.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={handleSendInsuranceAlerts}
              >
                <Mail className="h-4 w-4" />
                {isPending ? "Enviando..." : "Enviar Avisos"}
              </Button>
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
                    Nova Apólice
                  </>
                )}
              </Button>
            </div>
          </section>

      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
        >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Label
              htmlFor="ins-condo"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Condomínio
            </Label>
            <select
              id="ins-condo"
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

          <div className="lg:col-span-4">
            <Label
              htmlFor="ins-insurer"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Seguradora
            </Label>
            <Input
              id="ins-insurer"
              name="insurer"
              placeholder="Ex.: Porto Seguro"
              className="h-9"
              required
            />
          </div>

          <div className="lg:col-span-3">
            <Label
              htmlFor="ins-number"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Nº Apólice
            </Label>
            <Input id="ins-number" name="policy_number" className="h-9" required />
          </div>

          <div className="lg:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <Label
                htmlFor="ins-received"
                className="text-[11px] font-medium text-slate-500"
              >
                Recebimento
              </Label>
              <button
                type="button"
                onClick={() => setCreateReceivedOn(todayIso)}
                className="text-[10px] font-semibold text-orange-600 hover:underline"
              >
                Hoje
              </button>
            </div>
            <Input
              id="ins-received"
              name="received_on"
              type="date"
              value={createReceivedOn}
              onChange={(e) => setCreateReceivedOn(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="lg:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-1">
              <Label
                htmlFor="ins-start"
                className="whitespace-nowrap text-[11px] font-medium text-slate-500"
              >
                Início Vigência
              </Label>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-orange-600">
                <button
                  type="button"
                  onClick={() => applyCreateDates(todayIso, createEndDate)}
                  className="hover:underline"
                >
                  Hoje
                </button>
                {createReceivedOn && (
                  <button
                    type="button"
                    onClick={() =>
                      applyCreateDates(createReceivedOn, createEndDate)
                    }
                    className="hover:underline"
                    title="Copiar data de recebimento"
                  >
                    =Rec
                  </button>
                )}
              </div>
            </div>
            <Input
              id="ins-start"
              name="start_date"
              type="date"
              value={createStartDate}
              onChange={(e) => applyCreateDates(e.target.value, createEndDate)}
              className="h-9"
              required
            />
          </div>

          <div className="lg:col-span-3">
            <div className="mb-1 flex items-center justify-between gap-1">
              <Label
                htmlFor="ins-end"
                className="whitespace-nowrap text-[11px] font-medium text-slate-500"
              >
                Fim Vigência
              </Label>
              <div className="flex items-center gap-1 text-[10px] font-semibold text-orange-600">
                <button
                  type="button"
                  onClick={() =>
                    applyCreateDates(
                      createStartDate,
                      addMonthsIso(createStartDate || todayIso, 6),
                    )
                  }
                  className="rounded bg-orange-50 px-1 hover:bg-orange-100"
                >
                  +6m
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCreateDates(
                      createStartDate,
                      addMonthsIso(createStartDate || todayIso, 12),
                    )
                  }
                  className="rounded bg-orange-50 px-1 hover:bg-orange-100"
                >
                  +1a
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyCreateDates(
                      createStartDate,
                      addMonthsIso(createStartDate || todayIso, 24),
                    )
                  }
                  className="rounded bg-orange-50 px-1 hover:bg-orange-100"
                >
                  +2a
                </button>
              </div>
            </div>
            <Input
              id="ins-end"
              name="end_date"
              type="date"
              value={createEndDate}
              onChange={(e) => applyCreateDates(createStartDate, e.target.value)}
              className="h-9"
              required
            />
          </div>

          <div className="lg:col-span-2">
            <Label
              htmlFor="ins-premium"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Valor (R$)
            </Label>
            <Input
              id="ins-premium"
              name="premium"
              type="number"
              step="0.01"
              min="0"
              placeholder="0,00"
              value={createPremium}
              onChange={(e) => setCreatePremium(e.target.value)}
              className="h-9"
              required
            />
          </div>

          <div className="lg:col-span-1">
            <div className="mb-1 flex items-center justify-between">
              <Label
                htmlFor="ins-inst"
                className="text-[11px] font-medium text-slate-500"
              >
                Parc.
              </Label>
              {createSuggestedInst !== null &&
                String(createSuggestedInst) !== createInstallments && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateInstallments(String(createSuggestedInst));
                      setCreateInstManual(false);
                    }}
                    className="text-[10px] font-semibold text-orange-600 hover:underline"
                    title={`Usar sugestão: ${createSuggestedInst}x`}
                  >
                    {createSuggestedInst}x
                  </button>
                )}
            </div>
            <Input
              id="ins-inst"
              name="installments_count"
              type="number"
              min="1"
              max="36"
              value={createInstallments}
              onChange={(e) => {
                setCreateInstallments(e.target.value);
                setCreateInstManual(true);
              }}
              className="h-9 px-2"
              required
            />
          </div>

          <div className="lg:col-span-4">
            <Label
              htmlFor="ins-broker-type"
              className="mb-1 block text-[11px] font-medium text-slate-500"
            >
              Contratação / Corretora
            </Label>
            <select
              id="ins-broker-type"
              name="broker_type"
              value={createBrokerType}
              onChange={(e) => {
                const next = e.target.value as BrokerOrigin | "";
                setCreateBrokerType(next);
                if (next !== "corretora") setCreateBrokerName("");
              }}
              className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <option value="">Não informado</option>
              <option value="corretora">Corretora</option>
              <option value="condominio">Condomínio (conta própria)</option>
              <option value="sindico">Síndico (conta própria)</option>
            </select>
          </div>

          {createBrokerType === "corretora" && (
            <div className="lg:col-span-4">
              <Label
                htmlFor="ins-broker-name"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Nome da Corretora
              </Label>
              <Input
                id="ins-broker-name"
                name="broker_name"
                value={createBrokerName}
                onChange={(e) => setCreateBrokerName(e.target.value)}
                placeholder="Ex.: Porto Corretora"
                className="h-9"
                required
              />
            </div>
          )}

          <div className="flex items-end lg:col-span-2">
            <Button
              type="submit"
              size="sm"
              className="h-9 w-full"
              disabled={isPending}
            >
              <Plus className="h-4 w-4" />
              {isPending ? "Salvando..." : "Cadastrar"}
            </Button>
          </div>
        </div>

        {(createSuggestedInst !== null || createInstallmentValue > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            {createSuggestedInst !== null && (
              <span>
                Vigência:{" "}
                <strong className="text-slate-700">
                  {createSuggestedInst}{" "}
                  {createSuggestedInst === 1 ? "mês" : "meses"}
                </strong>
              </span>
            )}
            {createInstallmentValue > 0 && (
              <span>
                Parcela estimada:{" "}
                <strong className="font-mono text-orange-600">
                  {createInstNum}x de {formatCurrencyBRL(createInstallmentValue)}
                </strong>
              </span>
            )}
          </div>
        )}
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
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Card de Filtros + Tabela */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto py-0.5 sm:flex-wrap">
            {(
              [
                { key: "todos", label: "Todos" },
                { key: "vigente", label: "Vigente" },
                { key: "alerta", label: "Alerta" },
                { key: "vencido", label: "Vencido" },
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
                    {statusCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 tabular-nums">
            Página {safePage} de {totalPages}
          </span>
        </div>

        {/* Lista Mobile em Cards (sem scroll horizontal) */}
        <div className="space-y-2.5 p-3.5 md:hidden">
        {filteredPolicies.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
            Nenhuma apólice encontrada para este filtro.
          </div>
        ) : (
          paginatedPolicies.map((p) => {
            const totalForCondo = policyCountByCondo[p.condominium_id] ?? 1;
            const broker = extractBrokerFromNotes(p.notes);
            const brokerLabel = formatBrokerLabel(broker.brokerType, broker.brokerName);
            return (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setHistoryCondo({
                          id: p.condominium_id,
                          name: p.condominium_name,
                        })
                      }
                      className="text-left font-semibold text-slate-900 hover:text-orange-600 hover:underline"
                    >
                      {p.condominium_name}
                    </button>
                    <div className="text-xs text-slate-500">
                      {p.insurer} · Nº {p.policy_number} · {p.installments_count}x
                    </div>
                    {brokerLabel && (
                      <div className="text-[11px] text-slate-500">
                        {brokerLabel}
                      </div>
                    )}
                    {totalForCondo > 1 && (
                      <div className="text-[11px] text-slate-400">
                        {totalForCondo} apólices no histórico
                      </div>
                    )}
                  </div>
                  <Badge variant={p.computedStatus.variant}>
                    {p.computedStatus.label}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <div>
                    <span className="text-slate-400">Recebimento: </span>
                    <span className="font-medium text-slate-700">
                      {p.received_on
                        ? formatDateBR(`${p.received_on}T12:00:00Z`)
                        : "—"}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400">Valor: </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatCurrencyBRL(p.premium)}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400">Vigência: </span>
                    <span className="font-medium text-slate-800">
                      {formatDateBR(`${p.start_date}T12:00:00Z`)} →{" "}
                      {formatDateBR(`${p.end_date}T12:00:00Z`)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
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
                        Abrir <ExternalLink className="h-3 w-3" />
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

                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setHistoryCondo({
                          id: p.condominium_id,
                          name: p.condominium_name,
                        })
                      }
                      title="Histórico"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <History className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      disabled={isPending}
                      title="Editar"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      disabled={isPending}
                      title="Excluir"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Condomínio</th>
                <th className="px-4 py-3">Seguradora</th>
                <th className="px-4 py-3">Fim Vig.</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3 text-right">PDF</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {filteredPolicies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma apólice encontrada para este filtro.
                    </td>
                  </tr>
                ) : (
                  paginatedPolicies.map((p) => {
                    const totalForCondo = policyCountByCondo[p.condominium_id] ?? 1;
                    const broker = extractBrokerFromNotes(p.notes);
                    const brokerLabel = formatBrokerLabel(broker.brokerType, broker.brokerName);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryCondo({
                                id: p.condominium_id,
                                name: p.condominium_name,
                              })
                            }
                            className="text-left hover:text-[#C2410C] hover:underline"
                            title="Ver histórico de apólices deste condomínio"
                          >
                            {p.condominium_name}
                          </button>
                          {totalForCondo > 1 && (
                            <div className="text-[11px] font-normal text-slate-400">
                              {totalForCondo} apólices no histórico
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm text-slate-600">
                            {p.insurer} · {p.installments_count}x
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Nº {p.policy_number}
                            {brokerLabel ? ` · ${brokerLabel}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-800 tabular-nums">
                          <div>{formatDateBR(`${p.end_date}T12:00:00Z`)}</div>
                          <div className="text-[11px] text-slate-400">
                            Início {formatDateBR(`${p.start_date}T12:00:00Z`)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={p.computedStatus.variant}>
                            {p.computedStatus.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(p.premium)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {p.attachment_share_url ? (
                              <a
                                href={p.attachment_share_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline"
                              >
                                Abrir PDF
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Sem anexo
                              </span>
                            )}

                            <label
                              title="Enviar PDF da apólice"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              <Upload className="h-3 w-3" />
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
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryCondo({
                                  id: p.condominium_id,
                                  name: p.condominium_name,
                                })
                              }
                              title="Histórico de apólices do condomínio"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            >
                              <History className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(p)}
                              disabled={isPending}
                              title="Editar apólice"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
                              disabled={isPending}
                              title="Excluir apólice"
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

      {filteredPolicies.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-5 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span>
              Mostrando <strong>{startIndex + 1}</strong>–
              <strong>
                {Math.min(startIndex + pageSize, filteredPolicies.length)}
              </strong>{" "}
              de <strong>{filteredPolicies.length}</strong>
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
      </section>
        </div>

        {/* Coluna Direita (4 cols): Hero Prêmio Total + Atenção Imediata */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <section
            className="flex flex-col gap-4 rounded-2xl p-5 text-white shadow-xs"
            style={{
              background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/90">
                Prêmio Total Segurado
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                {statusCounts.todos} apólices
              </span>
            </div>

            <div className="text-3xl font-bold tracking-tight tabular-nums">
              {formatCurrencyBRL(totalPremium)}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/85">Conformidade</span>
                <span className="font-semibold tabular-nums">
                  {statusCounts.vigente} de {statusCounts.todos} ({validPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${validPct}%`,
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                  }}
                />
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Atenção Imediata
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {statusCounts.vencido} vencidas · {statusCounts.alerta} em alerta (≤ 30d)
              </p>
            </div>

            {criticalPolicies.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Nenhuma apólice vencida ou em alerta no momento.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {criticalPolicies.slice(0, 8).map((p) => {
                  const isExpired = p.computedStatus.key === "vencido";
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">
                            {p.condominium_name}
                          </div>
                          <div className="truncate text-xs text-slate-500 tabular-nums">
                            {p.insurer} · {formatDateBR(`${p.end_date}T12:00:00Z`)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-semibold text-slate-900 tabular-nums">
                            {formatCurrencyBRL(p.premium)}
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              isExpired ? "text-[#DC2626]" : "text-[#B36205]"
                            }`}
                          >
                            {p.computedStatus.label}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {historyCondo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="h-4 w-4 text-orange-500" />
                  Histórico de Apólices — {historyCondo.name}
                </div>
                <p className="text-xs text-slate-500">
                  {condoHistoryPolicies.length} apólice(s) registrada(s) para
                  este condomínio.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    handleRenewForCondo(
                      historyCondo.id,
                      condoHistoryPolicies[0]?.end_date,
                    )
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Renovar / Nova Apólice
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
                      <th className="px-3.5 py-2">Seguradora / Apólice</th>
                      <th className="px-3.5 py-2">Recebimento</th>
                      <th className="px-3.5 py-2">Vigência</th>
                      <th className="px-3.5 py-2">Status</th>
                      <th className="px-3.5 py-2 text-right">Valor</th>
                      <th className="px-3.5 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {condoHistoryPolicies.map((hp) => (
                      <tr key={hp.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-slate-900">
                            {hp.insurer}
                          </div>
                          <div className="text-xs text-slate-500">
                            Nº {hp.policy_number} · {hp.installments_count}x
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">
                          {hp.received_on
                            ? formatDateBR(`${hp.received_on}T12:00:00Z`)
                            : "—"}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">
                          {formatDateBR(`${hp.start_date}T12:00:00Z`)} →{" "}
                          {formatDateBR(`${hp.end_date}T12:00:00Z`)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge variant={hp.computedStatus.variant}>
                            {hp.computedStatus.label}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-medium text-slate-900">
                          {formatCurrencyBRL(hp.premium)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {hp.attachment_share_url && (
                              <a
                                href={hp.attachment_share_url}
                                target="_blank"
                                rel="noreferrer"
                                title="Abrir PDF"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryCondo(null);
                                openEditModal(hp);
                              }}
                              title="Editar"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                Editar Apólice de Seguro
              </div>
              <button
                type="button"
                onClick={() => setEditingPolicy(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-3 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit-ins-condo" className="text-xs">
                  Condomínio
                </Label>
                <select
                  id="edit-ins-condo"
                  name="condominium_id"
                  defaultValue={editingPolicy.condominium_id}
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-ins-insurer" className="text-xs">
                    Seguradora
                  </Label>
                  <Input
                    id="edit-ins-insurer"
                    name="insurer"
                    defaultValue={editingPolicy.insurer}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-ins-number" className="text-xs">
                    Nº Apólice
                  </Label>
                  <Input
                    id="edit-ins-number"
                    name="policy_number"
                    defaultValue={editingPolicy.policy_number}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="edit-ins-received" className="text-xs">
                      Recebimento
                    </Label>
                    <button
                      type="button"
                      onClick={() => setEditReceivedOn(todayIso)}
                      className="text-[11px] font-medium text-orange-600 hover:underline"
                    >
                      Hoje
                    </button>
                  </div>
                  <Input
                    id="edit-ins-received"
                    name="received_on"
                    type="date"
                    value={editReceivedOn}
                    onChange={(e) => setEditReceivedOn(e.target.value)}
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="edit-ins-start" className="text-xs">
                      Início Vigência
                    </Label>
                    {editReceivedOn && (
                      <button
                        type="button"
                        onClick={() =>
                          applyEditDates(editReceivedOn, editEndDate)
                        }
                        className="text-[11px] font-medium text-orange-600 hover:underline"
                      >
                        = Receb.
                      </button>
                    )}
                  </div>
                  <Input
                    id="edit-ins-start"
                    name="start_date"
                    type="date"
                    value={editStartDate}
                    onChange={(e) => applyEditDates(e.target.value, editEndDate)}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <Label htmlFor="edit-ins-end" className="text-xs">
                      Fim Vigência
                    </Label>
                    <div className="flex items-center gap-1 text-[10px] font-medium text-orange-600">
                      <button
                        type="button"
                        onClick={() =>
                          applyEditDates(
                            editStartDate,
                            addMonthsIso(editStartDate || todayIso, 6),
                          )
                        }
                        className="rounded bg-orange-50 px-1 py-0.5 hover:bg-orange-100"
                      >
                        +6m
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyEditDates(
                            editStartDate,
                            addMonthsIso(editStartDate || todayIso, 12),
                          )
                        }
                        className="rounded bg-orange-50 px-1 py-0.5 hover:bg-orange-100"
                      >
                        +1a
                      </button>
                    </div>
                  </div>
                  <Input
                    id="edit-ins-end"
                    name="end_date"
                    type="date"
                    value={editEndDate}
                    onChange={(e) => applyEditDates(editStartDate, e.target.value)}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-ins-premium" className="text-xs">
                    Valor (R$)
                  </Label>
                  <Input
                    id="edit-ins-premium"
                    name="premium"
                    type="number"
                    step="0.01"
                    min="0"
                    value={editPremium}
                    onChange={(e) => setEditPremium(e.target.value)}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="edit-ins-inst" className="text-xs">
                      Parcelas
                    </Label>
                    {editSuggestedInst !== null &&
                      String(editSuggestedInst) !== editInstallments && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditInstallments(String(editSuggestedInst));
                            setEditInstManual(false);
                          }}
                          className="text-[11px] font-medium text-orange-600 hover:underline"
                        >
                          Sugestão: {editSuggestedInst}x
                        </button>
                      )}
                  </div>
                  <Input
                    id="edit-ins-inst"
                    name="installments_count"
                    type="number"
                    min="1"
                    max="36"
                    value={editInstallments}
                    onChange={(e) => {
                      setEditInstallments(e.target.value);
                      setEditInstManual(true);
                    }}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-ins-broker-type" className="text-xs">
                    Contratação / Corretora
                  </Label>
                  <select
                    id="edit-ins-broker-type"
                    name="broker_type"
                    value={editBrokerType}
                    onChange={(e) => {
                      const next = e.target.value as BrokerOrigin | "";
                      setEditBrokerType(next);
                      if (next !== "corretora") setEditBrokerName("");
                    }}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="">Não informado</option>
                    <option value="corretora">Corretora</option>
                    <option value="condominio">Condomínio (conta própria)</option>
                    <option value="sindico">Síndico (conta própria)</option>
                  </select>
                </div>

                {editBrokerType === "corretora" && (
                  <div className="space-y-1">
                    <Label htmlFor="edit-ins-broker-name" className="text-xs">
                      Nome da Corretora
                    </Label>
                    <Input
                      id="edit-ins-broker-name"
                      name="broker_name"
                      value={editBrokerName}
                      onChange={(e) => setEditBrokerName(e.target.value)}
                      placeholder="Ex.: Porto Corretora"
                      className="h-9"
                      required
                    />
                  </div>
                )}
              </div>

              {(editSuggestedInst !== null || editInstallmentValue > 0) && (
                <div className="rounded-lg border border-orange-100 bg-orange-50/70 px-3 py-2 text-xs text-slate-700">
                  {editSuggestedInst !== null && (
                    <span>
                      Vigência de{" "}
                      <strong>
                        {editSuggestedInst}{" "}
                        {editSuggestedInst === 1 ? "mês" : "meses"}
                      </strong>
                    </span>
                  )}
                  {editSuggestedInst !== null && editInstallmentValue > 0 && " · "}
                  {editInstallmentValue > 0 && (
                    <span>
                      Valor sugerido por parcela:{" "}
                      <strong className="font-mono text-orange-700">
                        {editInstNum}x de {formatCurrencyBRL(editInstallmentValue)}
                      </strong>
                    </span>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingPolicy(null)}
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
