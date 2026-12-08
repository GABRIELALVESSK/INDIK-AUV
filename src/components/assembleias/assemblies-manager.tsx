"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { AssemblyRow } from "@/src/services/operations.service";
import { createAssemblyAction } from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

export function AssembliesManager({
  initialItems,
  condominiums,
}: {
  initialItems: AssemblyRow[];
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
      const res = await createAssemblyAction(fd);
      if (!res.ok || !res.data) {
        setFeedback(res.error ?? "Erro ao registrar assembleia.");
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setItems((prev) =>
        [...prev, { ...res.data!, condominium_name: condo?.name ?? "-" }].sort(
          (a, b) => a.assembly_date.localeCompare(b.assembly_date),
        ),
      );
      form.reset();
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Agendar Assembleia (AGO / AGE)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="as-condo">Condomínio</Label>
              <select id="as-condo" name="condominium_id" required className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">Selecione...</option>
                {condominiums.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-type">Tipo</Label>
              <select id="as-type" name="type" defaultValue="AGO" className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="AGO">AGO (Ordinária)</option>
                <option value="AGE">AGE (Extraordinária)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-status">Status</Label>
              <select id="as-status" name="status" defaultValue="agendada" className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="agendada">Agendada</option>
                <option value="convocada">Convocada</option>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-notice">Prazo Edital / Convocação</Label>
              <Input id="as-notice" name="notice_deadline" type="date" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-date">Data da Assembleia</Label>
              <Input id="as-date" name="assembly_date" type="date" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="as-notes">Pauta / Observações</Label>
              <Input id="as-notes" name="notes" placeholder="Ex.: Previsão orçamentária" />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="h-4 w-4" />
                Agendar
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
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Prazo Edital</th>
                  <th className="px-4 py-3">Data Assembleia</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Nenhuma assembleia agendada.
                    </td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.condominium_name}
                        {row.notes && <div className="text-xs font-normal text-slate-500">{row.notes}</div>}
                      </td>
                      <td className="px-4 py-3"><Badge>{row.type}</Badge></td>
                      <td className="px-4 py-3">{formatDateBR(`${row.notice_deadline}T12:00:00Z`)}</td>
                      <td className="px-4 py-3 font-medium">{formatDateBR(`${row.assembly_date}T12:00:00Z`)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={row.status === "realizada" ? "success" : row.status === "cancelada" ? "muted" : "default"}>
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
