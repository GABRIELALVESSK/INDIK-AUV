"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
} from "lucide-react";
import { formatCurrencyBRL } from "@/src/lib/format";

export interface DashboardBarPoint {
  label: string;
  fullLabel: string;
  seguros: number;
  cotas: number;
  triagem: number;
}

export interface DashboardInsurerShare {
  name: string;
  amount: number;
  count: number;
  percent: number;
}

export interface DashboardActivityItem {
  id: string;
  title: string;
  subtitle: string;
  valueLabel: string;
  statusLabel: string;
  statusTone: "ok" | "warn" | "danger" | "neutral";
  kind: "seguro" | "assembleia" | "triagem";
  href: string;
}

export interface DashboardOverviewData {
  userName: string;
  organizationName: string;
  roleLabel: string;
  totalCondos: number;
  activeCondos: number;
  triageTodayAmount: number;
  triageTodayCount: number;
  totalPolicies: number;
  validPolicies: number;
  alertPolicies: number;
  expiredPolicies: number;
  totalPremium: number;
  quotasMonthLabel: string;
  quotasReceived: number;
  quotasTotal: number;
  balanceSheetsDone: number;
  balanceSheetsTotal: number;
  mandatesValid: number;
  mandatesExpired: number;
  mandatesExpiring: number;
  mandatesTotal: number;
  assemblyNoticeAlerts: number;
  agoExpectedAlerts: number;
  failedDispatchesCount: number;
  healthScore: number;
  barPoints: DashboardBarPoint[];
  insurerShares: DashboardInsurerShare[];
  featuredCondos: Array<{ id: string; name: string; code: string }>;
  activities: DashboardActivityItem[];
}

const INSURER_COLORS = [
  "#ea4c00",
  "#f97316",
  "#fb923c",
  "#fdba74",
  "#f59e0b",
  "#cbd5e1",
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 1 && !["de", "da", "do", "das", "dos"].includes(p.toLowerCase()));
  if (parts.length === 0) return name.slice(0, 2).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function DashboardOverview({ data }: { data: DashboardOverviewData }) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [activeBarIndex, setActiveBarIndex] = useState(() => {
    let bestIdx = Math.max(0, data.barPoints.length - 1);
    let bestTotal = -1;
    data.barPoints.forEach((pt, idx) => {
      const total = pt.seguros + pt.cotas + pt.triagem;
      if (total >= bestTotal) {
        bestTotal = total;
        bestIdx = idx;
      }
    });
    return bestIdx;
  });

  const maxBarTotal = useMemo(() => {
    const max = Math.max(
      1,
      ...data.barPoints.map((p) => p.seguros + p.cotas + p.triagem),
    );
    return max;
  }, [data.barPoints]);

  const quotasPct =
    data.quotasTotal > 0
      ? Math.min(100, Math.round((data.quotasReceived / data.quotasTotal) * 100))
      : 0;
  const balancePct =
    data.balanceSheetsTotal > 0
      ? Math.min(
          100,
          Math.round((data.balanceSheetsDone / data.balanceSheetsTotal) * 100),
        )
      : 0;
  const policiesPct =
    data.totalPolicies > 0
      ? Math.min(
          100,
          Math.round((data.validPolicies / data.totalPolicies) * 100),
        )
      : 0;
  const mandatesPct =
    data.mandatesTotal > 0
      ? Math.min(
          100,
          Math.round((data.mandatesValid / data.mandatesTotal) * 100),
        )
      : 0;

  const activePoint = data.barPoints[activeBarIndex] ?? data.barPoints[0];

  // Semi-donut segmented gauge (5 segments like the reference design, in orange tones)
  const gaugeSegments = 5;
  const filledSegments = Math.max(
    1,
    Math.min(gaugeSegments, Math.round((data.healthScore / 100) * gaugeSegments)),
  );
  const gaugePalette = ["#fed7aa", "#fdba74", "#fb923c", "#f97316", "#ea4c00"];

  function handleQuickSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      router.push("/condominios");
      return;
    }
    router.push(`/condominios?q=${encodeURIComponent(q)}`);
  }

  const quickActions = [
    { href: "/triagem", label: "Triagem", icon: ClipboardList },
    { href: "/seguros", label: "Seguros", icon: ShieldCheck },
    { href: "/cotas", label: "Cotas", icon: FileSpreadsheet },
    { href: "/assembleias", label: "Atas", icon: CalendarDays },
    { href: "/expedicao", label: "Envios", icon: Truck },
  ];

  const totalAlerts =
    data.mandatesExpired +
    data.expiredPolicies +
    data.alertPolicies +
    data.assemblyNoticeAlerts +
    data.agoExpectedAlerts;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4 pb-6">
      {/* Barra superior estilo dashboard moderno */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={handleQuickSearch}
          className="relative w-full sm:max-w-xs"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Busca rápida de condomínio..."
            className="h-10 w-full rounded-xl border border-slate-200/90 bg-white pr-3 pl-10 text-sm text-slate-800 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#ea4c00] focus:outline-none focus:ring-2 focus:ring-[#ea4c00]/15"
          />
        </form>

        <div className="flex items-center justify-between gap-2.5 sm:justify-end">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-xs font-bold text-[#ea4c00]">
              {getInitials(data.userName)}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-xs font-semibold text-slate-900">
                {data.userName}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {data.roleLabel}
              </div>
            </div>
          </div>

          <Link
            href="/triagem"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Triagem</span>
          </Link>
        </div>
      </div>

      {/* Bento Grid Principal (8 col esquerda + 4 col direita em desktop, empilhado no mobile) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* COLUNA ESQUERDA (8/12) */}
        <div className="min-w-0 space-y-4 xl:col-span-8">
          {/* 1. Card Principal: Visão Geral + Gráfico de Barras + 3 KPIs Laterais */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Gráfico (8/12) */}
              <div className="min-w-0 lg:col-span-8">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                      {formatCurrencyBRL(data.triageTodayAmount)}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Recebido do dia na Triagem ({data.triageTodayCount}{" "}
                      {data.triageTodayCount === 1 ? "documento" : "documentos"})
                      {" · "}Últimos 7 dias
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#fdba74]" />
                      Cotas
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#ea4c00]" />
                      Seguros
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                      Triagem
                    </span>
                  </div>
                </div>

                {/* Tooltip compacto do dia selecionado */}
                {activePoint && (
                  <div className="mt-3 inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {activePoint.fullLabel}
                    </span>
                    <span>
                      Seguros: <strong className="text-[#ea4c00]">{activePoint.seguros}</strong>
                    </span>
                    <span>
                      Cotas: <strong className="text-slate-800">{activePoint.cotas}</strong>
                    </span>
                    <span>
                      Triagem: <strong className="text-amber-600">{activePoint.triagem}</strong>
                    </span>
                  </div>
                )}

                {/* Gráfico de 7 colunas */}
                <div className="mt-4 grid h-44 grid-cols-7 items-end gap-2 sm:gap-3">
                  {data.barPoints.map((pt, idx) => {
                    const total = pt.seguros + pt.cotas + pt.triagem;
                    const heightPct = Math.max(
                      16,
                      Math.round((total / maxBarTotal) * 100),
                    );
                    const isSelected = idx === activeBarIndex;

                    return (
                      <button
                        key={pt.label + idx}
                        type="button"
                        onClick={() => setActiveBarIndex(idx)}
                        className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
                      >
                        <div className="relative flex w-full flex-1 items-end justify-center">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[44px] rounded-xl transition-all duration-200 ${
                              isSelected
                                ? "bg-gradient-to-t from-[#ea4c00] via-[#f97316] to-[#fb923c] shadow-sm shadow-orange-500/20"
                                : "bg-slate-100 group-hover:bg-orange-100/80"
                            }`}
                          >
                            {isSelected && (
                              <div
                                className="h-full w-full rounded-xl opacity-20"
                                style={{
                                  backgroundImage:
                                    "repeating-linear-gradient(-45deg, #ffffff 0, #ffffff 3px, transparent 3px, transparent 8px)",
                                }}
                              />
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            isSelected ? "text-[#ea4c00]" : "text-slate-400"
                          }`}
                        >
                          {pt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 KPIs empilhados à direita (4/12) */}
              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 sm:gap-3 lg:col-span-4 lg:grid-cols-1 lg:gap-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                <Link
                  href="/condominios"
                  className="group block min-w-0 rounded-xl p-1.5 transition-colors hover:bg-slate-50"
                >
                  <div className="truncate text-[11px] font-medium text-slate-500">
                    Condomínios
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                    {data.activeCondos}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium text-[#ea4c00]">
                    de {data.totalCondos} ativos
                  </div>
                </Link>

                <Link
                  href="/seguros"
                  className="group block min-w-0 rounded-xl p-1.5 transition-colors hover:bg-slate-50"
                >
                  <div className="truncate text-[11px] font-medium text-slate-500">
                    Seguros Vigentes
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                    {data.validPolicies}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium text-amber-600">
                    {data.alertPolicies} alerta · {data.expiredPolicies} venc.
                  </div>
                </Link>

                <Link
                  href="/cotas"
                  className="group block min-w-0 rounded-xl p-1.5 transition-colors hover:bg-slate-50"
                >
                  <div className="truncate text-[11px] font-medium text-slate-500">
                    Cotas ({data.quotasMonthLabel})
                  </div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                    {data.quotasReceived}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium text-emerald-600">
                    {quotasPct}% recebidas
                  </div>
                </Link>
              </div>
            </div>
          </div>

          {/* 2. Linha do Meio: 2 Cards (Progresso Cotas + Radar Operacional) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Card A: Progresso Mensal de Cotas */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Progresso de Cotas ({data.quotasMonthLabel})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Boletos recebidos da gráfica no mês
                  </p>
                </div>
                <Link
                  href="/cotas"
                  title="Gerenciar cotas"
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-orange-50 hover:text-[#ea4c00]"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-5 space-y-2">
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${quotasPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-[#ea4c00] to-[#fb923c] transition-all"
                  >
                    <div
                      className="h-full w-full opacity-25"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, #ffffff 0, #ffffff 3px, transparent 3px, transparent 7px)",
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-slate-800">
                    {data.quotasReceived} recebidas
                  </span>
                  <span className="text-slate-400">
                    {data.quotasTotal} condomínios
                  </span>
                </div>
              </div>
            </div>

            {/* Card B: Radar de Vencimentos (estilo "Optimize your budget") */}
            <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="relative z-10 max-w-[78%]">
                <h2 className="text-sm font-semibold text-slate-900">
                  {totalAlerts > 0
                    ? "Atenção aos vencimentos pendentes"
                    : "Operação em dia na organização"}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  {totalAlerts > 0
                    ? `${data.mandatesExpired} mandato(s) vencido(s), ${data.expiredPolicies + data.alertPolicies} seguro(s) em atenção, ${data.assemblyNoticeAlerts} edital(is) e ${data.agoExpectedAlerts} AGO(s) esperada(s).`
                    : "Nenhum seguro, mandato, edital ou AGO pendente encontrado no momento."}
                </p>
                {data.failedDispatchesCount > 0 && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">
                    {data.failedDispatchesCount} falha(s) no envio automático de alertas — verifique em Configurações.
                  </p>
                )}
                <Link
                  href={data.mandatesExpired > 0 ? "/configuracoes" : "/seguros"}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-900 transition-colors hover:text-[#ea4c00]"
                >
                  <span>Ver detalhes</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Blocos decorativos em escada (tons de laranja) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-3 bottom-3 flex items-end gap-1 opacity-90"
              >
                <div className="flex flex-col gap-1">
                  <span className="h-4 w-4 rounded-sm bg-[#ffedd5]" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="h-4 w-4 rounded-sm bg-[#fed7aa]" />
                  <span className="h-4 w-4 rounded-sm bg-[#fdba74]" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="h-4 w-4 rounded-sm bg-[#fb923c]" />
                  <span className="h-4 w-4 rounded-sm bg-[#f97316]" />
                  <span className="h-4 w-4 rounded-sm bg-[#ea4c00]" />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Linha Inferior: 3 Cards (Análise de Seguros + Saúde Operacional + Metas) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Card 1: Análise de Seguros (Cost analysis style) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Análise de Seguros
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Distribuição por seguradora
                  </p>
                </div>
                <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {data.totalPolicies} apól.
                </span>
              </div>

              <div className="mt-3 text-xl font-bold text-slate-900 tabular-nums">
                {formatCurrencyBRL(data.totalPremium)}
              </div>

              {/* Barra segmentada horizontal */}
              <div className="mt-3 flex h-3 w-full gap-1 overflow-hidden">
                {data.insurerShares.length === 0 ? (
                  <div className="h-full w-full rounded bg-slate-100" />
                ) : (
                  data.insurerShares.map((item, idx) => (
                    <div
                      key={item.name}
                      style={{
                        width: `${Math.max(8, item.percent)}%`,
                        backgroundColor:
                          INSURER_COLORS[idx % INSURER_COLORS.length],
                      }}
                      className="h-full rounded-sm"
                      title={`${item.name}: ${item.percent}%`}
                    />
                  ))
                )}
              </div>

              {/* Legenda vertical */}
              <div className="mt-3.5 space-y-2">
                {data.insurerShares.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{
                          backgroundColor:
                            INSURER_COLORS[idx % INSURER_COLORS.length],
                        }}
                      />
                      <span className="truncate text-slate-600">
                        {item.name}
                      </span>
                    </div>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {item.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 2: Saúde Operacional (Semi-donut segmented gauge) */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Saúde Operacional
                  </h2>
                  <p className="text-[11px] text-slate-400">Índice de conformidade</p>
                </div>
                <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Geral
                </span>
              </div>

              <div className="mt-3 flex flex-col items-center">
                <div className="relative w-full max-w-[210px]">
                  <svg viewBox="0 0 200 115" className="w-full overflow-visible">
                    {Array.from({ length: gaugeSegments }).map((_, idx) => {
                      const totalAngle = 180;
                      const gap = 5;
                      const segAngle =
                        (totalAngle - gap * (gaugeSegments - 1)) /
                        gaugeSegments;
                      const startDeg = 180 - idx * (segAngle + gap);
                      const endDeg = startDeg - segAngle;
                      const r = 76;
                      const cx = 100;
                      const cy = 100;

                      const toRad = (deg: number) => (deg * Math.PI) / 180;
                      const x1 = cx + r * Math.cos(toRad(startDeg));
                      const y1 = cy - r * Math.sin(toRad(startDeg));
                      const x2 = cx + r * Math.cos(toRad(endDeg));
                      const y2 = cy - r * Math.sin(toRad(endDeg));

                      const filled = idx < filledSegments;
                      const strokeColor = filled
                        ? gaugePalette[idx % gaugePalette.length]
                        : "#f1f5f9";

                      return (
                        <path
                          key={idx}
                          d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="18"
                          strokeLinecap="butt"
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-x-0 bottom-1 text-center">
                    <div className="text-2xl font-bold text-slate-900 tabular-nums">
                      {data.healthScore}%
                    </div>
                    <div className="text-[11px] text-slate-400">
                      em conformidade
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
                Calculado com base em seguros vigentes, cotas, balancetes e
                mandatos ativos.
              </p>
            </div>

            {/* Card 3: Metas & Prazos (Goal tracker style) */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Metas do Mês
                </h2>
                <Link
                  href="/relatorios"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#ea4c00]/40 hover:text-[#ea4c00]"
                >
                  <span>Relatórios</span>
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-3.5 space-y-3">
                {[
                  {
                    label: "Cotas Recebidas",
                    current: data.quotasReceived,
                    total: data.quotasTotal,
                    pct: quotasPct,
                    icon: FileSpreadsheet,
                    barColor: "bg-[#ea4c00]",
                  },
                  {
                    label: "Balancetes",
                    current: data.balanceSheetsDone,
                    total: data.balanceSheetsTotal,
                    pct: balancePct,
                    icon: FileBarChart,
                    barColor: "bg-[#f97316]",
                  },
                  {
                    label: "Seguros em Dia",
                    current: data.validPolicies,
                    total: data.totalPolicies,
                    pct: policiesPct,
                    icon: ShieldCheck,
                    barColor: "bg-[#fb923c]",
                  },
                  {
                    label: "Mandatos Ativos",
                    current: data.mandatesValid,
                    total: data.mandatesTotal,
                    pct: mandatesPct,
                    icon: UserCheck,
                    barColor: "bg-amber-500",
                  },
                ].map((goal) => {
                  const Icon = goal.icon;
                  return (
                    <div key={goal.label} className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#ea4c00]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 text-xs">
                          <span className="truncate font-medium text-slate-800">
                            {goal.label}
                          </span>
                          <span className="shrink-0 text-[11px] font-semibold text-slate-600 tabular-nums">
                            {goal.current}/{goal.total}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${goal.pct}%` }}
                            className={`h-full rounded-full ${goal.barColor}`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA (4/12) */}
        <div className="min-w-0 space-y-4 xl:col-span-4">
          {/* 1. Cartão INDIk + Ações Rápidas + Condomínios */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Painel INDIk
                </h2>
                <p className="text-[11px] text-slate-400">Ações rápidas</p>
              </div>
              <Link
                href="/condominios"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#ea4c00]/40 hover:text-[#ea4c00]"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>Condomínios</span>
              </Link>
            </div>

            {/* Cartão Visual Laranja (substituindo o cartão verde da referência) */}
            <div className="relative mt-3.5 overflow-hidden rounded-2xl bg-gradient-to-br from-[#ea4c00] via-[#f97316] to-[#fb923c] p-4 text-white shadow-md shadow-orange-500/15">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-white/15 blur-xl"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-white/85">
                  Organização Ativa
                </span>
                <span className="text-xs font-bold tracking-wider uppercase">
                  INDIk
                </span>
              </div>

              <div className="mt-5">
                <div className="truncate text-lg font-bold">
                  {data.organizationName}
                </div>
                <div className="mt-0.5 text-xs text-white/85">
                  {data.activeCondos} condomínios ativos · {data.totalPolicies}{" "}
                  apólices
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/20 pt-2.5 text-[11px] text-white/90">
                <span>{data.userName}</span>
                <span className="font-semibold">{data.roleLabel}</span>
              </div>
            </div>

            {/* 5 Ações Rápidas (grid-cols-5) */}
            <div className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.href}
                    href={act.href}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-700 transition-all group-hover:border-[#ea4c00]/40 group-hover:bg-[#fff4ed] group-hover:text-[#ea4c00] sm:h-11 sm:w-11">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="truncate text-[11px] font-medium text-slate-600 group-hover:text-[#ea4c00]">
                      {act.label}
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Acesso Rápido a Condomínios (avatares redondos) */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Acesso Rápido
                </span>
                <Link
                  href="/condominios"
                  className="text-[11px] font-medium text-[#ea4c00] hover:underline"
                >
                  Ver todos
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-2">
                {data.featuredCondos.slice(0, 6).map((condo, idx) => (
                  <Link
                    key={condo.id}
                    href="/condominios"
                    title={condo.name}
                    className="group flex flex-col items-center gap-1"
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition-transform group-hover:scale-105 ${
                        idx % 2 === 0
                          ? "bg-[#fff4ed] text-[#ea4c00] ring-1 ring-orange-200"
                          : "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
                      }`}
                    >
                      {getInitials(condo.name)}
                    </div>
                    <span className="w-full truncate text-center text-[10px] font-medium text-slate-500">
                      {condo.name.split(" ")[0]}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Últimas Movimentações / Prazos (Transaction history style) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Próximos Vencimentos & Atividades
              </h2>
              <Link
                href="/seguros"
                className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#ea4c00]/40 hover:text-[#ea4c00]"
              >
                Ver tudo
              </Link>
            </div>

            <div className="mt-3.5 divide-y divide-slate-100">
              {data.activities.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Nenhuma movimentação recente encontrada.
                </div>
              ) : (
                data.activities.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-slate-50/70 -mx-2 px-2 rounded-lg"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          item.statusTone === "danger"
                            ? "bg-red-50 text-red-600"
                            : item.statusTone === "warn"
                              ? "bg-amber-50 text-amber-600"
                              : "bg-[#fff4ed] text-[#ea4c00]"
                        }`}
                      >
                        {item.kind === "seguro" ? (
                          item.statusTone === "danger" ? (
                            <AlertTriangle className="h-4 w-4" />
                          ) : (
                            <ShieldCheck className="h-4 w-4" />
                          )
                        ) : item.kind === "assembleia" ? (
                          <CalendarDays className="h-4 w-4" />
                        ) : (
                          <ClipboardList className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {item.title}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold text-slate-900 tabular-nums">
                        {item.valueLabel}
                      </div>
                      <div
                        className={`text-[10px] font-medium ${
                          item.statusTone === "danger"
                            ? "text-red-600"
                            : item.statusTone === "warn"
                              ? "text-amber-600"
                              : item.statusTone === "ok"
                                ? "text-emerald-600"
                                : "text-slate-400"
                        }`}
                      >
                        {item.statusLabel}
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
