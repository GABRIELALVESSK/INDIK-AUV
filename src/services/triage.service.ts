import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { Database } from "@/src/lib/database.types";
import {
  documentInputSchema,
  openBatchSchema,
  type DocumentInput,
} from "@/src/schemas/triage.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type TriageBatchRow =
  Database["public"]["Tables"]["triage_batches"]["Row"];
export type DocumentRow = Database["public"]["Tables"]["documents"]["Row"];

export interface DocumentWithCondo extends DocumentRow {
  condominium_name: string;
}

const TRIAGE_ROLES = new Set(["admin", "gestor", "operador"]);

export function getTodayDateSaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function getBatchByDate(
  batchDate?: string,
): Promise<ServiceResult<TriageBatchRow | null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const targetDate = batchDate ?? getTodayDateSaoPaulo();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("triage_batches")
    .select("*")
    .eq("batch_date", targetDate)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    logger.error("Erro ao buscar lote de triagem", {
      organizationId: session.organization.id,
      batchDate: targetDate,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível carregar o lote do dia." };
  }

  return { ok: true, data: data ?? null };
}

export async function openDailyTriageBatch(
  batchDate?: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para abrir lotes de triagem.",
    };
  }

  const parsed = openBatchSchema.safeParse({ batch_date: batchDate });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data do lote inválida.",
    };
  }

  const targetDate = parsed.data.batch_date ?? getTodayDateSaoPaulo();
  const existing = await getBatchByDate(targetDate);
  if (existing.ok && existing.data) {
    return { ok: true, data: existing.data };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("triage_batches")
    .insert({
      organization_id: session.organization.id,
      batch_date: targetDate,
      status: "aberto",
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const retry = await getBatchByDate(targetDate);
      if (retry.ok && retry.data) {
        return { ok: true, data: retry.data };
      }
    }
    logger.error("Erro ao abrir lote de triagem", {
      organizationId: session.organization.id,
      batchDate: targetDate,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível abrir o lote do dia." };
  }

  return { ok: true, data };
}

export async function listDocumentsByBatch(
  batchId: string,
): Promise<ServiceResult<DocumentWithCondo[]>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("documents")
    .select("*, condominiums(name)")
    .eq("triage_batch_id", batchId)
    .is("deleted_at", null)
    .order("due_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    logger.error("Erro ao listar documentos do lote", {
      organizationId: session.organization.id,
      batchId,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível carregar os documentos." };
  }

  const mapped: DocumentWithCondo[] = (data ?? []).map((row) => {
    const condo = row.condominiums as unknown as { name: string } | null;
    return {
      id: row.id,
      organization_id: row.organization_id,
      triage_batch_id: row.triage_batch_id,
      condominium_id: row.condominium_id,
      type: row.type,
      reference_month: row.reference_month,
      received_on: row.received_on,
      due_date: row.due_date,
      amount: Number(row.amount),
      status: row.status,
      sent_on: row.sent_on,
      notes: row.notes,
      created_at: row.created_at,
      updated_at: row.updated_at,
      created_by: row.created_by,
      deleted_at: row.deleted_at,
      condominium_name: condo?.name ?? "Condomínio não identificado",
    };
  });

  return { ok: true, data: mapped };
}

export async function addDocumentToBatch(
  rawInput: DocumentInput,
): Promise<ServiceResult<DocumentRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para registrar documentos.",
    };
  }

  const parsed = documentInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do documento inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: batch } = await supabase
    .from("triage_batches")
    .select("id, status")
    .eq("id", parsed.data.triage_batch_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!batch) {
    return { ok: false, error: "Lote de triagem não encontrado." };
  }
  if (batch.status === "fechado") {
    return {
      ok: false,
      error: "Este lote já está fechado e não aceita novos lançamentos.",
    };
  }

  const { data, error } = await supabase
    .from("documents")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      triage_batch_id: parsed.data.triage_batch_id,
      condominium_id: parsed.data.condominium_id,
      type: parsed.data.type,
      reference_month: parsed.data.reference_month,
      received_on: parsed.data.received_on,
      due_date: parsed.data.due_date,
      amount: parsed.data.amount,
      notes: parsed.data.notes,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao registrar documento na triagem", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível registrar o documento." };
  }

  return { ok: true, data };
}

export async function closeTriageBatch(
  batchId: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para fechar lotes.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("triage_batches")
    .update({
      status: "fechado",
      closed_at: new Date().toISOString(),
      closed_by: session.userId,
    })
    .eq("id", batchId)
    .eq("status", "aberto")
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.warn("Falha ao fechar lote de triagem", {
      organizationId: session.organization.id,
      batchId,
      error: error.message,
    });
    return {
      ok: false,
      error:
        error.message.includes("sem documentos") ||
        error.message.includes("vencimento válidos")
          ? error.message
          : "Não foi possível fechar o lote. Verifique se há itens válidos.",
    };
  }

  return { ok: true, data };
}
