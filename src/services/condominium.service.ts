import { revalidateTag, unstable_cache } from "next/cache";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import {
  condominiumInputSchema,
  condominiumUpdateSchema,
  councilMemberInputSchema,
  councilMemberUpdateSchema,
  sindicoUpdateSchema,
  type CondominiumInput,
  type CondominiumUpdateInput,
  type CouncilMemberInput,
  type CouncilMemberUpdateInput,
  type SindicoUpdateInput,
} from "@/src/schemas/condominium.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { logger } from "@/src/lib/logger";
import { ensureCondominiumFoldersInNextcloud } from "@/src/lib/nextcloud";

export type CondominiumRow =
  Database["public"]["Tables"]["condominiums"]["Row"];

export type CouncilMemberRow =
  Database["public"]["Tables"]["condominium_council_members"]["Row"];

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

const MANAGER_ROLES = new Set(["admin", "gestor"]);

function invalidateCondominiumCache(organizationId: string) {
  revalidateTag(`condominiums:${organizationId}`);
}

const fetchOrgCondominiumsCached = (organizationId: string) =>
  unstable_cache(
    async (orgId: string) => {
      const admin = createSupabaseAdminClient();
      const { data, error } = await admin
        .from("condominiums")
        .select("*")
        .eq("organization_id", orgId)
        .is("deleted_at", null)
        .order("name", { ascending: true });
      if (error) {
        throw new Error(error.message);
      }
      return data ?? [];
    },
    ["condominiums-list", organizationId],
    { revalidate: 60, tags: [`condominiums:${organizationId}`] },
  )(organizationId);

export async function listCondominiums(
  search?: string,
): Promise<ServiceResult<CondominiumRow[]>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const trimmed = search?.trim();
  if (!trimmed) {
    try {
      const data = await fetchOrgCondominiumsCached(session.organization.id);
      return { ok: true, data };
    } catch (err) {
      logger.error("Erro ao listar condomínios", {
        organizationId: session.organization.id,
        error: err instanceof Error ? err.message : String(err),
      });
      return { ok: false, error: "Não foi possível carregar os condomínios." };
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominiums")
    .select("*")
    .is("deleted_at", null)
    .or(
      `name.ilike.%${trimmed}%,cnpj.ilike.%${trimmed.replace(/\D/g, "") || trimmed}%,manager_name.ilike.%${trimmed}%`,
    )
    .order("name", { ascending: true });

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

  // Provisiona a estrutura de pastas no Nextcloud sem bloquear o cadastro em caso de indisponibilidade
  await ensureCondominiumFoldersInNextcloud({
    organizationSlug: session.organization.slug,
    condominiumName: data.name,
  });

  invalidateCondominiumCache(session.organization.id);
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

  invalidateCondominiumCache(session.organization.id);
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

  invalidateCondominiumCache(session.organization.id);
  return { ok: true, data: null };
}

export async function setCondominiumActive(
  id: string,
  active: boolean,
): Promise<ServiceResult<CondominiumRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para alterar o status do condomínio.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("condominiums")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao alterar status do condomínio", {
      organizationId: session.organization.id,
      condominiumId: id,
      error: error?.message,
    });
    return { ok: false, error: "Não foi possível alterar o status do condomínio." };
  }

  invalidateCondominiumCache(session.organization.id);
  return { ok: true, data };
}

export interface CondominiumDossier {
  triage: Array<{
    id: string;
    type: string;
    received_on: string;
    due_date: string;
    amount: number;
    status: string;
    notes: string | null;
    batch_status: string;
  }>;
  insurance: Array<{
    id: string;
    insurer: string;
    policy_number: string;
    received_on: string | null;
    start_date: string;
    end_date: string;
    premium: number;
    installments_count: number;
    attachment_share_url: string | null;
    notes: string | null;
  }>;
  quotas: Array<{
    id: string;
    reference_month: string;
    received_qty: number;
    due_date: string;
    status: string;
    notes: string | null;
  }>;
  balanceSheets: Array<{
    id: string;
    reference_month: string;
    received_on: string | null;
    sent_on: string | null;
    status: string;
    notes: string | null;
  }>;
  assemblies: Array<{
    id: string;
    type: string;
    assembly_date: string;
    notice_deadline: string;
    status: string;
    notes: string | null;
  }>;
  councilMembers: CouncilMemberRow[];
}

export async function getCondominiumDossier(
  condominiumId: string,
): Promise<ServiceResult<CondominiumDossier>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const supabase = await createSupabaseServerClient();
  const [triageRes, insRes, quotaRes, bsRes, asRes, councilRes] = await Promise.all([
    supabase
      .from("documents")
      .select("id, type, received_on, due_date, amount, status, notes, triage_batches(status)")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("received_on", { ascending: false })
      .limit(50),
    supabase
      .from("insurance_policies")
      .select("*")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("end_date", { ascending: false }),
    supabase
      .from("quota_controls")
      .select("id, reference_month, received_qty, due_date, status, notes")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("reference_month", { ascending: false }),
    supabase
      .from("balance_sheets")
      .select("id, reference_month, received_on, sent_on, status, notes")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("reference_month", { ascending: false }),
    supabase
      .from("assemblies")
      .select("id, type, assembly_date, notice_deadline, status, notes")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("assembly_date", { ascending: false }),
    supabase
      .from("condominium_council_members")
      .select("*")
      .eq("condominium_id", condominiumId)
      .is("deleted_at", null)
      .order("role", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (
    triageRes.error ||
    insRes.error ||
    quotaRes.error ||
    bsRes.error ||
    asRes.error
  ) {
    logger.error("Erro ao carregar ficha do condomínio", {
      condominiumId,
      triageErr: triageRes.error?.message,
      insErr: insRes.error?.message,
      quotaErr: quotaRes.error?.message,
      bsErr: bsRes.error?.message,
      asErr: asRes.error?.message,
    });
    return { ok: false, error: "Não foi possível carregar os dados do condomínio." };
  }

  return {
    ok: true,
    data: {
      triage: (triageRes.data ?? []).map((d) => {
        const batch = d.triage_batches as unknown as { status: string } | null;
        return {
          id: d.id,
          type: d.type,
          received_on: d.received_on,
          due_date: d.due_date,
          amount: Number(d.amount),
          status: d.status,
          notes: d.notes,
          batch_status: batch?.status ?? "aberto",
        };
      }),
      insurance: (insRes.data ?? []).map((p) => {
        const match = p.notes?.match(/\[RECEBIDA:(\d{4}-\d{2}-\d{2})\]/);
        const receivedOn =
          (p as { received_on?: string | null }).received_on ??
          match?.[1] ??
          null;
        return {
          id: p.id,
          insurer: p.insurer,
          policy_number: p.policy_number,
          received_on: receivedOn,
          start_date: p.start_date,
          end_date: p.end_date,
          premium: Number(p.premium),
          installments_count: p.installments_count,
          attachment_share_url: p.attachment_share_url,
          notes: p.notes,
        };
      }),
      quotas: quotaRes.data ?? [],
      balanceSheets: bsRes.data ?? [],
      assemblies: asRes.data ?? [],
      councilMembers: councilRes.error ? [] : (councilRes.data ?? []),
    },
  };
}

export async function createCouncilMember(
  rawInput: CouncilMemberInput,
): Promise<ServiceResult<CouncilMemberRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para gerenciar conselheiros.",
    };
  }

  const parsed = councilMemberInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do conselheiro inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominium_council_members")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao cadastrar conselheiro", {
      organizationId: session.organization.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível cadastrar o conselheiro." };
  }

  return { ok: true, data };
}

export async function updateCouncilMember(
  rawInput: CouncilMemberUpdateInput,
): Promise<ServiceResult<CouncilMemberRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para gerenciar conselheiros.",
    };
  }

  const parsed = councilMemberUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do conselheiro inválidos.",
    };
  }

  const { id, condominium_id: _condominiumId, ...fields } = parsed.data;
  void _condominiumId;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominium_council_members")
    .update(fields)
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao atualizar conselheiro", {
      organizationId: session.organization.id,
      id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível atualizar o conselheiro." };
  }

  return { ok: true, data };
}

export async function softDeleteCouncilMember(
  id: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para remover conselheiros.",
    };
  }

  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from("condominium_council_members")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao remover conselheiro", {
      organizationId: session.organization.id,
      id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível remover o conselheiro." };
  }

  return { ok: true, data: null };
}

export async function updateCondominiumSindico(
  rawInput: SindicoUpdateInput,
): Promise<ServiceResult<CondominiumRow>> {
  const session = await getCurrentSessionContext();
  if (!session) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }
  if (!MANAGER_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem permissão para alterar o síndico.",
    };
  }

  const parsed = sindicoUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do síndico inválidos.",
    };
  }

  const { condominium_id, ...fields } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("condominiums")
    .update(fields)
    .eq("id", condominium_id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao atualizar síndico do condomínio", {
      organizationId: session.organization.id,
      condominiumId: condominium_id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível atualizar o síndico." };
  }

  invalidateCondominiumCache(session.organization.id);
  return { ok: true, data };
}
