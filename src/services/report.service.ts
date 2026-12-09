import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  reportRecipientInputSchema,
  type ReportRecipientInput,
} from "@/src/schemas/report.schema";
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
}

export interface DailyReportSummary {
  reportDate: string;
  organizationName: string;
  batchStatus: "sem_lote" | "aberto" | "fechado";
  items: DailyReportItem[];
  totalItems: number;
  totalAmount: number;
  recipients: string[];
  recentRuns: ReportRunRow[];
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
}): { subject: string; html: string; totalItems: number; totalAmount: number } {
  const sorted = [...params.items].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  const totalItems = sorted.length;
  const totalAmount = sorted.reduce((acc, item) => acc + Number(item.amount), 0);
  const formattedDate = formatDateBR(`${params.reportDate}T12:00:00Z`);

  const rowsHtml = sorted
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(item.condominiumName)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(DOCUMENT_TYPE_LABELS[item.type] ?? item.type)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${formatDateBR(`${item.dueDate}T12:00:00Z`)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">${formatCurrencyBRL(item.amount)}</td>
      </tr>`,
    )
    .join("");

  const html = `
  <div style="font-family:Arial,sans-serif;color:#0f172a;max-width:720px;margin:0 auto;">
    <h2 style="margin-bottom:4px;">Relatório Diário de Triagem — ${escapeHtml(params.organizationName)}</h2>
    <p style="margin-top:0;color:#475569;">Data de referência: <strong>${formattedDate}</strong></p>
    <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;font-size:14px;">
      <thead>
        <tr style="background:#f1f5f9;text-align:left;">
          <th style="padding:10px 12px;border-bottom:1px solid #cbd5e1;">Condomínio</th>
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
          <td colspan="2" style="padding:10px 12px;">Total de documentos: ${totalItems}</td>
          <td style="padding:10px 12px;text-align:right;">Soma:</td>
          <td style="padding:10px 12px;text-align:right;">${formatCurrencyBRL(totalAmount)}</td>
        </tr>
      </tfoot>
    </table>
  </div>`;

  return {
    subject: `[Triagem Diária] ${params.organizationName} — ${formattedDate} (${totalItems} itens)`,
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
    session.profile.role !== "gestor"
  ) {
    return {
      ok: false,
      error: "Apenas administradores e gestores acessam os relatórios.",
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
        .select("email")
        .eq("active", true)
        .is("deleted_at", null),
      supabase
        .from("report_runs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

  const recipientSet = new Set<string>();
  for (const row of gestores ?? []) recipientSet.add(row.email.toLowerCase());
  for (const row of extraRecipients ?? [])
    recipientSet.add(row.email.toLowerCase());

  const totalAmount = items.reduce((acc, item) => acc + item.amount, 0);

  return {
    ok: true,
    data: {
      reportDate: targetDate,
      organizationName: session.organization.name,
      batchStatus: batchRes.data ? batchRes.data.status : "sem_lote",
      items,
      totalItems: items.length,
      totalAmount,
      recipients: Array.from(recipientSet),
      recentRuns: recentRuns ?? [],
    },
  };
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
  rawInput: ReportRecipientInput,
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
  const { data, error } = await supabase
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
