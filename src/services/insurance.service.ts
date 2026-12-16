import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import {
  insurancePolicySchema,
  policyInstallmentSchema,
  type InsurancePolicyInput,
  type PolicyInstallmentInput,
} from "@/src/schemas/operations.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { sendInsuranceAlertsForOrganization } from "@/src/services/notifications.service";
import { applyBrokerToNotes } from "@/src/lib/insurance-broker";
import { logger } from "@/src/lib/logger";

export type InsurancePolicyRow =
  Database["public"]["Tables"]["insurance_policies"]["Row"];
export type PolicyInstallmentRow =
  Database["public"]["Tables"]["policy_installments"]["Row"];

export interface InsurancePolicyWithCondo extends InsurancePolicyRow {
  condominium_name: string;
}

const INSURANCE_ROLES = new Set(["admin", "gestor", "seguros"]);

const RECEIVED_TAG_REGEX = /\[RECEBIDA:(\d{4}-\d{2}-\d{2})\]/;

function extractReceivedOnFromNotes(notes: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(RECEIVED_TAG_REGEX);
  return match?.[1] ?? null;
}

export async function listInsurancePolicies(): Promise<
  ServiceResult<InsurancePolicyWithCondo[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!INSURANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para acessar Seguros." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("insurance_policies")
    .select("*, condominiums(name, active)")
    .is("deleted_at", null)
    .order("effective_due_date", { ascending: true });

  if (error) {
    logger.error("Erro ao listar apólices", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as apólices." };
  }

  const mapped: InsurancePolicyWithCondo[] = (data ?? [])
    .filter((row) => {
      const condo = row.condominiums as unknown as {
        name: string;
        active: boolean;
      } | null;
      return condo ? condo.active !== false : true;
    })
    .map((row) => {
      const condo = row.condominiums as unknown as {
        name: string;
        active: boolean;
      } | null;
      const rawReceived =
        (row as { received_on?: string | null }).received_on ??
        extractReceivedOnFromNotes(row.notes);
      return {
        ...row,
        received_on: rawReceived,
        premium: Number(row.premium),
        condominium_name: condo?.name ?? "-",
      };
    });

  return { ok: true, data: mapped };
}

export async function createInsurancePolicy(
  rawInput: InsurancePolicyInput,
): Promise<ServiceResult<InsurancePolicyRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!INSURANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para cadastrar apólices." };
  }

  const parsed = insurancePolicySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da apólice inválidos.",
    };
  }

  const { broker_type, broker_name, ...dbPayload } = parsed.data;
  const notesWithBroker = applyBrokerToNotes(
    dbPayload.notes,
    broker_type,
    broker_name,
  );

  const supabase = await createSupabaseServerClient();
  let { data, error } = await supabase
    .from("insurance_policies")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...dbPayload,
      notes: notesWithBroker,
      effective_due_date: parsed.data.end_date,
      attachment_status: "sem_anexo",
    })
    .select("*")
    .single();

  // Fallback compatível caso a coluna received_on ainda não tenha sido aplicada no banco
  if (error && error.message.includes("received_on")) {
    const { received_on, ...rest } = dbPayload;
    const taggedNotes = received_on
      ? [notesWithBroker, `[RECEBIDA:${received_on}]`].filter(Boolean).join(" ")
      : notesWithBroker;

    const retry = await supabase
      .from("insurance_policies")
      .insert({
        organization_id: session.organization.id,
        created_by: session.userId,
        ...rest,
        notes: taggedNotes,
        effective_due_date: parsed.data.end_date,
        attachment_status: "sem_anexo",
      })
      .select("*")
      .single();

    data = retry.data
      ? { ...retry.data, received_on: received_on ?? null }
      : null;
    error = retry.error;
  }

  if (error || !data) {
    logger.error("Erro ao criar apólice", { error: error?.message });
    return { ok: false, error: "Não foi possível cadastrar a apólice." };
  }

  // Dispara alerta automático imediato se a apólice já estiver dentro da janela de vencimento
  await sendInsuranceAlertsForOrganization({
    organizationId: session.organization.id,
    policyId: data.id,
  }).catch(() => undefined);

  return { ok: true, data };
}

export async function updateInsurancePolicy(
  policyId: string,
  rawInput: InsurancePolicyInput,
): Promise<ServiceResult<InsurancePolicyRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!INSURANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para editar apólices." };
  }

  const parsed = insurancePolicySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da apólice inválidos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("insurance_policies")
    .select("id, notes")
    .eq("id", policyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "Apólice não encontrada." };
  }

  const { data: maxInstallment } = await admin
    .from("policy_installments")
    .select("due_date")
    .eq("policy_id", policyId)
    .is("deleted_at", null)
    .order("due_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  const effectiveDueDate = maxInstallment?.due_date ?? parsed.data.end_date;

  const { broker_type, broker_name, ...dbPayload } = parsed.data;
  const preservedReceivedTag = existing.notes?.match(RECEIVED_TAG_REGEX)?.[0] ?? null;
  const baseNotesWithoutBroker = (dbPayload.notes ?? existing.notes ?? "")
    .replace(RECEIVED_TAG_REGEX, "")
    .trim();
  const notesWithBroker = applyBrokerToNotes(
    baseNotesWithoutBroker,
    broker_type,
    broker_name,
  );
  const finalNotes = [notesWithBroker, preservedReceivedTag]
    .filter(Boolean)
    .join(" ")
    .trim() || null;

  let { data, error } = await admin
    .from("insurance_policies")
    .update({
      ...dbPayload,
      notes: finalNotes,
      effective_due_date: effectiveDueDate,
    })
    .eq("id", policyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error && error.message.includes("received_on")) {
    const { received_on, ...rest } = dbPayload;
    const baseNotes = (notesWithBroker ?? "")
      .replace(/\[RECEBIDA:\d{4}-\d{2}-\d{2}\]/g, "")
      .trim();
    const taggedNotes = received_on
      ? [baseNotes, `[RECEBIDA:${received_on}]`].filter(Boolean).join(" ")
      : baseNotes || null;

    const retry = await admin
      .from("insurance_policies")
      .update({
        ...rest,
        notes: taggedNotes,
        effective_due_date: effectiveDueDate,
      })
      .eq("id", policyId)
      .eq("organization_id", session.organization.id)
      .is("deleted_at", null)
      .select("*")
      .single();

    data = retry.data
      ? { ...retry.data, received_on: received_on ?? null }
      : null;
    error = retry.error;
  }

  if (error || !data) {
    logger.error("Erro ao atualizar apólice", { error: error?.message, policyId });
    return { ok: false, error: "Não foi possível atualizar a apólice." };
  }

  // Dispara alerta automático imediato se a nova data entrar na janela de vencimento
  await sendInsuranceAlertsForOrganization({
    organizationId: session.organization.id,
    policyId: data.id,
  }).catch(() => undefined);

  return { ok: true, data };
}

export async function deleteInsurancePolicy(
  policyId: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!INSURANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para excluir apólices." };
  }

  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { error } = await admin
    .from("insurance_policies")
    .update({ deleted_at: nowIso })
    .eq("id", policyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao excluir apólice", { error: error.message, policyId });
    return { ok: false, error: "Não foi possível excluir a apólice." };
  }

  await admin
    .from("policy_installments")
    .update({ deleted_at: nowIso })
    .eq("policy_id", policyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  return { ok: true, data: null };
}

export async function addPolicyInstallment(
  rawInput: PolicyInstallmentInput,
): Promise<ServiceResult<PolicyInstallmentRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!INSURANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para lançar parcelas." };
  }

  const parsed = policyInstallmentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da parcela inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("policy_installments")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Esta parcela já foi lançada para a apólice." };
    }
    logger.error("Erro ao adicionar parcela", { error: error.message });
    return { ok: false, error: "Não foi possível adicionar a parcela." };
  }

  return { ok: true, data };
}
