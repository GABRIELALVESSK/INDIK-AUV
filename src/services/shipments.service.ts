import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import type { Database } from "@/src/lib/database.types";
import {
  courierCreateSchema,
  shipmentCreateSchema,
  shipmentDeliverSchema,
  type ShipmentCreateInput,
  type ShipmentDeliverInput,
} from "@/src/schemas/operations.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type ShipmentWithCondo =
  Database["public"]["Tables"]["shipments"]["Row"] & {
    condominium_name: string;
    condominium_address: string;
    assigned_name: string | null;
  };

export interface CourierOption {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

const DISPATCH_ROLES = new Set(["admin", "gestor", "operador"]);
const DELETE_ROLES = new Set(["admin", "gestor"]);

export async function listCouriers(): Promise<ServiceResult<CourierOption[]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  // Usa admin client filtrado pela própria org para que operador também possa escolher o entregador
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, full_name, email, role")
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .eq("active", true)
    .in("role", ["entregador", "operador", "admin", "gestor"])
    .order("full_name", { ascending: true });

  if (error) {
    logger.error("Erro ao listar entregadores", { error: error.message });
    return { ok: false, error: "Não foi possível carregar os entregadores." };
  }

  return { ok: true, data: data ?? [] };
}

export async function createCourier(rawInput: {
  full_name: string;
  email: string;
  password: string;
}): Promise<ServiceResult<CourierOption>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (session.profile.role !== "admin") {
    return { ok: false, error: "Apenas administradores cadastram entregadores." };
  }

  const parsed = courierCreateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do entregador inválidos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.full_name },
  });

  if (authErr || !created.user) {
    logger.error("Erro ao criar entregador no Auth", {
      error: authErr?.message,
    });
    return {
      ok: false,
      error:
        authErr?.message.includes("already")
          ? "Já existe um usuário cadastrado com este e-mail."
          : "Não foi possível cadastrar o entregador.",
    };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    id: created.user.id,
    organization_id: session.organization.id,
    full_name: parsed.data.full_name,
    email: parsed.data.email,
    role: "entregador",
    active: true,
    created_by: session.userId,
  });

  if (profErr) {
    logger.error("Erro ao vincular perfil do entregador", {
      error: profErr.message,
    });
    return { ok: false, error: "Não foi possível vincular o entregador." };
  }

  return {
    ok: true,
    data: {
      id: created.user.id,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      role: "entregador",
    },
  };
}

export async function listShipments(): Promise<
  ServiceResult<ShipmentWithCondo[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const [supabase, couriersRes] = await Promise.all([
    createSupabaseServerClient(),
    listCouriers(),
  ]);

  const courierMap = new Map<string, string>();
  for (const c of couriersRes.data ?? []) {
    courierMap.set(c.id, c.full_name);
  }

  const { data, error } = await supabase
    .from("shipments")
    .select("*, condominiums(name, address)")
    .is("deleted_at", null)
    .order("sent_on", { ascending: false })
    .order("scheduled_time", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    logger.error("Erro ao listar expedições", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as entregas." };
  }

  return {
    ok: true,
    data: (data ?? []).map((r) => {
      const condo = r.condominiums as unknown as {
        name: string;
        address: string;
      } | null;
      return {
        ...r,
        condominium_name: condo?.name ?? "-",
        condominium_address: condo?.address ?? "-",
        assigned_name: r.assigned_to ? (courierMap.get(r.assigned_to) ?? null) : null,
      };
    }),
  };
}

export async function createShipment(
  rawInput: ShipmentCreateInput,
): Promise<ServiceResult<Database["public"]["Tables"]["shipments"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DISPATCH_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para criar envios." };
  }

  const parsed = shipmentCreateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do envio inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("shipments")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      condominium_id: parsed.data.condominium_id,
      operation_type: parsed.data.operation_type,
      description: parsed.data.description,
      notes: parsed.data.notes ?? null,
      sent_on: parsed.data.sent_on,
      scheduled_time: parsed.data.scheduled_time ?? null,
      assigned_to: parsed.data.assigned_to ?? session.userId,
      status: "em_rota",
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao registrar envio", { error: error.message });
    return {
      ok: false,
      error: "Não foi possível criar a tarefa de expedição. Verifique se a migration 00010 foi aplicada.",
    };
  }
  return { ok: true, data };
}

export async function confirmShipmentDelivery(
  rawInput: ShipmentDeliverInput,
): Promise<ServiceResult<Database["public"]["Tables"]["shipments"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const parsed = shipmentDeliverSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados de baixa inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("shipments")
    .update({
      status: "entregue",
      receiver_name: parsed.data.receiver_name,
      delivered_at: parsed.data.delivered_at,
      delivered_by: session.userId,
    })
    .eq("id", parsed.data.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao dar baixa na entrega", {
      id: parsed.data.id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível confirmar a entrega." };
  }
  return { ok: true, data };
}

export async function softDeleteShipment(
  id: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DELETE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Apenas administradores e gestores podem excluir lançamentos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("shipments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null);

  if (error) {
    logger.error("Erro ao excluir lançamento de expedição", {
      id,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível excluir o lançamento." };
  }
  return { ok: true, data: null };
}
