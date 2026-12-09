"use client";

import { useState, useTransition } from "react";
import { Plus, Truck } from "lucide-react";
import type { CourierOption } from "@/src/services/shipments.service";
import { createCourierAction } from "@/app/(dashboard)/configuracoes/actions";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

export function CouriersManager({
  initialCouriers,
}: {
  initialCouriers: CourierOption[];
}) {
  const [couriers, setCouriers] = useState(initialCouriers);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await createCourierAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao cadastrar entregador.",
        });
        return;
      }
      setCouriers((prev) =>
        [...prev, res.data!].sort((a, b) =>
          a.full_name.localeCompare(b.full_name),
        ),
      );
      form.reset();
      setFeedback({
        type: "ok",
        text: "Entregador cadastrado! Ele já pode acessar o PWA pelo celular e aparece na Expedição.",
      });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4 text-[#ea4c00]" />
          Entregadores (Expedição PWA)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-neutral-500">
          Cadastre os entregadores da equipe. Eles entram no PWA pelo celular e
          enxergam apenas as entregas atribuídas a eles.
        </p>

        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="c-name">Nome</Label>
            <Input id="c-name" name="full_name" placeholder="Ex.: João Motoboy" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-email">E-mail de acesso</Label>
            <Input id="c-email" name="email" type="email" placeholder="joao@indik.com.br" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-pass">Senha inicial</Label>
            <Input id="c-pass" name="password" type="password" minLength={6} placeholder="Mín. 6 dígitos" required />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={isPending}>
              <Plus className="h-4 w-4" />
              Cadastrar
            </Button>
          </div>
        </form>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={
              feedback.type === "error"
                ? "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                : "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            }
          >
            {feedback.text}
          </div>
        )}

        <div className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
          {couriers.length === 0 ? (
            <p className="p-4 text-sm text-neutral-500">
              Nenhum entregador cadastrado ainda.
            </p>
          ) : (
            couriers.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-neutral-900">{c.full_name}</p>
                  <p className="text-xs text-neutral-500">{c.email}</p>
                </div>
                <Badge variant={c.role === "entregador" ? "default" : "muted"}>
                  {c.role}
                </Badge>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
