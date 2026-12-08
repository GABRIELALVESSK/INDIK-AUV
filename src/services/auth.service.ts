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

export async function getCurrentSessionContext(): Promise<SessionContext | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .is("deleted_at", null)
    .eq("active", true)
    .single();

  if (profileError || !profile) {
    logger.warn("Usuário autenticado sem perfil ativo vinculado", {
      userId: user.id,
      error: profileError?.message,
    });
    return null;
  }

  const { data: organization, error: orgError } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", profile.organization_id)
    .is("deleted_at", null)
    .single();

  if (orgError || !organization) {
    logger.warn("Organização do perfil não encontrada", {
      userId: user.id,
      organizationId: profile.organization_id,
      error: orgError?.message,
    });
    return null;
  }

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile,
    organization,
  };
}
