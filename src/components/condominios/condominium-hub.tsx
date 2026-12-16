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
  Search,
  Settings,
  ShieldCheck,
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
  toStandardText,
} from "@/src/lib/condominium-format";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  formatCnpj,
  formatCurrencyBRL,
  formatDateBR,
} from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { BentoKpiGrid } from "@/src/components/ui/bento-kpi";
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
      icon: ShieldCheck,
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

  return (
    <div className="space-y-4">
      {/* Barra superior: Seletor de Condomínio + Botão de Listagem + Atalho para Configurações */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-1 sm:flex-row sm:items-center">
          <select
            value={selectedCondo?.id ?? ""}
            onChange={(e) => {
              if (e.target.value) handleSelectCondo(e.target.value);
            }}
            aria-label="Selecionar condomínio"
            className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:h-9 sm:max-w-md sm:flex-1"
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
          >
            <Building2 className="h-4 w-4" />
            {showList ? "Ocultar Lista" : "Abrir Lista"}
            {showList ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>

        {canManage && (
          <Link href="/configuracoes">
            <Button type="button" variant="outline" size="sm">
              <Settings className="h-4 w-4" />
              Gerenciar em Configurações
            </Button>
          </Link>
        )}
      </div>

      {/* Lista recolhível de Condomínios para troca rápida */}
      {showList && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-3">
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
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? "border-orange-500 bg-orange-50 text-orange-900"
                      : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">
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

      {/* Cartão do Condomínio Selecionado */}
      {selectedCondo ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-orange-50 px-2.5 py-0.5 text-sm font-medium text-orange-700">
                    Código {getCondoCode(selectedCondo)}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">
                    {getCleanCondoName(selectedCondo)}
                  </h2>
                  <Badge variant={selectedCondo.active ? "success" : "muted"}>
                    {selectedCondo.active ? "Ativo" : "Inativo (Somente Histórico)"}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
                  <span>
                    <strong className="font-medium text-slate-800">Gestor:</strong>{" "}
                    {toStandardText(
                      selectedCondo.manager_name ?? "Caroline Nunes",
                    )}
                  </span>
                  <span>
                    <strong className="font-medium text-slate-800">CNPJ:</strong>{" "}
                    {selectedCondo.cnpj ? formatCnpj(selectedCondo.cnpj) : "—"}
                  </span>
                  <span>
                    <strong className="font-medium text-slate-800">
                      Endereço:
                    </strong>{" "}
                    {toStandardText(selectedCondo.address)}
                  </span>
                  {selectedCondo.sindico_name && (
                    <span>
                      <strong className="font-medium text-slate-800">
                        Síndico:
                      </strong>{" "}
                      {selectedCondo.sindico_name}
                      {selectedCondo.sindico_is_professional
                        ? " (Profissional)"
                        : " (Morador)"}
                      {selectedCondo.sindico_term_end
                        ? ` · Mandato até ${formatDateBR(selectedCondo.sindico_term_end)}`
                        : ""}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Mini Bento KPIs do Condomínio Selecionado */}
          <BentoKpiGrid
            items={[
              {
                label: "Docs na Triagem",
                value: dossier?.triage.length ?? 0,
                hint: "Lançamentos registrados",
                icon: ClipboardList,
                tone: "orange",
              },
              {
                label: "Apólices de Seguro",
                value: dossier?.insurance.length ?? 0,
                hint: "Histórico e vigências",
                icon: ShieldCheck,
                tone: "emerald",
              },
              {
                label: "Cotas & Balancetes",
                value:
                  (dossier?.quotas.length ?? 0) +
                  (dossier?.balanceSheets.length ?? 0),
                hint: `${dossier?.quotas.length ?? 0} cotas · ${dossier?.balanceSheets.length ?? 0} balancetes`,
                icon: FileSpreadsheet,
                tone: "slate",
              },
              {
                label: "Síndico & Conselho",
                value:
                  (selectedCondo.sindico_name ? 1 : 0) +
                  (dossier?.councilMembers.length ?? 0),
                hint: `${dossier?.councilMembers.length ?? 0} conselheiro(s)`,
                icon: Users,
                tone: "amber",
              },
            ]}
          />

          {/* Abas de Informações do Condomínio */}
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-wrap">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:py-1.5 ${
                    active
                      ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs shadow-orange-500/15"
                      : "border border-slate-200/90 bg-white text-slate-600 hover:border-[#ea4c00]/35 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Conteúdo da Aba */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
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
                    <table className="w-full text-left font-sans text-sm text-slate-900">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Recebido em</th>
                          <th className="px-4 py-3">Tipo / Observação</th>
                          <th className="px-4 py-3">Vencimento</th>
                          <th className="px-4 py-3 text-right">Valor</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dossier.triage.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Nenhum documento na triagem para este condomínio.
                            </td>
                          </tr>
                        ) : (
                          dossier.triage.map((d) => {
                            const treated =
                              d.batch_status === "fechado" ||
                              d.status === "arquivado";
                            return (
                              <tr key={d.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3">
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
                                <td className="px-4 py-3">
                                  {formatDateBR(`${d.due_date}T12:00:00Z`)}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {formatCurrencyBRL(d.amount)}
                                </td>
                                <td className="px-4 py-3">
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
                    <table className="w-full text-left font-sans text-sm text-slate-900">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Seguradora / Apólice</th>
                          <th className="px-4 py-3">Recebimento</th>
                          <th className="px-4 py-3">Início Vig.</th>
                          <th className="px-4 py-3">Fim Vig.</th>
                          <th className="px-4 py-3 text-right">Valor</th>
                          <th className="px-4 py-3">Anexo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dossier.insurance.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Nenhuma apólice registrada para este condomínio.
                            </td>
                          </tr>
                        ) : (
                          dossier.insurance.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div>{p.insurer}</div>
                                <div className="text-xs text-slate-500">
                                  Nº {p.policy_number} · {p.installments_count}x
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                {p.received_on
                                  ? formatDateBR(`${p.received_on}T12:00:00Z`)
                                  : "—"}
                              </td>
                              <td className="px-4 py-3">
                                {formatDateBR(`${p.start_date}T12:00:00Z`)}
                              </td>
                              <td className="px-4 py-3">
                                {formatDateBR(`${p.end_date}T12:00:00Z`)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {formatCurrencyBRL(p.premium)}
                              </td>
                              <td className="px-4 py-3">
                                {p.attachment_share_url ? (
                                  <a
                                    href={p.attachment_share_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#ea4c00] underline"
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
                    <table className="w-full text-left font-sans text-sm text-slate-900">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Mês Ref.</th>
                          <th className="px-4 py-3">Recebidas</th>
                          <th className="px-4 py-3">Vencimento</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Observação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dossier.quotas.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Nenhuma cota registrada para este condomínio.
                            </td>
                          </tr>
                        ) : (
                          dossier.quotas.map((q) => {
                            const received = q.received_qty > 0;
                            return (
                              <tr key={q.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3">{q.reference_month}</td>
                                <td className="px-4 py-3">{q.received_qty}</td>
                                <td className="px-4 py-3">
                                  {formatDateBR(`${q.due_date}T12:00:00Z`)}
                                </td>
                                <td className="px-4 py-3">
                                  <Badge variant={received ? "success" : "danger"}>
                                    {received ? "Recebidas" : "Pendente"}
                                  </Badge>
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {q.notes ?? "—"}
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
                    <table className="w-full text-left font-sans text-sm text-slate-900">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Mês Ref.</th>
                          <th className="px-4 py-3">Recebimento</th>
                          <th className="px-4 py-3">Envio</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dossier.balanceSheets.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Nenhum balancete registrado para este condomínio.
                            </td>
                          </tr>
                        ) : (
                          dossier.balanceSheets.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">{b.reference_month}</td>
                              <td className="px-4 py-3">
                                {b.received_on
                                  ? formatDateBR(`${b.received_on}T12:00:00Z`)
                                  : "—"}
                              </td>
                              <td className="px-4 py-3">
                                {b.sent_on
                                  ? formatDateBR(`${b.sent_on}T12:00:00Z`)
                                  : "—"}
                              </td>
                              <td className="px-4 py-3">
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
                    <table className="w-full text-left font-sans text-sm text-slate-900">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Data</th>
                          <th className="px-4 py-3">Tipo</th>
                          <th className="px-4 py-3">Prazo Edital</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dossier.assemblies.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Nenhuma assembleia registrada para este condomínio.
                            </td>
                          </tr>
                        ) : (
                          dossier.assemblies.map((a) => (
                            <tr key={a.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                {formatDateBR(`${a.assembly_date}T12:00:00Z`)}
                              </td>
                              <td className="px-4 py-3">
                                <Badge>{a.type}</Badge>
                              </td>
                              <td className="px-4 py-3">
                                {formatDateBR(`${a.notice_deadline}T12:00:00Z`)}
                              </td>
                              <td className="px-4 py-3">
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
                  <div className="p-4 sm:p-6">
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
                  <div className="p-4 sm:p-6">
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
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Nenhum condomínio cadastrado. Cadastre em Configurações.
        </div>
      )}
    </div>
  );
}
