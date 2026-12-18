"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  RefreshCw,
  Search,
  Send,
  Upload,
  X,
} from "lucide-react";
import type {
  CertificateDocumentRow,
  DigitalCertificateWithRelations,
} from "@/src/services/certificate.service";
import type {
  CertificateDocumentKind,
  CertificateMedia,
  CertificateTransmissionStatus,
  DigitalCertificateStatus,
} from "@/src/lib/database.types";
import {
  calculateCertificateExpiry,
  CERTIFICATE_DOC_LABELS,
  CERTIFICATE_DOCUMENT_KINDS,
  CERTIFICATE_MEDIA_LABELS,
} from "@/src/schemas/certificate.schema";
import {
  recordTransmissionAction,
  updateCertificateAction,
} from "@/app/(dashboard)/certificados/actions";
import { diffDaysIso, getTodayIsoSaoPaulo } from "@/src/lib/alerts-resolver";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type CertFilter =
  | "todos"
  | "a_vencer"
  | "vencidos"
  | "doc_incompleta"
  | "transmissao_pendente";

const CERT_STATUS_LABELS: Record<DigitalCertificateStatus, string> = {
  pendente: "Pendente",
  emitido: "Emitido",
  a_vencer: "A vencer",
  vencido: "Vencido",
  em_renovacao: "Em renovação",
};

const TRANSMISSION_LABELS: Record<CertificateTransmissionStatus, string> = {
  nao_enviado: "Não enviado",
  enviado: "Enviado",
  confirmado: "Confirmado",
  rejeitado: "Rejeitado",
};

function getExpiryDisplay(
  expiresAt: string | null,
  todayIso: string,
): { label: string; colorClass: string; isExpiringSoon: boolean; isExpired: boolean } {
  if (!expiresAt) {
    return {
      label: "Sem vencimento",
      colorClass: "text-slate-500 bg-slate-100 border-slate-200",
      isExpiringSoon: false,
      isExpired: false,
    };
  }
  const days = diffDaysIso(expiresAt, todayIso);
  if (days < 0) {
    return {
      label: `Vencido há ${Math.abs(days)}d`,
      colorClass: "text-red-700 bg-red-50 border-red-200",
      isExpiringSoon: false,
      isExpired: true,
    };
  }
  if (days <= 30) {
    return {
      label: days === 0 ? "Vence hoje" : `Vence em ${days}d`,
      colorClass: "text-red-700 bg-red-50 border-red-200",
      isExpiringSoon: true,
      isExpired: false,
    };
  }
  if (days <= 60) {
    return {
      label: `Vence em ${days}d`,
      colorClass: "text-amber-800 bg-amber-50 border-amber-200",
      isExpiringSoon: true,
      isExpired: false,
    };
  }
  return {
    label: `${days}d restantes`,
    colorClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
    isExpiringSoon: false,
    isExpired: false,
  };
}

export function CertificatesManager({
  initialItems,
  initialCertificateId,
  initialCondominiumId,
}: {
  initialItems: DigitalCertificateWithRelations[];
  initialCertificateId: string | null;
  initialCondominiumId: string | null;
}) {
  const todayIso = getTodayIsoSaoPaulo();
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState<CertFilter>("todos");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const initialSelected =
    (initialCertificateId
      ? initialItems.find((i) => i.id === initialCertificateId)
      : null) ??
    (initialCondominiumId
      ? initialItems.find((i) => i.condominium_id === initialCondominiumId)
      : null) ??
    initialItems[0] ??
    null;

  const [selected, setSelected] =
    useState<DigitalCertificateWithRelations | null>(initialSelected);
  const [showEditForm, setShowEditForm] = useState(
    Boolean(initialCertificateId || initialCondominiumId),
  );

  // Estado do formulário de edição
  const [sindicoName, setSindicoName] = useState(
    initialSelected?.sindico_name ?? "",
  );
  const [docType, setDocType] = useState<"RG" | "CNH">(
    initialSelected?.sindico_doc_type ?? "RG",
  );
  const [docNumber, setDocNumber] = useState(
    initialSelected?.sindico_doc_number ?? "",
  );
  const [cpf, setCpf] = useState(initialSelected?.sindico_cpf ?? "");
  const [email, setEmail] = useState(initialSelected?.sindico_email ?? "");
  const [phone, setPhone] = useState(initialSelected?.sindico_phone ?? "");
  const [mandateStart, setMandateStart] = useState(
    initialSelected?.mandate_start ?? "",
  );
  const [mandateEnd, setMandateEnd] = useState(
    initialSelected?.mandate_end ?? "",
  );
  const [issuedAt, setIssuedAt] = useState(initialSelected?.issued_at ?? "");
  const [expiresAt, setExpiresAt] = useState(
    initialSelected?.expires_at ?? "",
  );
  const [media, setMedia] = useState<CertificateMedia>(
    initialSelected?.media ?? "virtual",
  );
  const [validityYears, setValidityYears] = useState<number>(
    initialSelected?.validity_years ?? 1,
  );
  const [portfolioOwner, setPortfolioOwner] = useState(
    initialSelected?.portfolio_owner ?? "",
  );
  const [handledBySindico, setHandledBySindico] = useState<boolean>(
    initialSelected?.handled_by_sindico ?? false,
  );
  const [schedulingPending, setSchedulingPending] = useState<boolean>(
    initialSelected?.scheduling_pending ?? false,
  );
  const [mediaFilter, setMediaFilter] = useState<"todos" | CertificateMedia>(
    "todos",
  );
  const [ownerFilter, setOwnerFilter] = useState<string>("todos");
  const [status, setStatus] = useState<DigitalCertificateStatus>(
    initialSelected?.status ?? "pendente",
  );
  const [notes, setNotes] = useState(initialSelected?.notes ?? "");

  // Upload de documento
  const [docValidUntil, setDocValidUntil] = useState("");
  const [uploadingKind, setUploadingKind] =
    useState<CertificateDocumentKind | null>(null);

  // Transmissão ao governo
  const [txStatus, setTxStatus] =
    useState<CertificateTransmissionStatus>("enviado");
  const [txProtocol, setTxProtocol] = useState("");
  const [txNotes, setTxNotes] = useState("");

  function openDetail(item: DigitalCertificateWithRelations) {
    setSelected(item);
    setSindicoName(item.sindico_name);
    setDocType(item.sindico_doc_type ?? "RG");
    setDocNumber(item.sindico_doc_number ?? "");
    setCpf(item.sindico_cpf ?? "");
    setEmail(item.sindico_email ?? "");
    setPhone(item.sindico_phone ?? "");
    setMandateStart(item.mandate_start ?? "");
    setMandateEnd(item.mandate_end ?? "");
    setIssuedAt(item.issued_at ?? "");
    setExpiresAt(item.expires_at ?? "");
    setMedia(item.media ?? "virtual");
    setValidityYears(item.validity_years ?? 1);
    setPortfolioOwner(item.portfolio_owner ?? "");
    setHandledBySindico(Boolean(item.handled_by_sindico));
    setSchedulingPending(Boolean(item.scheduling_pending));
    setStatus(item.status);
    setNotes(item.notes ?? "");
    setTxStatus("enviado");
    setTxProtocol("");
    setTxNotes("");
    setFeedback(null);
  }

  function handleSaveDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await updateCertificateAction({
        id: selected.id,
        sindico_name: sindicoName,
        sindico_doc_type: docType,
        sindico_doc_number: docNumber,
        sindico_cpf: cpf,
        sindico_email: email,
        sindico_phone: phone,
        mandate_start: mandateStart || null,
        mandate_end: mandateEnd || null,
        issued_at: issuedAt || null,
        expires_at: expiresAt || null,
        media,
        validity_years: media === "virtual" ? 1 : validityYears,
        portfolio_owner: portfolioOwner || null,
        handled_by_sindico: handledBySindico,
        scheduling_pending: schedulingPending,
        status,
        notes: notes || null,
      });

      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao atualizar certificado.",
        });
        return;
      }

      const updated: DigitalCertificateWithRelations = {
        ...selected,
        ...res.data,
      };
      setItems((prev) =>
        prev.map((it) => (it.id === updated.id ? updated : it)),
      );
      setSelected(updated);
      setExpiresAt(updated.expires_at ?? "");
      setFeedback({ type: "ok", text: "Certificado atualizado com sucesso." });
    });
  }

  async function handleUploadDocument(
    kind: CertificateDocumentKind,
    file: File,
  ) {
    if (!selected) return;
    setUploadingKind(kind);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set("certificate_id", selected.id);
      fd.set("kind", kind);
      if (
        (kind === "pgr" || kind === "pcmso" || kind === "ltcat") &&
        docValidUntil
      ) {
        fd.set("valid_until", docValidUntil);
      }
      fd.set("file", file);

      const res = await fetch("/api/nextcloud/certificate", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        document?: CertificateDocumentRow;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.document) {
        setFeedback({
          type: "error",
          text: json.error ?? "Erro ao anexar documento.",
        });
        return;
      }

      const nextDocs = [
        ...selected.documents.filter((d) => d.kind !== kind),
        json.document,
      ];
      const present = new Set(nextDocs.map((d) => d.kind));
      if (
        selected.assembly_minutes_path ||
        selected.assembly_minutes_share_url
      ) {
        present.add("ata_registrada");
      }
      const nextMissing = CERTIFICATE_DOCUMENT_KINDS.filter(
        (k) => !present.has(k),
      );
      const updated: DigitalCertificateWithRelations = {
        ...selected,
        documents: nextDocs,
        missing_documents: nextMissing,
        is_documentation_complete: nextMissing.length === 0,
      };
      setItems((prev) =>
        prev.map((it) => (it.id === updated.id ? updated : it)),
      );
      setSelected(updated);
      setFeedback({
        type: "ok",
        text: `${CERTIFICATE_DOC_LABELS[kind]} anexado com sucesso.`,
      });
    } finally {
      setUploadingKind(null);
    }
  }

  function handleRecordTransmission(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await recordTransmissionAction({
        certificate_id: selected.id,
        status: txStatus,
        protocol_number: txProtocol || null,
        notes: txNotes || null,
      });

      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao registrar transmissão.",
        });
        return;
      }

      const updated: DigitalCertificateWithRelations = {
        ...selected,
        transmissions: [res.data, ...selected.transmissions],
        latest_transmission_status: res.data.status,
      };
      setItems((prev) =>
        prev.map((it) => (it.id === updated.id ? updated : it)),
      );
      setSelected(updated);
      setTxProtocol("");
      setTxNotes("");
      setFeedback({
        type: "ok",
        text: "Transmissão ao governo registrada no histórico.",
      });
    });
  }

  const expiringCount = items.filter((i) => {
    const exp = getExpiryDisplay(i.expires_at, todayIso);
    return exp.isExpiringSoon;
  }).length;
  const expiredCount = items.filter((i) => {
    const exp = getExpiryDisplay(i.expires_at, todayIso);
    return exp.isExpired || i.status === "vencido";
  }).length;
  const incompleteDocCount = items.filter(
    (i) => !i.is_documentation_complete,
  ).length;
  const pendingTxCount = items.filter(
    (i) =>
      i.latest_transmission_status === "nao_enviado" ||
      i.latest_transmission_status === "rejeitado",
  ).length;

  const portfolioOwners = Array.from(
    new Set(
      items
        .map((i) => i.portfolio_owner)
        .filter((v): v is string => Boolean(v && v.trim().length > 0)),
    ),
  ).sort();

  const q = search.trim().toLowerCase();
  const visible = items.filter((item) => {
    if (q) {
      const matches =
        item.condominium_name.toLowerCase().includes(q) ||
        item.condominium_code.toLowerCase().includes(q) ||
        item.sindico_name.toLowerCase().includes(q);
      if (!matches) return false;
    }

    if (mediaFilter !== "todos" && item.media !== mediaFilter) {
      return false;
    }
    if (ownerFilter !== "todos" && item.portfolio_owner !== ownerFilter) {
      return false;
    }

    const exp = getExpiryDisplay(item.expires_at, todayIso);
    if (filter === "a_vencer") return exp.isExpiringSoon;
    if (filter === "vencidos") return exp.isExpired || item.status === "vencido";
    if (filter === "doc_incompleta") return !item.is_documentation_complete;
    if (filter === "transmissao_pendente") {
      return (
        item.latest_transmission_status === "nao_enviado" ||
        item.latest_transmission_status === "rejeitado"
      );
    }
    return true;
  });

  const selectedExp = selected
    ? getExpiryDisplay(selected.expires_at, todayIso)
    : null;

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Coluna Esquerda (5 cols): Seletor de Condomínios */}
      <aside className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Certificados Digitais
            </h1>
            <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
              {visible.length} cond.
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar condomínio ou código..."
              className="h-9 pl-9 text-xs"
            />
          </div>

          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 sm:flex-wrap">
            {[
              { key: "todos" as const, label: `Todos (${items.length})` },
              { key: "a_vencer" as const, label: `A vencer (${expiringCount})` },
              { key: "vencidos" as const, label: `Vencidos (${expiredCount})` },
              {
                key: "doc_incompleta" as const,
                label: `Docs (${incompleteDocCount})`,
              },
              {
                key: "transmissao_pendente" as const,
                label: `Gov. (${pendingTxCount})`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  filter === tab.key
                    ? "bg-[#C2410C] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={mediaFilter}
              onChange={(e) =>
                setMediaFilter(e.target.value as "todos" | CertificateMedia)
              }
              aria-label="Filtrar por tipo de certificado"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
            >
              <option value="todos">Todos os tipos</option>
              <option value="virtual">Virtual (A1)</option>
              <option value="cartao">Cartão (A3)</option>
              <option value="token">Token (A3)</option>
            </select>

            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              aria-label="Filtrar por atendente"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
            >
              <option value="todos">Todos atendentes</option>
              {portfolioOwners.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="max-h-[760px] divide-y divide-slate-100 overflow-y-auto">
          {visible.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400">
              Nenhum certificado encontrado para este filtro.
            </div>
          ) : (
            visible.map((item) => {
              const isSelected = selected?.id === item.id;
              const exp = getExpiryDisplay(item.expires_at, todayIso);
              const presentCount =
                CERTIFICATE_DOCUMENT_KINDS.length -
                item.missing_documents.length;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openDetail(item)}
                  className={`flex w-full items-center justify-between gap-3 p-4 text-left transition-colors ${
                    isSelected
                      ? "border-l-4 border-[#F97316] bg-[#FFF7ED]"
                      : "hover:bg-slate-50/70"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {item.condominium_name}
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-500 tabular-nums">
                      #{item.condominium_code} • {item.sindico_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                      <span>
                        {CERTIFICATE_MEDIA_LABELS[item.media ?? "virtual"]} ·{" "}
                        {item.validity_years ?? 1}a
                      </span>
                      {item.portfolio_owner && (
                        <span>· {item.portfolio_owner}</span>
                      )}
                      {item.handled_by_sindico && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700">
                          Síndico direto
                        </span>
                      )}
                      {item.scheduling_pending && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                          Agendar
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${exp.colorClass}`}
                    >
                      {exp.isExpired
                        ? "Vencido"
                        : item.expires_at
                          ? exp.label.replace("Vence em ", "")
                          : "Pendente"}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {presentCount}/{CERTIFICATE_DOCUMENT_KINDS.length} docs
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Coluna Direita (7 cols): Inspetor do Certificado */}
      <section className="flex flex-col gap-5 lg:col-span-7">
        {!selected ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs">
            Selecione um condomínio ao lado para inspecionar e gerenciar o certificado digital.
          </div>
        ) : (
          <>
            {/* Hero Card */}
            <article
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-white shadow-xs"
              style={{
                background:
                  "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
              }}
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-[#C2410C] tabular-nums">
                    #{selected.condominium_code}
                  </span>
                  <span
                    className={`rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold ${
                      selectedExp?.isExpired
                        ? "text-[#DC2626]"
                        : selected.status === "emitido"
                          ? "text-[#05875F]"
                          : "text-[#B36205]"
                    }`}
                  >
                    {CERT_STATUS_LABELS[selected.status]}
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                    {CERTIFICATE_MEDIA_LABELS[selected.media ?? "virtual"]} ·{" "}
                    {selected.validity_years ?? 1}{" "}
                    {(selected.validity_years ?? 1) === 1 ? "ano" : "anos"}
                  </span>
                  {selected.portfolio_owner && (
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white">
                      Cart.: {selected.portfolio_owner}
                    </span>
                  )}
                </div>

                <h2 className="text-2xl font-bold tracking-tight text-white">
                  {selected.condominium_name}
                </h2>
                <p className="font-mono text-xs text-white/90 tabular-nums">
                  Vencimento do certificado:{" "}
                  {selected.expires_at
                    ? formatDateBR(`${selected.expires_at}T12:00:00Z`)
                    : "A definir"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowEditForm((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#FFF7ED]"
              >
                {showEditForm ? (
                  <>
                    <X className="h-4 w-4" />
                    Fechar Edição
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    Editar / Renovar
                  </>
                )}
              </button>
            </article>

            {feedback && (
              <div
                role="alert"
                className={
                  feedback.type === "error"
                    ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                    : "rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
                }
              >
                {feedback.text}
              </div>
            )}

            {/* Card Síndico & Mandato (+ Formulário de Edição expansível) */}
            <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Síndico Responsável
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {selected.sindico_name}
                  </span>
                  <span className="text-xs text-slate-500">
                    {selected.sindico_email || "E-mail não informado"}
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {selected.sindico_phone || "Telefone não informado"}
                  </span>
                  {(selected.handled_by_sindico ||
                    selected.scheduling_pending) && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {selected.handled_by_sindico && (
                        <Badge variant="default">Feito pelo síndico</Badge>
                      )}
                      {selected.scheduling_pending && (
                        <Badge variant="warning">Agendar com síndico</Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Vigência do Mandato
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                      {selected.mandate_start && selected.mandate_end
                        ? `${formatDateBR(`${selected.mandate_start}T12:00:00Z`)} – ${formatDateBR(`${selected.mandate_end}T12:00:00Z`)}`
                        : "Mandato não informado"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <span className="text-xs font-semibold text-slate-800">
                      Transmissão ao Governo
                    </span>
                    <Badge
                      variant={
                        selected.latest_transmission_status === "confirmado"
                          ? "success"
                          : selected.latest_transmission_status === "rejeitado"
                            ? "danger"
                            : selected.latest_transmission_status === "enviado"
                              ? "warning"
                              : "muted"
                      }
                    >
                      {TRANSMISSION_LABELS[selected.latest_transmission_status]}
                    </Badge>
                  </div>
                </div>
              </div>

              {selected.legacy_status_note && !showEditForm && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">
                    Status original (planilha):{" "}
                  </span>
                  {selected.legacy_status_note}
                </div>
              )}

              {showEditForm && (
              <form
                onSubmit={handleSaveDetails}
                className="space-y-3 border-t border-slate-200 pt-4"
              >
                <p className="text-xs font-semibold text-slate-900">
                  Editar Dados do Síndico, Mandato e Validade do Certificado
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Nome do Síndico</Label>
                    <Input
                      value={sindicoName}
                      onChange={(e) => setSindicoName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Documento</Label>
                    <select
                      value={docType}
                      onChange={(e) =>
                        setDocType(e.target.value as "RG" | "CNH")
                      }
                      className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm"
                    >
                      <option value="RG">RG</option>
                      <option value="CNH">CNH</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Nº {docType}</Label>
                    <Input
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">CPF</Label>
                    <Input
                      value={cpf}
                      onChange={(e) => setCpf(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">E-mail</Label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Telefone / Celular</Label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="space-y-1">
                    <Label className="text-xs">Início Mandato</Label>
                    <Input
                      type="date"
                      value={mandateStart}
                      onChange={(e) => setMandateStart(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Fim Mandato</Label>
                    <Input
                      type="date"
                      value={mandateEnd}
                      onChange={(e) => setMandateEnd(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <select
                      value={media}
                      onChange={(e) => {
                        const nextMedia = e.target.value as CertificateMedia;
                        setMedia(nextMedia);
                        const nextYears =
                          nextMedia === "virtual" ? 1 : validityYears;
                        setValidityYears(nextYears);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(issuedAt)) {
                          setExpiresAt(
                            calculateCertificateExpiry(issuedAt, nextYears),
                          );
                        }
                      }}
                      className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-2.5 text-sm"
                    >
                      <option value="virtual">Virtual (A1)</option>
                      <option value="cartao">Cartão (A3)</option>
                      <option value="token">Token (A3)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Duração</Label>
                    <select
                      value={media === "virtual" ? 1 : validityYears}
                      disabled={media === "virtual"}
                      onChange={(e) => {
                        const nextYears = Number(e.target.value);
                        setValidityYears(nextYears);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(issuedAt)) {
                          setExpiresAt(
                            calculateCertificateExpiry(issuedAt, nextYears),
                          );
                        }
                      }}
                      className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-2.5 text-sm disabled:bg-slate-100"
                    >
                      <option value={1}>1 ano</option>
                      <option value={2}>2 anos</option>
                      <option value={3}>3 anos</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Emissão Cert.</Label>
                    <Input
                      type="date"
                      value={issuedAt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIssuedAt(val);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                          const years = media === "virtual" ? 1 : validityYears;
                          setExpiresAt(calculateCertificateExpiry(val, years));
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Vencimento ({media === "virtual" ? 1 : validityYears}{" "}
                      {(media === "virtual" ? 1 : validityYears) === 1
                        ? "ano"
                        : "anos"}
                      )
                    </Label>
                    <Input
                      type="date"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as DigitalCertificateStatus)
                      }
                      className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-2.5 text-sm"
                    >
                      <option value="pendente">Pendente</option>
                      <option value="emitido">Emitido</option>
                      <option value="a_vencer">A vencer</option>
                      <option value="vencido">Vencido</option>
                      <option value="em_renovacao">Em renovação</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Atendente / Carteira</Label>
                    <Input
                      value={portfolioOwner}
                      onChange={(e) => setPortfolioOwner(e.target.value)}
                      placeholder="Ex.: CAROLINE ou JESSICA"
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={handledBySindico}
                      onChange={(e) => setHandledBySindico(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-600"
                    />
                    Feito pelo síndico
                  </label>
                  <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={schedulingPending}
                      onChange={(e) => setSchedulingPending(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-600"
                    />
                    Agendar com síndico
                  </label>
                </div>

                {selected.legacy_status_note && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">
                      Status original (planilha):{" "}
                    </span>
                    {selected.legacy_status_note}
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs">Observações</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Observações internas sobre emissão ou renovação..."
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? "Salvando..." : "Salvar dados do certificado"}
                  </Button>
                </div>
              </form>
              )}
            </article>

              {/* Documentação obrigatória (5 itens) */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Documentação Obrigatória
                    </h3>
                    <p className="text-xs text-slate-500">
                      RG/CNH, Ata Registrada (referenciada da AGO), PGR, PCMSO e LTCAT.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#05875F] tabular-nums">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      {CERTIFICATE_DOCUMENT_KINDS.length -
                        selected.missing_documents.length}
                      /{CERTIFICATE_DOCUMENT_KINDS.length} anexados
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Label className="text-[11px] text-slate-500">
                        Validade:
                      </Label>
                      <Input
                        type="date"
                        value={docValidUntil}
                        onChange={(e) => setDocValidUntil(e.target.value)}
                        className="h-8 w-36 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                  {CERTIFICATE_DOCUMENT_KINDS.map((kind) => {
                    const doc = selected.documents.find((d) => d.kind === kind);
                    const ataFromAssembly =
                      kind === "ata_registrada" &&
                      !doc &&
                      (selected.assembly_minutes_path ||
                        selected.assembly_minutes_share_url);
                    const isPresent = Boolean(doc || ataFromAssembly);
                    const linkUrl =
                      doc?.share_url ??
                      (ataFromAssembly
                        ? selected.assembly_minutes_share_url
                        : null);

                    return (
                      <div
                        key={kind}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {isPresent ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                          )}
                          <div>
                            <p className="font-semibold text-slate-900">
                              {CERTIFICATE_DOC_LABELS[kind]}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {doc
                                ? `${doc.file_name}${
                                    doc.valid_until
                                      ? ` · Válido até ${formatDateBR(`${doc.valid_until}T12:00:00Z`)}`
                                      : ""
                                  }`
                                : ataFromAssembly
                                  ? "Vinculada à ata da AGO"
                                  : "Pendente de anexo"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {linkUrl && (
                            <a
                              href={linkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Visualizar
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                            <Upload className="h-3 w-3" />
                            {uploadingKind === kind ? "Enviando..." : "Anexar"}
                            <input
                              type="file"
                              accept=".pdf,.docx,image/png,image/jpeg"
                              className="hidden"
                              disabled={uploadingKind !== null}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleUploadDocument(kind, file);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Painel de Transmissão ao Governo */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <p className="text-xs font-semibold text-slate-900">
                  Transmissão ao Governo (Controle Manual & Histórico)
                </p>

                <form
                  onSubmit={handleRecordTransmission}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-4"
                >
                  <select
                    value={txStatus}
                    onChange={(e) =>
                      setTxStatus(
                        e.target.value as CertificateTransmissionStatus,
                      )
                    }
                    className="flex h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="enviado">Enviado</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="rejeitado">Rejeitado</option>
                    <option value="nao_enviado">Não enviado</option>
                  </select>
                  <Input
                    value={txProtocol}
                    onChange={(e) => setTxProtocol(e.target.value)}
                    placeholder="Nº do protocolo (opcional)"
                    className="h-9 text-xs"
                  />
                  <Input
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    placeholder="Observação..."
                    className="h-9 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isPending}
                    className="h-9"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Registrar
                  </Button>
                </form>

                {selected.transmissions.length > 0 && (
                  <div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100 text-xs">
                    {selected.transmissions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold text-slate-800">
                            {TRANSMISSION_LABELS[tx.status]}
                          </span>
                          {tx.protocol_number && (
                            <span className="ml-2 font-mono text-[11px] text-slate-600">
                              Protocolo: {tx.protocol_number}
                            </span>
                          )}
                          {tx.notes && (
                            <p className="text-[11px] text-slate-500">
                              {tx.notes}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(tx.created_at).toLocaleString("pt-BR")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
          </>
        )}
      </section>
    </div>
  );
}
