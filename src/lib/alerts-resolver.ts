export type UnifiedAlertType =
  | "insurance_due"
  | "sindico_mandate"
  | "assembly_notice"
  | "ago_expected"
  | "certificate_expiring";

export type AlertResolutionMode = "dispatch" | "radar" | "backfill";

/**
 * Janela máxima de tolerância (em dias) caso o cron falhe em um dia de marco.
 * Ex.: se o marco é 30 dias e o cron rodar com 2 dias de atraso (28 dias restantes), ainda envia.
 * Se passar de 3 dias (<= 26 dias), não envia o marco antigo.
 */
export const ALERT_TOLERANCE_DAYS = 3;

export interface ResolvedAlertItem {
  alertType: UnifiedAlertType;
  entityId: string;
  condominiumId: string;
  condominiumName: string;
  title: string;
  detail: string;
  dueDate: string;
  targetDate: string;
  daysLeft: number;
  milestoneDays: number;
  severity: "danger" | "warning" | "info";
  href: string;
}

export interface AlertPolicyInput {
  id: string;
  condominiumId: string;
  condominiumName: string;
  insurer: string;
  policyNumber: string;
  endDate: string;
}

export interface AlertCondoInput {
  id: string;
  name: string;
  active: boolean;
  noticeDays: number;
  noticeDaysConfirmed: boolean;
  sindicoName: string | null;
  sindicoTermEnd: string | null;
}

export interface AlertAssemblyInput {
  id: string;
  condominiumId: string;
  condominiumName: string;
  type: "AGO" | "AGE";
  assemblyDate: string;
  noticeDeadline: string | null;
  status: "agendada" | "convocada" | "realizada" | "cancelada";
  mandateMonths?: number | null;
  mandateEnd?: string | null;
}

export interface DigitalCertificateStubResult {
  status: "stub";
  reason: string;
  items: ResolvedAlertItem[];
}

export interface AlertCertificateInput {
  id: string;
  condominiumId: string;
  condominiumName: string;
  condominiumCode?: string;
  sindicoName: string;
  expiresAt: string | null;
  status: "pendente" | "emitido" | "a_vencer" | "vencido" | "em_renovacao";
  missingDocsCount?: number;
  transmissionPending?: boolean;
}

export const DEFAULT_MILESTONES: Record<UnifiedAlertType, number[]> = {
  insurance_due: [60, 30, 15, 0],
  sindico_mandate: [45, 30, 15, 0, -7],
  assembly_notice: [15, 7, 3, 0],
  ago_expected: [60, 30, 15, 0],
  certificate_expiring: [30],
};

/**
 * Retorna a data YYYY-MM-DD corrente no fuso America/Sao_Paulo.
 * Garante consistência mesmo quando o Cron da Vercel executa em UTC.
 */
export function getTodayIsoSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Diferença inteira em dias entre `targetIso` e `todayIso` (ambas YYYY-MM-DD).
 * Positivo = dias restantes; 0 = vence hoje; negativo = dias após o vencimento.
 */
export function diffDaysIso(targetIso: string, todayIso: string): number {
  const targetMs = Date.parse(`${targetIso}T12:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T12:00:00Z`);
  return Math.round((targetMs - todayMs) / 86400000);
}

/**
 * Soma (ou subtrai) dias a uma data YYYY-MM-DD sem deslocamento de fuso.
 */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

/**
 * Soma (ou subtrai) meses com clamp para o último dia válido do mês destino.
 * Ex.: 2026-03-31 + (-1) mês -> 2026-02-28; 2024-03-31 + (-1) mês -> 2024-02-29.
 */
export function addMonthsClampedIso(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const firstOfTarget = new Date(Date.UTC(y, m - 1 + months, 1, 12, 0, 0));
  const lastDayOfTarget = new Date(
    Date.UTC(
      firstOfTarget.getUTCFullYear(),
      firstOfTarget.getUTCMonth() + 1,
      0,
      12,
      0,
      0,
    ),
  ).getUTCDate();
  firstOfTarget.setUTCDate(Math.min(d, lastDayOfTarget));
  return firstOfTarget.toISOString().slice(0, 10);
}

/**
 * Seleciona o marco mais recente atingido dentro da janela de tolerância (`ALERT_TOLERANCE_DAYS`).
 * Ex.: marcos [60, 30, 15, 0], daysLeft = 28 -> retorna 30 (atraso de 2 dias <= 3).
 * Ex.: marcos [60, 30, 15, 0], daysLeft = 26 -> retorna null (atraso de 4 dias > 3).
 */
export function selectLatestReachedMilestone(
  daysLeft: number,
  milestones: number[],
  toleranceDays: number = ALERT_TOLERANCE_DAYS,
): number | null {
  const reached = milestones
    .filter((m) => daysLeft <= m && m - daysLeft <= toleranceDays)
    .sort((a, b) => a - b); // menor valor = marco mais recente atingido (mais próximo de daysLeft)
  return reached[0] ?? null;
}

function selectMilestonesForMode(
  daysLeft: number,
  milestones: number[],
  mode: AlertResolutionMode,
): number[] {
  if (mode === "radar") {
    const maxDays = Math.max(...milestones, 0);
    return daysLeft <= maxDays ? [daysLeft] : [];
  }
  if (mode === "backfill") {
    // Backfill registra apenas marcos FORA da janela de tolerância (atraso > ALERT_TOLERANCE_DAYS).
    // Marcos dentro da janela continuam elegíveis para o envio normal.
    return milestones.filter(
      (m) => daysLeft <= m && m - daysLeft > ALERT_TOLERANCE_DAYS,
    );
  }
  const picked = selectLatestReachedMilestone(daysLeft, milestones);
  return picked !== null ? [picked] : [];
}

export function resolveInsuranceAlerts(params: {
  policies: AlertPolicyInput[];
  todayIso: string;
  milestones?: number[];
  mode?: AlertResolutionMode;
}): ResolvedAlertItem[] {
  const milestones =
    params.milestones && params.milestones.length > 0
      ? params.milestones
      : DEFAULT_MILESTONES.insurance_due;
  const mode = params.mode ?? "dispatch";
  const oneMonthAhead = addMonthsClampedIso(params.todayIso, 1);

  const results: ResolvedAlertItem[] = [];
  for (const p of params.policies) {
    const daysLeft = diffDaysIso(p.endDate, params.todayIso);
    const matchedList = selectMilestonesForMode(daysLeft, milestones, mode);
    for (const milestoneDays of matchedList) {
      const isOneMonthWindow = p.endDate <= oneMonthAhead;
      results.push({
        alertType: "insurance_due",
        entityId: p.id,
        condominiumId: p.condominiumId,
        condominiumName: p.condominiumName,
        title: `Seguro · ${p.condominiumName}`,
        detail: `${p.insurer} (Apólice ${p.policyNumber})`,
        dueDate: p.endDate,
        targetDate: p.endDate,
        daysLeft,
        milestoneDays,
        severity:
          daysLeft < 0
            ? "danger"
            : isOneMonthWindow || daysLeft <= 30
              ? "warning"
              : "info",
        href: "/seguros",
      });
    }
  }

  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function resolveSindicoMandateAlerts(params: {
  condos: AlertCondoInput[];
  todayIso: string;
  milestones?: number[];
  mode?: AlertResolutionMode;
}): ResolvedAlertItem[] {
  const milestones =
    params.milestones && params.milestones.length > 0
      ? params.milestones
      : DEFAULT_MILESTONES.sindico_mandate;
  const mode = params.mode ?? "dispatch";

  const results: ResolvedAlertItem[] = [];
  for (const c of params.condos) {
    if (!c.active || !c.sindicoName || !c.sindicoTermEnd) continue;
    const daysLeft = diffDaysIso(c.sindicoTermEnd, params.todayIso);
    const matchedList = selectMilestonesForMode(daysLeft, milestones, mode);
    for (const milestoneDays of matchedList) {
      results.push({
        alertType: "sindico_mandate",
        entityId: c.id,
        condominiumId: c.id,
        condominiumName: c.name,
        title: `Mandato de Síndico · ${c.name}`,
        detail: `Síndico: ${c.sindicoName}`,
        dueDate: c.sindicoTermEnd,
        targetDate: c.sindicoTermEnd,
        daysLeft,
        milestoneDays,
        severity: daysLeft < 0 ? "danger" : "warning",
        href: "/configuracoes",
      });
    }
  }

  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function resolveAssemblyNoticeAlerts(params: {
  assemblies: AlertAssemblyInput[];
  condosById: Map<string, AlertCondoInput>;
  todayIso: string;
  milestones?: number[];
  mode?: AlertResolutionMode;
}): ResolvedAlertItem[] {
  const milestones =
    params.milestones && params.milestones.length > 0
      ? params.milestones
      : DEFAULT_MILESTONES.assembly_notice;
  const mode = params.mode ?? "dispatch";

  const results: ResolvedAlertItem[] = [];
  for (const a of params.assemblies) {
    if (a.status !== "agendada") continue;
    const condo = params.condosById.get(a.condominiumId);
    const noticeDays = condo?.noticeDays ?? 10;
    const computedDeadline = addDaysIso(a.assemblyDate, -noticeDays);
    const effectiveDeadline =
      a.noticeDeadline && a.noticeDeadline <= a.assemblyDate
        ? a.noticeDeadline
        : computedDeadline;

    const daysLeft = diffDaysIso(effectiveDeadline, params.todayIso);
    const matchedList = selectMilestonesForMode(daysLeft, milestones, mode);
    for (const milestoneDays of matchedList) {
      results.push({
        alertType: "assembly_notice",
        entityId: a.id,
        condominiumId: a.condominiumId,
        condominiumName: a.condominiumName,
        title: `Edital ${a.type} · ${a.condominiumName}`,
        detail: `Assembleia em ${a.assemblyDate} (prazo edital: ${noticeDays}d${
          condo && !condo.noticeDaysConfirmed ? " provisório" : ""
        })`,
        dueDate: effectiveDeadline,
        targetDate: effectiveDeadline,
        daysLeft,
        milestoneDays,
        severity: daysLeft < 0 ? "danger" : "warning",
        href: "/assembleias",
      });
    }
  }

  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function resolveNextAgoAlerts(params: {
  condos: AlertCondoInput[];
  assemblies: AlertAssemblyInput[];
  todayIso: string;
  milestones?: number[];
  mode?: AlertResolutionMode;
}): ResolvedAlertItem[] {
  const milestones =
    params.milestones && params.milestones.length > 0
      ? params.milestones
      : DEFAULT_MILESTONES.ago_expected;
  const mode = params.mode ?? "dispatch";

  const lastAgoByCondo = new Map<string, AlertAssemblyInput>();
  const upcomingAgoCondos = new Set<string>();

  for (const a of params.assemblies) {
    if (a.type !== "AGO" || a.status === "cancelada") continue;
    if (a.status === "agendada" || a.status === "convocada") {
      upcomingAgoCondos.add(a.condominiumId);
    }
    if (a.status === "realizada") {
      const prev = lastAgoByCondo.get(a.condominiumId);
      if (!prev || a.assemblyDate > prev.assemblyDate) {
        lastAgoByCondo.set(a.condominiumId, a);
      }
    }
  }

  const results: ResolvedAlertItem[] = [];
  for (const c of params.condos) {
    if (!c.active) continue;
    if (upcomingAgoCondos.has(c.id)) continue;
    const lastAgo = lastAgoByCondo.get(c.id);
    if (!lastAgo) continue;

    const expectedDate =
      lastAgo.mandateEnd ?? addMonthsClampedIso(lastAgo.assemblyDate, 12);
    const daysLeft = diffDaysIso(expectedDate, params.todayIso);
    const matchedList = selectMilestonesForMode(daysLeft, milestones, mode);
    for (const milestoneDays of matchedList) {
      const detail = lastAgo.mandateEnd
        ? `Fim do mandato em ${lastAgo.mandateEnd}${
            lastAgo.mandateMonths ? ` (${lastAgo.mandateMonths}m)` : ""
          } · Última AGO: ${lastAgo.assemblyDate}`
        : `Última AGO realizada em ${lastAgo.assemblyDate} (regra padrão 12m)`;
      results.push({
        alertType: "ago_expected",
        entityId: c.id,
        condominiumId: c.id,
        condominiumName: c.name,
        title: `Próxima AGO Esperada · ${c.name}`,
        detail,
        dueDate: expectedDate,
        targetDate: expectedDate,
        daysLeft,
        milestoneDays,
        severity: daysLeft < 0 ? "danger" : "warning",
        href: "/assembleias",
      });
    }
  }

  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * Resolve alertas de vencimento de Certificado Digital do Síndico.
 * Marco padrão: 30 dias antes do vencimento (configurável em notification_rules).
 */
export function resolveCertificateExpiringAlerts(params: {
  certificates: AlertCertificateInput[];
  todayIso: string;
  milestones?: number[];
  mode?: AlertResolutionMode;
}): ResolvedAlertItem[] {
  const milestones =
    params.milestones && params.milestones.length > 0
      ? params.milestones
      : DEFAULT_MILESTONES.certificate_expiring;
  const mode = params.mode ?? "dispatch";

  const results: ResolvedAlertItem[] = [];
  for (const cert of params.certificates) {
    if (!cert.expiresAt) continue;
    if (cert.status === "vencido" || cert.status === "pendente") continue;

    const daysLeft = diffDaysIso(cert.expiresAt, params.todayIso);
    const matchedList = selectMilestonesForMode(daysLeft, milestones, mode);
    for (const milestoneDays of matchedList) {
      const pendencies: string[] = [];
      if (cert.missingDocsCount && cert.missingDocsCount > 0) {
        pendencies.push(`${cert.missingDocsCount} doc(s) pendente(s)`);
      }
      if (cert.transmissionPending) {
        pendencies.push("transmissão ao governo pendente");
      }

      const codePart =
        cert.condominiumCode && cert.condominiumCode !== "—"
          ? ` (${cert.condominiumCode})`
          : "";
      const detail = `Síndico: ${cert.sindicoName}${
        pendencies.length > 0 ? ` · Pendências: ${pendencies.join(", ")}` : ""
      }`;

      results.push({
        alertType: "certificate_expiring",
        entityId: cert.id,
        condominiumId: cert.condominiumId,
        condominiumName: `${cert.condominiumName}${codePart}`,
        title: `Certificado Digital · ${cert.condominiumName}${codePart}`,
        detail,
        dueDate: cert.expiresAt,
        targetDate: cert.expiresAt,
        daysLeft,
        milestoneDays,
        severity: daysLeft <= 7 ? "danger" : "warning",
        href: "/certificados",
      });
    }
  }

  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * STUB explícito para Prioridade 2 (tabela `digital_certificates` ainda não existe).
 */
export function resolveDigitalCertificateAlerts(): DigitalCertificateStubResult {
  return {
    status: "stub",
    reason: "Tabela digital_certificates será criada na Prioridade 2.",
    items: [],
  };
}

export interface RecipientConsolidatedBatch {
  recipientEmail: string;
  items: ResolvedAlertItem[];
}

export function groupAlertsByRecipient(
  entries: Array<{ item: ResolvedAlertItem; recipients: string[] }>,
): RecipientConsolidatedBatch[] {
  const map = new Map<string, ResolvedAlertItem[]>();
  for (const entry of entries) {
    for (const email of entry.recipients) {
      const normalized = email.trim().toLowerCase();
      if (!normalized) continue;
      const list = map.get(normalized) ?? [];
      list.push(entry.item);
      map.set(normalized, list);
    }
  }

  return Array.from(map.entries()).map(([recipientEmail, items]) => ({
    recipientEmail,
    items: items.sort((a, b) => a.daysLeft - b.daysLeft),
  }));
}
