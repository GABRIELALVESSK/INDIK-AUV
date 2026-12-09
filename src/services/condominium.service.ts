import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import {
  condominiumInputSchema,
  condominiumUpdateSchema,
  type CondominiumInput,
  type CondominiumUpdateInput,
} from "@/src/schemas/condominium.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { logger } from "@/src/lib/logger";

export type CondominiumRow =
  Database["public"]["Tables"]["condominiums"]["Row"];

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

const MANAGER_ROLES = new Set(["admin", "gestor"]);

export async function listCondominiums(
  search?: string,
): Promise<ServiceResult<CondominiumRow[]>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("condominiums")
    .select("*")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const trimmed = search?.trim();
  if (trimmed) {
    query = query.or(
      `name.ilike.%${trimmed}%,cnpj.ilike.%${trimmed.replace(/\D/g, "") || trimmed}%,manager_name.ilike.%${trimmed}%`,
    );
  }

  const { data, error } = await query;

  if (error) {
    logger.error("Erro ao listar condomínios", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível carregar os condomínios." };
  }

  return { ok: true, data: data ?? [] };
}

export async function createCondominium(
  rawInput: CondominiumInput,
): Promise<ServiceResult<CondominiumRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para cadastrar condomínios.",
    };
  }

  const parsed = condominiumInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do condomínio inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominiums")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao cadastrar condomínio", {
      organizationId: session.organization.id,
      code: error.code,
      error: error.message,
    });

    if (error.code === "23505") {
      return {
        ok: false,
        error: "Já existe um condomínio ativo cadastrado com este CNPJ.",
      };
    }

    return { ok: false, error: "Não foi possível cadastrar o condomínio." };
  }

  return { ok: true, data };
}

export async function updateCondominium(
  rawInput: CondominiumUpdateInput,
): Promise<ServiceResult<CondominiumRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para editar condomínios.",
    };
  }

  const parsed = condominiumUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do condomínio inválidos.",
    };
  }

  const { id, ...fields } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominiums")
    .update(fields)
    .eq("id", id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao atualizar condomínio", {
      organizationId: session.organization.id,
      condominiumId: id,
      code: error.code,
      error: error.message,
    });

    if (error.code === "23505") {
      return {
        ok: false,
        error: "Já existe outro condomínio ativo com este CNPJ.",
      };
    }

    return { ok: false, error: "Não foi possível atualizar o condomínio." };
  }

  return { ok: true, data };
}

export async function softDeleteCondominium(
  id: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para remover condomínios.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("condominiums")
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao remover condomínio", {
      organizationId: session.organization.id,
      condominiumId: id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível remover o condomínio." };
  }

  return { ok: true, data: null };
}
