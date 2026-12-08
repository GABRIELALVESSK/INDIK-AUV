"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, FolderOpen, Lock, Plus } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type {
  DocumentWithCondo,
  TriageBatchRow,
} from "@/src/services/triage.service";
import {
  addDocumentAction,
  closeBatchAction,
  openDailyBatchAction,
} from "@/app/(dashboard)/triagem/actions";
import {
  DOCUMENT_TYPE_LABELS,
  TRIAGE_DOCUMENT_TYPES,
} from "@/src/schemas/triage.schema";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface TriageManagerProps {
  todayDate: string;
  initialBatch: TriageBatchRow | null;
  initialDocuments: DocumentWithCondo[];
  condominiums: CondominiumRow[];
  canEdit: boolean;
}

export function TriageManager({
  todayDate,
  initialBatch,
  initialDocuments,
  condominiums,
  canEdit,
}: TriageManagerProps) {
  const [batch, setBatch] = useState<TriageBatchRow | null>(initialBatch);
  const [documents, setDocuments] =
    useState<DocumentWithCondo[]>(initialDocuments);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const totalAmount = documents.reduce(
    (acc, item) => acc + Number(item.amount),
    0,
  );

  function handleOpenBatch() {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await openDailyBatchAction(todayDate);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao abrir lote do dia.");
        return;
      }
      setBatch(res.data);
      setSuccessMsg("Lote do dia aberto. Já é possível lançar documentos.");
    });
  }

  function handleAddDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!batch) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("triage_batch_id", batch.id);

    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await addDocumentAction(formData);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao registrar documento.");
        return;
      }

      const condo = condominiums.find(
        (c) => c.id === res.data!.condominium_id,
      );
      const added: DocumentWithCondo = {
        ...res.data,
        amount: Number(res.data.amount),
        condominium_name: condo?.name ?? "Condomínio",
      };

      setDocuments((prev) =>
        [...prev, added].sort((a, b) => a.due_date.localeCompare(b.due_date)),
      );
      form.reset();
      setSuccessMsg(
        Number(added.amount) > 0
          ? "Documento registrado e conta a pagar pendente gerada automaticamente."
          : "Documento registrado no lote.",
      );
    });
  }

  function handleCloseBatch() {
    if (!batch) return;
    if (
      !window.confirm(
        "Deseja fechar o lote de hoje? Após fechado, não será possível lançar novos itens.",
      )
    ) {
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await closeBatchAction(batch.id);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Não foi possível fechar o lote.");
        return;
      }
      setBatch(res.data);
      setSuccessMsg("Lote fechado com sucesso.");
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>
              Lote de {formatDateBR(`${todayDate}T12:00:00Z`)}
            </CardTitle>
            <p className="mt-1 text-sm text-slate-500">
              {batch
                ? `Documentos: ${documents.length} · Soma: ${formatCurrencyBRL(totalAmount)}`
                : "Nenhum lote aberto para hoje."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {batch && (
              <Badge variant={batch.status === "aberto" ? "success" : "muted"}>
                {batch.status === "aberto" ? "Lote Aberto" : "Lote Fechado"}
              </Badge>
            )}

            {!batch && canEdit && (
              <Button onClick={handleOpenBatch} disabled={isPending}>
                <FolderOpen className="h-4 w-4" />
                Abrir Lote do Dia
              </Button>
            )}

            {batch?.status === "aberto" && canEdit && (
              <Button
                variant="outline"
                onClick={handleCloseBatch}
                disabled={isPending || documents.length === 0}
              >
                <Lock className="h-4 w-4" />
                Fechar Lote
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {batch?.status === "aberto" && canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Recebimento do Malote do Dia
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleAddDocument}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input type="hidden" name="received_on" value={todayDate} />

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="condominium_id">Condomínio</Label>
                <select
                  id="condominium_id"
                  name="condominium_id"
                  required
                  className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  <option value="">Selecione o condomínio...</option>
                  {condominiums
                    .filter((c) => c.active)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amount">Valor (R$)</Label>
                <Input
                  id="amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="due_date">Vencimento</Label>
                <Input
                  id="due_date"
                  name="due_date"
                  type="date"
                  min={todayDate}
                  defaultValue={todayDate}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="type">Tipo</Label>
                <select
                  id="type"
                  name="type"
                  defaultValue="boleto"
                  required
                  className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  {TRIAGE_DOCUMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {DOCUMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="notes">Observação (opcional)</Label>
                <Input
                  id="notes"
                  name="notes"
                  placeholder="Ex.: Conta de água, manutenção, boleto vencido..."
                />
              </div>

              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  {isPending ? "Salvando..." : "Lançar Documento"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-4 py-3">Contas a Pagar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {documents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Nenhum documento lançado neste lote.
                    </td>
                  </tr>
                ) : (
                  documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {doc.condominium_name}
                        {doc.notes && (
                          <div className="text-xs font-normal text-slate-500">
                            {doc.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge>{DOCUMENT_TYPE_LABELS[doc.type]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-900">
                        {formatDateBR(`${doc.due_date}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900">
                        {formatCurrencyBRL(doc.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={doc.amount > 0 ? "success" : "muted"}>
                          {doc.amount > 0 ? "Enviado (Pendente)" : "Sem valor"}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {documents.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-slate-700">
                      Total de documentos: {documents.length}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      Soma:
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {formatCurrencyBRL(totalAmount)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
