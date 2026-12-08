import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { Database } from "@/src/lib/database.types";
import {
  notificationRuleSchema,
  type NotificationRuleInput,
} from "@/src/schemas/operations.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { logger } from "@/src/lib/logger";

export type NotificationRuleRow =
  Database["public"]["Tables"]["notification_rules"]["Row"];

export async function listNotificationRules(): Promise<
  ServiceResult<NotificationRuleRow[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("notification_rules")
    .select("*")
    .is("deleted_at", null)
    .order("event_type", { ascending: true });

  if (error) {
    logger.error("Erro ao listar regras de aviso", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as regras de aviso." };
  }

  return { ok: true, data: data ?? [] };
}

export async function upsertNotificationRule(
  rawInput: NotificationRuleInput,
): Promise<ServiceResult<NotificationRuleRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (session.profile.role !== "admin") {
    return {
      ok: false,
      error: "Apenas administradores podem editar regras de aviso.",
    };
  }

  const parsed = notificationRuleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Regra inválida.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("notification_rules")
    .select("id")
    .eq("event_type", parsed.data.event_type)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("notification_rules")
      .update({
        days_before: parsed.data.days_before,
        target_role: parsed.data.target_role,
        active: parsed.data.active,
      })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) {
      logger.error("Erro ao atualizar regra de aviso", { error: error.message });
      return { ok: false, error: "Não foi possível atualizar a regra." };
    }
    return { ok: true, data };
  }

  const { data, error } = await supabase
    .from("notification_rules")
    .insert({
      organization_id: session.organization.id,
      created_by: session.userId,
      ...parsed.data,
    })
    .select("*")
    .single();

  if (error) {
    logger.error("Erro ao criar regra de aviso", { error: error.message });
    return { ok: false, error: "Não foi possível salvar a regra de aviso." };
  }
  return { ok: true, data };
}
