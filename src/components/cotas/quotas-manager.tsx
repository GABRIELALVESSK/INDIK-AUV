"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { QuotaRow } from "@/src/services/operations.service";
import { saveQuotaAction } from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

export function QuotasManager({
  initialItems,
  condominiums,
}: {
  initialItems: QuotaRow[];
  condominiums: CondominiumRow[];
}) {
  const [items, setItems] = useState(initialItems);
  const [onlyPending, setOnlyPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const visible = onlyPending
    ? items.filter((i) => i.status !== "completo")
    : items;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await saveQuotaAction(fd);
      if (!res.ok || !res.data) {
        setFeedback(res.error ?? "Erro ao salvar cota.");
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const next: QuotaRow = {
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
          <CardTitle className="text-base">Registrar / Atualizar Cota Mensal</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="q-condo">Condomínio</Label>
              <select id="q-condo" name="condominium_id" required className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Selecione...</option>
                {condominiums.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-month">Mês Ref.</Label>
              <Input id="q-month" name="reference_month" type="month" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-exp">Qtd. Esperada</Label>
              <Input id="q-exp" name="expected_qty" type="number" min="0" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-rec">Qtd. Recebida</Label>
              <Input id="q-rec" name="received_qty" type="number" min="0" defaultValue="0" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-due">Vencimento</Label>
              <Input id="q-due" name="due_date" type="date" required />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="q-notes">Observação</Label>
              <Input id="q-notes" name="notes" placeholder="Ex.: Gráfica entregou parcial" />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="h-4 w-4" />
                Salvar
              </Button>
            </div>
          </form>
          {feedback && <p className="mt-3 text-sm text-red-600">{feedback}</p>}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)}
          />
          Mostrar apenas pendências / parciais
        </label>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Mês</th>
                  <th className="px-4 py-3">Esperada / Recebida</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visible.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Nenhum registro encontrado.
                    </td>
                  </tr>
                ) : (
                  visible.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.condominium_name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{row.reference_month}</td>
                      <td className="px-4 py-3">{row.received_qty} / {row.expected_qty}</td>
                      <td className="px-4 py-3">{formatDateBR(`${row.due_date}T12:00:00Z`)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={row.status === "completo" ? "success" : row.status === "parcial" ? "default" : "danger"}>
                          {row.status === "completo" ? "Completo" : row.status === "parcial" ? "Parcial" : "Pendente"}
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
