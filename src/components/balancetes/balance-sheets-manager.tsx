"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { BalanceSheetRow } from "@/src/services/operations.service";
import { saveBalanceSheetAction } from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

export function BalanceSheetsManager({
  initialItems,
  condominiums,
}: {
  initialItems: BalanceSheetRow[];
  condominiums: CondominiumRow[];
}) {
  const [items, setItems] = useState(initialItems);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveBalanceSheetAction(fd);
      if (!res.ok || !res.data) {
        setFeedback(res.error ?? "Erro ao salvar balancete.");
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const next: BalanceSheetRow = {
        ...res.data,
        condominium_name: condo?.name ?? "-",
      };
      setItems((prev) => {
        const exists = prev.some((p) => p.id === next.id);
        return exists
          ? prev.map((p) => (p.id === next.id ? next : p))
          : [next, ...prev];
      });
      form.reset();
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registrar / Atualizar Balancete (sem anexo)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bs-condo">Condomínio</Label>
              <select id="bs-condo" name="condominium_id" required className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Selecione...</option>
                {condominiums.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-month">Mês Ref.</Label>
              <Input id="bs-month" name="reference_month" type="month" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-status">Status</Label>
              <select id="bs-status" name="status" defaultValue="pendente" className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="pendente">Pendente</option>
                <option value="recebido">Recebido</option>
                <option value="enviado">Enviado</option>
                <option value="atrasado">Atrasado</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-rec">Recebimento</Label>
              <Input id="bs-rec" name="received_on" type="date" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-due">Vencimento</Label>
              <Input id="bs-due" name="due_date" type="date" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-sent">Data de Envio</Label>
              <Input id="bs-sent" name="sent_on" type="date" />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="h-4 w-4" />
                Salvar Balancete
              </Button>
            </div>
          </form>
          {feedback && <p className="mt-3 text-sm text-red-600">{feedback}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Mês</th>
                  <th className="px-4 py-3">Recebimento</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3">Envio</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Nenhum balancete registrado.
                    </td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.condominium_name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{row.reference_month}</td>
                      <td className="px-4 py-3">{row.received_on ? formatDateBR(`${row.received_on}T12:00:00Z`) : "-"}</td>
                      <td className="px-4 py-3">{formatDateBR(`${row.due_date}T12:00:00Z`)}</td>
                      <td className="px-4 py-3">{row.sent_on ? formatDateBR(`${row.sent_on}T12:00:00Z`) : "-"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={row.status === "enviado" ? "success" : row.status === "atrasado" ? "danger" : "default"}>
                          {row.status}
                        </Badge>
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
