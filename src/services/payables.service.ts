import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { Database } from "@/src/lib/database.types";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type PayableWithCondo = Database["public"]["Tables"]["payables"]["Row"] & {
  condominium_name: string;
};

const FINANCE_ROLES = new Set(["admin", "gestor"]);

export async function listPayables(): Promise<ServiceResult<PayableWithCondo[]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!FINANCE_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Seu perfil não tem acesso a Contas a Pagar.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("payables")
    .select("*, condominiums(name)")
    .is("deleted_at", null)
    .order("due_date", { ascending: true });

  if (error) {
    logger.error("Erro ao listar contas a pagar", { error: error.message });
    return { ok: false, error: "Não foi possível carregar contas a pagar." };
  }

  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      ...r,
      amount: Number(r.amount),
      condominium_name:
        (r.condominiums as unknown as { name: string } | null)?.name ?? "-",
    })),
  };
}

export async function approvePayable(
  id: string,
): Promise<ServiceResult<Database["public"]["Tables"]["payables"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!FINANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Apenas gestores e administradores aprovam contas." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("payables")
    .update({ status: "aprovado", approved_by: session.userId })
    .eq("id", id)
    .eq("status", "pendente")
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao aprovar conta", { id, error: error.message });
    return { ok: false, error: "Não foi possível aprovar esta conta." };
  }
  return { ok: true, data };
}

export async function markPayablePaid(
  id: string,
  paidOn: string,
): Promise<ServiceResult<Database["public"]["Tables"]["payables"]["Row"]>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!FINANCE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para dar baixa." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("payables")
    .update({
      status: "pago",
      paid_on: paidOn,
      approved_by: session.userId,
    })
    .eq("id", id)
    .in("status", ["pendente", "aprovado"])
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao dar baixa na conta", { id, error: error.message });
    return { ok: false, error: "Não foi possível registrar o pagamento." };
  }
  return { ok: true, data };
}
