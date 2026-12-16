"use client";

import { useState, useTransition } from "react";
import { Mail, Plus, Trash2, User } from "lucide-react";
import type { ReportRecipientRow } from "@/src/services/report.service";
import type { UserAccountRow } from "@/src/services/users.service";
import {
  addRecipientAction,
  removeRecipientAction,
} from "@/app/(dashboard)/configuracoes/actions";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface RecipientsManagerProps {
  initialRecipients: ReportRecipientRow[];
  accounts: UserAccountRow[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function RecipientsManager({
  initialRecipients,
  accounts,
}: RecipientsManagerProps) {
  const [recipients, setRecipients] = useState(initialRecipients);
  const [mode, setMode] = useState<"pessoa" | "avulso">("pessoa");
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeAccounts = accounts.filter((a) => a.active);

  function handleSelectPerson(accountId: string) {
    setSelectedPersonId(accountId);
    const acc = activeAccounts.find((a) => a.id === accountId);
    if (acc) {
      setManualName(acc.full_name);
      setManualEmail(acc.email);
    }
  }

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("name", manualName.trim());
    formData.set("email", manualEmail.trim());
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
      setSelectedPersonId("");
      setManualName("");
      setManualEmail("");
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
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ed] text-[#ea4c00] ring-1 ring-orange-200/70">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Destinatários do Relatório Diário
              </h2>
              <p className="text-[11px] text-slate-500">
                Gestores ativos recebem às 18h; adicione pessoas ou e-mails extras.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {recipients.length} extra(s)
          </span>
        </div>

        {/* Alternador Pessoa vs E-mail Avulso */}
        <div className="mt-4 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => {
              setMode("pessoa");
              setSelectedPersonId("");
              setManualName("");
              setManualEmail("");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              mode === "pessoa"
                ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Pessoa da Equipe
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("avulso");
              setSelectedPersonId("");
              setManualName("");
              setManualEmail("");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              mode === "avulso"
                ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            E-mail Avulso
          </button>
        </div>

        <form onSubmit={handleAdd} className="mt-3 space-y-2.5">
          {mode === "pessoa" ? (
            <div className="space-y-1">
              <Label htmlFor="rec-person" className="text-xs text-slate-600">
                Selecionar Pessoa
              </Label>
              <select
                id="rec-person"
                value={selectedPersonId}
                onChange={(e) => handleSelectPerson(e.target.value)}
                required
                className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-[#ea4c00] focus:outline-none"
              >
                <option value="">Escolha uma pessoa cadastrada...</option>
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.full_name} ({acc.email})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="rec-name" className="text-xs text-slate-600">
                  Nome / Setor
                </Label>
                <Input
                  id="rec-name"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Ex.: Diretoria"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rec-email" className="text-xs text-slate-600">
                  E-mail
                </Label>
                <Input
                  id="rec-email"
                  type="email"
                  value={manualEmail}
                  onChange={(e) => setManualEmail(e.target.value)}
                  placeholder="diretoria@empresa.com.br"
                  required
                />
              </div>
            </div>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isPending || !manualName || !manualEmail}
          >
            <Plus className="h-4 w-4" />
            Adicionar Destinatário
          </Button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
          {recipients.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-400">
              Nenhum destinatário adicional cadastrado.
            </p>
          ) : (
            recipients.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-orange-50/25"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-[11px] font-bold text-[#ea4c00] ring-1 ring-orange-200/70">
                    {getInitials(rec.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {rec.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {rec.email}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(rec.id)}
                  disabled={isPending}
                  title="Remover"
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
