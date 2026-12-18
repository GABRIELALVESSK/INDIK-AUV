"use client";

import { useState, useTransition } from "react";
import { Check, Filter, Mail, Plus, Trash2, User } from "lucide-react";
import type { ReportRecipientRow } from "@/src/services/report.service";
import type { UserAccountRow } from "@/src/services/users.service";
import {
  addRecipientAction,
  removeRecipientAction,
  updateRecipientTopicsAction,
} from "@/app/(dashboard)/configuracoes/actions";
import {
  DEFAULT_RECIPIENT_TOPICS,
  EMAIL_TOPICS,
  EMAIL_TOPIC_IDS,
  normalizeRecipientTopics,
  type EmailTopic,
} from "@/src/lib/email-topics";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface RecipientsManagerProps {
  recipients: ReportRecipientRow[];
  onRecipientsChange: React.Dispatch<React.SetStateAction<ReportRecipientRow[]>>;
  accounts: UserAccountRow[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function RecipientsManager({
  recipients,
  onRecipientsChange,
  accounts,
}: RecipientsManagerProps) {
  const [mode, setMode] = useState<"pessoa" | "avulso">("pessoa");
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<EmailTopic[]>([
    ...DEFAULT_RECIPIENT_TOPICS,
  ]);
  const [topicFilter, setTopicFilter] = useState<EmailTopic | "all">("all");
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

  function toggleNewTopic(topic: EmailTopic) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  }

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("name", manualName.trim());
    formData.set("email", manualEmail.trim());
    for (const topic of selectedTopics) {
      formData.append("topics", topic);
    }
    setErrorMsg(null);

    startTransition(async () => {
      const res = await addRecipientAction(formData);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao adicionar destinatário.");
        return;
      }
      onRecipientsChange((prev) =>
        [...prev, res.data!].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setSelectedPersonId("");
      setManualName("");
      setManualEmail("");
      setSelectedTopics([...DEFAULT_RECIPIENT_TOPICS]);
    });
  }

  function handleToggleRecipientTopic(
    rec: ReportRecipientRow,
    topic: EmailTopic,
  ) {
    const current = normalizeRecipientTopics(rec.topics);
    const next = current.includes(topic)
      ? current.filter((t) => t !== topic)
      : [...current, topic];

    setErrorMsg(null);
    onRecipientsChange((prev) =>
      prev.map((r) => (r.id === rec.id ? { ...r, topics: next } : r)),
    );

    startTransition(async () => {
      const res = await updateRecipientTopicsAction(rec.id, next);
      if (!res.ok || !res.data) {
        // Reverte em caso de erro
        onRecipientsChange((prev) =>
          prev.map((r) => (r.id === rec.id ? rec : r)),
        );
        setErrorMsg(res.error ?? "Erro ao atualizar preferências de e-mail.");
        return;
      }
      onRecipientsChange((prev) =>
        prev.map((r) => (r.id === rec.id ? res.data! : r)),
      );
    });
  }

  function handleRemove(id: string) {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await removeRecipientAction(id);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao remover destinatário.");
        return;
      }
      onRecipientsChange((prev) => prev.filter((r) => r.id !== id));
    });
  }

  const filteredRecipients =
    topicFilter === "all"
      ? recipients
      : recipients.filter((r) =>
          normalizeRecipientTopics(r.topics).includes(topicFilter),
        );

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
                Destinatários de E-mail (Por Assunto)
              </h2>
              <p className="text-[11px] text-slate-500">
                Selecione exatamente o que cada pessoa ou e-mail deve receber.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            {recipients.length} cadastrado(s)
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

        <form onSubmit={handleAdd} className="mt-3 space-y-3">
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
                  placeholder="Ex.: Contas a Pagar"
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
                  placeholder="setor@indik.com.br"
                  required
                />
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700">
                O que este destinatário vai receber?
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedTopics([...EMAIL_TOPIC_IDS])}
                  className="font-medium text-[#ea4c00] hover:underline"
                >
                  Marcar todos
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedTopics([])}
                  className="font-medium text-slate-500 hover:underline"
                >
                  Limpar
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EMAIL_TOPICS.map((topic) => {
                const checked = selectedTopics.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => toggleNewTopic(topic.id)}
                    title={topic.description}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      checked
                        ? "border-[#ea4c00]/40 bg-[#fff4ed] text-[#c2410c]"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 items-center justify-center rounded-sm border ${
                        checked
                          ? "border-[#ea4c00] bg-[#ea4c00] text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {checked && <Check className="h-2.5 w-2.5" />}
                    </span>
                    {topic.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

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

        {/* Filtro rápido por assunto */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Filter className="h-3 w-3" />
            Filtrar:
          </span>
          <button
            type="button"
            onClick={() => setTopicFilter("all")}
            className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              topicFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Todos ({recipients.length})
          </button>
          {EMAIL_TOPICS.map((topic) => {
            const count = recipients.filter((r) =>
              normalizeRecipientTopics(r.topics).includes(topic.id),
            ).length;
            const active = topicFilter === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setTopicFilter(topic.id)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-[#ea4c00] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {topic.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100">
          {filteredRecipients.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-400">
              {recipients.length === 0
                ? "Nenhum destinatário adicional cadastrado."
                : "Nenhum destinatário inscrito neste assunto."}
            </p>
          ) : (
            filteredRecipients.map((rec) => {
              const recTopics = normalizeRecipientTopics(rec.topics);
              return (
                <div
                  key={rec.id}
                  className="space-y-2 px-3.5 py-3 transition-colors hover:bg-orange-50/20"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-[11px] font-bold text-[#ea4c00] ring-1 ring-orange-200/70">
                        {getInitials(rec.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {rec.name}
                          </p>
                          {recTopics.length === 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Sem envios
                            </span>
                          )}
                        </div>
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

                  <div className="flex flex-wrap gap-1.5 pl-10">
                    {EMAIL_TOPICS.map((topic) => {
                      const active = recTopics.includes(topic.id);
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleToggleRecipientTopic(rec, topic.id)
                          }
                          title={`${active ? "Remover" : "Ativar"}: ${topic.label}`}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-all ${
                            active
                              ? "border-[#ea4c00]/35 bg-[#fff4ed] text-[#c2410c] hover:bg-orange-100/70"
                              : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600"
                          }`}
                        >
                          {active && <Check className="h-2.5 w-2.5" />}
                          {topic.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <p className="mt-3 text-[11px] text-slate-400">
        Quando houver destinatários marcados em um assunto, apenas eles recebem
        aquele e-mail. Se nenhum estiver marcado, o sistema usa o perfil de
        fallback da regra.
      </p>
    </div>
  );
}
