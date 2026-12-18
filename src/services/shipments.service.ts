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
    route_name: string | null;
  };

export interface DeliveryRouteStopOption {
  id: string;
  condominium_id: string;
  condominium_name: string;
  stop_order: number;
  scheduled_time: string;
}

export interface DeliveryRouteWithStops {
  id: string;
  name: string;
  default_courier_name: string | null;
  stops: DeliveryRouteStopOption[];
}

export interface CourierOption {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

const DISPATCH_ROLES = new Set(["admin", "gestor", "operador"]);
const DELETE_ROLES = new Set(["admin", "gestor"]);

export async function listDeliveryRoutes(): Promise<
  ServiceResult<DeliveryRouteWithStops[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const [{ data: routes, error: rErr }, { data: stops, error: sErr }] =
    await Promise.all([
      supabase
        .from("delivery_routes")
        .select("*")
        .is("deleted_at", null)
        .eq("active", true)
        .order("name", { ascending: true }),
      supabase
        .from("delivery_route_stops")
        .select("*, condominiums(name)")
        .is("deleted_at", null)
        .eq("active", true)
        .order("stop_order", { ascending: true }),
    ]);

  if (rErr || sErr) {
    return { ok: true, data: [] };
  }

  const stopsByRoute = new Map<string, DeliveryRouteStopOption[]>();
  for (const s of stops ?? []) {
    const condo = s.condominiums as unknown as { name: string } | null;
    const list = stopsByRoute.get(s.route_id) ?? [];
    list.push({
      id: s.id,
      condominium_id: s.condominium_id,
      condominium_name: condo?.name ?? "-",
      stop_order: s.stop_order,
      scheduled_time: s.scheduled_time,
    });
    stopsByRoute.set(s.route_id, list);
  }

  return {
    ok: true,
    data: (routes ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      default_courier_name: r.default_courier_name,
      stops: stopsByRoute.get(r.id) ?? [],
    })),
  };
}

async function resolveDefaultCourierId(
  organizationId: string,
  routeId?: string | null,
): Promise<string | null> {
  const admin = createSupabaseAdminClient();

  let preferredName: string | null = null;
  if (routeId) {
    const { data: route } = await admin
      .from("delivery_routes")
      .select("default_courier_id, default_courier_name")
      .eq("id", routeId)
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .maybeSingle();

    if (route?.default_courier_id) return route.default_courier_id;
    preferredName = route?.default_courier_name ?? null;
  }

  const { data: couriers } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("organization_id", organizationId)
    .eq("role", "entregador")
    .eq("active", true)
    .is("deleted_at", null)
    .order("full_name", { ascending: true });

  if (!couriers || couriers.length === 0) return null;

  if (preferredName) {
    const lower = preferredName.trim().toLowerCase();
    const matched = couriers.find((c) =>
      c.full_name.toLowerCase().includes(lower),
    );
    if (matched) return matched.id;
  }

  return couriers[0]!.id;
}

export async function generateShipmentsFromRoute(params: {
  route_id: string;
  sent_on: string;
  operation_type: "entrega" | "retirada";
  description: string;
  assigned_to: string | null;
}): Promise<ServiceResult<{ created: number }>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DISPATCH_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para gerar rotas." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: stops, error: sErr } = await supabase
    .from("delivery_route_stops")
    .select("condominium_id, scheduled_time")
    .eq("route_id", params.route_id)
    .is("deleted_at", null)
    .eq("active", true)
    .order("stop_order", { ascending: true });

  if (sErr || !stops || stops.length === 0) {
    return {
      ok: false,
      error: "Esta rota não possui condomínios cadastrados.",
    };
  }

  // Evita duplicar paradas já geradas para a mesma rota e data
  const { data: existing } = await supabase
    .from("shipments")
    .select("condominium_id")
    .eq("route_id", params.route_id)
    .eq("sent_on", params.sent_on)
    .is("deleted_at", null);

  const resolvedCourierId =
    params.assigned_to ||
    (await resolveDefaultCourierId(session.organization.id, params.route_id)) ||
    session.userId;

  const existingSet = new Set((existing ?? []).map((e) => e.condominium_id));
  const toInsert = stops
    .filter((s) => !existingSet.has(s.condominium_id))
    .map((s) => ({
      organization_id: session.organization.id,
      created_by: session.userId,
      route_id: params.route_id,
      condominium_id: s.condominium_id,
      operation_type: params.operation_type,
      description: params.description.trim() || "Retirar malote",
      sent_on: params.sent_on,
      scheduled_time: s.scheduled_time,
      assigned_to: resolvedCourierId,
      status: "em_rota" as const,
    }));

  if (toInsert.length === 0) {
    return {
      ok: true,
      data: { created: 0 },
    };
  }

  const { error: insErr } = await supabase.from("shipments").insert(toInsert);
  if (insErr) {
    logger.error("Erro ao gerar tarefas da rota", { error: insErr.message });
    return { ok: false, error: "Não foi possível gerar as paradas da rota." };
  }

  return { ok: true, data: { created: toInsert.length } };
}

export async function deleteShipmentsByRouteDate(
  routeId: string,
  sentOn: string,
): Promise<ServiceResult<{ deleted: number }>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DELETE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Apenas administradores e gestores podem excluir rotas lançadas." };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("shipments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("organization_id", session.organization.id)
    .eq("route_id", routeId)
    .eq("sent_on", sentOn)
    .is("deleted_at", null)
    .select("id");

  if (error) {
    logger.error("Erro ao excluir rota lançada", { error: error.message, routeId, sentOn });
    return { ok: false, error: "Não foi possível excluir a rota lançada." };
  }

  return { ok: true, data: { deleted: data?.length ?? 0 } };
}

export async function manualDeliverShipment(
  id: string,
  note?: string,
): Promise<ServiceResult<Database["public"]["Tables"]["shipments"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DISPATCH_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para baixa manual." };
  }

  const label = note?.trim()
    ? `Manual: ${note.trim()}`
    : `Manual (${session.profile.full_name})`;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("shipments")
    .update({
      status: "entregue",
      receiver_name: label,
      delivered_at: new Date().toISOString(),
      delivered_by: session.userId,
    })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao dar baixa manual", { error: error?.message, id });
    return { ok: false, error: "Não foi possível registrar a baixa manual." };
  }

  return { ok: true, data };
}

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

  const sorted = (data ?? []).sort((a, b) => {
    if (a.role === "entregador" && b.role !== "entregador") return -1;
    if (a.role !== "entregador" && b.role === "entregador") return 1;
    return a.full_name.localeCompare(b.full_name, "pt-BR");
  });

  return { ok: true, data: sorted };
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

  const [supabase, couriersRes, routesRes] = await Promise.all([
    createSupabaseServerClient(),
    listCouriers(),
    listDeliveryRoutes(),
  ]);

  const courierMap = new Map<string, string>();
  for (const c of couriersRes.data ?? []) {
    courierMap.set(c.id, c.full_name);
  }
  const routeMap = new Map<string, string>();
  for (const rt of routesRes.data ?? []) {
    routeMap.set(rt.id, rt.name);
  }

  const { data, error } = await supabase
    .from("shipments")
    .select("*, condominiums(name, address)")
    .is("deleted_at", null)
    .order("sent_on", { ascending: false })
    .order("scheduled_time", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(500);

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
        route_name: r.route_id ? (routeMap.get(r.route_id) ?? null) : null,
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

  const resolvedCourierId =
    parsed.data.assigned_to ||
    (await resolveDefaultCourierId(session.organization.id)) ||
    session.userId;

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
      assigned_to: resolvedCourierId,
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

export async function updateShipment(
  shipmentId: string,
  rawInput: ShipmentCreateInput,
): Promise<ServiceResult<Database["public"]["Tables"]["shipments"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!DISPATCH_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para editar envios." };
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
    .update({
      condominium_id: parsed.data.condominium_id,
      operation_type: parsed.data.operation_type,
      description: parsed.data.description,
      notes: parsed.data.notes ?? null,
      sent_on: parsed.data.sent_on,
      scheduled_time: parsed.data.scheduled_time ?? null,
      assigned_to: parsed.data.assigned_to ?? null,
    })
    .eq("id", shipmentId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao editar expedição", {
      shipmentId,
      error: error?.message,
    });
    return { ok: false, error: "Não foi possível atualizar o lançamento." };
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

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("shipments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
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
