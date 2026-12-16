import { createSupabaseServerClient } from "@/src/lib/supabase/server";

export const dynamic = "force-dynamic";
import {
  getCurrentSessionContext,
  ROLE_LABELS,
} from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  getCleanCondoName,
  getCondoCode,
  getSindicoMandateStatus,
} from "@/src/lib/condominium-format";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import {
  resolveAssemblyNoticeAlerts,
  resolveNextAgoAlerts,
  type AlertAssemblyInput,
  type AlertCondoInput,
} from "@/src/lib/alerts-resolver";
import {
  DashboardOverview,
  type DashboardActivityItem,
  type DashboardBarPoint,
  type DashboardInsurerShare,
  type DashboardOverviewData,
} from "@/src/components/dashboard/dashboard-overview";

const MONTH_LABELS_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const WEEKDAY_SHORT_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatMonthLabel(refMonth: string | null): string {
  if (!refMonth || !/^\d{4}-\d{2}$/.test(refMonth)) return "Mês atual";
  const [year, monthStr] = refMonth.split("-");
  const monthIdx = Number(monthStr) - 1;
  const label = MONTH_LABELS_PT[monthIdx] ?? monthStr;
  return `${label}/${year}`;
}

function getTodayIsoSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addMonthsIso(isoDate: string, months: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

function getLast7DaysIso(todayIso: string): Array<{
  iso: string;
  label: string;
  fullLabel: string;
}> {
  const base = new Date(`${todayIso}T12:00:00Z`);
  const days: Array<{ iso: string; label: string; fullLabel: string }> = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    const dow = d.getUTCDay();
    const dayNum = String(d.getUTCDate()).padStart(2, "0");
    const monthName = MONTH_LABELS_PT[d.getUTCMonth()] ?? "";
    days.push({
      iso,
      label: WEEKDAY_SHORT_PT[dow] ?? dayNum,
      fullLabel: `${WEEKDAY_SHORT_PT[dow]}, ${dayNum} ${monthName}`,
    });
  }
  return days;
}

function cleanCondoNameFromRaw(rawName: string | null | undefined): string {
  if (!rawName) return "Condomínio";
  const withoutCode = rawName
    .replace(/\s*-\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*-\d{4,6}$/g, "")
    .trim();
  return withoutCode || rawName;
}

export default async function DashboardHomePage() {
  const supabase = await createSupabaseServerClient();

  const [
    session,
    condosResult,
    policiesQuery,
    quotasQuery,
    balanceSheetsQuery,
    assembliesQuery,
    documentsQuery,
    failedDispatchesQuery,
  ] = await Promise.all([
    getCurrentSessionContext(),
    listCondominiums(),
    supabase
      .from("insurance_policies")
      .select("id, condominium_id, insurer, end_date, premium, created_at, condominiums(name, active)")
      .is("deleted_at", null),
    supabase
      .from("quota_controls")
      .select("id, condominium_id, reference_month, expected_qty, received_qty, status, created_at")
      .is("deleted_at", null),
    supabase
      .from("balance_sheets")
      .select("id, condominium_id, reference_month, status, notes")
      .is("deleted_at", null),
    supabase
      .from("assemblies")
      .select("id, condominium_id, type, assembly_date, notice_deadline, status, condominiums(name)")
      .is("deleted_at", null)
      .order("assembly_date", { ascending: true })
      .limit(100),
    supabase
      .from("documents")
      .select("id, condominium_id, type, received_on, due_date, amount, created_at, condominiums(name)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(120),
    supabase
      .from("alert_dispatches")
      .select("id")
      .eq("status", "failed")
      .limit(50),
  ]);

  const todayIso = getTodayIsoSaoPaulo();
  const alertLimitIso = addMonthsIso(todayIso, 1);

  const condos = condosResult.data ?? [];
  const totalCondos = condos.length;
  const activeCondoList = condos.filter((c) => c.active);
  const activeCondos = activeCondoList.length;

  // 1. Mandatos de Síndicos
  let mandatesValid = 0;
  let mandatesExpired = 0;
  let mandatesExpiring = 0;
  let mandatesTotal = 0;

  for (const condo of activeCondoList) {
    if (condo.sindico_name) {
      mandatesTotal += 1;
      const status = getSindicoMandateStatus(condo.sindico_term_end);
      if (status.kind === "expired") {
        mandatesExpired += 1;
      } else if (status.kind === "expiring") {
        mandatesExpiring += 1;
      } else {
        mandatesValid += 1;
      }
    }
  }

  // 2. Apólices de Seguro (somente condomínios ativos)
  const rawPolicies = (policiesQuery.data ?? []).filter((row) => {
    const condo = row.condominiums as unknown as {
      name: string;
      active: boolean;
    } | null;
    return condo ? condo.active !== false : true;
  });

  let validPolicies = 0;
  let alertPolicies = 0;
  let expiredPolicies = 0;
  let totalPremium = 0;

  const insurerMap = new Map<string, { amount: number; count: number }>();

  for (const policy of rawPolicies) {
    const premium = Number(policy.premium) || 0;
    totalPremium += premium;

    if (policy.end_date < todayIso) {
      expiredPolicies += 1;
    } else if (policy.end_date <= alertLimitIso) {
      alertPolicies += 1;
    } else {
      validPolicies += 1;
    }

    const insurerName = (policy.insurer || "Outras").trim();
    const prev = insurerMap.get(insurerName) ?? { amount: 0, count: 0 };
    insurerMap.set(insurerName, {
      amount: prev.amount + premium,
      count: prev.count + 1,
    });
  }

  const totalPolicies = rawPolicies.length;
  const sortedInsurers = Array.from(insurerMap.entries()).sort(
    (a, b) => b[1].amount - a[1].amount,
  );
  const topInsurers = sortedInsurers.slice(0, 5);
  const otherInsurers = sortedInsurers.slice(5);

  const insurerShares: DashboardInsurerShare[] = topInsurers.map(
    ([name, info]) => ({
      name,
      amount: info.amount,
      count: info.count,
      percent:
        totalPremium > 0 ? Math.round((info.amount / totalPremium) * 100) : 0,
    }),
  );

  if (otherInsurers.length > 0) {
    const otherAmount = otherInsurers.reduce((sum, [, i]) => sum + i.amount, 0);
    const otherCount = otherInsurers.reduce((sum, [, i]) => sum + i.count, 0);
    insurerShares.push({
      name: "Outras seguradoras",
      amount: otherAmount,
      count: otherCount,
      percent:
        totalPremium > 0 ? Math.round((otherAmount / totalPremium) * 100) : 0,
    });
  }

  // 3. Cotas Condominiais (último mês populado)
  const rawQuotas = quotasQuery.data ?? [];
  const latestQuotaMonth =
    rawQuotas.length > 0
      ? rawQuotas.reduce(
          (max, q) => (q.reference_month > max ? q.reference_month : max),
          rawQuotas[0].reference_month,
        )
      : null;

  const latestQuotas = latestQuotaMonth
    ? rawQuotas.filter((q) => q.reference_month === latestQuotaMonth)
    : [];

  const quotasTotal = latestQuotas.length;
  const quotasReceived = latestQuotas.filter(
    (q) => q.status === "completo" || (q.received_qty > 0 && q.received_qty >= q.expected_qty),
  ).length;

  // 4. Balancetes (último mês populado, excluindo "NÃO TEM")
  const rawBalanceSheets = balanceSheetsQuery.data ?? [];
  const latestBalanceMonth =
    rawBalanceSheets.length > 0
      ? rawBalanceSheets.reduce(
          (max, b) => (b.reference_month > max ? b.reference_month : max),
          rawBalanceSheets[0].reference_month,
        )
      : null;

  const latestBalances = latestBalanceMonth
    ? rawBalanceSheets.filter(
        (b) =>
          b.reference_month === latestBalanceMonth &&
          (b.notes ?? "").trim().toUpperCase() !== "NÃO TEM",
      )
    : [];

  const balanceSheetsTotal = latestBalances.length;
  const balanceSheetsDone = latestBalances.filter(
    (b) => b.status === "recebido" || b.status === "enviado",
  ).length;

  // 5. Índice de Saúde Operacional (0 - 100%)
  const scoreComponents: number[] = [];
  if (totalPolicies > 0) {
    scoreComponents.push((validPolicies / totalPolicies) * 100);
  }
  if (quotasTotal > 0) {
    scoreComponents.push((quotasReceived / quotasTotal) * 100);
  }
  if (balanceSheetsTotal > 0) {
    scoreComponents.push((balanceSheetsDone / balanceSheetsTotal) * 100);
  }
  if (mandatesTotal > 0) {
    scoreComponents.push((mandatesValid / mandatesTotal) * 100);
  }
  const healthScore =
    scoreComponents.length > 0
      ? Math.round(
          scoreComponents.reduce((sum, v) => sum + v, 0) /
            scoreComponents.length,
        )
      : 100;

  // 6. Gráfico de 7 dias (Movimentação Operacional)
  const last7Days = getLast7DaysIso(todayIso);
  const rawDocs = documentsQuery.data ?? [];

  const todayDocs = rawDocs.filter((d) => d.received_on === todayIso);
  const triageTodayCount = todayDocs.length;
  const triageTodayAmount = todayDocs.reduce(
    (sum, d) => sum + (Number(d.amount) || 0),
    0,
  );

  const barPoints: DashboardBarPoint[] = last7Days.map((day) => {
    const segurosCount = rawPolicies.filter(
      (p) => (p.created_at ?? "").slice(0, 10) === day.iso,
    ).length;
    const cotasCount = rawQuotas.filter(
      (q) => (q.created_at ?? "").slice(0, 10) === day.iso,
    ).length;
    const triagemCount = rawDocs.filter(
      (d) =>
        d.received_on === day.iso ||
        (d.created_at ?? "").slice(0, 10) === day.iso,
    ).length;

    return {
      label: day.label,
      fullLabel: day.fullLabel,
      seguros: segurosCount,
      cotas: cotasCount,
      triagem: triagemCount,
    };
  });

  // 7. Condomínios em destaque (acesso rápido - 6 ativos)
  const featuredCondos = activeCondoList.slice(0, 6).map((c) => ({
    id: c.id,
    name: getCleanCondoName(c),
    code: getCondoCode(c),
  }));

  // 8. Próximos Vencimentos & Atividades (prioriza alertas/vencidos + assembleias futuras + triagem)
  const activities: DashboardActivityItem[] = [];

  const urgentPolicies = [...rawPolicies]
    .filter((p) => p.end_date <= alertLimitIso)
    .sort((a, b) => a.end_date.localeCompare(b.end_date))
    .slice(0, 3);

  for (const p of urgentPolicies) {
    const condoName = cleanCondoNameFromRaw(
      (p.condominiums as unknown as { name: string } | null)?.name,
    );
    const isExpired = p.end_date < todayIso;
    activities.push({
      id: `pol-${p.id}`,
      title: `Seguro · ${condoName}`,
      subtitle: `${p.insurer} · vence ${formatDateBR(p.end_date)}`,
      valueLabel: formatCurrencyBRL(Number(p.premium) || 0),
      statusLabel: isExpired ? "Vencido" : "Em alerta",
      statusTone: isExpired ? "danger" : "warn",
      kind: "seguro",
      href: "/seguros",
    });
  }

  const upcomingAssemblies = (assembliesQuery.data ?? [])
    .filter((a) => a.status !== "cancelada" && a.assembly_date >= todayIso)
    .slice(0, 2);

  for (const a of upcomingAssemblies) {
    const condoName = cleanCondoNameFromRaw(
      (a.condominiums as unknown as { name: string } | null)?.name,
    );
    activities.push({
      id: `asm-${a.id}`,
      title: `${a.type} · ${condoName}`,
      subtitle: `Assembleia em ${formatDateBR(a.assembly_date)}`,
      valueLabel: a.type,
      statusLabel: a.status === "convocada" ? "Convocada" : "Agendada",
      statusTone: "warn",
      kind: "assembleia",
      href: "/assembleias",
    });
  }

  const remainingSlots = Math.max(0, 6 - activities.length);
  for (const doc of rawDocs.slice(0, remainingSlots)) {
    const condoName = cleanCondoNameFromRaw(
      (doc.condominiums as unknown as { name: string } | null)?.name,
    );
    activities.push({
      id: `doc-${doc.id}`,
      title: condoName,
      subtitle: `Triagem · ${formatDateBR(doc.received_on)}`,
      valueLabel: formatCurrencyBRL(Number(doc.amount) || 0),
      statusLabel: "Recebido",
      statusTone: "ok",
      kind: "triagem",
      href: "/triagem",
    });
  }

  const resolverCondos: AlertCondoInput[] = activeCondoList.map((c) => ({
    id: c.id,
    name: getCleanCondoName(c),
    active: c.active,
    noticeDays: c.notice_days ?? 10,
    noticeDaysConfirmed: Boolean(c.notice_days_confirmed),
    sindicoName: c.sindico_name,
    sindicoTermEnd: c.sindico_term_end,
  }));
  const resolverCondosById = new Map(resolverCondos.map((c) => [c.id, c]));
  const resolverAssemblies: AlertAssemblyInput[] = (assembliesQuery.data ?? []).map(
    (a) => ({
      id: a.id,
      condominiumId: a.condominium_id,
      condominiumName: cleanCondoNameFromRaw(
        (a.condominiums as unknown as { name: string } | null)?.name,
      ),
      type: a.type,
      assemblyDate: a.assembly_date,
      noticeDeadline: a.notice_deadline,
      status: a.status,
    }),
  );

  const assemblyNoticeAlerts = resolveAssemblyNoticeAlerts({
    assemblies: resolverAssemblies,
    condosById: resolverCondosById,
    todayIso,
    mode: "radar",
  }).length;
  const agoExpectedAlerts = resolveNextAgoAlerts({
    condos: resolverCondos,
    assemblies: resolverAssemblies,
    todayIso,
    mode: "radar",
  }).length;
  const failedDispatchesCount = failedDispatchesQuery.data?.length ?? 0;

  const overviewData: DashboardOverviewData = {
    userName: session?.profile.full_name ?? "Equipe INDIk",
    organizationName: session?.organization.name ?? "Administradora Matriz",
    roleLabel: session ? ROLE_LABELS[session.profile.role] : "Gestor",
    totalCondos,
    activeCondos,
    triageTodayAmount,
    triageTodayCount,
    totalPolicies,
    validPolicies,
    alertPolicies,
    expiredPolicies,
    totalPremium,
    quotasMonthLabel: formatMonthLabel(latestQuotaMonth),
    quotasReceived,
    quotasTotal,
    balanceSheetsDone,
    balanceSheetsTotal,
    mandatesValid,
    mandatesExpired,
    mandatesExpiring,
    mandatesTotal,
    assemblyNoticeAlerts,
    agoExpectedAlerts,
    failedDispatchesCount,
    healthScore,
    barPoints,
    insurerShares,
    featuredCondos,
    activities,
  };

  return <DashboardOverview data={overviewData} />;
}
