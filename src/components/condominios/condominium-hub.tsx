"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ExternalLink,
  FileBarChart,
  FileSpreadsheet,
  Inbox,
  Plus,
  Search,
  Settings,
  Shield,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  CondominiumDossier,
  CondominiumRow,
} from "@/src/services/condominium.service";
import { getCondominiumDossierAction } from "@/app/(dashboard)/condominios/actions";
import { SindicoPanel } from "@/src/components/condominios/sindico-panel";
import { CouncilMembersPanel } from "@/src/components/condominios/council-members-panel";
import {
  getCleanCondoName,
  getCondoCode,
  getSindicoMandateStatus,
  toStandardText,
} from "@/src/lib/condominium-format";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  formatCnpj,
  formatCurrencyBRL,
  formatDateBR,
} from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";

type DossierTab =
  | "triagem"
  | "seguros"
  | "cotas"
  | "balancetes"
  | "assembleias"
  | "sindico"
  | "conselheiros";

interface CondominiumHubProps {
  condominiums: CondominiumRow[];
  initialSelectedId: string | null;
  initialDossier: CondominiumDossier | null;
  canManage: boolean;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CO";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function computeMandateProgress(
  start: string | null | undefined,
  end: string | null | undefined,
): number {
  if (!end) return 100;
  const endMs = Date.parse(`${end}T12:00:00Z`);
  const nowMs = Date.now();
  if (!start) {
    return nowMs >= endMs ? 100 : 75;
  }
  const startMs = Date.parse(`${start}T12:00:00Z`);
  if (endMs <= startMs) return 100;
  const pct = Math.round(((nowMs - startMs) / (endMs - startMs)) * 100);
  return Math.max(8, Math.min(100, pct));
}

export function CondominiumHub({
  condominiums,
  initialSelectedId,
  initialDossier,
  canManage,
}: CondominiumHubProps) {
  const [condoList, setCondoList] = useState<CondominiumRow[]>(condominiums);
  const sortedCondos = useMemo(
    () =>
      [...condoList].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return getCleanCondoName(a).localeCompare(
          getCleanCondoName(b),
          "pt-BR",
        );
      }),
    [condoList],
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? sortedCondos[0]?.id ?? null,
  );
  const [dossier, setDossier] = useState<CondominiumDossier | null>(
    initialDossier,
  );
  const [dossierError, setDossierError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>("triagem");
  const [showList, setShowList] = useState(false);
  const [search, setSearch] = useState("");
  const [isLoading, startTransition] = useTransition();

  const selectedCondo =
    sortedCondos.find((c) => c.id === selectedId) ?? sortedCondos[0] ?? null;

  const activeCount = useMemo(
    () => sortedCondos.filter((c) => c.active).length,
    [sortedCondos],
  );

  const quickAccessCondos = useMemo(
    () => sortedCondos.filter((c) => c.active).slice(0, 6),
    [sortedCondos],
  );

  const filteredCondos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedCondos;
    return sortedCondos.filter((c) => {
      const code = getCondoCode(c).toLowerCase();
      const name = getCleanCondoName(c).toLowerCase();
      return (
        name.includes(q) ||
        code.includes(q) ||
        c.name.toLowerCase().includes(q)
      );
    });
  }, [sortedCondos, search]);

  function handleSelectCondo(condoId: string) {
    setSelectedId(condoId);
    setShowList(false);
    setDossierError(null);

    startTransition(async () => {
      const res = await getCondominiumDossierAction(condoId);
      if (!res.ok || !res.data) {
        setDossierError(
          res.error ?? "Não foi possível carregar os dados deste condomínio.",
        );
        return;
      }
      setDossier(res.data);
    });
  }

  const tabs: Array<{
    key: DossierTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count: number;
  }> = [
    {
      key: "triagem",
      label: "Triagem",
      icon: ClipboardList,
      count: dossier?.triage.length ?? 0,
    },
    {
      key: "seguros",
      label: "Seguros",
      icon: Shield,
      count: dossier?.insurance.length ?? 0,
    },
    {
      key: "cotas",
      label: "Cotas",
      icon: FileSpreadsheet,
      count: dossier?.quotas.length ?? 0,
    },
    {
      key: "balancetes",
      label: "Balancetes",
      icon: FileBarChart,
      count: dossier?.balanceSheets.length ?? 0,
    },
    {
      key: "assembleias",
      label: "Assembleias",
      icon: CalendarDays,
      count: dossier?.assemblies.length ?? 0,
    },
    {
      key: "sindico",
      label: "Síndico",
      icon: UserCheck,
      count: selectedCondo?.sindico_name ? 1 : 0,
    },
    {
      key: "conselheiros",
      label: "Conselheiros",
      icon: Users,
      count: dossier?.councilMembers.length ?? 0,
    },
  ];

  const mandateStatus = getSindicoMandateStatus(selectedCondo?.sindico_term_end);
  const mandateProgress = computeMandateProgress(
    selectedCondo?.sindico_term_start,
    selectedCondo?.sindico_term_end,
  );

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Coluna Esquerda (8 cols / 2/3) */}
      <div className="flex flex-col gap-5 lg:col-span-8">
        {/* Card Header + Seletor de Condomínio */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  Condomínios — Painel Consolidado
                </h1>
                <span className="inline-flex items-center rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-3 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                  {activeCount} ativos
                </span>
              </div>
              <p className="text-sm text-slate-500">
                Consulte triagem, seguros, cotas, balancetes, assembleias,
                síndicos e conselheiros de cada condomínio.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2">
              <select
                value={selectedCondo?.id ?? ""}
                onChange={(e) => {
                  if (e.target.value) handleSelectCondo(e.target.value);
                }}
                aria-label="Selecionar condomínio"
                className="h-10 min-w-[240px] max-w-sm flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#F97316] focus:outline-none focus:ring-1 focus:ring-[#F97316]"
              >
                {sortedCondos.map((c) => {
                  const code = getCondoCode(c);
                  const name = getCleanCondoName(c);
                  return (
                    <option key={c.id} value={c.id}>
                      {code !== "—" ? `${code} · ${name}` : name}
                      {!c.active ? " (Inativo)" : ""}
                    </option>
                  );
                })}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowList((prev) => !prev)}
                className="h-10 rounded-xl border-slate-200 px-3 text-xs font-semibold"
              >
                <Building2 className="h-4 w-4 text-slate-500" />
                {showList ? "Ocultar Lista" : "Abrir Lista"}
                {showList ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                )}
              </Button>
            </div>

            {canManage && (
              <Link href="/configuracoes">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 rounded-xl border-slate-200 px-3 text-xs font-semibold"
                >
                  <Settings className="h-4 w-4 text-slate-500" />
                  Gerenciar em Configurações
                </Button>
              </Link>
            )}
          </div>
        </section>

        {/* Lista recolhível de Condomínios para troca rápida */}
        {showList && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar condomínio por código ou nome..."
                className="h-9 pl-9 text-sm"
              />
            </div>

            <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {filteredCondos.map((c) => {
                const isSelected = c.id === selectedCondo?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCondo(c.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${
                      isSelected
                        ? "border-[#F97316] bg-[#FFF7ED] text-[#9A3412]"
                        : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {getCleanCondoName(c)}
                      </div>
                      <div className="text-xs text-slate-500">
                        Cód. {getCondoCode(c)} ·{" "}
                        {toStandardText(c.manager_name ?? "Caroline Nunes")}
                      </div>
                    </div>
                    <Badge variant={c.active ? "success" : "muted"}>
                      {c.active ? "Ativo" : "Inativo"}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedCondo ? (
          <>
            {/* 4 KPI Summary Cards */}
            <section
              className="grid grid-cols-2 items-stretch gap-4 sm:grid-cols-4"
              aria-label="Indicadores do condomínio"
            >
              <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <header className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Docs na Triagem
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                    <ClipboardList className="h-4 w-4" />
                  </div>
                </header>
                <div>
                  <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {dossier?.triage.length ?? 0}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#C2410C]">
                    Lançamentos registrados
                  </p>
                </div>
              </article>

              <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <header className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Apólices de Seguro
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#05875F]">
                    <Shield className="h-4 w-4" />
                  </div>
                </header>
                <div>
                  <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {dossier?.insurance.length ?? 0}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#05875F]">
                    Histórico e vigências
                  </p>
                </div>
              </article>

              <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <header className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Cotas &amp; Balancetes
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <FileSpreadsheet className="h-4 w-4" />
                  </div>
                </header>
                <div>
                  <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {(dossier?.quotas.length ?? 0) +
                      (dossier?.balanceSheets.length ?? 0)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-500 tabular-nums">
                    {dossier?.quotas.length ?? 0} cotas ·{" "}
                    {dossier?.balanceSheets.length ?? 0} balancetes
                  </p>
                </div>
              </article>

              <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <header className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Síndico &amp; Conselho
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#B36205]">
                    <Users className="h-4 w-4" />
                  </div>
                </header>
                <div>
                  <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {(selectedCondo.sindico_name ? 1 : 0) +
                      (dossier?.councilMembers.length ?? 0)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#B36205] tabular-nums">
                    {dossier?.councilMembers.length ?? 0} conselheiro(s)
                  </p>
                </div>
              </article>
            </section>

            {/* Pill Tab Bar + Tabela Consolidada */}
            <section className="flex flex-col gap-4">
              <div
                role="tablist"
                aria-label="Módulos consolidados do condomínio"
                className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xs sm:flex-wrap"
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[#C2410C] text-white"
                          : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 ${
                          active ? "text-white" : "text-slate-500"
                        }`}
                      />
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                          active
                            ? "bg-white text-[#C2410C]"
                            : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                {isLoading ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Carregando informações de {getCleanCondoName(selectedCondo)}...
                  </div>
                ) : dossierError ? (
                  <div className="p-6 text-sm text-red-700">{dossierError}</div>
                ) : dossier ? (
                  <>
                    {activeTab === "triagem" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm text-slate-900">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Recebido em</th>
                              <th className="px-4 py-3">Tipo / Observação</th>
                              <th className="px-4 py-3">Vencimento</th>
                              <th className="px-4 py-3 text-right">Valor</th>
                              <th className="px-4 py-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.triage.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="px-5 py-12 text-center">
                                  <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF7ED] text-[#EA580C]">
                                      <Inbox className="h-5 w-5" />
                                    </div>
                                    <p className="text-sm text-slate-500">
                                      Nenhum documento na triagem para este condomínio.
                                    </p>
                                    <Link
                                      href="/triagem"
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C]"
                                    >
                                      <Plus className="h-4 w-4" />
                                      Registrar Nova Triagem
                                    </Link>
                                  </div>
                                </td>
                              </tr>
                            ) : (
                              dossier.triage.map((d) => {
                                const treated =
                                  d.batch_status === "fechado" ||
                                  d.status === "arquivado";
                                return (
                                  <tr key={d.id} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3 tabular-nums">
                                      {formatDateBR(`${d.received_on}T12:00:00Z`)}
                                    </td>
                                    <td className="px-4 py-3">
                                      <Badge>
                                        {DOCUMENT_TYPE_LABELS[
                                          d.type as keyof typeof DOCUMENT_TYPE_LABELS
                                        ] ?? d.type}
                                      </Badge>
                                      {d.notes && (
                                        <div className="mt-0.5 text-xs text-slate-500">
                                          {d.notes}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums">
                                      {formatDateBR(`${d.due_date}T12:00:00Z`)}
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                                      {formatCurrencyBRL(d.amount)}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      <Badge variant={treated ? "success" : "muted"}>
                                        {treated ? "Tratado" : "Em aberto"}
                                      </Badge>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeTab === "seguros" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm text-slate-900">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Seguradora / Apólice</th>
                              <th className="px-4 py-3">Recebimento</th>
                              <th className="px-4 py-3">Início Vig.</th>
                              <th className="px-4 py-3">Fim Vig.</th>
                              <th className="px-4 py-3 text-right">Valor</th>
                              <th className="px-4 py-3 text-right">Anexo</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.insurance.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="px-4 py-10 text-center text-slate-500"
                                >
                                  Nenhuma apólice registrada para este condomínio.
                                </td>
                              </tr>
                            ) : (
                              dossier.insurance.map((p) => (
                                <tr key={p.id} className="hover:bg-slate-50/70">
                                  <td className="px-4 py-3">
                                    <div className="font-medium">{p.insurer}</div>
                                    <div className="text-xs text-slate-500">
                                      Nº {p.policy_number} · {p.installments_count}x
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {p.received_on
                                      ? formatDateBR(`${p.received_on}T12:00:00Z`)
                                      : "—"}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {formatDateBR(`${p.start_date}T12:00:00Z`)}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {formatDateBR(`${p.end_date}T12:00:00Z`)}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                                    {formatCurrencyBRL(p.premium)}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    {p.attachment_share_url ? (
                                      <a
                                        href={p.attachment_share_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] underline"
                                      >
                                        PDF <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <span className="text-xs text-slate-400">
                                        Sem anexo
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeTab === "cotas" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm text-slate-900">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Mês Ref.</th>
                              <th className="px-4 py-3">Recebidas</th>
                              <th className="px-4 py-3">Vencimento</th>
                              <th className="px-4 py-3">Observação</th>
                              <th className="px-4 py-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.quotas.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="px-4 py-10 text-center text-slate-500"
                                >
                                  Nenhuma cota registrada para este condomínio.
                                </td>
                              </tr>
                            ) : (
                              dossier.quotas.map((q) => {
                                const received = q.received_qty > 0;
                                return (
                                  <tr key={q.id} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3 tabular-nums">
                                      {q.reference_month}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums">
                                      {q.received_qty}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums">
                                      {formatDateBR(`${q.due_date}T12:00:00Z`)}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">
                                      {q.notes ?? "—"}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      <Badge variant={received ? "success" : "danger"}>
                                        {received ? "Recebidas" : "Pendente"}
                                      </Badge>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeTab === "balancetes" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm text-slate-900">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Mês Ref.</th>
                              <th className="px-4 py-3">Recebimento</th>
                              <th className="px-4 py-3">Envio</th>
                              <th className="px-4 py-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.balanceSheets.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="px-4 py-10 text-center text-slate-500"
                                >
                                  Nenhum balancete registrado para este condomínio.
                                </td>
                              </tr>
                            ) : (
                              dossier.balanceSheets.map((b) => (
                                <tr key={b.id} className="hover:bg-slate-50/70">
                                  <td className="px-4 py-3 tabular-nums">
                                    {b.reference_month}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {b.received_on
                                      ? formatDateBR(`${b.received_on}T12:00:00Z`)
                                      : "—"}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {b.sent_on
                                      ? formatDateBR(`${b.sent_on}T12:00:00Z`)
                                      : "—"}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <Badge
                                      variant={
                                        b.status === "enviado"
                                          ? "success"
                                          : b.status === "atrasado"
                                            ? "danger"
                                            : "default"
                                      }
                                    >
                                      {b.status}
                                    </Badge>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeTab === "assembleias" && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm text-slate-900">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Data</th>
                              <th className="px-4 py-3">Tipo</th>
                              <th className="px-4 py-3">Prazo Edital</th>
                              <th className="px-4 py-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossier.assemblies.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="px-4 py-10 text-center text-slate-500"
                                >
                                  Nenhuma assembleia registrada para este condomínio.
                                </td>
                              </tr>
                            ) : (
                              dossier.assemblies.map((a) => (
                                <tr key={a.id} className="hover:bg-slate-50/70">
                                  <td className="px-4 py-3 tabular-nums">
                                    {formatDateBR(`${a.assembly_date}T12:00:00Z`)}
                                  </td>
                                  <td className="px-4 py-3">
                                    <Badge>{a.type}</Badge>
                                  </td>
                                  <td className="px-4 py-3 tabular-nums">
                                    {formatDateBR(`${a.notice_deadline}T12:00:00Z`)}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <Badge
                                      variant={
                                        a.status === "realizada"
                                          ? "success"
                                          : a.status === "cancelada"
                                            ? "muted"
                                            : "default"
                                      }
                                    >
                                      {a.status}
                                    </Badge>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeTab === "sindico" && (
                      <div className="p-5">
                        <SindicoPanel
                          condominium={selectedCondo}
                          canManage={canManage}
                          onUpdated={(updated) => {
                            setCondoList((prev) =>
                              prev.map((c) =>
                                c.id === updated.id ? updated : c,
                              ),
                            );
                          }}
                        />
                      </div>
                    )}

                    {activeTab === "conselheiros" && (
                      <div className="p-5">
                        <CouncilMembersPanel
                          condominiumId={selectedCondo.id}
                          members={dossier.councilMembers}
                          canManage={canManage}
                          onChange={(nextMembers) => {
                            setDossier((prev) =>
                              prev
                                ? { ...prev, councilMembers: nextMembers }
                                : prev,
                            );
                          }}
                        />
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            </section>
          </>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Nenhum condomínio cadastrado. Cadastre em Configurações.
          </div>
        )}
      </div>

      {/* Coluna Direita (4 cols / 1/3 — Ficha do Condomínio + Acesso Rápido) */}
      <aside className="flex flex-col gap-5 lg:col-span-4">
        {selectedCondo && (
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Ficha do Condomínio
                </h2>
                <p className="text-xs text-slate-500">Dados cadastrais ativos</p>
              </div>
              <Badge variant={selectedCondo.active ? "success" : "muted"}>
                {selectedCondo.active ? "Ativo" : "Inativo"}
              </Badge>
            </div>

            {/* Hero Card Laranja */}
            <div
              className="flex flex-col gap-4 rounded-2xl p-5 text-white"
              style={{
                background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white/90">
                  Condomínio Selecionado
                </span>
                <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-semibold text-[#C2410C] tabular-nums">
                  Código {getCondoCode(selectedCondo)}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="text-2xl font-bold tracking-tight text-white">
                  {getCleanCondoName(selectedCondo)}
                </h3>
                <p className="text-xs text-white/90">
                  {toStandardText(selectedCondo.address)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-xs text-white/95">
                <span className="truncate">
                  Gestor:{" "}
                  {toStandardText(
                    selectedCondo.manager_name ?? "Caroline Nunes",
                  )}
                </span>
                <span className="shrink-0 font-mono">
                  CNPJ:{" "}
                  {selectedCondo.cnpj ? formatCnpj(selectedCondo.cnpj) : "—"}
                </span>
              </div>
            </div>

            {/* Síndico & Barra Listrada de Mandato */}
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 truncate">
                  Síndico: {selectedCondo.sindico_name || "Não informado"}
                </span>
                {selectedCondo.sindico_name && (
                  <span className="shrink-0 text-xs font-semibold text-[#C2410C]">
                    {selectedCondo.sindico_is_professional
                      ? "Profissional"
                      : "Morador"}
                  </span>
                )}
              </div>

              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${mandateProgress}%`,
                    backgroundImage:
                      mandateStatus.kind === "expired"
                        ? "repeating-linear-gradient(-45deg, #DC2626, #DC2626 6px, #EF4444 6px, #EF4444 12px)"
                        : "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">Mandato vigente</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {selectedCondo.sindico_term_end
                    ? `Até ${formatDateBR(`${selectedCondo.sindico_term_end}T12:00:00Z`)}`
                    : "Indeterminado"}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Acesso Rápido (6 Avatares) */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Acesso Rápido</h2>
            <button
              type="button"
              onClick={() => setShowList((prev) => !prev)}
              className="text-xs font-semibold text-[#C2410C] hover:underline"
            >
              {showList ? "Fechar lista" : "Ver todos"}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {quickAccessCondos.map((c) => {
              const cleanName = getCleanCondoName(c);
              const isSelected = c.id === selectedCondo?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCondo(c.id)}
                  className="group flex flex-col items-center gap-1.5"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                      isSelected
                        ? "border-2 border-[#F97316] bg-[#FFF7ED] text-[#C2410C]"
                        : "border border-slate-200 bg-slate-100 text-slate-700 group-hover:border-[#FED7AA] group-hover:bg-[#FFF7ED] group-hover:text-[#C2410C]"
                    }`}
                  >
                    {getInitials(cleanName)}
                  </div>
                  <span
                    className={`w-full truncate text-center text-xs ${
                      isSelected
                        ? "font-semibold text-slate-900"
                        : "text-slate-500 group-hover:text-slate-800"
                    }`}
                  >
                    {cleanName}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </aside>
    </div>
  );
}
