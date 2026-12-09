"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import {
  createCondominiumAction,
  deleteCondominiumAction,
  updateCondominiumAction,
} from "@/app/(dashboard)/condominios/actions";
import { formatCnpj } from "@/src/lib/format";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Badge } from "@/src/components/ui/badge";
import { Card, CardContent } from "@/src/components/ui/card";

interface CondominiumsManagerProps {
  initialItems: CondominiumRow[];
  canManage: boolean;
}

export function CondominiumsManager({
  initialItems,
  canManage,
}: CondominiumsManagerProps) {
  const [items, setItems] = useState<CondominiumRow[]>(initialItems);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<CondominiumRow | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    const digits = q.replace(/\D/g, "");
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.manager_name ?? "").toLowerCase().includes(q) ||
        (item.manager_email ?? "").toLowerCase().includes(q) ||
        (digits.length > 0 && (item.cnpj ?? "").includes(digits)),
    );
  }, [items, search]);

  function openCreate() {
    setEditing(null);
    setErrorMsg(null);
    setIsModalOpen(true);
  }

  function openEdit(row: CondominiumRow) {
    setEditing(row);
    setErrorMsg(null);
    setIsModalOpen(true);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setErrorMsg(null);

    startTransition(async () => {
      if (editing) {
        formData.set("id", editing.id);
        const res = await updateCondominiumAction(formData);
        if (!res.ok || !res.data) {
          setErrorMsg(res.error ?? "Erro ao atualizar condomínio.");
          return;
        }
        setItems((prev) =>
          prev.map((item) => (item.id === res.data!.id ? res.data! : item)),
        );
      } else {
        const res = await createCondominiumAction(formData);
        if (!res.ok || !res.data) {
          setErrorMsg(res.error ?? "Erro ao cadastrar condomínio.");
          return;
        }
        setItems((prev) =>
          [...prev, res.data!].sort((a, b) => a.name.localeCompare(b.name)),
        );
      }
      setIsModalOpen(false);
    });
  }

  function handleDelete(row: CondominiumRow) {
    if (!window.confirm(`Deseja remover o condomínio "${row.name}"?`)) {
      return;
    }

    startTransition(async () => {
      const res = await deleteCondominiumAction(row.id);
      if (!res.ok) {
        window.alert(res.error ?? "Erro ao remover condomínio.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== row.id));
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, CNPJ ou gestor..."
            className="pl-9"
          />
        </div>

        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Novo Condomínio
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">CNPJ</th>
                  <th className="px-4 py-3">Gestor</th>
                  <th className="px-4 py-3">Endereço / Horário</th>
                  <th className="px-4 py-3">Status</th>
                  {canManage && <th className="px-4 py-3 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Nenhum condomínio encontrado.
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {row.cnpj ? formatCnpj(row.cnpj) : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{row.manager_name ?? "-"}</div>
                        {row.manager_email && (
                          <div className="text-xs text-slate-500">
                            {row.manager_email}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{row.address}</div>
                        {row.default_visit_time && (
                          <div className="text-xs font-medium text-[#ea4c00]">
                            Passagem padrão: {row.default_visit_time}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={row.active ? "success" : "muted"}>
                          {row.active ? "Ativo" : "Inativo"}
                        </Badge>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(row)}
                              title="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(row)}
                              title="Remover"
                              disabled={isPending}
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? "Editar Condomínio" : "Novo Condomínio"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="name">Nome do Condomínio</Label>
                <Input
                  id="name"
                  name="name"
                  defaultValue={editing?.name ?? ""}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cnpj">CNPJ (opcional)</Label>
                <Input
                  id="cnpj"
                  name="cnpj"
                  placeholder="00.000.000/0000-00"
                  defaultValue={editing?.cnpj ? formatCnpj(editing.cnpj) : ""}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="manager_name">Gestor Responsável</Label>
                  <Input
                    id="manager_name"
                    name="manager_name"
                    defaultValue={editing?.manager_name ?? ""}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="manager_email">E-mail do Gestor</Label>
                  <Input
                    id="manager_email"
                    name="manager_email"
                    type="email"
                    defaultValue={editing?.manager_email ?? ""}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="address">Endereço Completo</Label>
                <Input
                  id="address"
                  name="address"
                  defaultValue={editing?.address ?? ""}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="default_visit_time">
                    Horário Padrão de Passagem (opcional)
                  </Label>
                  <Input
                    id="default_visit_time"
                    name="default_visit_time"
                    type="time"
                    defaultValue={editing?.default_visit_time ?? ""}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="active">Status</Label>
                  <select
                    id="active"
                    name="active"
                    defaultValue={editing?.active === false ? "false" : "true"}
                    className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00]"
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </select>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
