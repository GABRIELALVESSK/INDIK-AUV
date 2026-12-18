import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSmtpTransporter } from "@/src/lib/mailer";
import { formatDateBR } from "@/src/lib/format";
import { normalizeRecipientTopics } from "@/src/lib/email-topics";
import { logger } from "@/src/lib/logger";
import type { AppRole, Database } from "@/src/lib/database.types";
import {
  DEFAULT_MILESTONES,
  getTodayIsoSaoPaulo,
  groupAlertsByRecipient,
  resolveAssemblyNoticeAlerts,
  resolveCertificateExpiringAlerts,
  resolveDigitalCertificateAlerts,
  resolveInsuranceAlerts,
  resolveNextAgoAlerts,
  resolveSindicoMandateAlerts,
  type AlertAssemblyInput,
  type AlertCertificateInput,
  type AlertCondoInput,
  type AlertPolicyInput,
  type ResolvedAlertItem,
  type UnifiedAlertType,
} from "@/src/lib/alerts-resolver";
import { CERTIFICATE_DOCUMENT_KINDS } from "@/src/schemas/certificate.schema";
import { getCondoCode } from "@/src/lib/condominium-format";

export type AlertDispatchRow =
  Database["public"]["Tables"]["alert_dispatches"]["Row"];

export interface InsuranceAlertSendResult {
  ok: boolean;
  count: number;
  recipients: string[];
  message: string;
  error?: string;
}

export interface UnifiedAlertSendResult {
  ok: boolean;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  backfilledCount?: number;
  recipients: string[];
  digitalCertificateStub: { status: "stub"; reason: string };
  message: string;
  error?: string;
}

const DEFAULT_ROLE_BY_TYPE: Record<UnifiedAlertType, AppRole> = {
  insurance_due: "seguros",
  sindico_mandate: "gestor",
  assembly_notice: "operador",
  ago_expected: "gestor",
  certificate_expiring: "gestor",
};

const TYPE_HEADING: Record<UnifiedAlertType, string> = {
  insurance_due: "Apólices de Seguro",
  sindico_mandate: "Mandatos de Síndico",
  assembly_notice: "Prazos de Edital de Assembleia",
  ago_expected: "Próxima AGO Esperada",
  certificate_expiring: "Certificados Digitais a Vencer",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanCondoName(raw: string | null | undefined): string {
  if (!raw) return "Condomínio";
  const withoutCode = raw
    .replace(/\s*-\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*-\d{4,6}$/g, "")
    .trim();
  return withoutCode || raw;
}

function formatDaysLabel(daysLeft: number): string {
  if (daysLeft < 0) return `Vencido há ${Math.abs(daysLeft)}d`;
  if (daysLeft === 0) return "Vence hoje";
  return `Faltam ${daysLeft}d`;
}

function resolveMilestonesOrDefault(
  ruleDays: number[] | null | undefined,
  type: UnifiedAlertType,
): number[] {
  return ruleDays && ruleDays.length > 0 ? ruleDays : DEFAULT_MILESTONES[type];
}

function buildConsolidatedHtml(params: {
  orgName: string;
  todayIso: string;
  items: ResolvedAlertItem[];
}): string {
  const grouped = new Map<UnifiedAlertType, ResolvedAlertItem[]>();
  for (const item of params.items) {
    const arr = grouped.get(item.alertType) ?? [];
    arr.push(item);
    grouped.set(item.alertType, arr);
  }

  const sections = Array.from(grouped.entries())
    .map(([type, list]) => {
      const rows = list
        .map(
          (item) => `
            <tr>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${escapeHtml(item.condominiumName)}</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;">${escapeHtml(item.detail)}</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;">${formatDateBR(item.targetDate)}</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:${
                item.daysLeft < 0 ? "#dc2626" : "#ea4c00"
              };">${formatDaysLabel(item.daysLeft)}</td>
            </tr>`,
        )
        .join("");

      return `
        <h3 style="margin:20px 0 8px 0;font-size:14px;color:#0f172a;">${escapeHtml(TYPE_HEADING[type])} (${list.length})</h3>
        <table style="border-collapse:collapse;width:100%;font-size:13px;">
          <thead>
            <tr style="background:#f8fafc;text-align:left;">
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Condomínio</th>
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Detalhe</th>
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Data Alvo</th>
              <th style="padding:8px 12px;border-bottom:1px solid #cbd5e1;">Prazo</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    })
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;color:#0f172a;max-width:740px;">
      <h2 style="margin:0 0 6px 0;color:#ea4c00;">INDIk · Alertas Operacionais Consolidados (${formatDateBR(params.todayIso)})</h2>
      <p style="margin:0 0 12px 0;font-size:13px;color:#475569;">
        Organização: <strong>${escapeHtml(params.orgName)}</strong> · ${params.items.length} alerta(s) ativo(s) hoje.
      </p>
      ${sections}
    </div>
  `;
}

export async function listRecentAlertDispatches(): Promise<AlertDispatchRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("alert_dispatches")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}

/**
 * Motor unificado de alertas (Seguros, Mandatos de Síndico, Prazo de Edital, Próxima AGO + stub Certificado Digital).
 * - Reserva cada disparo atomicamente via `reserve_alert_dispatch` (INSERT ... ON CONFLICT DO UPDATE).
 * - Deduplica por ciclo (organization_id, alert_type, entity_id, due_date, milestone_days).
 * - Envia UM e-mail consolidado por destinatário.
 * - Modo `backfill: true`: registra marcos já atingidos como 'sent' sem enviar e-mail.
 */
export async function sendUnifiedAlertsForOrganization(params: {
  organizationId: string;
  customEmail?: string;
  onlyTypes?: UnifiedAlertType[];
  backfill?: boolean;
  todayIsoOverride?: string;
}): Promise<UnifiedAlertSendResult> {
  const admin = createSupabaseAdminClient();
  const todayIso = params.todayIsoOverride ?? getTodayIsoSaoPaulo();
  const digitalCertStub = resolveDigitalCertificateAlerts();
  const mode = params.backfill ? "backfill" : "dispatch";

  const [
    { data: org },
    { data: rules },
    { data: condosRaw },
    { data: policiesRaw },
    { data: assembliesRaw },
    { data: profilesRaw },
    { data: recipientsRaw },
    { data: certificatesRaw },
  ] = await Promise.all([
    admin
      .from("organizations")
      .select("name")
      .eq("id", params.organizationId)
      .maybeSingle(),
    admin
      .from("notification_rules")
      .select("event_type, days_before, target_role, active")
      .eq("organization_id", params.organizationId)
      .is("deleted_at", null),
    admin
      .from("condominiums")
      .select(
        "id, name, active, notice_days, notice_days_confirmed, sindico_name, sindico_term_end",
      )
      .eq("organization_id", params.organizationId)
      .is("deleted_at", null),
    admin
      .from("insurance_policies")
      .select(
        "id, condominium_id, insurer, policy_number, end_date, condominiums(name, active)",
      )
      .eq("organization_id", params.organizationId)
      .is("deleted_at", null),
    admin
      .from("assemblies")
      .select(
        "id, condominium_id, type, assembly_date, notice_deadline, status, mandate_months, mandate_end, condominiums(name)",
      )
      .eq("organization_id", params.organizationId)
      .is("deleted_at", null),
    admin
      .from("profiles")
      .select("email, role, active")
      .eq("organization_id", params.organizationId)
      .eq("active", true)
      .is("deleted_at", null),
    admin
      .from("report_recipients")
      .select("*")
      .eq("organization_id", params.organizationId)
      .eq("active", true)
      .is("deleted_at", null),
    admin
      .from("digital_certificates")
      .select(
        "id, condominium_id, sindico_name, expires_at, status, condominiums(name, external_code), assemblies(minutes_path, minutes_share_url)",
      )
      .eq("organization_id", params.organizationId)
      .is("deleted_at", null),
  ]);

  const ruleMap = new Map(
    (rules ?? []).map((r) => [r.event_type as UnifiedAlertType, r]),
  );

  const condos: AlertCondoInput[] = (condosRaw ?? []).map((c) => ({
    id: c.id,
    name: cleanCondoName(c.name),
    active: c.active,
    noticeDays: c.notice_days ?? 10,
    noticeDaysConfirmed: Boolean(c.notice_days_confirmed),
    sindicoName: c.sindico_name,
    sindicoTermEnd: c.sindico_term_end,
  }));
  const condosById = new Map(condos.map((c) => [c.id, c]));

  const policies: AlertPolicyInput[] = (policiesRaw ?? [])
    .filter((p) => {
      const c = p.condominiums as unknown as { active?: boolean } | null;
      return c ? c.active !== false : true;
    })
    .map((p) => ({
      id: p.id,
      condominiumId: p.condominium_id,
      condominiumName: cleanCondoName(
        (p.condominiums as unknown as { name: string } | null)?.name,
      ),
      insurer: p.insurer,
      policyNumber: p.policy_number,
      endDate: p.end_date,
    }));

  const assemblies: AlertAssemblyInput[] = (assembliesRaw ?? []).map((a) => ({
    id: a.id,
    condominiumId: a.condominium_id,
    condominiumName: cleanCondoName(
      (a.condominiums as unknown as { name: string } | null)?.name,
    ),
    type: a.type,
    assemblyDate: a.assembly_date,
    noticeDeadline: a.notice_deadline,
    status: a.status,
    mandateMonths: a.mandate_months,
    mandateEnd: a.mandate_end,
  }));

  const enabledType = (t: UnifiedAlertType): boolean => {
    if (params.onlyTypes && !params.onlyTypes.includes(t)) return false;
    const rule = ruleMap.get(t);
    return rule ? rule.active !== false : true;
  };

  const allTriggered: ResolvedAlertItem[] = [];

  if (enabledType("insurance_due")) {
    const r = ruleMap.get("insurance_due");
    allTriggered.push(
      ...resolveInsuranceAlerts({
        policies,
        todayIso,
        milestones: resolveMilestonesOrDefault(r?.days_before, "insurance_due"),
        mode,
      }),
    );
  }

  if (enabledType("sindico_mandate")) {
    const r = ruleMap.get("sindico_mandate");
    allTriggered.push(
      ...resolveSindicoMandateAlerts({
        condos,
        todayIso,
        milestones: resolveMilestonesOrDefault(
          r?.days_before,
          "sindico_mandate",
        ),
        mode,
      }),
    );
  }

  if (enabledType("assembly_notice")) {
    const r = ruleMap.get("assembly_notice");
    allTriggered.push(
      ...resolveAssemblyNoticeAlerts({
        assemblies,
        condosById,
        todayIso,
        milestones: resolveMilestonesOrDefault(
          r?.days_before,
          "assembly_notice",
        ),
        mode,
      }),
    );
  }

  if (enabledType("ago_expected")) {
    const r = ruleMap.get("ago_expected");
    allTriggered.push(
      ...resolveNextAgoAlerts({
        condos,
        assemblies,
        todayIso,
        milestones: resolveMilestonesOrDefault(r?.days_before, "ago_expected"),
        mode,
      }),
    );
  }

  if (enabledType("certificate_expiring") && (certificatesRaw?.length ?? 0) > 0) {
    const certIds = (certificatesRaw ?? []).map((c) => c.id);
    const [{ data: certDocs }, { data: certTxs }] = await Promise.all([
      admin
        .from("certificate_documents")
        .select("certificate_id, kind")
        .in("certificate_id", certIds)
        .is("deleted_at", null),
      admin
        .from("certificate_transmissions")
        .select("certificate_id, status, created_at")
        .in("certificate_id", certIds)
        .order("created_at", { ascending: false }),
    ]);

    const docsMap = new Map<string, Set<string>>();
    for (const d of certDocs ?? []) {
      const s = docsMap.get(d.certificate_id) ?? new Set<string>();
      s.add(d.kind);
      docsMap.set(d.certificate_id, s);
    }

    const latestTxMap = new Map<string, string>();
    for (const tx of certTxs ?? []) {
      if (!latestTxMap.has(tx.certificate_id)) {
        latestTxMap.set(tx.certificate_id, tx.status);
      }
    }

    const certInputs: AlertCertificateInput[] = (certificatesRaw ?? []).map(
      (c) => {
        const condo = c.condominiums as unknown as {
          name: string;
          external_code: string | null;
        } | null;
        const asm = c.assemblies as unknown as {
          minutes_path: string | null;
          minutes_share_url: string | null;
        } | null;
        const present = new Set(docsMap.get(c.id) ?? []);
        if (asm?.minutes_path || asm?.minutes_share_url) {
          present.add("ata_registrada");
        }
        const missingDocsCount = CERTIFICATE_DOCUMENT_KINDS.filter(
          (k) => !present.has(k),
        ).length;
        const txStatus = latestTxMap.get(c.id) ?? "nao_enviado";
        return {
          id: c.id,
          condominiumId: c.condominium_id,
          condominiumName: cleanCondoName(condo?.name),
          condominiumCode: condo
            ? getCondoCode({
                name: condo.name,
                external_code: condo.external_code,
              } as Parameters<typeof getCondoCode>[0])
            : "—",
          sindicoName: c.sindico_name,
          expiresAt: c.expires_at,
          status: c.status,
          missingDocsCount,
          transmissionPending:
            txStatus === "nao_enviado" || txStatus === "rejeitado",
        };
      },
    );

    const r = ruleMap.get("certificate_expiring");
    allTriggered.push(
      ...resolveCertificateExpiringAlerts({
        certificates: certInputs,
        todayIso,
        milestones: resolveMilestonesOrDefault(
          r?.days_before,
          "certificate_expiring",
        ),
        mode,
      }),
    );
  }

  // Modo Backfill: registra marcos históricos fora da janela como 'skipped' (error_message='backfill') sem disparar e-mails
  if (params.backfill) {
    if (allTriggered.length === 0) {
      return {
        ok: true,
        sentCount: 0,
        skippedCount: 0,
        failedCount: 0,
        backfilledCount: 0,
        recipients: [],
        digitalCertificateStub: {
          status: digitalCertStub.status,
          reason: digitalCertStub.reason,
        },
        message: "Nenhum marco histórico fora da janela de tolerância para backfill.",
      };
    }

    const rows = allTriggered.map((item) => ({
      organization_id: params.organizationId,
      alert_type: item.alertType,
      entity_id: item.entityId,
      due_date: item.dueDate,
      dispatch_date: todayIso,
      milestone_days: item.milestoneDays,
      recipients: [] as string[],
      fallback_used: false,
      status: "skipped" as const,
      error_message: "backfill",
    }));

    const { error: backfillError } = await admin
      .from("alert_dispatches")
      .upsert(rows, {
        onConflict: "organization_id,alert_type,entity_id,due_date,milestone_days",
        ignoreDuplicates: true,
      });

    if (backfillError) {
      return {
        ok: false,
        sentCount: 0,
        skippedCount: 0,
        failedCount: rows.length,
        backfilledCount: 0,
        recipients: [],
        digitalCertificateStub: {
          status: digitalCertStub.status,
          reason: digitalCertStub.reason,
        },
        message: "Erro ao executar backfill de alertas.",
        error: backfillError.message,
      };
    }

    return {
      ok: true,
      sentCount: 0,
      skippedCount: 0,
      failedCount: 0,
      backfilledCount: rows.length,
      recipients: [],
      digitalCertificateStub: {
        status: digitalCertStub.status,
        reason: digitalCertStub.reason,
      },
      message: `Backfill concluído: ${rows.length} marco(s) fora da janela marcado(s) como 'skipped'.`,
    };
  }

  if (allTriggered.length === 0) {
    return {
      ok: true,
      sentCount: 0,
      skippedCount: 0,
      failedCount: 0,
      recipients: [],
      digitalCertificateStub: {
        status: digitalCertStub.status,
        reason: digitalCertStub.reason,
      },
      message: "Nenhum alerta elegível dentro da janela de tolerância hoje.",
    };
  }

  const customEmails = params.customEmail
    ? params.customEmail
        .split(/[,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];

  const profiles = profilesRaw ?? [];
  const activeRecipients = recipientsRaw ?? [];
  const fallbackEmails = Array.from(
    new Set(
      profiles
        .filter((p) => p.role === "gestor" || p.role === "admin")
        .map((p) => p.email)
        .filter(Boolean),
    ),
  );

  const reservedEntries: Array<{
    dispatchId: string;
    item: ResolvedAlertItem;
    recipients: string[];
    fallbackUsed: boolean;
  }> = [];

  let skippedCount = 0;
  let failedCount = 0;

  for (const item of allTriggered) {
    let recipients = customEmails;
    let fallbackUsed = false;

    if (recipients.length === 0) {
      // 1) Destinatários explícitos inscritos neste tipo de alerta
      const explicitForType = activeRecipients
        .filter((r) =>
          normalizeRecipientTopics(
            (r as { topics?: string[] | null }).topics,
          ).includes(item.alertType),
        )
        .map((r) => r.email.toLowerCase())
        .filter(Boolean);

      if (explicitForType.length > 0) {
        recipients = Array.from(new Set(explicitForType));
      } else {
        // 2) Fallback por perfil configurado na regra (e gestor/admin se vazio)
        const targetRole =
          ruleMap.get(item.alertType)?.target_role ??
          DEFAULT_ROLE_BY_TYPE[item.alertType];
        recipients = Array.from(
          new Set(
            profiles
              .filter((p) => p.role === targetRole)
              .map((p) => p.email)
              .filter(Boolean),
          ),
        );
        if (recipients.length === 0) {
          recipients = fallbackEmails;
          fallbackUsed = recipients.length > 0;
        }
      }
    }

    // Reserva atômica no PostgreSQL antes de qualquer envio SMTP
    const { data: reservedId, error: reserveErr } = await admin.rpc(
      "reserve_alert_dispatch",
      {
        p_organization_id: params.organizationId,
        p_alert_type: item.alertType,
        p_entity_id: item.entityId,
        p_due_date: item.dueDate,
        p_dispatch_date: todayIso,
        p_milestone_days: item.milestoneDays,
        p_recipients: recipients,
        p_fallback_used: fallbackUsed,
      },
    );

    if (reserveErr) {
      failedCount += 1;
      logger.error("Erro ao reservar disparo de alerta", {
        organizationId: params.organizationId,
        alertType: item.alertType,
        entityId: item.entityId,
        error: reserveErr.message,
      });
      continue;
    }

    if (!reservedId) {
      skippedCount += 1;
      continue;
    }

    if (recipients.length === 0) {
      failedCount += 1;
      await admin
        .from("alert_dispatches")
        .update({
          status: "failed",
          error_message:
            "Nenhum destinatário ativo com e-mail encontrado (nem na regra nem no fallback gestor/admin).",
        })
        .eq("id", reservedId);
      continue;
    }

    reservedEntries.push({
      dispatchId: reservedId,
      item,
      recipients,
      fallbackUsed,
    });
  }

  if (reservedEntries.length === 0) {
    return {
      ok: failedCount === 0,
      sentCount: 0,
      skippedCount,
      failedCount,
      recipients: [],
      digitalCertificateStub: {
        status: digitalCertStub.status,
        reason: digitalCertStub.reason,
      },
      message:
        failedCount > 0
          ? `${failedCount} alerta(s) falharam por falta de destinatários.`
          : `${skippedCount} alerta(s) já haviam sido enviados ou reservados.`,
      error:
        failedCount > 0
          ? "Nenhum destinatário ativo com e-mail encontrado para os alertas."
          : undefined,
    };
  }

  const smtp = createSmtpTransporter();
  if (!smtp) {
    for (const entry of reservedEntries) {
      failedCount += 1;
      await admin
        .from("alert_dispatches")
        .update({
          status: "failed",
          error_message:
            "Envio de e-mail não configurado (GMAIL_USER / GMAIL_APP_PASSWORD ou SMTP).",
        })
        .eq("id", entry.dispatchId);
    }
    return {
      ok: false,
      sentCount: 0,
      skippedCount,
      failedCount,
      recipients: [],
      digitalCertificateStub: {
        status: digitalCertStub.status,
        reason: digitalCertStub.reason,
      },
      message: "Envio de e-mail não configurado.",
      error:
        "Envio de e-mail não configurado (GMAIL_USER / GMAIL_APP_PASSWORD ou SMTP).",
    };
  }

  // Envia UM e-mail consolidado por destinatário
  const consolidatedBatches = groupAlertsByRecipient(
    reservedEntries.map((e) => ({ item: e.item, recipients: e.recipients })),
  );
  const orgName = org?.name ?? "INDIk Gestão Condominial";
  const fromAddress = smtp.from;

  const sentToEmail = new Set<string>();
  const emailErrors = new Map<string, string>();

  for (const batch of consolidatedBatches) {
    try {
      await smtp.transporter.sendMail({
        from: fromAddress,
        to: batch.recipientEmail,
        subject: `[INDIk] ${batch.items.length} alerta(s) operacional(is) · ${formatDateBR(todayIso)}`,
        html: buildConsolidatedHtml({
          orgName,
          todayIso,
          items: batch.items,
        }),
      });
      sentToEmail.add(batch.recipientEmail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao enviar SMTP.";
      emailErrors.set(batch.recipientEmail, msg);
      logger.error("Erro ao enviar e-mail consolidado de alertas", {
        organizationId: params.organizationId,
        recipient: batch.recipientEmail,
        error: msg,
      });
    }
  }

  let sentCount = 0;
  for (const entry of reservedEntries) {
    const anySent = entry.recipients.some((r) => sentToEmail.has(r));
    if (anySent) {
      sentCount += 1;
      await admin
        .from("alert_dispatches")
        .update({ status: "sent", error_message: null })
        .eq("id", entry.dispatchId);
    } else {
      failedCount += 1;
      const errDetail =
        emailErrors.get(entry.recipients[0]) ?? "Falha no envio SMTP.";
      await admin
        .from("alert_dispatches")
        .update({ status: "failed", error_message: errDetail })
        .eq("id", entry.dispatchId);
    }
  }

  return {
    ok: failedCount === 0,
    sentCount,
    skippedCount,
    failedCount,
    recipients: Array.from(sentToEmail),
    digitalCertificateStub: {
      status: digitalCertStub.status,
      reason: digitalCertStub.reason,
    },
    message: `${sentCount} alerta(s) consolidado(s) enviado(s) para ${sentToEmail.size} destinatário(s).`,
    error:
      failedCount > 0
        ? `${failedCount} alerta(s) falharam durante o envio.`
        : undefined,
  };
}

/**
 * Compatibilidade preservada para disparo manual de Seguros.
 */
export async function sendInsuranceAlertsForOrganization(params: {
  organizationId: string;
  policyId?: string;
  customEmail?: string;
}): Promise<InsuranceAlertSendResult> {
  const res = await sendUnifiedAlertsForOrganization({
    organizationId: params.organizationId,
    customEmail: params.customEmail,
    onlyTypes: ["insurance_due"],
  });

  return {
    ok: res.ok,
    count: res.sentCount,
    recipients: res.recipients,
    message: res.message,
    error: res.error,
  };
}
