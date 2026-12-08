"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, CheckCheck } from "lucide-react";
import type { PayableWithCondo } from "@/src/services/payables.service";
import {
  approvePayableAction,
  payPayableAction,
} from "@/app/(dashboard)/contas-a-pagar/actions";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";

export function PayablesManager({
  initialItems,
}: {
  initialItems: PayableWithCondo[];
}) {
  const [items, setItems] = useState(initialItems);
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [period, setPeriod] = useState<"todos" | "semana" | "mes">("todos");
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const now = new Date();
    const weekLimit = new Date(now.getTime() + 7 * 86400_000)
      .toISOString()
      .slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    return items.filter((item) => {
      if (statusFilter !== "todos" && item.status !== statusFilter) return false;
      if (period === "semana" && item.due_date > weekLimit) return false;
      if (period === "mes" && !item.due_date.startsWith(monthPrefix)) return false;
      return true;
    });
  }, [items, statusFilter, period]);

  const totalOpen = filtered
    .filter((i) => i.status === "pendente" || i.status === "aprovado")
    .reduce((acc, i) => acc + Number(i.amount), 0);

  function handleApprove(id: string) {
    startTransition(async () => {
      const res = await approvePayableAction(id);
      if (res.ok && res.data) {
        setItems((prev) =>
          prev.map((i) => (i.id === id ? { ...i, status: res.data!.status } : i)),
        );
      }
    });
  }

  function handlePay(id: string) {
    startTransition(async () => {
      const res = await payPayableAction(id);
      if (res.ok && res.data) {
        setItems((prev) =>
          prev.map((i) =>
            i.id === id
              ? { ...i, status: res.data!.status, paid_on: res.data!.paid_on }
              : i,
          ),
        );
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total em Aberto (filtro)</CardDescription>
            <CardTitle className="text-2xl font-mono">
              {formatCurrencyBRL(totalOpen)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Itens Listados</CardDescription>
            <CardTitle className="text-2xl">{filtered.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Visão por Período</CardDescription>
            <div className="flex gap-1.5 pt-1">
              {(["todos", "semana", "mes"] as const).map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={period === p ? "default" : "outline"}
                  onClick={() => setPeriod(p)}
                >
                  {p === "todos" ? "Todos" : p === "semana" ? "7 dias" : "Mês"}
                </Button>
              ))}
            </div>
          </CardHeader>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {["todos", "pendente", "aprovado", "pago"].map((st) => (
          <Button
            key={st}
            size="sm"
            variant={statusFilter === st ? "default" : "outline"}
            onClick={() => setStatusFilter(st)}
          >
            {st.charAt(0).toUpperCase() + st.slice(1)}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma conta encontrada para este filtro.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.condominium_name}
                      </td>
                      <td className="px-4 py-3">
                        {formatDateBR(`${row.due_date}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatCurrencyBRL(row.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            row.status === "pago"
                              ? "success"
                              : row.status === "aprovado"
                                ? "default"
                                : "danger"
                          }
                        >
                          {row.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {row.status === "pendente" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleApprove(row.id)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Aprovar
                            </Button>
                          )}
                          {(row.status === "pendente" ||
                            row.status === "aprovado") && (
                            <Button
                              size="sm"
                              disabled={isPending}
                              onClick={() => handlePay(row.id)}
                            >
                              <CheckCheck className="h-3.5 w-3.5" />
                              Dar Baixa
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
