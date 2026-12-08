"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { loginSchema } from "@/src/schemas/auth.schema";
import { logger } from "@/src/lib/logger";

export interface LoginFormState {
  error?: string;
}

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");
  const redirectTo = String(formData.get("redirect") ?? "/");

  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Dados de acesso inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    logger.warn("Falha no login", {
      email: parsed.data.email,
      reason: error.message,
    });
    return {
      error: "E-mail ou senha inválidos. Verifique seus dados e tente novamente.",
    };
  }

  const safeRedirect = redirectTo.startsWith("/") ? redirectTo : "/";
  redirect(safeRedirect);
}

export async function logoutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
