import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { createSmtpTransporter } from "@/src/lib/mailer";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";
import { formatDateBR } from "@/src/lib/format";
import { logger } from "@/src/lib/logger";

export interface InsuranceAlertSendResult {
  ok: boolean;
  count: number;
  recipients: string[];
  message: string;
  error?: string;
}

function diffDaysIso(targetIso: string, todayIso: string): number {
  const targetMs = Date.parse(`${targetIso}T12:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T12:00:00Z`);
  return Math.round((targetMs - todayMs) / 86400000);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendInsuranceAlertsForOrganization(params: {
  organizationId: string;
  policyId?: string;
  customEmail?: string;
  exactMilestonesOnly?: boolean;
}): Promise<InsuranceAlertSendResult> {
  const smtp = createSmtpTransporter();
  if (!smtp) {
    return {
      ok: false,
      count: 0,
      recipients: [],
      message: "Envio de e-mail não configurado.",
      error:
        "Envio de e-mail não configurado (GMAIL_USER / GMAIL_APP_PASSWORD ou SMTP).",
    };
  }

  const admin = createSupabaseAdminClient();

  const [{ data: org }, { data: rule }] = await Promise.all([
    admin
      .from("organizations")
      .select("name")
      .eq("id", params.organizationId)
      .maybeSingle(),
    admin
      .from("notification_rules")
      .select("days_before, target_role, active")
      .eq("organization_id", params.organizationId)
      .eq("event_type", "insurance_due")
      .is("deleted_at", null)
      .maybeSingle(),
  ]);

  if (rule && rule.active === false) {
    return {
      ok: false,
      count: 0,
      recipients: [],
      message: "A regra de avisos de seguro está inativa.",
      error: "A regra de avisos de seguro está inativa.",
    };
  }

  let policyQuery = admin
    .from("insurance_policies")
    .select("id, insurer, policy_number, end_date, condominiums(name)")
    .eq("organization_id", params.organizationId)
    .is("deleted_at", null)
    .order("end_date", { ascending: true });

  if (params.policyId) {
    policyQuery = policyQuery.eq("id", params.policyId);
  }

  const { data: policies, error: polErr } = await policyQuery;
  if (polErr) {
    return {
      ok: false,
      count: 0,
      recipients: [],
      message: "Erro ao consultar apólices de seguro.",
      error: "Erro ao consultar apólices de seguro.",
    };
  }

  const daysBefore =
    rule?.days_before && rule.days_before.length > 0
      ? rule.days_before
      : [60, 30, 15];
  const maxDays = Math.max(...daysBefore);
  const milestoneSet = new Set(daysBefore);
  const todayIso = getTodayDateSaoPaulo();

  const expiring = (policies ?? [])
    .map((p) => {
      const daysLeft = diffDaysIso(p.end_date, todayIso);
      const condoName =
        (p.condominiums as unknown as { name: string } | null)?.name ??
        "Condomínio";
      return {
        id: p.id,
        condoName,
        insurer: p.insurer,
        policyNumber: p.policy_number,
        endDate: p.end_date,
        daysLeft,
      };
    })
    .filter((p) =>
      params.exactMilestonesOnly
        ? milestoneSet.has(p.daysLeft) || p.daysLeft === 0
        : p.daysLeft <= maxDays,
    );

  if (expiring.length === 0) {
    return {
      ok: true,
      count: 0,
      recipients: [],
      message: `Nenhuma apólice vencida ou vencendo nos próximos ${maxDays} dias.`,
    };
  }

  const customEmails = params.customEmail
    ? params.customEmail
        .split(/[,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];

  let targetEmails = customEmails;

  if (targetEmails.length === 0) {
    const targetRole = rule?.target_role ?? "seguros";
    const { data: roleProfiles } = await admin
      .from("profiles")
      .select("email")
      .eq("organization_id", params.organizationId)
      .eq("role", targetRole)
      .eq("active", true)
      .is("deleted_at", null);

    targetEmails = Array.from(
      new Set((roleProfiles ?? []).map((p) => p.email).filter(Boolean)),
    );

    if (targetEmails.length === 0) {
      const { data: fallbackProfiles } = await admin
        .from("profiles")
        .select("email")
        .eq("organization_id", params.organizationId)
        .in("role", ["admin", "gestor"])
        .eq("active", true)
        .is("deleted_at", null);
      targetEmails = Array.from(
        new Set((fallbackProfiles ?? []).map((p) => p.email).filter(Boolean)),
      );
    }
  }

  if (targetEmails.length === 0) {
    return {
      ok: false,
      count: 0,
      recipients: [],
      message: "Nenhum destinatário ativo encontrado para a regra de seguros.",
      error:
        "Nenhum destinatário ativo encontrado para a regra de seguros. Informe um e-mail ou cadastre um usuário com o perfil da regra.",
    };
  }

  const rowsHtml = expiring
    .map((p) => {
      const statusLabel =
        p.daysLeft < 0
          ? `<span style="color:#b91c1c;font-weight:600">Vencida há ${Math.abs(p.daysLeft)} dia(s)</span>`
          : p.daysLeft === 0
            ? `<span style="color:#b91c1c;font-weight:600">Vence hoje</span>`
            : `<span style="color:#c2410c;font-weight:600">Vence em ${p.daysLeft} dia(s)</span>`;

      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${escapeHtml(p.condoName)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${escapeHtml(p.insurer)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${escapeHtml(p.policyNumber)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${formatDateBR(`${p.endDate}T12:00:00Z`)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0">${statusLabel}</td>
        </tr>
      `;
    })
    .join("");

  const orgName = org?.name ?? "Indik Gestão";
  const subject = `[Avisos de Seguros] ${expiring.length} apólice(s) vencendo ou vencida(s) — ${orgName}`;
  const html = `
    <div style="font-family:Arial,sans-serif;color:#0f172a;max-width:720px;margin:0 auto">
      <h2 style="margin-bottom:4px">Avisos de Vencimento de Seguros</h2>
      <p style="color:#475569;font-size:13px;margin-top:0">
        Janela configurada: até <strong>${maxDays} dias</strong> antes do vencimento (${formatDateBR(`${todayIso}T12:00:00Z`)}).
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px">
        <thead>
          <tr style="background:#f8fafc;text-align:left">
            <th style="padding:8px 10px;border-bottom:2px solid #cbd5e1">Condomínio</th>
            <th style="padding:8px 10px;border-bottom:2px solid #cbd5e1">Seguradora</th>
            <th style="padding:8px 10px;border-bottom:2px solid #cbd5e1">Apólice</th>
            <th style="padding:8px 10px;border-bottom:2px solid #cbd5e1">Vencimento</th>
            <th style="padding:8px 10px;border-bottom:2px solid #cbd5e1">Situação</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  try {
    await smtp.transporter.sendMail({
      from: smtp.from,
      to: targetEmails.join(", "),
      subject,
      html,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("Falha ao enviar aviso de seguros por e-mail", {
      error: message,
      targetEmails,
    });
    return {
      ok: false,
      count: 0,
      recipients: [],
      message: `Falha ao enviar e-mail: ${message}`,
      error: `Falha ao enviar e-mail: ${message}`,
    };
  }

  return {
    ok: true,
    count: expiring.length,
    recipients: targetEmails,
    message: `E-mail enviado para ${targetEmails.join(", ")} com ${expiring.length} apólice(s).`,
  };
}
