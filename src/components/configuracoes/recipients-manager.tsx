"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ReportRecipientRow } from "@/src/services/report.service";
import {
  addRecipientAction,
  removeRecipientAction,
} from "@/app/(dashboard)/configuracoes/actions";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface RecipientsManagerProps {
  initialRecipients: ReportRecipientRow[];
}

export function RecipientsManager({
  initialRecipients,
}: RecipientsManagerProps) {
  const [recipients, setRecipients] = useState(initialRecipients);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setErrorMsg(null);

    startTransition(async () => {
      const res = await addRecipientAction(formData);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao adicionar destinatário.");
        return;
      }
      setRecipients((prev) =>
        [...prev, res.data!].sort((a, b) => a.name.localeCompare(b.name)),
      );
      form.reset();
    });
  }

  function handleRemove(id: string) {
    startTransition(async () => {
      const res = await removeRecipientAction(id);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao remover destinatário.");
        return;
      }
      setRecipients((prev) => prev.filter((r) => r.id !== id));
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Destinatários Adicionais do Relatório Diário
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-500">
            Todos os usuários ativos com perfil <strong>Gestor</strong> já
            recebem automaticamente. Adicione aqui outros e-mails que também
            devem receber o resumo diário das 18h.
          </p>

          <form
            onSubmit={handleAdd}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <div className="space-y-1">
              <Label htmlFor="rec-name">Nome</Label>
              <Input
                id="rec-name"
                name="name"
                placeholder="Ex.: Diretoria"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rec-email">E-mail</Label>
              <Input
                id="rec-email"
                name="email"
                type="email"
                placeholder="diretoria@empresa.com.br"
                required
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={isPending}>
                <Plus className="h-4 w-4" />
                Adicionar
              </Button>
            </div>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
            {recipients.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">
                Nenhum destinatário adicional cadastrado.
              </p>
            ) : (
              recipients.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">{rec.name}</p>
                    <p className="text-xs text-slate-500">{rec.email}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemove(rec.id)}
                    disabled={isPending}
                    title="Remover"
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
