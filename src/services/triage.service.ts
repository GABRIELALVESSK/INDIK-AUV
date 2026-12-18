import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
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

export interface TriageDocumentSearchItem extends DocumentWithCondo {
  batch_date: string;
  batch_status: "aberto" | "fechado";
  is_treated: boolean;
}

export interface TriageSearchFilters {
  condominiumId?: string;
  query?: string;
  date?: string;
  dueDate?: string;
  amount?: number | null;
  treatmentStatus?: "todos" | "em_aberto" | "tratado";
  limit?: number;
}

export interface PaginatedTriageSearchResult {
  items: TriageDocumentSearchItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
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
      barcode: (row as { barcode?: string | null }).barcode ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      created_by: row.created_by,
      deleted_at: row.deleted_at,
      condominium_name: condo?.name ?? "Condomínio não identificado",
    };
  });

  return { ok: true, data: mapped };
}

export interface DuplicateBarcodeMatch {
  id: string;
  triage_batch_id: string;
  received_on: string;
  due_date: string;
  amount: number;
  condominium_name: string;
}

export interface AddDocumentResult extends ServiceResult<DocumentRow> {
  duplicate?: DuplicateBarcodeMatch;
}

export async function findDuplicateDocumentByBarcode(
  barcode: string,
): Promise<ServiceResult<DuplicateBarcodeMatch | null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const digits = barcode.replace(/\D/g, "");
  if (!digits) return { ok: true, data: null };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("documents")
    .select("id, triage_batch_id, received_on, due_date, amount, condominiums(name)")
    .eq("organization_id", session.organization.id)
    .eq("barcode", digits)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      return { ok: true, data: null };
    }
    logger.error("Erro ao verificar duplicidade de boleto", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível verificar duplicidade." };
  }

  if (!data) return { ok: true, data: null };

  const condo = data.condominiums as unknown as { name: string } | null;
  return {
    ok: true,
    data: {
      id: data.id,
      triage_batch_id: data.triage_batch_id,
      received_on: data.received_on,
      due_date: data.due_date,
      amount: Number(data.amount),
      condominium_name: condo?.name ?? "Condomínio",
    },
  };
}

export async function addDocumentToBatch(
  rawInput: DocumentInput,
  options?: { allowDuplicate?: boolean },
): Promise<AddDocumentResult> {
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

  if (parsed.data.barcode && !options?.allowDuplicate) {
    const dupRes = await findDuplicateDocumentByBarcode(parsed.data.barcode);
    if (dupRes.ok && dupRes.data) {
      return {
        ok: false,
        duplicate: dupRes.data,
        error: `Este boleto já foi lançado em ${dupRes.data.received_on} para ${dupRes.data.condominium_name}.`,
      };
    }
  }

  let { data, error } = await supabase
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
      barcode: parsed.data.barcode ?? null,
    })
    .select("*")
    .single();

  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    const fallback = await supabase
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
    data = fallback.data;
    error = fallback.error;
  }

  if (error || !data) {
    logger.error("Erro ao registrar documento na triagem", {
      organizationId: session.organization.id,
      error: error?.message,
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

  // Marca todos os documentos do lote como tratados (arquivado + data de envio/fechamento)
  const admin = createSupabaseAdminClient();
  const { error: docsUpdateErr } = await admin
    .from("documents")
    .update({
      status: "arquivado",
      sent_on: getTodayDateSaoPaulo(),
    })
    .eq("triage_batch_id", batchId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (docsUpdateErr) {
    logger.warn("Lote fechado, mas falha ao marcar documentos como tratados", {
      organizationId: session.organization.id,
      batchId,
      error: docsUpdateErr.message,
    });
  }

  return { ok: true, data };
}

export async function reopenTriageBatch(
  batchId: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para reabrir lotes.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("triage_batches")
    .update({
      status: "aberto",
      closed_at: null,
      closed_by: null,
    })
    .eq("id", batchId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao reabrir lote de triagem", {
      organizationId: session.organization.id,
      batchId,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível reabrir o lote." };
  }

  return { ok: true, data };
}

export async function getOrOpenBatchWithDocs(batchDate: string): Promise<
  ServiceResult<{ batch: TriageBatchRow | null; documents: DocumentWithCondo[] }>
> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const canEdit = TRIAGE_ROLES.has(session.profile.role);
  const existing = await getBatchByDate(batchDate);
  if (!existing.ok) {
    return { ok: false, error: existing.error };
  }

  let batch = existing.data ?? null;
  if (!batch && canEdit) {
    const opened = await openDailyTriageBatch(batchDate);
    if (!opened.ok) {
      return { ok: false, error: opened.error };
    }
    batch = opened.data ?? null;
  }

  if (!batch) {
    return { ok: true, data: { batch: null, documents: [] } };
  }

  const docsRes = await listDocumentsByBatch(batch.id);
  if (!docsRes.ok) {
    return { ok: false, error: docsRes.error };
  }

  return {
    ok: true,
    data: {
      batch,
      documents: docsRes.data ?? [],
    },
  };
}

export async function searchTriageDocuments(
  filters: TriageSearchFilters = {},
): Promise<ServiceResult<TriageDocumentSearchItem[]>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const safeLimit = Math.max(1, Math.min(200, filters.limit ?? 50));

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("documents")
    .select("*, condominiums(name), triage_batches(batch_date, status)")
    .is("deleted_at", null)
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (filters.condominiumId) {
    query = query.eq("condominium_id", filters.condominiumId);
  }

  if (filters.date) {
    query = query.eq("received_on", filters.date);
  }

  if (filters.dueDate) {
    query = query.eq("due_date", filters.dueDate);
  }

  if (
    typeof filters.amount === "number" &&
    Number.isFinite(filters.amount) &&
    filters.amount >= 0
  ) {
    query = query
      .gte("amount", Number((filters.amount - 0.005).toFixed(2)))
      .lte("amount", Number((filters.amount + 0.005).toFixed(2)));
  }

  const { data, error } = await query;

  if (error) {
    logger.error("Erro ao consultar histórico de lançamentos da triagem", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível consultar os lançamentos." };
  }

  const normalizedQuery = filters.query?.trim().toLowerCase() ?? "";

  const mapped: TriageDocumentSearchItem[] = (data ?? [])
    .map((row) => {
      const condo = row.condominiums as unknown as { name: string } | null;
      const batch = row.triage_batches as unknown as {
        batch_date: string;
        status: "aberto" | "fechado";
      } | null;

      const batchStatus = batch?.status ?? "aberto";
      const isTreated = batchStatus === "fechado" || row.status === "arquivado";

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
        barcode: (row as { barcode?: string | null }).barcode ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at,
        created_by: row.created_by,
        deleted_at: row.deleted_at,
        condominium_name: condo?.name ?? "Condomínio não identificado",
        batch_date: batch?.batch_date ?? row.received_on,
        batch_status: batchStatus,
        is_treated: isTreated,
      };
    })
    .filter((item) => {
      if (filters.treatmentStatus === "tratado" && !item.is_treated) {
        return false;
      }
      if (filters.treatmentStatus === "em_aberto" && item.is_treated) {
        return false;
      }
      if (normalizedQuery) {
        const haystack =
          `${item.condominium_name} ${item.notes ?? ""}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

  return { ok: true, data: mapped };
}

/**
 * Busca paginada no servidor (.range + count exact) para evitar carregar todos os lançamentos.
 */
export async function searchTriageDocumentsPaginated(
  filters: TriageSearchFilters & { page?: number; pageSize?: number } = {},
): Promise<ServiceResult<PaginatedTriageSearchResult>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.max(1, Math.min(100, Math.floor(filters.pageSize ?? 20)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const supabase = await createSupabaseServerClient();
  const normalizedQuery = filters.query?.trim() ?? "";

  // Se houver texto de busca, resolve IDs de condomínios correspondentes para filtrar no banco
  let matchingCondoIds: string[] = [];
  if (normalizedQuery) {
    const safePattern = normalizedQuery.replace(/[,%()]/g, " ").trim();
    if (safePattern) {
      const { data: matchedCondos } = await supabase
        .from("condominiums")
        .select("id")
        .ilike("name", `%${safePattern}%`)
        .is("deleted_at", null)
        .limit(50);
      matchingCondoIds = (matchedCondos ?? []).map((c) => c.id);
    }
  }

  let query = supabase
    .from("documents")
    .select("*, condominiums(name), triage_batches(batch_date, status)", {
      count: "exact",
    })
    .is("deleted_at", null)
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.condominiumId) {
    query = query.eq("condominium_id", filters.condominiumId);
  }
  if (filters.date) {
    query = query.eq("received_on", filters.date);
  }
  if (filters.dueDate) {
    query = query.eq("due_date", filters.dueDate);
  }
  if (
    typeof filters.amount === "number" &&
    Number.isFinite(filters.amount) &&
    filters.amount >= 0
  ) {
    query = query
      .gte("amount", Number((filters.amount - 0.005).toFixed(2)))
      .lte("amount", Number((filters.amount + 0.005).toFixed(2)));
  }
  if (filters.treatmentStatus === "tratado") {
    query = query.eq("status", "arquivado");
  } else if (filters.treatmentStatus === "em_aberto") {
    query = query.neq("status", "arquivado");
  }
  if (normalizedQuery) {
    const safePattern = normalizedQuery.replace(/[,%()]/g, " ").trim();
    if (matchingCondoIds.length > 0 && safePattern) {
      query = query.or(
        `notes.ilike.%${safePattern}%,condominium_id.in.(${matchingCondoIds.join(",")})`,
      );
    } else if (safePattern) {
      query = query.ilike("notes", `%${safePattern}%`);
    }
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    logger.error("Erro ao paginar lançamentos da triagem", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível consultar os lançamentos." };
  }

  const items: TriageDocumentSearchItem[] = (data ?? []).map((row) => {
    const condo = row.condominiums as unknown as { name: string } | null;
    const batch = row.triage_batches as unknown as {
      batch_date: string;
      status: "aberto" | "fechado";
    } | null;

    const batchStatus = batch?.status ?? "aberto";
    const isTreated = batchStatus === "fechado" || row.status === "arquivado";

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
      barcode: (row as { barcode?: string | null }).barcode ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      created_by: row.created_by,
      deleted_at: row.deleted_at,
      condominium_name: condo?.name ?? "Condomínio não identificado",
      batch_date: batch?.batch_date ?? row.received_on,
      batch_status: batchStatus,
      is_treated: isTreated,
    };
  });

  const totalCount = count ?? items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    ok: true,
    data: {
      items,
      totalCount,
      page,
      pageSize,
      totalPages,
    },
  };
}

export interface UpdateDocumentInput {
  condominium_id: string;
  type: DocumentRow["type"];
  due_date: string;
  amount: number;
  notes?: string | null;
}

export async function updateTriageDocument(
  documentId: string,
  rawInput: UpdateDocumentInput,
): Promise<ServiceResult<DocumentRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para editar documentos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("documents")
    .select("id, triage_batch_id, received_on, triage_batches(status)")
    .eq("id", documentId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Documento não encontrado." };
  }

  const parsed = documentInputSchema.safeParse({
    triage_batch_id: existing.triage_batch_id,
    condominium_id: rawInput.condominium_id,
    type: rawInput.type,
    reference_month: null,
    received_on: existing.received_on,
    due_date: rawInput.due_date,
    amount: rawInput.amount,
    notes: rawInput.notes ?? null,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do documento inválidos.",
    };
  }

  const { data, error } = await admin
    .from("documents")
    .update({
      condominium_id: parsed.data.condominium_id,
      type: parsed.data.type,
      due_date: parsed.data.due_date,
      amount: parsed.data.amount,
      notes: parsed.data.notes,
    })
    .eq("id", documentId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao atualizar documento da triagem", {
      organizationId: session.organization.id,
      documentId,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível atualizar o documento." };
  }

  if (parsed.data.amount === 0) {
    await admin
      .from("payables")
      .update({ deleted_at: new Date().toISOString(), status: "cancelado" })
      .eq("document_id", documentId)
      .eq("organization_id", session.organization.id)
      .eq("status", "pendente")
      .is("deleted_at", null);
  }

  return { ok: true, data };
}

export async function deleteTriageDocument(
  documentId: string,
  options?: { allowClosedBatch?: boolean },
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!TRIAGE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para remover documentos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: doc } = await admin
    .from("documents")
    .select("id, triage_batch_id, triage_batches(status)")
    .eq("id", documentId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!doc) {
    return { ok: false, error: "Documento não encontrado." };
  }

  const batch = doc.triage_batches as unknown as { status: string } | null;
  if (batch?.status === "fechado" && !options?.allowClosedBatch) {
    return {
      ok: false,
      error: "Não é possível remover documentos de um lote já fechado/tratado.",
    };
  }

  const nowIso = new Date().toISOString();
  const { error } = await admin
    .from("documents")
    .update({ deleted_at: nowIso })
    .eq("id", documentId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao remover documento da triagem", {
      organizationId: session.organization.id,
      documentId,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível remover o documento." };
  }

  // Cancela/soft-delete a conta a pagar pendente vinculada, se ainda estiver pendente
  await admin
    .from("payables")
    .update({ deleted_at: nowIso, status: "cancelado" })
    .eq("document_id", documentId)
    .eq("organization_id", session.organization.id)
    .eq("status", "pendente")
    .is("deleted_at", null);

  return { ok: true, data: null };
}
