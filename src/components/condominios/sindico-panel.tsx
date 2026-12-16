"use client";

import { useState, useTransition } from "react";
import { Calendar, Mail, MapPin, Pencil, Phone, UserCheck, X } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import { updateCondominiumAction } from "@/app/(dashboard)/condominios/actions";
import {
  getSindicoMandateStatus,
  toStandardText,
} from "@/src/lib/condominium-format";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface SindicoPanelProps {
  condominium: CondominiumRow;
  canManage: boolean;
  onUpdated?: (updated: CondominiumRow) => void;
}

export function SindicoPanel({
  condominium,
  canManage,
  onUpdated,
}: SindicoPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const mandateStatus = getSindicoMandateStatus(condominium.sindico_term_end);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = await updateCondominiumAction(formData);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao salvar dados do síndico.");
        return;
      }
      onUpdated?.(res.data);
      setIsEditing(false);
    });
  }

  if (isEditing) {
    return (
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
      >
        <input type="hidden" name="id" value={condominium.id} />
        <input type="hidden" name="name" value={condominium.name} />
        <input
          type="hidden"
          name="external_code"
          value={condominium.external_code ?? ""}
        />
        <input type="hidden" name="cnpj" value={condominium.cnpj ?? ""} />
        <input
          type="hidden"
          name="manager_name"
          value={condominium.manager_name ?? ""}
        />
        <input
          type="hidden"
          name="manager_email"
          value={condominium.manager_email ?? ""}
        />
        <input type="hidden" name="address" value={condominium.address} />
        <input
          type="hidden"
          name="default_visit_time"
          value={condominium.default_visit_time ?? ""}
        />
        <input
          type="hidden"
          name="active"
          value={condominium.active ? "true" : "false"}
        />

        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-900">
            Editar Informações do Síndico
          </h4>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_name">Nome do Síndico</Label>
            <Input
              id="sp_sindico_name"
              name="sindico_name"
              defaultValue={condominium.sindico_name ?? ""}
              placeholder="Nome completo"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_is_professional">Tipo de Síndico</Label>
            <select
              id="sp_sindico_is_professional"
              name="sindico_is_professional"
              defaultValue={
                condominium.sindico_is_professional ? "true" : "false"
              }
              className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00]"
            >
              <option value="true">Síndico Profissional</option>
              <option value="false">Morador / Não Profissional</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_cpf">CPF</Label>
            <Input
              id="sp_sindico_cpf"
              name="sindico_cpf"
              defaultValue={condominium.sindico_cpf ?? ""}
              placeholder="000.000.000-00"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_phone">Telefone</Label>
            <Input
              id="sp_sindico_phone"
              name="sindico_phone"
              defaultValue={condominium.sindico_phone ?? ""}
              placeholder="+55 21 99999-9999"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_email">E-mail</Label>
            <Input
              id="sp_sindico_email"
              name="sindico_email"
              type="email"
              defaultValue={condominium.sindico_email ?? ""}
              placeholder="email@exemplo.com"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_term_start">Início do Mandato</Label>
            <Input
              id="sp_sindico_term_start"
              name="sindico_term_start"
              type="date"
              defaultValue={condominium.sindico_term_start ?? ""}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sp_sindico_term_end">Término do Mandato</Label>
            <Input
              id="sp_sindico_term_end"
              name="sindico_term_end"
              type="date"
              defaultValue={condominium.sindico_term_end ?? ""}
            />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsEditing(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Salvando..." : "Salvar Síndico"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={condominium.sindico_is_professional ? "warning" : "muted"}
          >
            {condominium.sindico_is_professional
              ? "Síndico Profissional"
              : "Síndico Morador / Não Profissional"}
          </Badge>
          {condominium.sindico_name && (
            <Badge variant={mandateStatus.variant}>{mandateStatus.label}</Badge>
          )}
        </div>
        {canManage && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsEditing(true)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar Síndico
          </Button>
        )}
      </div>

      {!condominium.sindico_name ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          Nenhum síndico cadastrado para este condomínio.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
              <UserCheck className="h-3.5 w-3.5 text-[#ea4c00]" />
              Síndico Atual
            </div>
            <div className="mt-1 text-base font-semibold text-slate-900">
              {toStandardText(condominium.sindico_name)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              CPF: {condominium.sindico_cpf || "Não informado"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-[#ea4c00]" />
              Vigência do Mandato
            </div>
            <div className="mt-1 text-sm font-medium text-slate-900">
              Início:{" "}
              {condominium.sindico_term_start
                ? formatDateBR(condominium.sindico_term_start)
                : "Não informado"}
            </div>
            <div className="mt-0.5 text-sm font-medium text-slate-900">
              Término:{" "}
              {condominium.sindico_term_end
                ? formatDateBR(condominium.sindico_term_end)
                : "Indeterminado"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
              <Phone className="h-3.5 w-3.5 text-[#ea4c00]" />
              Telefone / E-mail
            </div>
            <div className="mt-1 text-sm text-slate-800">
              {condominium.sindico_phone || "Telefone não informado"}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {condominium.sindico_email || "E-mail não informado"}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-[#ea4c00]" />
              Endereço do Condomínio
            </div>
            <div className="mt-1 text-sm text-slate-800">
              {condominium.address}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
