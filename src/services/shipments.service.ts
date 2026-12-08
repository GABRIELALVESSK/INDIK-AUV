import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { Database } from "@/src/lib/database.types";
import {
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
  };

const DISPATCH_ROLES = new Set(["admin", "gestor", "operador"]);

export async function listShipments(): Promise<
  ServiceResult<ShipmentWithCondo[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("shipments")
    .select("*, condominiums(name, address)")
    .is("deleted_at", null)
    .order("sent_on", { ascending: false })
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
      description: parsed.data.description,
      sent_on: parsed.data.sent_on,
      assigned_to: parsed.data.assigned_to ?? session.userId,
      status: "em_rota",
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao registrar envio", { error: error.message });
    return { ok: false, error: "Não foi possível criar a entrega." };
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
