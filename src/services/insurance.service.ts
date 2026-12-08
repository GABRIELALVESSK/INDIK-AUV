import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { Database } from "@/src/lib/database.types";
import {
  insurancePolicySchema,
  policyInstallmentSchema,
  type InsurancePolicyInput,
  type PolicyInstallmentInput,
} from "@/src/schemas/operations.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type InsurancePolicyRow =
  Database["public"]["Tables"]["insurance_policies"]["Row"];
export type PolicyInstallmentRow =
  Database["public"]["Tables"]["policy_installments"]["Row"];

export interface InsurancePolicyWithCondo extends InsurancePolicyRow {
  condominium_name: string;
}

const INSURANCE_ROLES = new Set(["admin", "gestor", "seguros"]);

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
    .select("*, condominiums(name)")
    .is("deleted_at", null)
    .order("effective_due_date", { ascending: true });

  if (error) {
    logger.error("Erro ao listar apólices", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as apólices." };
  }

  const mapped: InsurancePolicyWithCondo[] = (data ?? []).map((row) => {
    const condo = row.condominiums as unknown as { name: string } | null;
    return {
      ...row,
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

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("insurance_policies")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
      effective_due_date: parsed.data.end_date,
      attachment_status: "sem_anexo",
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao criar apólice", { error: error.message });
    return { ok: false, error: "Não foi possível cadastrar a apólice." };
  }

  return { ok: true, data };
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
