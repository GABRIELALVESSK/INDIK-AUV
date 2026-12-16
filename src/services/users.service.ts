import { z } from "zod";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import type { AppRole } from "@/src/lib/database.types";
import { logger } from "@/src/lib/logger";

export interface UserAccountRow {
  id: string;
  full_name: string;
  email: string;
  role: AppRole;
  active: boolean;
  created_at: string;
}

const MANAGE_ROLES = new Set<AppRole>(["admin", "gestor"]);
const APP_ROLES = [
  "admin",
  "gestor",
  "operador",
  "seguros",
  "entregador",
] as const;

const createAccountSchema = z.object({
  full_name: z.string().trim().min(2, "Informe o nome completo."),
  email: z.string().trim().email("Informe um e-mail válido.").toLowerCase(),
  password: z
    .string()
    .min(6, "A senha deve ter no mínimo 6 caracteres."),
  role: z.enum(APP_ROLES).default("operador"),
});

const updateAccountSchema = z.object({
  id: z.string().uuid("ID de usuário inválido."),
  full_name: z.string().trim().min(2, "Informe o nome completo."),
  email: z.string().trim().email("Informe um e-mail válido.").toLowerCase(),
  role: z.enum(APP_ROLES),
  password: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || val.length >= 6,
      "A nova senha deve ter no mínimo 6 caracteres.",
    ),
});

export async function listUserAccounts(): Promise<
  ServiceResult<UserAccountRow[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!MANAGE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para listar contas." };
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, full_name, email, role, active, created_at")
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .order("active", { ascending: false })
    .order("full_name", { ascending: true });

  if (error) {
    logger.error("Erro ao listar contas", { error: error.message });
    return { ok: false, error: "Não foi possível carregar as contas." };
  }

  return { ok: true, data: (data ?? []) as UserAccountRow[] };
}

export async function createUserAccount(rawInput: {
  full_name: string;
  email: string;
  password: string;
  role: AppRole;
}): Promise<ServiceResult<UserAccountRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!MANAGE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para criar contas." };
  }

  const parsed = createAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da conta inválidos.",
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
    logger.error("Erro ao criar conta no Auth", { error: authErr?.message });
    return {
      ok: false,
      error: authErr?.message.toLowerCase().includes("already")
        ? "Já existe um usuário cadastrado com este e-mail."
        : "Não foi possível criar a conta.",
    };
  }

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .insert({
      id: created.user.id,
      organization_id: session.organization.id,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      role: parsed.data.role,
      active: true,
      created_by: session.userId,
    })
    .select("id, full_name, email, role, active, created_at")
    .single();

  if (profErr || !profile) {
    logger.error("Erro ao vincular perfil da conta", {
      error: profErr?.message,
    });
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: "Não foi possível salvar o perfil da conta." };
  }

  return { ok: true, data: profile as UserAccountRow };
}

export async function updateUserAccount(rawInput: {
  id: string;
  full_name: string;
  email: string;
  role: AppRole;
  password?: string;
}): Promise<ServiceResult<UserAccountRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!MANAGE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para editar contas." };
  }

  const parsed = updateAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da conta inválidos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing, error: fetchErr } = await admin
    .from("profiles")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  const authUpdate: {
    email: string;
    password?: string;
    user_metadata: { full_name: string };
  } = {
    email: parsed.data.email,
    user_metadata: { full_name: parsed.data.full_name },
  };
  if (parsed.data.password) {
    authUpdate.password = parsed.data.password;
  }

  const { error: authErr } = await admin.auth.admin.updateUserById(
    parsed.data.id,
    authUpdate,
  );

  if (authErr) {
    logger.error("Erro ao atualizar conta no Auth", {
      id: parsed.data.id,
      error: authErr.message,
    });
    return {
      ok: false,
      error: authErr.message.toLowerCase().includes("already")
        ? "Este e-mail já está em uso por outra conta."
        : "Não foi possível atualizar os dados de acesso.",
    };
  }

  const { data: updated, error: profErr } = await admin
    .from("profiles")
    .update({
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      role: parsed.data.role,
    })
    .eq("id", parsed.data.id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("id, full_name, email, role, active, created_at")
    .single();

  if (profErr || !updated) {
    logger.error("Erro ao atualizar perfil", {
      id: parsed.data.id,
      error: profErr?.message,
    });
    return { ok: false, error: "Não foi possível atualizar o perfil." };
  }

  return { ok: true, data: updated as UserAccountRow };
}

export async function toggleUserAccountActive(
  id: string,
  active: boolean,
): Promise<ServiceResult<UserAccountRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!MANAGE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para alterar status de contas." };
  }
  if (id === session.userId && !active) {
    return { ok: false, error: "Você não pode inativar sua própria conta." };
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error: profErr } = await admin
    .from("profiles")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .select("id, full_name, email, role, active, created_at")
    .single();

  if (profErr || !updated) {
    logger.error("Erro ao alterar status da conta", {
      id,
      error: profErr?.message,
    });
    return { ok: false, error: "Não foi possível alterar o status da conta." };
  }

  const { error: authErr } = await admin.auth.admin.updateUserById(id, {
    ban_duration: active ? "none" : "876000h",
  });
  if (authErr) {
    logger.warn("Aviso ao atualizar ban_duration no Auth", {
      id,
      error: authErr.message,
    });
  }

  return { ok: true, data: updated as UserAccountRow };
}

export async function deleteUserAccount(
  id: string,
): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!MANAGE_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para excluir contas." };
  }
  if (id === session.userId) {
    return { ok: false, error: "Você não pode excluir sua própria conta." };
  }

  const admin = createSupabaseAdminClient();
  const { data: target, error: fetchErr } = await admin
    .from("profiles")
    .select("id, email")
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr || !target) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  const { error: profErr } = await admin
    .from("profiles")
    .update({
      active: false,
      deleted_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  if (profErr) {
    logger.error("Erro ao excluir perfil", { id, error: profErr.message });
    return { ok: false, error: "Não foi possível excluir o usuário." };
  }

  // Bloqueia acesso no Auth e libera o e-mail original para eventual recadastro
  const archivedEmail = `deleted_${Date.now()}_${target.email}`;
  const { error: authErr } = await admin.auth.admin.updateUserById(id, {
    email: archivedEmail,
    ban_duration: "876000h",
  });
  if (authErr) {
    logger.warn("Aviso ao arquivar usuário no Auth", {
      id,
      error: authErr.message,
    });
  }

  return { ok: true, data: null };
}

const changeOwnPasswordSchema = z
  .object({
    password: z
      .string()
      .min(6, "A nova senha deve ter no mínimo 6 caracteres.")
      .max(128, "A senha é muito longa."),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "As senhas não coincidem.",
    path: ["confirmPassword"],
  });

export async function changeOwnPassword(rawInput: {
  password: string;
  confirmPassword: string;
}): Promise<ServiceResult<null>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const parsed = changeOwnPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Senha inválida.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    logger.error("Erro ao alterar própria senha", {
      userId: session.userId,
      error: error.message,
    });
    return { ok: false, error: "Não foi possível alterar a sua senha." };
  }

  return { ok: true, data: null };
}
