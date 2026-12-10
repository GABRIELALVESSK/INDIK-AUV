"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  CondominiumDossier,
  CondominiumRow,
} from "@/src/services/condominium.service";
import {
  createCondominiumAction,
  deleteCondominiumAction,
  getCondominiumDossierAction,
  toggleCondominiumActiveAction,
  updateCondominiumAction,
} from "@/app/(dashboard)/condominios/actions";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  formatCnpj,
  formatCurrencyBRL,
  formatDateBR,
} from "@/src/lib/format";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Badge } from "@/src/components/ui/badge";
import { Card, CardContent } from "@/src/components/ui/card";

interface CondominiumsManagerProps {
  initialItems: CondominiumRow[];
  canManage: boolean;
}

type SortBy = "name" | "code";
type DossierTab =
  | "triagem"
  | "seguros"
  | "cotas"
  | "balancetes"
  | "assembleias";

const LOWERCASE_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "em"]);
const UPPERCASE_WORDS = new Set(["rj", "sp", "mg", "ns", "n.s.", "aa"]);

function toStandardText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((part, idx) => {
      if (!part || /^\s+$/.test(part) || part === "-") return part;
      const clean = part.replace(/[.,]/g, "");
      if (UPPERCASE_WORDS.has(clean)) return part.toUpperCase();
      if (idx > 0 && LOWERCASE_WORDS.has(clean)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");
}

function getCondoCode(row: CondominiumRow): string {
  if (row.external_code) return row.external_code;
  const bracketMatch = row.name.match(/\[\s*(\d+)\s*\]/);
  if (bracketMatch?.[1]) return bracketMatch[1];
  const dashMatch = row.name.match(/-(\d{4,6})$/);
  if (dashMatch?.[1]) return dashMatch[1];
  return "—";
}

function getCleanCondoName(row: CondominiumRow): string {
  const withoutCode = row.name
    .replace(/\s*-\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*-\d{4,6}$/g, "")
    .trim();
  return toStandardText(withoutCode || row.name);
}

export function CondominiumsManager({
  initialItems,
  canManage,
}: CondominiumsManagerProps) {
  const [items, setItems] = useState<CondominiumRow[]>(initialItems);
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<CondominiumRow | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Ficha completa do condomínio (Triagem, Seguros, Cotas, Balancetes, Assembleias)
  const [dossierCondo, setDossierCondo] = useState<CondominiumRow | null>(null);
  const [dossierTab, setDossierTab] = useState<DossierTab>("triagem");
  const [dossierData, setDossierData] = useState<CondominiumDossier | null>(
    null,
  );
  const [dossierError, setDossierError] = useState<string | null>(null);
  const [isLoadingDossier, startDossierTransition] = useTransition();

  function openDossier(row: CondominiumRow) {
    setDossierCondo(row);
    setDossierTab("triagem");
    setDossierData(null);
    setDossierError(null);
    startDossierTransition(async () => {
      const res = await getCondominiumDossierAction(row.id);
      if (!res.ok || !res.data) {
        setDossierError(res.error ?? "Erro ao carregar ficha do condomínio.");
        return;
      }
      setDossierData(res.data);
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? items
      : items.filter((item) => {
          const digits = q.replace(/\D/g, "");
          const code = getCondoCode(item).toLowerCase();
          return (
            item.name.toLowerCase().includes(q) ||
            getCleanCondoName(item).toLowerCase().includes(q) ||
            code.includes(q) ||
            (item.manager_name ?? "").toLowerCase().includes(q) ||
            (item.manager_email ?? "").toLowerCase().includes(q) ||
            (digits.length > 0 && (item.cnpj ?? "").includes(digits))
          );
        });

    if (sortBy === "code") {
      return [...list].sort((a, b) => {
        const ca = getCondoCode(a);
        const cb = getCondoCode(b);
        if (ca === "—" && cb !== "—") return 1;
        if (ca !== "—" && cb === "—") return -1;
        return ca.localeCompare(cb, "pt-BR", { numeric: true });
      });
    }

    return [...list].sort((a, b) =>
      getCleanCondoName(a).localeCompare(getCleanCondoName(b), "pt-BR"),
    );
  }, [items, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = filtered.slice(startIndex, startIndex + pageSize);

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

  function handleToggleActive(row: CondominiumRow) {
    const nextActive = !row.active;
    const actionLabel = nextActive ? "reativar" : "inativar";
    if (
      !window.confirm(
        `Deseja ${actionLabel} o condomínio "${getCleanCondoName(row)}"?${
          !nextActive
            ? " Ele deixará de aparecer em Seguros, Cotas, Balancetes, Assembleias e Triagem, mantendo apenas o histórico em Condomínios e Configurações."
            : ""
        }`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await toggleCondominiumActiveAction(row.id, nextActive);
      if (!res.ok || !res.data) {
        window.alert(res.error ?? "Erro ao alterar status do condomínio.");
        return;
      }
      setItems((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item)),
      );
    });
  }

  function handleDelete(row: CondominiumRow) {
    if (!window.confirm(`Deseja remover o condomínio "${getCleanCondoName(row)}"?`)) {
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
      {/* Barra de busca, ordenação e novo condomínio */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Buscar por código, nome ou CNPJ..."
            className="h-10 bg-white pl-9 text-sm sm:h-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortBy);
              setCurrentPage(1);
            }}
            aria-label="Ordenar por"
            className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 sm:h-9 sm:flex-none"
          >
            <option value="name">Ordenar: Nome (A–Z)</option>
            <option value="code">Ordenar: Código</option>
          </select>

          {canManage && (
            <Button size="sm" className="h-10 shrink-0 sm:h-9" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Novo Condomínio
            </Button>
          )}
        </div>
      </div>

      {/* Lista Mobile em Cards (sem corte nem scroll horizontal) */}
      <div className="space-y-2.5 md:hidden">
        {paginated.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
            Nenhum condomínio encontrado.
          </div>
        ) : (
          paginated.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2 font-sans text-sm text-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                      {getCondoCode(row)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDossier(row)}
                      className="text-left font-semibold text-slate-900 hover:text-[#ea4c00] hover:underline"
                    >
                      {getCleanCondoName(row)}
                    </button>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Gestor: {toStandardText(row.manager_name ?? "Caroline Nunes")}
                    {row.cnpj ? ` · CNPJ: ${formatCnpj(row.cnpj)}` : ""}
                  </div>
                </div>
                <Badge variant={row.active ? "success" : "muted"}>
                  {row.active ? "Ativo" : "Inativo"}
                </Badge>
              </div>

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div>{toStandardText(row.address)}</div>
                {row.default_visit_time && (
                  <div className="mt-0.5 text-[#ea4c00]">
                    Passagem padrão: {row.default_visit_time}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openDossier(row)}
                  title="Ver ficha completa"
                >
                  <FolderOpen className="h-4 w-4 text-[#ea4c00]" />
                </Button>
                {canManage && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleActive(row)}
                      title={
                        row.active
                          ? "Inativar condomínio"
                          : "Reativar condomínio"
                      }
                      disabled={isPending}
                    >
                      <Power
                        className={`h-4 w-4 ${
                          row.active ? "text-amber-600" : "text-emerald-600"
                        }`}
                      />
                    </Button>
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
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabela Desktop */}
      <Card className="hidden md:block">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left font-sans text-sm text-slate-900">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Código</th>
                    <th className="px-4 py-3">Condomínio</th>
                    <th className="px-4 py-3">CNPJ</th>
                    <th className="px-4 py-3">Gestor</th>
                    <th className="px-4 py-3">Endereço / Horário</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Nenhum condomínio encontrado.
                      </td>
                    </tr>
                  ) : (
                    paginated.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-sm text-slate-900">
                          {getCondoCode(row)}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-900">
                          <button
                            type="button"
                            onClick={() => openDossier(row)}
                            className="text-left hover:text-[#ea4c00] hover:underline"
                            title="Abrir ficha completa (Triagem, Seguros, Cotas, Balancetes, Assembleias)"
                          >
                            {getCleanCondoName(row)}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-900">
                          {row.cnpj ? formatCnpj(row.cnpj) : "—"}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-900">
                          <div>
                            {toStandardText(row.manager_name ?? "Caroline Nunes")}
                          </div>
                          {row.manager_email && (
                            <div className="text-sm text-slate-500">
                              {row.manager_email}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-900">
                          <div>{toStandardText(row.address)}</div>
                          {row.default_visit_time && (
                            <div className="text-sm text-[#ea4c00]">
                              Passagem padrão: {row.default_visit_time}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <Badge variant={row.active ? "success" : "muted"}>
                            {row.active ? "Ativo" : "Inativo"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDossier(row)}
                              title="Ver ficha completa (Triagem, Seguros, Cotas, Balancetes, Assembleias)"
                            >
                              <FolderOpen className="h-4 w-4 text-[#ea4c00]" />
                            </Button>
                            {canManage && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleToggleActive(row)}
                                  title={
                                    row.active
                                      ? "Inativar condomínio"
                                      : "Reativar condomínio"
                                  }
                                  disabled={isPending}
                                >
                                  <Power
                                    className={`h-4 w-4 ${
                                      row.active
                                        ? "text-amber-600"
                                        : "text-emerald-600"
                                    }`}
                                  />
                                </Button>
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
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

      {/* Paginação */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm">
          <div className="flex items-center gap-3">
            <span>
              Mostrando <strong>{startIndex + 1}</strong>–
              <strong>{Math.min(startIndex + pageSize, filtered.length)}</strong> de{" "}
              <strong>{filtered.length}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              aria-label="Itens por página"
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700"
            >
              <option value={10}>10 / pág.</option>
              <option value={15}>15 / pág.</option>
              <option value={25}>25 / pág.</option>
              <option value={50}>50 / pág.</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <span className="px-2 text-sm text-slate-700">
              Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* MODAL: FICHA COMPLETA DO CONDOMÍNIO */}
      {dossierCondo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-700">
                    Cód. {getCondoCode(dossierCondo)}
                  </span>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {getCleanCondoName(dossierCondo)}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  CNPJ: {dossierCondo.cnpj ? formatCnpj(dossierCondo.cnpj) : "—"} · Gestor:{" "}
                  {toStandardText(dossierCondo.manager_name ?? "Caroline Nunes")} ·{" "}
                  {toStandardText(dossierCondo.address)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDossierCondo(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Abas internas */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50/70 px-6 py-2.5">
              {(
                [
                  {
                    key: "triagem",
                    label: "Triagem",
                    count: dossierData?.triage.length ?? 0,
                  },
                  {
                    key: "seguros",
                    label: "Seguros",
                    count: dossierData?.insurance.length ?? 0,
                  },
                  {
                    key: "cotas",
                    label: "Cotas",
                    count: dossierData?.quotas.length ?? 0,
                  },
                  {
                    key: "balancetes",
                    label: "Balancetes",
                    count: dossierData?.balanceSheets.length ?? 0,
                  },
                  {
                    key: "assembleias",
                    label: "Assembleias",
                    count: dossierData?.assemblies.length ?? 0,
                  },
                ] as const
              ).map((tab) => {
                const active = dossierTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setDossierTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-orange-500 text-white shadow-sm"
                        : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active
                          ? "bg-orange-600 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Conteúdo da aba selecionada */}
            <div className="overflow-y-auto p-6">
              {isLoadingDossier && !dossierData ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Carregando informações do condomínio...
                </div>
              ) : dossierError ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {dossierError}
                </div>
              ) : dossierData ? (
                <>
                  {dossierTab === "triagem" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Lançamentos na Triagem
                        </h3>
                        <Link
                          href="/triagem"
                          className="text-xs font-medium text-[#ea4c00] hover:underline"
                        >
                          Ir para Triagem →
                        </Link>
                      </div>
                      {dossierData.triage.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Nenhum documento registrado na triagem para este condomínio.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Recebido em</th>
                              <th className="px-3 py-2">Tipo</th>
                              <th className="px-3 py-2">Vencimento</th>
                              <th className="px-3 py-2 text-right">Valor</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossierData.triage.map((d) => {
                              const treated =
                                d.batch_status === "fechado" ||
                                d.status === "arquivado";
                              return (
                                <tr key={d.id}>
                                  <td className="px-3 py-2">
                                    {formatDateBR(`${d.received_on}T12:00:00Z`)}
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge>
                                      {DOCUMENT_TYPE_LABELS[
                                        d.type as keyof typeof DOCUMENT_TYPE_LABELS
                                      ] ?? d.type}
                                    </Badge>
                                    {d.notes && (
                                      <div className="mt-0.5 text-xs text-slate-500">
                                        {d.notes}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2">
                                    {formatDateBR(`${d.due_date}T12:00:00Z`)}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {formatCurrencyBRL(d.amount)}
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant={treated ? "success" : "muted"}>
                                      {treated ? "Tratado" : "Em aberto"}
                                    </Badge>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {dossierTab === "seguros" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Apólices de Seguro
                        </h3>
                        <Link
                          href="/seguros"
                          className="text-xs font-medium text-[#ea4c00] hover:underline"
                        >
                          Ir para Seguros →
                        </Link>
                      </div>
                      {dossierData.insurance.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Nenhuma apólice cadastrada para este condomínio.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Seguradora / Apólice</th>
                              <th className="px-3 py-2">Recebimento</th>
                              <th className="px-3 py-2">Vigência</th>
                              <th className="px-3 py-2 text-right">Valor</th>
                              <th className="px-3 py-2">Anexo</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossierData.insurance.map((p) => (
                              <tr key={p.id}>
                                <td className="px-3 py-2">
                                  <div>{p.insurer}</div>
                                  <div className="text-xs text-slate-500">
                                    Nº {p.policy_number} · {p.installments_count}x
                                  </div>
                                </td>
                                <td className="px-3 py-2">
                                  {p.received_on
                                    ? formatDateBR(`${p.received_on}T12:00:00Z`)
                                    : "—"}
                                </td>
                                <td className="px-3 py-2">
                                  {formatDateBR(`${p.start_date}T12:00:00Z`)} →{" "}
                                  {formatDateBR(`${p.end_date}T12:00:00Z`)}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  {formatCurrencyBRL(p.premium)}
                                </td>
                                <td className="px-3 py-2">
                                  {p.attachment_share_url ? (
                                    <a
                                      href={p.attachment_share_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-[#ea4c00] underline"
                                    >
                                      PDF <ExternalLink className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      Sem anexo
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {dossierTab === "cotas" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Controle de Cotas
                        </h3>
                        <Link
                          href="/cotas"
                          className="text-xs font-medium text-[#ea4c00] hover:underline"
                        >
                          Ir para Cotas →
                        </Link>
                      </div>
                      {dossierData.quotas.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Nenhum recebimento de cota registrado para este condomínio.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Mês Ref.</th>
                              <th className="px-3 py-2">Recebidas</th>
                              <th className="px-3 py-2">Vencimento</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossierData.quotas.map((q) => {
                              const received = q.received_qty > 0;
                              return (
                                <tr key={q.id}>
                                  <td className="px-3 py-2">{q.reference_month}</td>
                                  <td className="px-3 py-2">{q.received_qty}</td>
                                  <td className="px-3 py-2">
                                    {formatDateBR(`${q.due_date}T12:00:00Z`)}
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant={received ? "success" : "danger"}>
                                      {received ? "Recebidas" : "Pendente"}
                                    </Badge>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {dossierTab === "balancetes" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Balancetes
                        </h3>
                        <Link
                          href="/balancetes"
                          className="text-xs font-medium text-[#ea4c00] hover:underline"
                        >
                          Ir para Balancetes →
                        </Link>
                      </div>
                      {dossierData.balanceSheets.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Nenhum balancete registrado para este condomínio.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Mês Ref.</th>
                              <th className="px-3 py-2">Recebimento</th>
                              <th className="px-3 py-2">Envio</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossierData.balanceSheets.map((b) => (
                              <tr key={b.id}>
                                <td className="px-3 py-2">{b.reference_month}</td>
                                <td className="px-3 py-2">
                                  {b.received_on
                                    ? formatDateBR(`${b.received_on}T12:00:00Z`)
                                    : "—"}
                                </td>
                                <td className="px-3 py-2">
                                  {b.sent_on
                                    ? formatDateBR(`${b.sent_on}T12:00:00Z`)
                                    : "—"}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge
                                    variant={
                                      b.status === "enviado"
                                        ? "success"
                                        : b.status === "atrasado"
                                          ? "danger"
                                          : "default"
                                    }
                                  >
                                    {b.status}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {dossierTab === "assembleias" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Assembleias
                        </h3>
                        <Link
                          href="/assembleias"
                          className="text-xs font-medium text-[#ea4c00] hover:underline"
                        >
                          Ir para Assembleias →
                        </Link>
                      </div>
                      {dossierData.assemblies.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Nenhuma assembleia registrada para este condomínio.
                        </p>
                      ) : (
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2">Data</th>
                              <th className="px-3 py-2">Tipo</th>
                              <th className="px-3 py-2">Prazo Edital</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dossierData.assemblies.map((a) => (
                              <tr key={a.id}>
                                <td className="px-3 py-2">
                                  {formatDateBR(`${a.assembly_date}T12:00:00Z`)}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge>{a.type}</Badge>
                                </td>
                                <td className="px-3 py-2">
                                  {formatDateBR(`${a.notice_deadline}T12:00:00Z`)}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge
                                    variant={
                                      a.status === "realizada"
                                        ? "success"
                                        : a.status === "cancelada"
                                          ? "muted"
                                          : "default"
                                    }
                                  >
                                    {a.status}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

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
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="name">Nome do Condomínio</Label>
                  <Input
                    id="name"
                    name="name"
                    defaultValue={editing?.name ?? ""}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="external_code">Código</Label>
                  <Input
                    id="external_code"
                    name="external_code"
                    placeholder="Ex.: 10176"
                    defaultValue={editing ? getCondoCode(editing) === "—" ? "" : getCondoCode(editing) : ""}
                  />
                </div>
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
                    defaultValue={editing?.manager_name ?? "Caroline Nunes"}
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
