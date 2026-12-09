import { cache } from "react";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type { AppRole, Database } from "@/src/lib/database.types";
import { logger } from "@/src/lib/logger";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type OrganizationRow = Database["public"]["Tables"]["organizations"]["Row"];

export interface SessionContext {
  userId: string;
  email: string;
  profile: ProfileRow;
  organization: OrganizationRow;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  operador: "Operador",
  seguros: "Seguros",
  entregador: "Entregador",
};

/**
 * Deduplicado por requisição via React.cache() e com join único (profiles + organizations)
 * para evitar múltiplas viagens de rede ao Supabase a cada troca de aba.
 */
export const getCurrentSessionContext = cache(
  async (): Promise<SessionContext | null> => {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return null;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("*, organizations(*)")
      .eq("id", user.id)
      .is("deleted_at", null)
      .eq("active", true)
      .single();

    if (error || !data) {
      logger.warn("Usuário autenticado sem perfil ativo vinculado", {
        userId: user.id,
        error: error?.message,
      });
      return null;
    }

    const org = data.organizations as unknown as OrganizationRow | null;
    if (!org || org.deleted_at) {
      logger.warn("Organização do perfil não encontrada", {
        userId: user.id,
        organizationId: data.organization_id,
      });
      return null;
    }

    const profile: ProfileRow = {
      id: data.id,
      organization_id: data.organization_id,
      full_name: data.full_name,
      email: data.email,
      role: data.role,
      active: data.active,
      created_at: data.created_at,
      updated_at: data.updated_at,
      created_by: data.created_by,
      deleted_at: data.deleted_at,
    };

    return {
      userId: user.id,
      email: user.email ?? profile.email,
      profile,
      organization: org,
    };
  },
);
