"use client";

import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import type { CouncilMemberRow } from "@/src/services/condominium.service";
import {
  createCouncilMemberAction,
  deleteCouncilMemberAction,
  updateCouncilMemberAction,
} from "@/app/(dashboard)/condominios/actions";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface CouncilMembersPanelProps {
  condominiumId: string;
  members: CouncilMemberRow[];
  canManage: boolean;
  onChange: (nextMembers: CouncilMemberRow[]) => void;
}

export function CouncilMembersPanel({
  condominiumId,
  members,
  canManage,
  onChange,
}: CouncilMembersPanelProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<CouncilMemberRow | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openNew() {
    setEditing(null);
    setErrorMsg(null);
    setIsFormOpen(true);
  }

  function openEdit(member: CouncilMemberRow) {
    setEditing(member);
    setErrorMsg(null);
    setIsFormOpen(true);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = editing
        ? await updateCouncilMemberAction(formData)
        : await createCouncilMemberAction(formData);

      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao salvar conselheiro.");
        return;
      }

      if (editing) {
        onChange(
          members.map((m) => (m.id === res.data!.id ? res.data! : m)),
        );
      } else {
        onChange([...members, res.data]);
      }

      setIsFormOpen(false);
      setEditing(null);
    });
  }

  function handleDelete(member: CouncilMemberRow) {
    if (!confirm(`Remover "${member.name}" (${member.role})?`)) return;
    startTransition(async () => {
      const res = await deleteCouncilMemberAction(member.id);
      if (!res.ok) {
        alert(res.error ?? "Erro ao remover conselheiro.");
        return;
      }
      onChange(members.filter((m) => m.id !== member.id));
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          {members.length} membro(s) cadastrado(s) (Conselho Fiscal, Consultivo e Subsíndicos).
        </p>
        {canManage && !isFormOpen && (
          <Button type="button" size="sm" onClick={openNew}>
            <Plus className="h-3.5 w-3.5" />
            Adicionar Membro
          </Button>
        )}
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <input type="hidden" name="condominium_id" value={condominiumId} />

          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900">
              {editing ? "Editar Membro" : "Novo Membro do Conselho"}
            </h4>
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditing(null);
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cm_name">Nome</Label>
              <Input
                id="cm_name"
                name="name"
                defaultValue={editing?.name ?? ""}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cm_role">Cargo</Label>
              <Input
                id="cm_role"
                name="role"
                placeholder="Ex.: Conselho Fiscal, Subsíndico"
                defaultValue={editing?.role ?? "Conselho Fiscal"}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="cm_cpf">CPF</Label>
              <Input
                id="cm_cpf"
                name="cpf"
                defaultValue={editing?.cpf ?? ""}
                placeholder="000.000.000-00"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cm_phone">Telefone</Label>
              <Input
                id="cm_phone"
                name="phone"
                defaultValue={editing?.phone ?? ""}
                placeholder="+55 21 99999-9999"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cm_email">E-mail</Label>
              <Input
                id="cm_email"
                name="email"
                type="email"
                defaultValue={editing?.email ?? ""}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cm_term_start">Início da Vigência</Label>
              <Input
                id="cm_term_start"
                name="term_start"
                type="date"
                defaultValue={editing?.term_start ?? ""}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cm_term_end">Término da Vigência</Label>
              <Input
                id="cm_term_end"
                name="term_end"
                type="date"
                defaultValue={editing?.term_end ?? ""}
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
              onClick={() => {
                setIsFormOpen(false);
                setEditing(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      )}

      {members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          Nenhum conselheiro ou subsíndico cadastrado para este condomínio.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Cargo</th>
                <th className="px-3 py-2">Vigência</th>
                <th className="px-3 py-2">CPF</th>
                <th className="px-3 py-2">Contato</th>
                {canManage && <th className="px-3 py-2 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2 font-medium text-slate-900">
                    {m.name}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="muted">{m.role}</Badge>
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-700">
                    {m.term_start ? formatDateBR(m.term_start) : "—"} até{" "}
                    {m.term_end ? formatDateBR(m.term_end) : "Indeterminado"}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {m.cpf || "—"}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    <div>{m.phone || "—"}</div>
                    {m.email && (
                      <div className="text-slate-500">{m.email}</div>
                    )}
                  </td>
                  {canManage && (
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(m)}
                          title="Editar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(m)}
                          title="Remover"
                          disabled={isPending}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
