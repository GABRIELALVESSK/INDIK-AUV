import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  reportRecipientInputSchema,
  updateRecipientTopicsSchema,
  type ReportRecipientInput,
} from "@/src/schemas/report.schema";
import {
  normalizeRecipientTopics,
  type EmailTopic,
} from "@/src/lib/email-topics";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import {
  getTodayDateSaoPaulo,
  listDocumentsByBatch,
  getBatchByDate,
} from "@/src/services/triage.service";
import { logger } from "@/src/lib/logger";

export type ReportRecipientRow =
  Database["public"]["Tables"]["report_recipients"]["Row"];
export type ReportRunRow = Database["public"]["Tables"]["report_runs"]["Row"];

export interface DailyReportItem {
  condominiumName: string;
  type: keyof typeof DOCUMENT_TYPE_LABELS;
  dueDate: string;
  amount: number;
  notes?: string | null;
}

export interface DailyReportSummary {
  reportDate: string;
  organizationName: string;
  batchId: string | null;
  batchStatus: "sem_lote" | "aberto" | "fechado";
  items: DailyReportItem[];
  totalItems: number;
  totalAmount: number;
  recipients: string[];
  recentRuns: ReportRunRow[];
  emailConfigured: boolean;
}

export function isEmailTransportConfigured(): boolean {
  const hasGmailApp = Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim(),
  );
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
  return hasGmailApp || hasSmtp;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildDailyTriageReportHtml(params: {
  organizationName: string;
  reportDate: string;
  items: DailyReportItem[];
  batchStatus?: "sem_lote" | "aberto" | "fechado";
}): { subject: string; html: string; totalItems: number; totalAmount: number } {
  const sorted = [...params.items].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  const totalItems = sorted.length;
  const totalAmount = sorted.reduce((acc, item) => acc + Number(item.amount), 0);
  const formattedDate = formatDateBR(`${params.reportDate}T12:00:00Z`);
  const statusLabel =
    params.batchStatus === "fechado" ? "Lote Fechado (Tratado)" : "Lote em Aberto";
  const statusBg = params.batchStatus === "fechado" ? "#dcfce7" : "#ffedd5";
  const statusColor = params.batchStatus === "fechado" ? "#166534" : "#9a3412";

  const generatedAt = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date());

  const rowsHtml = sorted
    .map(
      (item, index) => `
      <tr style="background:${index % 2 === 0 ? "#ffffff" : "#f8fafc"};">
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">
          ${escapeHtml(item.condominiumName)}
          ${
            item.notes
              ? `<div style="font-size:12px;font-weight:400;color:#64748b;margin-top:2px;">${escapeHtml(item.notes)}</div>`
              : ""
          }
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#334155;">${escapeHtml(DOCUMENT_TYPE_LABELS[item.type] ?? item.type)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#334155;">${formatDateBR(`${item.dueDate}T12:00:00Z`)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:600;color:#0f172a;">${formatCurrencyBRL(item.amount)}</td>
      </tr>`,
    )
    .join("");

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;max-width:760px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#ffffff;">
    <div style="background:#f36f21;color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.9;">Relatório de Triagem e Recebimento de Malote</div>
      <h2 style="margin:6px 0 0 0;font-size:20px;line-height:1.3;">${escapeHtml(params.organizationName)}</h2>
    </div>
    <div style="padding:20px 24px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
        <div>
          <div style="font-size:13px;color:#64748b;">Data de referência do malote</div>
          <div style="font-size:16px;font-weight:700;color:#0f172a;">${formattedDate}</div>
        </div>
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;background:${statusBg};color:${statusColor};">
          ${statusLabel}
        </span>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
        <tr>
          <td style="width:50%;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;">
            <div style="font-size:11px;text-transform:uppercase;color:#64748b;">Total de Documentos</div>
            <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:2px;">${totalItems}</div>
          </td>
          <td style="width:12px;"></td>
          <td style="width:50%;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;">
            <div style="font-size:11px;text-transform:uppercase;color:#9a3412;">Valor Total do Lote</div>
            <div style="font-size:20px;font-weight:700;color:#c2410c;margin-top:2px;">${formatCurrencyBRL(totalAmount)}</div>
          </td>
        </tr>
      </table>

      <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;font-size:14px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;color:#475569;font-size:12px;text-transform:uppercase;">
            <th style="padding:10px 12px;border-bottom:1px solid #cbd5e1;">Condomínio / Observação</th>
            <th style="padding:10px 12px;border-bottom:1px solid #cbd5e1;">Tipo</th>
            <th style="padding:10px 12px;border-bottom:1px solid #cbd5e1;">Vencimento</th>
            <th style="padding:10px 12px;border-bottom:1px solid #cbd5e1;text-align:right;">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background:#f8fafc;font-weight:bold;">
            <td colspan="2" style="padding:10px 12px;border-top:2px solid #cbd5e1;">Total de documentos: ${totalItems}</td>
            <td style="padding:10px 12px;border-top:2px solid #cbd5e1;text-align:right;">Soma Total:</td>
            <td style="padding:10px 12px;border-top:2px solid #cbd5e1;text-align:right;font-family:monospace;">${formatCurrencyBRL(totalAmount)}</td>
          </tr>
        </tfoot>
      </table>

      <p style="margin:18px 0 0 0;font-size:12px;color:#64748b;">
        Gerado em ${generatedAt} (horário de Brasília) · Sistema de Gestão Condominial.
      </p>
    </div>
  </div>`;

  return {
    subject: `[Triagem Malote] ${params.organizationName} — ${formattedDate} (${totalItems} itens · ${formatCurrencyBRL(totalAmount)})`,
    html,
    totalItems,
    totalAmount,
  };
}

export async function getDailyTriageReportSummary(
  reportDate?: string,
): Promise<ServiceResult<DailyReportSummary>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (
    session.profile.role !== "admin" &&
    session.profile.role !== "gestor" &&
    session.profile.role !== "operador"
  ) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para acessar os relatórios.",
    };
  }

  const targetDate = reportDate ?? getTodayDateSaoPaulo();
  const batchRes = await getBatchByDate(targetDate);
  if (!batchRes.ok) {
    return { ok: false, error: batchRes.error };
  }

  let items: DailyReportItem[] = [];
  if (batchRes.data) {
    const docsRes = await listDocumentsByBatch(batchRes.data.id);
    if (docsRes.ok && docsRes.data) {
      items = docsRes.data.map((doc) => ({
        condominiumName: doc.condominium_name,
        type: doc.type,
        dueDate: doc.due_date,
        amount: Number(doc.amount),
        notes: doc.notes,
      }));
    }
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: gestores }, { data: extraRecipients }, { data: recentRuns }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("email")
        .eq("role", "gestor")
        .eq("active", true)
        .is("deleted_at", null),
      supabase
        .from("report_recipients")
        .select("*")
        .eq("active", true)
        .is("deleted_at", null),
      supabase
        .from("report_runs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

  const recipientSet = new Set<string>();
  const dailySubscribed = (extraRecipients ?? []).filter((row) =>
    normalizeRecipientTopics((row as { topics?: string[] | null }).topics).includes(
      "daily_triage",
    ),
  );
  if (dailySubscribed.length > 0) {
    for (const row of dailySubscribed) recipientSet.add(row.email.toLowerCase());
  } else {
    for (const row of gestores ?? []) recipientSet.add(row.email.toLowerCase());
  }

  const totalAmount = items.reduce((acc, item) => acc + item.amount, 0);

  return {
    ok: true,
    data: {
      reportDate: targetDate,
      organizationName: session.organization.name,
      batchId: batchRes.data?.id ?? null,
      batchStatus: batchRes.data ? batchRes.data.status : "sem_lote",
      items,
      totalItems: items.length,
      totalAmount,
      recipients: Array.from(recipientSet),
      recentRuns: recentRuns ?? [],
      emailConfigured: isEmailTransportConfigured(),
    },
  };
}

/**
 * Busca apenas os e-mails destinatários do relatório diário (sem rebuscar lote/documentos).
 */
export async function listDailyReportRecipientEmails(): Promise<string[]> {
  const session = await getCurrentSessionContext();
  if (!session) return [];

  const supabase = await createSupabaseServerClient();
  const [{ data: gestores }, { data: extraRecipients }] = await Promise.all([
    supabase
      .from("profiles")
      .select("email")
      .eq("role", "gestor")
      .eq("active", true)
      .is("deleted_at", null),
    supabase
      .from("report_recipients")
      .select("email, topics")
      .eq("active", true)
      .is("deleted_at", null),
  ]);

  const recipientSet = new Set<string>();
  const dailySubscribed = (extraRecipients ?? []).filter((row) =>
    normalizeRecipientTopics((row as { topics?: string[] | null }).topics).includes(
      "daily_triage",
    ),
  );
  if (dailySubscribed.length > 0) {
    for (const row of dailySubscribed) recipientSet.add(row.email.toLowerCase());
  } else {
    for (const row of gestores ?? []) recipientSet.add(row.email.toLowerCase());
  }
  return Array.from(recipientSet);
}

export async function listReportRecipients(): Promise<
  ServiceResult<ReportRecipientRow[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (
    session.profile.role !== "admin" &&
    session.profile.role !== "gestor"
  ) {
    return { ok: false, error: "Acesso restrito a administradores e gestores." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_recipients")
    .select("*")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) {
    logger.error("Erro ao listar destinatários de relatório", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível carregar os destinatários." };
  }

  return { ok: true, data: data ?? [] };
}

export async function addReportRecipient(
  rawInput: Partial<ReportRecipientInput> & { name: string; email: string },
): Promise<ServiceResult<ReportRecipientRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (session.profile.role !== "admin") {
    return {
      ok: false,
      error: "Apenas administradores podem gerenciar destinatários.",
    };
  }

  const parsed = reportRecipientInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  let { data, error } = await supabase
    .from("report_recipients")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      name: parsed.data.name,
      email: parsed.data.email,
      topics: parsed.data.topics,
      active: true,
    })
    .select("*")
    .single();

  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    const fallback = await supabase
      .from("report_recipients")
      .insert({
        organization_id: session.organization.id,
        created_by: session.userId,
        name: parsed.data.name,
        email: parsed.data.email,
        active: true,
      })
      .select("*")
      .single();
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Este e-mail já está cadastrado." };
    }
    logger.error("Erro ao adicionar destinatário", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível adicionar o destinatário." };
  }

  return { ok: true, data: data! };
}

export async function updateReportRecipientTopics(
  id: string,
  topics: EmailTopic[],
): Promise<ServiceResult<ReportRecipientRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (session.profile.role !== "admin") {
    return {
      ok: false,
      error: "Apenas administradores podem atualizar preferências de e-mail.",
    };
  }

  const parsed = updateRecipientTopicsSchema.safeParse({ id, topics });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_recipients")
    .update({ topics: parsed.data.topics })
    .eq("id", parsed.data.id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      return {
        ok: false,
        error:
          "A coluna 'topics' ainda não existe no banco Supabase. Execute a migration 20261218000019_recipient_email_topics.sql.",
      };
    }
    logger.error("Erro ao atualizar assuntos do destinatário", {
      organizationId: session.organization.id,
      id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível salvar os assuntos do destinatário." };
  }

  return { ok: true, data };
}

export async function removeReportRecipient(
  id: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (session.profile.role !== "admin") {
    return {
      ok: false,
      error: "Apenas administradores podem remover destinatários.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("report_recipients")
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao remover destinatário", {
      organizationId: session.organization.id,
      id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível remover o destinatário." };
  }

  return { ok: true, data: null };
}
