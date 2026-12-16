"use client";

import { useState, useTransition } from "react";
import { Plus, Truck } from "lucide-react";
import type { CourierOption } from "@/src/services/shipments.service";
import { createCourierAction } from "@/app/(dashboard)/configuracoes/actions";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CouriersManager({
  initialCouriers,
}: {
  initialCouriers: CourierOption[];
}) {
  const [couriers, setCouriers] = useState(initialCouriers);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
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
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Formulário Bento à esquerda */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 xl:col-span-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ed] text-[#ea4c00] ring-1 ring-orange-200/70">
            <Truck className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Novo Entregador (Expedição PWA)
            </h2>
            <p className="text-[11px] text-slate-500">
              Acesso exclusivo às entregas atribuídas pelo celular.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="c-name" className="text-xs text-slate-600">
              Nome completo
            </Label>
            <Input
              id="c-name"
              name="full_name"
              placeholder="Ex.: João Motoboy"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-email" className="text-xs text-slate-600">
              E-mail de acesso
            </Label>
            <Input
              id="c-email"
              name="email"
              type="email"
              placeholder="joao@indik.com.br"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-pass" className="text-xs text-slate-600">
              Senha inicial
            </Label>
            <Input
              id="c-pass"
              name="password"
              type="password"
              minLength={6}
              placeholder="Mín. 6 dígitos"
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={isPending}>
            <Plus className="h-4 w-4" />
            {isPending ? "Cadastrando..." : "Cadastrar Entregador"}
          </Button>
        </form>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={
              feedback.type === "error"
                ? "mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                : "mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
            }
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Lista Bento à direita */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 xl:col-span-7">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Equipe de Entregadores
            </h2>
            <p className="text-[11px] text-slate-500">
              Profissionais habilitados para rotas de entrega e retirada
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {couriers.length} ativo(s)
          </span>
        </div>

        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
          {couriers.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              Nenhum entregador cadastrado ainda.
            </p>
          ) : (
            couriers.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-orange-50/25"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-xs font-bold text-[#ea4c00] ring-1 ring-orange-200/70">
                    {getInitials(c.full_name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 sm:text-sm">
                      {c.full_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {c.email}
                    </p>
                  </div>
                </div>
                <Badge variant={c.role === "entregador" ? "default" : "muted"}>
                  {c.role}
                </Badge>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
