"use client";

import { useMemo, useState, useTransition } from "react";
import {
  KeyRound,
  Pencil,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { BentoKpiGrid } from "@/src/components/ui/bento-kpi";
import type { AppRole } from "@/src/lib/database.types";
import type { UserAccountRow } from "@/src/services/users.service";
import {
  changeOwnPasswordAction,
  createUserAccountAction,
  deleteUserAccountAction,
  toggleUserAccountActiveAction,
  updateUserAccountAction,
} from "@/app/(dashboard)/configuracoes/actions";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

const ROLE_OPTIONS: Array<{ value: AppRole; label: string }> = [
  { value: "admin", label: "Administrador" },
  { value: "gestor", label: "Gestor" },
  { value: "operador", label: "Operador" },
  { value: "seguros", label: "Seguros" },
  { value: "entregador", label: "Entregador" },
];

const ROLE_LABEL_MAP: Record<AppRole, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  operador: "Operador",
  seguros: "Seguros",
  entregador: "Entregador",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "US";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AccountsManager({
  initialAccounts,
  currentUserId,
}: {
  initialAccounts: UserAccountRow[];
  currentUserId: string;
}) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "ativos" | "inativos">(
    "todos",
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [editing, setEditing] = useState<UserAccountRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (statusFilter === "ativos" && !acc.active) return false;
      if (statusFilter === "inativos" && acc.active) return false;
      if (!q) return true;
      return (
        acc.full_name.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        ROLE_LABEL_MAP[acc.role].toLowerCase().includes(q)
      );
    });
  }, [accounts, query, statusFilter]);

  const activeCount = useMemo(
    () => accounts.filter((a) => a.active).length,
    [accounts],
  );
  const inactiveCount = accounts.length - activeCount;

  function sortAccounts(list: UserAccountRow[]) {
    return [...list].sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.full_name.localeCompare(b.full_name, "pt-BR");
    });
  }

  function handleChangeOwnPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await changeOwnPasswordAction(fd);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível alterar a senha.",
        });
        return;
      }
      form.reset();
      setShowChangePassword(false);
      setFeedback({ type: "ok", text: "Sua senha foi alterada com sucesso." });
    });
  }

  function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await createUserAccountAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao criar usuário.",
        });
        return;
      }
      setAccounts((prev) => sortAccounts([...prev, res.data!]));
      form.reset();
      setShowCreateForm(false);
      setFeedback({
        type: "ok",
        text: `Conta de ${res.data.full_name} criada com sucesso!`,
      });
    });
  }

  function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const fd = new FormData(e.currentTarget);
    fd.set("id", editing.id);
    setFeedback(null);

    startTransition(async () => {
      const res = await updateUserAccountAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao atualizar usuário.",
        });
        return;
      }
      setAccounts((prev) =>
        sortAccounts(prev.map((a) => (a.id === res.data!.id ? res.data! : a))),
      );
      setEditing(null);
      setFeedback({
        type: "ok",
        text: `Conta de ${res.data.full_name} atualizada com sucesso.`,
      });
    });
  }

  function handleToggleActive(acc: UserAccountRow) {
    const nextActive = !acc.active;
    const verb = nextActive ? "reativar" : "inativar";
    if (
      !window.confirm(
        `Deseja ${verb} a conta de "${acc.full_name}" (${acc.email})?`,
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await toggleUserAccountActiveAction(acc.id, nextActive);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao alterar status da conta.",
        });
        return;
      }
      setAccounts((prev) =>
        sortAccounts(prev.map((a) => (a.id === res.data!.id ? res.data! : a))),
      );
      setFeedback({
        type: "ok",
        text: nextActive
          ? `Conta de ${res.data.full_name} reativada.`
          : `Conta de ${res.data.full_name} inativada.`,
      });
    });
  }

  function handleDelete(acc: UserAccountRow) {
    if (
      !window.confirm(
        `Deseja excluir permanentemente o acesso de "${acc.full_name}" (${acc.email})?`,
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteUserAccountAction(acc.id);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao excluir usuário.",
        });
        return;
      }
      setAccounts((prev) => prev.filter((a) => a.id !== acc.id));
      setFeedback({
        type: "ok",
        text: `Conta de ${acc.full_name} excluída com sucesso.`,
      });
    });
  }

  const activePct =
    accounts.length > 0
      ? Math.round((activeCount / accounts.length) * 100)
      : 0;
  const leadersCount = accounts.filter(
    (a) => a.active && (a.role === "admin" || a.role === "gestor"),
  ).length;
  const selfAccount = accounts.find((a) => a.id === currentUserId);

  return (
    <div className="space-y-4">
      <BentoKpiGrid
        items={[
          {
            label: "Total de Contas",
            value: accounts.length,
            hint: `${inactiveCount} inativa(s)`,
            icon: Users,
            tone: "slate",
          },
          {
            label: "Contas Ativas",
            value: activeCount,
            hint: `${activePct}% da equipe ativa`,
            icon: UserCheck,
            tone: "orange",
            progressPct: activePct,
          },
          {
            label: "Admins & Gestores",
            value: leadersCount,
            hint: "Acesso administrativo",
            icon: ShieldCheck,
            tone: "emerald",
          },
          {
            label: "Sua Sessão",
            value: selfAccount ? ROLE_LABEL_MAP[selfAccount.role] : "Conectado",
            hint: selfAccount?.email ?? "Conta autenticada",
            icon: KeyRound,
            tone: "amber",
          },
        ]}
      />

      {/* Barra superior: filtros + busca + botão Nova Conta */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "todos", label: `Todos (${accounts.length})` },
              { key: "ativos", label: `Ativos (${activeCount})` },
              { key: "inativos", label: `Inativos (${inactiveCount})` },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs shadow-orange-500/15"
                    : "border border-slate-200/90 bg-white text-slate-600 hover:border-[#ea4c00]/35 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, e-mail..."
              className="h-9 pl-10 text-xs sm:text-sm"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9"
            onClick={() => setShowChangePassword(true)}
          >
            <KeyRound className="h-4 w-4" />
            Alterar Minha Senha
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9"
            variant={showCreateForm ? "outline" : "default"}
            onClick={() => setShowCreateForm((v) => !v)}
          >
            <Plus className="h-4 w-4" />
            {showCreateForm ? "Fechar" : "Nova Conta"}
          </Button>
        </div>
      </div>

      {/* Formulário recolhível de criação */}
      {showCreateForm && (
        <Card className="border-l-4 border-l-[#ea4c00]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-[#ea4c00]" />
              Criar Nova Conta de Usuário
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div className="space-y-1">
                <Label htmlFor="acc-name">Nome *</Label>
                <Input
                  id="acc-name"
                  name="full_name"
                  placeholder="Ex.: Caroline Nunes"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="acc-email">E-mail *</Label>
                <Input
                  id="acc-email"
                  name="email"
                  type="email"
                  placeholder="usuario@indik.com.br"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="acc-pass">Senha *</Label>
                <Input
                  id="acc-pass"
                  name="password"
                  type="password"
                  minLength={6}
                  placeholder="Mín. 6 caracteres"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="acc-role">Perfil *</Label>
                <select
                  id="acc-role"
                  name="role"
                  defaultValue="operador"
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  {isPending ? "Criando..." : "Criar Conta"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              : "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
          }
        >
          {feedback.text}
        </div>
      )}

      {/* Cards Mobile */}
      <div className="space-y-2.5 md:hidden">
        {filtered.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-neutral-500">
              Nenhuma conta encontrada.
            </CardContent>
          </Card>
        ) : (
          filtered.map((acc) => {
            const isSelf = acc.id === currentUserId;
            return (
              <Card
                key={acc.id}
                className={!acc.active ? "bg-slate-50/70 opacity-80" : ""}
              >
                <CardContent className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-neutral-900">
                        {acc.full_name}
                        {isSelf && (
                          <span className="ml-1.5 text-[11px] font-normal text-orange-600">
                            (Você)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {acc.email}
                      </p>
                    </div>
                    <Badge variant={acc.active ? "success" : "muted"}>
                      {acc.active ? "Ativo" : "Inativo"}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                    <Badge
                      variant={acc.role === "admin" ? "default" : "muted"}
                    >
                      {ROLE_LABEL_MAP[acc.role]}
                    </Badge>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className={`h-8 w-8 p-0 ${
                          acc.active
                            ? "text-amber-600 hover:bg-amber-50"
                            : "text-emerald-600 hover:bg-emerald-50"
                        }`}
                        title={
                          isSelf
                            ? "Sua conta atual"
                            : acc.active
                              ? "Inativar conta"
                              : "Reativar conta"
                        }
                        disabled={isPending || isSelf}
                        onClick={() => handleToggleActive(acc)}
                      >
                        <Power className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                        title="Editar conta"
                        disabled={isPending}
                        onClick={() => setEditing(acc)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        title={isSelf ? "Sua conta atual" : "Excluir conta"}
                        disabled={isPending || isSelf}
                        onClick={() => handleDelete(acc)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Tabela Desktop */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">E-mail</th>
                <th className="px-4 py-3">Perfil</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Nenhuma conta encontrada.
                  </td>
                </tr>
              ) : (
                filtered.map((acc) => {
                  const isSelf = acc.id === currentUserId;
                  return (
                    <tr
                      key={acc.id}
                      className={`transition-colors hover:bg-orange-50/25 ${
                        !acc.active ? "bg-slate-50/60 text-slate-500" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-[11px] font-bold text-[#ea4c00] ring-1 ring-orange-200/70">
                            {getInitials(acc.full_name)}
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-900 sm:text-sm">
                              {acc.full_name}
                            </span>
                            {isSelf && (
                              <span className="ml-1.5 rounded-full bg-[#fff4ed] px-1.5 py-0.5 text-[10px] font-semibold text-[#ea4c00]">
                                Você
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {acc.email}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={acc.role === "admin" ? "default" : "muted"}
                        >
                          {ROLE_LABEL_MAP[acc.role]}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={acc.active ? "success" : "muted"}>
                          {acc.active ? "Ativo" : "Inativo"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className={`h-8 w-8 p-0 ${
                              acc.active
                                ? "text-amber-600 hover:bg-amber-50"
                                : "text-emerald-600 hover:bg-emerald-50"
                            }`}
                            title={
                              isSelf
                                ? "Sua conta atual"
                                : acc.active
                                  ? "Inativar conta"
                                  : "Reativar conta"
                            }
                            disabled={isPending || isSelf}
                            onClick={() => handleToggleActive(acc)}
                          >
                            {acc.active ? (
                              <Power className="h-4 w-4" />
                            ) : (
                              <UserCheck className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                            title="Editar conta"
                            disabled={isPending}
                            onClick={() => setEditing(acc)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                            title={isSelf ? "Sua conta atual" : "Excluir conta"}
                            disabled={isPending || isSelf}
                            onClick={() => handleDelete(acc)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Alterar Própria Senha */}
      {showChangePassword && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowChangePassword(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-neutral-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#ea4c00]" />
                <h3 className="text-base font-semibold text-neutral-900">
                  Alterar Minha Senha
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePassword(false)}
                className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="space-y-4 p-5">
              <div className="space-y-1">
                <Label htmlFor="own-new-pass">Nova senha *</Label>
                <Input
                  id="own-new-pass"
                  name="password"
                  type="password"
                  minLength={6}
                  placeholder="Mín. 6 caracteres"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="own-confirm-pass">Confirmar nova senha *</Label>
                <Input
                  id="own-confirm-pass"
                  name="confirmPassword"
                  type="password"
                  minLength={6}
                  placeholder="Repita a nova senha"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-neutral-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowChangePassword(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Salvando..." : "Atualizar Senha"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edição */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-neutral-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-[#ea4c00]" />
                <h3 className="text-base font-semibold text-neutral-900">
                  Editar Conta
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit-acc-name">Nome *</Label>
                <Input
                  id="edit-acc-name"
                  name="full_name"
                  defaultValue={editing.full_name}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-acc-email">E-mail *</Label>
                <Input
                  id="edit-acc-email"
                  name="email"
                  type="email"
                  defaultValue={editing.email}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-acc-role">Perfil *</Label>
                <select
                  id="edit-acc-role"
                  name="role"
                  defaultValue={editing.role}
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-acc-pass">
                  Nova senha (opcional)
                </Label>
                <Input
                  id="edit-acc-pass"
                  name="password"
                  type="password"
                  minLength={6}
                  placeholder="Deixe em branco para manter a senha atual"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-neutral-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
