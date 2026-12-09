"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { loginAction, type LoginFormState } from "./actions";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/src/components/ui/card";

const initialState: LoginFormState = {};

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState,
  );

  return (
    <main className="flex min-h-screen flex-col bg-white">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#ea4c00] via-[#ff6a1a] to-[#ea4c00]" />
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-neutral-200 shadow-sm">
          <CardHeader className="space-y-4 text-center">
            <div className="mx-auto flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-indik.png"
                alt="Indik Assessoria Imobiliária"
                className="h-16 w-auto object-contain"
              />
            </div>
            <CardDescription className="text-neutral-500">
              Acesse o sistema de gestão condominial com seu e-mail corporativo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@empresa.com.br"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                />
              </div>

              {state.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {state.error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isPending}>
                <Lock className="h-4 w-4" />
                {isPending ? "Entrando..." : "Entrar"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
