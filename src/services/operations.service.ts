import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import {
  assemblySchema,
  balanceSheetSchema,
  computeQuotaStatus,
  quotaControlSchema,
  type AssemblyInput,
  type BalanceSheetInput,
  type QuotaControlInput,
} from "@/src/schemas/operations.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type QuotaRow = Database["public"]["Tables"]["quota_controls"]["Row"] & {
  condominium_name: string;
};
export type BalanceSheetRow =
  Database["public"]["Tables"]["balance_sheets"]["Row"] & {
    condominium_name: string;
  };
export type AssemblyRow = Database["public"]["Tables"]["assemblies"]["Row"] & {
  condominium_name: string;
};

const OP_ROLES = new Set(["admin", "gestor", "operador"]);

export async function listQuotaControls(): Promise<ServiceResult<QuotaRow[]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quota_controls")
    .select("*, condominiums(name)")
    .is("deleted_at", null)
    .order("reference_month", { ascending: false })
    .order("due_date", { ascending: true })
    .limit(500);

  if (error) {
    logger.error("Erro ao listar cotas", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as cotas." };
  }

  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      ...r,
      condominium_name:
        (r.condominiums as unknown as { name: string } | null)?.name ?? "-",
    })),
  };
}

export async function upsertQuotaControl(
  rawInput: QuotaControlInput,
): Promise<ServiceResult<Database["public"]["Tables"]["quota_controls"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para gerenciar cotas." };
  }

  const parsed = quotaControlSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da cota inválidos.",
    };
  }

  const status = computeQuotaStatus(
    parsed.data.expected_qty,
    parsed.data.received_qty,
  );
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("quota_controls")
    .select("id")
    .eq("condominium_id", parsed.data.condominium_id)
    .eq("reference_month", parsed.data.reference_month)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("quota_controls")
      .update({
        expected_qty: parsed.data.expected_qty,
        received_qty: parsed.data.received_qty,
        due_date: parsed.data.due_date,
        status,
        notes: parsed.data.notes,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) {
      logger.error("Erro ao atualizar cota", { error: error.message });
      return { ok: false, error: "Não foi possível atualizar a cota." };
    }
    return { ok: true, data };
  }

  const { data, error } = await supabase
    .from("quota_controls")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
      status,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao criar cota", { error: error.message });
    return { ok: false, error: "Não foi possível salvar o controle de cotas." };
  }
  return { ok: true, data };
}

export async function deleteQuotaControl(
  quotaId: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para excluir cotas." };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("quota_controls")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", quotaId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao excluir cota", { error: error.message, quotaId });
    return { ok: false, error: "Não foi possível excluir a cota." };
  }

  return { ok: true, data: null };
}

export async function listBalanceSheets(): Promise<
  ServiceResult<BalanceSheetRow[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("balance_sheets")
    .select("*, condominiums(name, active)")
    .is("deleted_at", null)
    .order("reference_month", { ascending: false })
    .order("due_date", { ascending: true })
    .limit(500);

  if (error) {
    logger.error("Erro ao listar balancetes", { error: error.message });
    return { ok: false, error: "Não foi possível carregar os balancetes." };
  }

  return {
    ok: true,
    data: (data ?? [])
      .filter((r) => {
        const condo = r.condominiums as unknown as {
          name: string;
          active: boolean;
        } | null;
        return condo ? condo.active !== false : true;
      })
      .map((r) => ({
        ...r,
        condominium_name:
          (r.condominiums as unknown as { name: string } | null)?.name ?? "-",
      })),
  };
}

export async function upsertBalanceSheet(
  rawInput: BalanceSheetInput,
): Promise<ServiceResult<Database["public"]["Tables"]["balance_sheets"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para gerenciar balancetes." };
  }

  const parsed = balanceSheetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do balancete inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("balance_sheets")
    .select("id")
    .eq("condominium_id", parsed.data.condominium_id)
    .eq("reference_month", parsed.data.reference_month)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("balance_sheets")
      .update({
        received_on: parsed.data.received_on ?? null,
        due_date: parsed.data.due_date,
        sent_on: parsed.data.sent_on ?? null,
        status: parsed.data.status,
        notes: parsed.data.notes,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) {
      logger.error("Erro ao atualizar balancete", { error: error.message });
      return { ok: false, error: "Não foi possível atualizar o balancete." };
    }
    return { ok: true, data };
  }

  const { data, error } = await supabase
    .from("balance_sheets")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao salvar balancete", { error: error.message });
    return { ok: false, error: "Não foi possível salvar o balancete." };
  }
  return { ok: true, data };
}

export async function listAssemblies(): Promise<ServiceResult<AssemblyRow[]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("assemblies")
    .select("*, condominiums(name, active)")
    .is("deleted_at", null)
    .order("assembly_date", { ascending: true })
    .limit(500);

  if (error) {
    logger.error("Erro ao listar assembleias", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as assembleias." };
  }

  return {
    ok: true,
    data: (data ?? [])
      .filter((r) => {
        const condo = r.condominiums as unknown as {
          name: string;
          active: boolean;
        } | null;
        return condo ? condo.active !== false : true;
      })
      .map((r) => ({
        ...r,
        condominium_name:
          (r.condominiums as unknown as { name: string } | null)?.name ?? "-",
      })),
  };
}

export async function createAssembly(
  rawInput: AssemblyInput,
): Promise<ServiceResult<Database["public"]["Tables"]["assemblies"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para agendar assembleias." };
  }

  const parsed = assemblySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da assembleia inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("assemblies")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao criar assembleia", { error: error.message });
    return { ok: false, error: "Não foi possível registrar a assembleia." };
  }
  return { ok: true, data };
}

export async function updateAssembly(
  assemblyId: string,
  rawInput: AssemblyInput,
): Promise<ServiceResult<Database["public"]["Tables"]["assemblies"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para editar assembleias." };
  }

  const parsed = assemblySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da assembleia inválidos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("assemblies")
    .update({ ...parsed.data })
    .eq("id", assemblyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao atualizar assembleia", {
      error: error?.message,
      assemblyId,
    });
    return { ok: false, error: "Não foi possível atualizar a assembleia." };
  }

  return { ok: true, data };
}

export async function deleteAssembly(
  assemblyId: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para excluir assembleias." };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("assemblies")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", assemblyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao excluir assembleia", {
      error: error.message,
      assemblyId,
    });
    return { ok: false, error: "Não foi possível excluir a assembleia." };
  }

  return { ok: true, data: null };
}

export interface CurrentMandateInfo {
  assemblyId: string;
  condominiumId: string;
  assemblyType: "AGO" | "AGE";
  assemblyDate: string;
  mandateMonths: number | null;
  mandateStart: string | null;
  mandateEnd: string | null;
}

/**
 * Consulta o mandato vigente da última AGO realizada de um condomínio
 * (base para emissão futura de certificado digital e cálculo de próxima AGO).
 */
export async function getCurrentMandate(
  condominiumId: string,
): Promise<ServiceResult<CurrentMandateInfo | null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("assemblies")
    .select(
      "id, condominium_id, type, assembly_date, mandate_months, mandate_start, mandate_end",
    )
    .eq("condominium_id", condominiumId)
    .eq("type", "AGO")
    .eq("status", "realizada")
    .is("deleted_at", null)
    .order("assembly_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.error("Erro ao consultar mandato vigente", {
      error: error.message,
      condominiumId,
    });
    return { ok: false, error: "Não foi possível consultar o mandato vigente." };
  }

  if (!data) return { ok: true, data: null };

  return {
    ok: true,
    data: {
      assemblyId: data.id,
      condominiumId: data.condominium_id,
      assemblyType: data.type,
      assemblyDate: data.assembly_date,
      mandateMonths: data.mandate_months,
      mandateStart: data.mandate_start,
      mandateEnd: data.mandate_end,
    },
  };
}
