"use client";

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileText,
  FolderOpen,
  Lock,
  LockOpen,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { ParsedBoleto } from "@/src/lib/boleto";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type {
  DocumentWithCondo,
  DuplicateBarcodeMatch,
  TriageBatchRow,
  TriageDocumentSearchItem,
} from "@/src/services/triage.service";

const BoletoScannerModal = dynamic(
  () =>
    import("@/src/components/triagem/boleto-scanner-modal").then(
      (m) => m.BoletoScannerModal,
    ),
  { ssr: false },
);
import {
  addDocumentAction,
  closeBatchAction,
  deleteDocumentAction,
  loadBatchByDateAction,
  openDailyBatchAction,
  reopenBatchAction,
  searchTriageDocumentsAction,
  searchTriageDocumentsPaginatedAction,
  updateDocumentAction,
} from "@/app/(dashboard)/triagem/actions";
import {
  DOCUMENT_TYPE_LABELS,
  TRIAGE_DOCUMENT_TYPES,
} from "@/src/schemas/triage.schema";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface TriageManagerProps {
  todayDate: string;
  organizationName: string;
  initialBatch: TriageBatchRow | null;
  initialDocuments: DocumentWithCondo[];
  initialHistory: TriageDocumentSearchItem[];
  condominiums: CondominiumRow[];
  defaultRecipients: string[];
  emailConfigured: boolean;
  canEdit: boolean;
}

type ActiveTab = "malote" | "consulta";

interface SendResultPreview {
  subject: string;
  html: string;
  recipients: string[];
  mode: string;
  message: string;
}

export function TriageManager({
  todayDate,
  organizationName,
  initialBatch,
  initialDocuments,
  initialHistory,
  condominiums,
  defaultRecipients,
  emailConfigured,
  canEdit,
}: TriageManagerProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("malote");
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [batch, setBatch] = useState<TriageBatchRow | null>(initialBatch);
  const [documents, setDocuments] =
    useState<DocumentWithCondo[]>(initialDocuments);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Edição de lançamento
  const [editingDoc, setEditingDoc] = useState<DocumentWithCondo | null>(null);

  // Modal de envio / pré-visualização de e-mail
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showAllModal, setShowAllModal] = useState(false);
  const [allQuery, setAllQuery] = useState("");
  const [allDueDate, setAllDueDate] = useState("");
  const [allAmount, setAllAmount] = useState("");
  const [allStatus, setAllStatus] = useState<"todos" | "em_aberto" | "tratado">(
    "todos",
  );
  const [allResults, setAllResults] = useState<TriageDocumentSearchItem[]>(
    initialHistory.slice(0, 20),
  );
  const [allPage, setAllPage] = useState(1);
  const [allTotalPages, setAllTotalPages] = useState(1);
  const [allTotalCount, setAllTotalCount] = useState(initialHistory.length);
  const [isSearchingAll, startAllSearchTransition] = useTransition();

  // Estado controlado do formulário de lançamento (suporta Fase 1 boleto e futura Fase 2 OCR)
  const [docCondoId, setDocCondoId] = useState("");
  const [docType, setDocType] = useState<(typeof TRIAGE_DOCUMENT_TYPES)[number]>("boleto");
  const [docAmount, setDocAmount] = useState("");
  const [docDueDate, setDocDueDate] = useState(todayDate);
  const [docNotes, setDocNotes] = useState("");
  const [docBarcode, setDocBarcode] = useState("");
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannedOverdueWarning, setScannedOverdueWarning] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] =
    useState<DuplicateBarcodeMatch | null>(null);
  const [customEmail, setCustomEmail] = useState(defaultRecipients.join(", "));
  const [closeOnSend, setCloseOnSend] = useState(true);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastPreview, setLastPreview] = useState<SendResultPreview | null>(
    null,
  );

  // Aba de pesquisa (filtros compactos)
  const [historyItems, setHistoryItems] =
    useState<TriageDocumentSearchItem[]>(initialHistory);
  const [filterQuery, setFilterQuery] = useState("");
  const [filterDate, setFilterDate] = useState(todayDate);
  const [filterAmount, setFilterAmount] = useState("");
  const [filterStatus, setFilterStatus] = useState<
    "todos" | "em_aberto" | "tratado"
  >("todos");
  const [isSearching, startSearchTransition] = useTransition();

  const displayedHistory = filterDate
    ? historyItems.filter((item) => item.received_on === filterDate)
    : historyItems;

  const totalAmount = documents.reduce(
    (acc, item) => acc + Number(item.amount),
    0,
  );

  const historyTotalAmount = displayedHistory.reduce(
    (acc, item) => acc + Number(item.amount),
    0,
  );

  const isBatchClosed = batch?.status === "fechado";
  const hasActiveFilters =
    Boolean(filterQuery.trim()) ||
    Boolean(filterDate) ||
    Boolean(filterAmount.trim()) ||
    filterStatus !== "todos";

  function refreshHistory(overrides?: {
    query?: string;
    date?: string;
    amount?: string;
    treatmentStatus?: "todos" | "em_aberto" | "tratado";
  }) {
    const q = overrides?.query ?? filterQuery;
    const d = overrides?.date ?? filterDate;
    const amtStr = overrides?.amount ?? filterAmount;
    const st = overrides?.treatmentStatus ?? filterStatus;

    const parsedAmount =
      amtStr.trim() !== ""
        ? Number(amtStr.trim().replace(/\./g, "").replace(",", "."))
        : null;

    startSearchTransition(async () => {
      const res = await searchTriageDocumentsAction({
        query: q || undefined,
        date: d || undefined,
        amount:
          parsedAmount !== null && Number.isFinite(parsedAmount)
            ? parsedAmount
            : null,
        treatmentStatus: st,
      });

      if (res.ok && res.data) {
        setHistoryItems(res.data);
      }
    });
  }

  function runAllDocumentsSearch(overrides?: {
    query?: string;
    dueDate?: string;
    amount?: string;
    treatmentStatus?: "todos" | "em_aberto" | "tratado";
    page?: number;
  }) {
    const q = overrides?.query ?? allQuery;
    const due = overrides?.dueDate ?? allDueDate;
    const amtStr = overrides?.amount ?? allAmount;
    const st = overrides?.treatmentStatus ?? allStatus;
    const nextPage = overrides?.page ?? 1;

    const parsedAmount =
      amtStr.trim() !== ""
        ? Number(amtStr.trim().replace(/\./g, "").replace(",", "."))
        : null;

    startAllSearchTransition(async () => {
      const res = await searchTriageDocumentsPaginatedAction({
        query: q || undefined,
        dueDate: due || undefined,
        amount:
          parsedAmount !== null && Number.isFinite(parsedAmount)
            ? parsedAmount
            : null,
        treatmentStatus: st,
        page: nextPage,
        pageSize: 20,
      });
      if (res.ok && res.data) {
        setAllResults(res.data.items);
        setAllPage(res.data.page);
        setAllTotalPages(res.data.totalPages);
        setAllTotalCount(res.data.totalCount);
      }
    });
  }

  function openAllDocumentsModal() {
    setShowAllModal(true);
    runAllDocumentsSearch({ page: 1 });
  }

  function handleChangeDate(newDate: string) {
    if (!newDate) return;
    setSelectedDate(newDate);
    setFilterDate(newDate);
    setDocDueDate(newDate);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastPreview(null);
    startTransition(async () => {
      const res = await loadBatchByDateAction(newDate);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Não foi possível carregar o lote deste dia.");
        return;
      }
      setBatch(res.data.batch);
      setDocuments(res.data.documents);
    });
    if (activeTab === "consulta") {
      refreshHistory({ date: newDate });
    }
  }

  function handleOpenBatch() {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await openDailyBatchAction(selectedDate);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao abrir lote do dia.");
        return;
      }
      setBatch(res.data);
      setSuccessMsg("Lote aberto. Já é possível lançar documentos.");
    });
  }

  function handleReopenBatch() {
    if (!batch) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await reopenBatchAction(batch.id);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Não foi possível reabrir o lote.");
        return;
      }
      setBatch(res.data);
      setSuccessMsg("Lote reaberto. Já é possível incluir novos documentos.");
      refreshHistory();
    });
  }

  function submitNewDocument(allowDuplicate: boolean) {
    if (!batch) return;

    const formData = new FormData();
    formData.set("triage_batch_id", batch.id);
    formData.set("received_on", selectedDate);
    formData.set("condominium_id", docCondoId);
    formData.set("type", docType);
    formData.set("amount", docAmount);
    formData.set("due_date", docDueDate);
    formData.set("notes", docNotes);
    formData.set("barcode", docBarcode);
    formData.set("allow_duplicate", allowDuplicate ? "true" : "false");

    setErrorMsg(null);
    setSuccessMsg(null);
    if (!allowDuplicate) setDuplicateWarning(null);

    startTransition(async () => {
      const res = await addDocumentAction(formData);
      if (!res.ok || !res.data) {
        if (res.duplicate) {
          setDuplicateWarning(res.duplicate);
        }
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
      setDocCondoId("");
      setDocAmount("");
      setDocDueDate(selectedDate);
      setDocNotes("");
      setDocBarcode("");
      setScannedOverdueWarning(null);
      setDuplicateWarning(null);
      setSuccessMsg("Documento lançado com sucesso.");
      refreshHistory();
    });
  }

  function handleAddDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitNewDocument(false);
  }

  function handleApplyScannedBoleto(parsed: ParsedBoleto) {
    setDocBarcode(parsed.barcode ?? parsed.digitableLine);
    if (parsed.amountCents !== null) {
      setDocAmount((parsed.amountCents / 100).toFixed(2));
    }
    if (parsed.dueDate) {
      setDocDueDate(parsed.dueDate);
      if (parsed.dueDate < selectedDate) {
        setScannedOverdueWarning(
          `Atenção: este boleto venceu em ${formatDateBR(`${parsed.dueDate}T12:00:00Z`)}.`,
        );
      } else {
        setScannedOverdueWarning(null);
      }
    } else {
      setScannedOverdueWarning(null);
    }
    setDuplicateWarning(null);
    setSuccessMsg(
      `Boleto lido (${parsed.bankName ?? "Boleto"}). Confira os campos e selecione o condomínio.`,
    );
  }

  function handleUpdateDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDoc) return;

    const formData = new FormData(event.currentTarget);
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await updateDocumentAction(editingDoc.id, formData);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Não foi possível atualizar o lançamento.");
        return;
      }

      const condo = condominiums.find(
        (c) => c.id === res.data!.condominium_id,
      );
      const updated: DocumentWithCondo = {
        ...res.data,
        amount: Number(res.data.amount),
        condominium_name: condo?.name ?? editingDoc.condominium_name,
      };

      setDocuments((prev) =>
        prev
          .map((d) => (d.id === updated.id ? updated : d))
          .sort((a, b) => a.due_date.localeCompare(b.due_date)),
      );
      setEditingDoc(null);
      setSuccessMsg("Lançamento atualizado.");
      refreshHistory();
    });
  }

  function handleDeleteDocument(docId: string, fromSearch = false) {
    const confirmText = fromSearch
      ? "Deseja excluir este lançamento permanentemente do histórico?"
      : "Deseja excluir este lançamento do malote?";
    if (!window.confirm(confirmText)) {
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await deleteDocumentAction(docId, true);
      if (!res.ok) {
        setErrorMsg(res.error ?? "Não foi possível excluir o lançamento.");
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setHistoryItems((prev) => prev.filter((d) => d.id !== docId));
      setSuccessMsg("Lançamento excluído.");
    });
  }

  function handleCloseBatch() {
    if (!batch) return;
    if (
      !window.confirm(
        "Fechar o lote de hoje e marcar todos os lançamentos como tratados?",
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
      setDocuments((prev) =>
        prev.map((doc) => ({
          ...doc,
          status: "arquivado",
          sent_on: selectedDate,
        })),
      );
      setSuccessMsg("Lote fechado e lançamentos marcados como tratados.");
      refreshHistory();
    });
  }

  async function handleSendEmailReport(event: React.FormEvent) {
    event.preventDefault();
    setSendError(null);
    setIsSendingEmail(true);

    try {
      const res = await fetch("/api/reports/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_date: selectedDate,
          custom_email: customEmail.trim() || undefined,
          close_batch: !isBatchClosed && closeOnSend,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        message?: string;
        mode?: string;
        subject?: string;
        html?: string;
        recipients?: string[];
        batchClosed?: boolean;
      };

      if (!res.ok || !data.ok) {
        setSendError(data.error ?? "Não foi possível enviar o relatório.");
        return;
      }

      if (data.batchClosed && batch) {
        setBatch({
          ...batch,
          status: "fechado",
          closed_at: new Date().toISOString(),
        });
        setDocuments((prev) =>
          prev.map((doc) => ({
            ...doc,
            status: "arquivado",
            sent_on: selectedDate,
          })),
        );
        refreshHistory();
      }

      if (data.html && data.subject) {
        setLastPreview({
          subject: data.subject,
          html: data.html,
          recipients: data.recipients ?? [],
          mode: data.mode ?? "logged_test",
          message: data.message ?? "Relatório processado com sucesso.",
        });
      }

      setSuccessMsg(data.message ?? "Relatório encaminhado com sucesso.");
      setShowEmailModal(false);
      setShowPreviewModal(true);
    } catch {
      setSendError("Erro de comunicação ao tentar enviar o relatório.");
    } finally {
      setIsSendingEmail(false);
    }
  }

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    refreshHistory();
  }

  function handleClearFilters() {
    setFilterQuery("");
    setFilterDate(selectedDate);
    setFilterAmount("");
    setFilterStatus("todos");
    refreshHistory({
      query: "",
      date: selectedDate,
      amount: "",
      treatmentStatus: "todos",
    });
  }

  function openPdfReport(dateIso: string) {
    window.open(
      `/relatorio-triagem?date=${encodeURIComponent(dateIso)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  const uniqueCondosInBatch = new Set(documents.map((d) => d.condominium_id)).size;
  const recentFeed = historyItems.slice(0, 5);
  const loteProgress =
    documents.length === 0
      ? 8
      : isBatchClosed
        ? 100
        : Math.min(92, 20 + documents.length * 10);

  return (
    <div className="space-y-5">
      {/* Unified Top Summary Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  Triagem de Malote
                </h1>
                <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                  {documents.length} no lote
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Lançamento diário, envio de relatório por e-mail/PDF e consulta de lançamentos.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500">
                Recebido no Lote
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {formatCurrencyBRL(totalAmount)}
              </span>
            </div>
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500">
                Documentos
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {documents.length}
              </span>
            </div>
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500">
                Condomínios
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {uniqueCondosInBatch}
              </span>
            </div>
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500">
                Base Pesquisável
              </span>
              <span className="text-lg font-bold text-[#C2410C] tabular-nums">
                {historyItems.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Feedback compacto */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {successMsg}
          </span>
          <button type="button" onClick={() => setSuccessMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inverted 5/7 Split: Esquerda (Lote Laranja + Lançar Documento) | Direita (Tabela Malote/Pesquisa + Últimos Recebimentos) */}
      <main className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Coluna Esquerda (5 cols) */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Card Laranja do Lote Ativo */}
          <section
            className="flex flex-col gap-4 rounded-2xl p-5 text-white shadow-xs"
            style={{
              background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/95">
                Lote Ativo · {formatDateBR(`${selectedDate}T12:00:00Z`)}
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#C2410C]">
                {!batch
                  ? "Sem lote"
                  : isBatchClosed
                    ? "Fechado"
                    : "Aberto"}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-3xl font-bold tracking-tight text-white tabular-nums">
                {formatCurrencyBRL(totalAmount)}
              </h2>
              <span className="text-xs font-medium text-white/90 tabular-nums">
                {documents.length} documento(s)
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${loteProgress}%`,
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {!batch && canEdit && (
                  <button
                    type="button"
                    onClick={handleOpenBatch}
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-orange-50 disabled:opacity-60"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Abrir Lote
                  </button>
                )}

                {documents.length > 0 && canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setSendError(null);
                      setShowEmailModal(true);
                    }}
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-orange-50 disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    E-mail
                  </button>
                )}

                {documents.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => openPdfReport(selectedDate)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                    >
                      <FileText className="h-3.5 w-3.5 text-slate-500" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Prévia
                    </button>
                  </>
                )}
              </div>

              {batch?.status === "aberto" && canEdit && (
                <button
                  type="button"
                  onClick={handleCloseBatch}
                  disabled={isPending || documents.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50"
                >
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                  Fechar Lote
                </button>
              )}

              {isBatchClosed && canEdit && (
                <button
                  type="button"
                  onClick={handleReopenBatch}
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50"
                >
                  <LockOpen className="h-3.5 w-3.5 text-slate-500" />
                  Reabrir Lote
                </button>
              )}
            </div>
          </section>

          {/* Card Lançar Documento */}
          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Lançar Documento
              </h2>
              {batch?.status === "aberto" &&
                canEdit &&
                (docType === "boleto" || docType === "boleto_nota") && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowScannerModal(true)}
                    className="h-9 rounded-xl bg-[#FFF7ED] px-3 text-xs font-semibold text-[#C2410C] ring-1 ring-[#FED7AA] hover:bg-orange-100 sm:h-8"
                  >
                    <ScanBarcode className="h-4 w-4" />
                    Ler boleto
                  </Button>
                )}
            </div>

            {batch?.status === "aberto" && canEdit ? (
              <form
                key={selectedDate}
                onSubmit={handleAddDocument}
                className="flex flex-col gap-3"
              >
                <div className="space-y-1">
                  <Label
                    htmlFor="condominium_id"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Condomínio
                  </Label>
                  <select
                    id="condominium_id"
                    name="condominium_id"
                    value={docCondoId}
                    onChange={(e) => setDocCondoId(e.target.value)}
                    required
                    className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#F97316] focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                  >
                    <option value="">Selecione...</option>
                    {condominiums
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="amount"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Valor (R$)
                    </Label>
                    <Input
                      id="amount"
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0"
                      value={docAmount}
                      onChange={(e) => setDocAmount(e.target.value)}
                      placeholder="0,00"
                      className="h-10 rounded-xl"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="due_date"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Vencimento
                    </Label>
                    <Input
                      id="due_date"
                      name="due_date"
                      type="date"
                      min={selectedDate}
                      value={docDueDate}
                      onChange={(e) => setDocDueDate(e.target.value)}
                      className="h-10 rounded-xl"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="type"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Tipo
                    </Label>
                    <select
                      id="type"
                      name="type"
                      value={docType}
                      onChange={(e) =>
                        setDocType(
                          e.target.value as (typeof TRIAGE_DOCUMENT_TYPES)[number],
                        )
                      }
                      required
                      className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-[#F97316] focus:outline-none focus:ring-1 focus:ring-[#F97316]"
                    >
                      {TRIAGE_DOCUMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {DOCUMENT_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {docBarcode && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-800">
                    <span className="truncate font-mono">
                      Código lido ({docBarcode.length} dígitos)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDocBarcode("")}
                      className="font-semibold text-emerald-900 hover:underline"
                    >
                      Limpar
                    </button>
                  </div>
                )}

                {scannedOverdueWarning && (
                  <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {scannedOverdueWarning}
                  </div>
                )}

                {duplicateWarning && (
                  <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <p className="font-semibold">
                      Boleto já lançado anteriormente em{" "}
                      {formatDateBR(`${duplicateWarning.received_on}T12:00:00Z`)} para{" "}
                      {duplicateWarning.condominium_name} (
                      {formatCurrencyBRL(duplicateWarning.amount)}).
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setShowAllModal(true);
                          runAllDocumentsSearch({
                            query: duplicateWarning.condominium_name,
                          });
                        }}
                        className="h-8 bg-white text-xs"
                      >
                        Ver lançamento anterior
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => submitNewDocument(true)}
                        disabled={isPending}
                        className="h-8 bg-red-600 text-xs text-white hover:bg-red-700"
                      >
                        Confirmar duplicidade e lançar
                      </Button>
                    </div>
                  </div>
                )}

                <Input
                  id="notes"
                  name="notes"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Observação opcional (ex.: conta de água, manutenção...)"
                  className="h-10 rounded-xl bg-slate-50/70 text-sm"
                />

                <Button
                  type="submit"
                  className="h-10 w-full rounded-xl bg-[#C2410C] text-sm font-semibold text-white hover:bg-[#EA580C]"
                  disabled={isPending}
                >
                  <Plus className="h-4 w-4" />
                  {isPending ? "Salvando..." : "Lançar"}
                </Button>
              </form>
            ) : isBatchClosed ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
                <p>
                  O lote de{" "}
                  <strong>{formatDateBR(`${selectedDate}T12:00:00Z`)}</strong>{" "}
                  está fechado (<strong>Tratado</strong>).
                </p>
                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleReopenBatch}
                    disabled={isPending}
                  >
                    <LockOpen className="h-3.5 w-3.5" />
                    Reabrir Lote para Incluir
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                <p>
                  Nenhum lote aberto para{" "}
                  <strong>{formatDateBR(`${selectedDate}T12:00:00Z`)}</strong>.
                </p>
                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleOpenBatch}
                    disabled={isPending}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Abrir Lote do Dia
                  </Button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Coluna Direita (7 cols) */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div role="tablist" aria-label="Modo de visualização" className="flex items-center gap-2">
                <button
                  role="tab"
                  aria-selected={activeTab === "malote"}
                  type="button"
                  onClick={() => setActiveTab("malote")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === "malote"
                      ? "bg-[#C2410C] text-white"
                      : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <span>Malote ({formatDateBR(`${selectedDate}T12:00:00Z`)})</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      activeTab === "malote"
                        ? "bg-white text-[#C2410C]"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {documents.length}
                  </span>
                </button>

                <button
                  role="tab"
                  aria-selected={activeTab === "consulta"}
                  type="button"
                  onClick={() => {
                    setActiveTab("consulta");
                    refreshHistory();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === "consulta"
                      ? "bg-[#C2410C] text-white"
                      : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <span>Pesquisar</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      activeTab === "consulta"
                        ? "bg-white text-[#C2410C]"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {historyItems.length}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => handleChangeDate(e.target.value)}
                  disabled={isPending}
                  aria-label="Data do malote"
                  className="h-9 w-40 rounded-xl font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openAllDocumentsModal}
                  className="h-9 rounded-xl border-slate-200 px-3 text-xs font-semibold"
                >
                  <Search className="h-3.5 w-3.5 text-[#C2410C]" />
                  Ver todos
                </Button>
              </div>
            </div>

      {/* ABA 1: MALOTE DO DIA */}
      {activeTab === "malote" && (
        <div className="space-y-4">

          {/* Lista Mobile em Cards (sem scroll horizontal) */}
          <div className="space-y-2.5 md:hidden">
            {documents.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Nenhum documento lançado hoje.
              </div>
            ) : (
              <>
                {documents.map((doc) => {
                  const treated = isBatchClosed || doc.status === "arquivado";
                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            {doc.condominium_name}
                          </div>
                          {doc.notes && (
                            <div className="mt-0.5 text-xs text-slate-500">
                              {doc.notes}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 font-mono text-sm font-semibold text-slate-900">
                          {formatCurrencyBRL(doc.amount)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge>{DOCUMENT_TYPE_LABELS[doc.type]}</Badge>
                          <Badge variant={treated ? "success" : "muted"}>
                            {treated ? "Tratado" : "Em aberto"}
                          </Badge>
                          <span className="text-xs text-slate-500">
                            Venc. {formatDateBR(`${doc.due_date}T12:00:00Z`)}
                          </span>
                        </div>

                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingDoc(doc)}
                              disabled={isPending}
                              title="Editar lançamento"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDocument(doc.id, false)}
                              disabled={isPending}
                              title="Excluir lançamento"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold">
                  <span className="text-slate-600">
                    {documents.length} documento(s)
                  </span>
                  <span className="font-mono text-sm text-orange-600">
                    Total: {formatCurrencyBRL(totalAmount)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Tabela limpa do Malote (Desktop) */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Condomínio</th>
                    <th className="px-4 py-2.5">Tipo</th>
                    <th className="px-4 py-2.5">Vencimento</th>
                    <th className="px-4 py-2.5 text-right">Valor</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canEdit && (
                      <th className="px-4 py-2.5 text-right">Ações</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 6 : 5}
                        className="px-4 py-8 text-center text-sm text-slate-400"
                      >
                        Nenhum documento lançado hoje.
                      </td>
                    </tr>
                  ) : (
                    documents.map((doc) => {
                      const treated =
                        isBatchClosed || doc.status === "arquivado";
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {doc.condominium_name}
                            {doc.notes && (
                              <div className="text-xs font-normal text-slate-500">
                                {doc.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge>{DOCUMENT_TYPE_LABELS[doc.type]}</Badge>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {formatDateBR(`${doc.due_date}T12:00:00Z`)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900">
                            {formatCurrencyBRL(doc.amount)}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge variant={treated ? "success" : "muted"}>
                              {treated ? "Tratado" : "Em aberto"}
                            </Badge>
                          </td>
                          {canEdit && (
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingDoc(doc)}
                                  disabled={isPending}
                                  title="Editar lançamento"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteDocument(doc.id, false)
                                  }
                                  disabled={isPending}
                                  title="Excluir lançamento"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {documents.length > 0 && (
                  <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold">
                    <tr>
                      <td colSpan={2} className="px-4 py-2.5 text-slate-600">
                        {documents.length} documento(s)
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">
                        Total:
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-sm text-orange-600">
                        {formatCurrencyBRL(totalAmount)}
                      </td>
                      <td colSpan={canEdit ? 2 : 1} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: PESQUISAR LANÇAMENTOS (COMPACTA) */}
      {activeTab === "consulta" && (
        <div className="space-y-3">
          {/* Barra única de filtros (responsiva 2 colunas no mobile) */}
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:flex sm:flex-wrap sm:items-center"
          >
            <div className="relative col-span-2 sm:min-w-[220px] sm:flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                list="condos-datalist"
                placeholder="Buscar condomínio ou observação..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="h-10 pl-8 text-sm sm:h-9"
              />
              <datalist id="condos-datalist">
                {condominiums.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <Input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              title="Filtrar por dia"
              className="h-10 w-full text-sm sm:h-9 sm:w-36"
            />

            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="Valor (R$)"
              value={filterAmount}
              onChange={(e) => setFilterAmount(e.target.value)}
              title="Filtrar por valor"
              className="h-10 w-full text-sm sm:h-9 sm:w-32"
            />

            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(
                  e.target.value as "todos" | "em_aberto" | "tratado",
                )
              }
              title="Filtrar por status"
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:h-9 sm:w-auto"
            >
              <option value="todos">Todos</option>
              <option value="tratado">Tratados</option>
              <option value="em_aberto">Em aberto</option>
            </select>

            <div className="flex items-center gap-1.5">
              <Button
                type="submit"
                size="sm"
                className="h-10 flex-1 sm:h-9 sm:flex-none"
                disabled={isSearching}
              >
                {isSearching ? "..." : "Buscar"}
              </Button>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 px-2.5 sm:h-9"
                  onClick={handleClearFilters}
                  disabled={isSearching}
                  title="Limpar filtros"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </form>

          {/* Resultados Mobile em Cards */}
          <div className="space-y-2.5 md:hidden">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <span>
                <strong>{displayedHistory.length}</strong> lançamento(s)
              </span>
              <span>
                Soma:{" "}
                <strong className="font-mono text-orange-600">
                  {formatCurrencyBRL(historyTotalAmount)}
                </strong>
              </span>
            </div>
            {displayedHistory.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Nenhum lançamento encontrado.
              </div>
            ) : (
              displayedHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-400">
                        Lote {formatDateBR(`${item.batch_date}T12:00:00Z`)}
                      </div>
                      <div className="font-semibold text-slate-900">
                        {item.condominium_name}
                      </div>
                      {item.notes && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {item.notes}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 font-mono text-sm font-semibold text-slate-900">
                      {formatCurrencyBRL(item.amount)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge>{DOCUMENT_TYPE_LABELS[item.type]}</Badge>
                      <Badge variant={item.is_treated ? "success" : "muted"}>
                        {item.is_treated ? "Tratado" : "Em aberto"}
                      </Badge>
                      <span className="text-xs text-slate-500">
                        Venc. {formatDateBR(`${item.due_date}T12:00:00Z`)}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openPdfReport(item.batch_date)}
                        title="Abrir PDF do dia"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <FileText className="h-4 w-4" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDocument(item.id, true)}
                          disabled={isPending}
                          title="Excluir lançamento"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tabela compacta de resultados (Desktop) */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs text-slate-600">
              <span>
                <strong>{displayedHistory.length}</strong> lançamento(s)
              </span>
              <span>
                Soma:{" "}
                <strong className="font-mono text-orange-600">
                  {formatCurrencyBRL(historyTotalAmount)}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Dia</th>
                    <th className="px-4 py-2.5">Condomínio</th>
                    <th className="px-4 py-2.5">Tipo</th>
                    <th className="px-4 py-2.5">Vencimento</th>
                    <th className="px-4 py-2.5 text-right">Valor</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-400"
                      >
                        Nenhum lançamento encontrado.
                      </td>
                    </tr>
                  ) : (
                    displayedHistory.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 text-xs font-medium text-slate-600">
                          {formatDateBR(`${item.batch_date}T12:00:00Z`)}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {item.condominium_name}
                          {item.notes && (
                            <div className="text-xs font-normal text-slate-500">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge>{DOCUMENT_TYPE_LABELS[item.type]}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {formatDateBR(`${item.due_date}T12:00:00Z`)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900">
                          {formatCurrencyBRL(item.amount)}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={item.is_treated ? "success" : "muted"}
                          >
                            {item.is_treated ? "Tratado" : "Em aberto"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openPdfReport(item.batch_date)}
                              title="Abrir PDF do dia"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteDocument(item.id, true)
                                }
                                disabled={isPending}
                                title="Excluir lançamento"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {allTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-600">
                <span>
                  Exibindo 20 por página · Total de {allTotalCount} registro(s)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSearchingAll || allPage <= 1}
                    onClick={() => runAllDocumentsSearch({ page: allPage - 1 })}
                  >
                    Anterior
                  </Button>
                  <span className="font-semibold tabular-nums">
                    {allPage} / {allTotalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSearchingAll || allPage >= allTotalPages}
                    onClick={() => runAllDocumentsSearch({ page: allPage + 1 })}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
          </section>

          {/* Últimos Recebimentos (Feed) */}
          <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Últimos Recebimentos (Base {historyItems.length})
              </h2>
              <button
                type="button"
                onClick={openAllDocumentsModal}
                className="text-xs font-semibold text-[#C2410C] hover:underline"
              >
                Ver todos os lançamentos
              </button>
            </div>

            {recentFeed.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Nenhum recebimento recente registrado.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentFeed.map((item) => {
                  const treated =
                    item.batch_status === "fechado" ||
                    item.status === "arquivado";
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                          <ClipboardList className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {item.condominium_name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {DOCUMENT_TYPE_LABELS[item.type] ?? item.type} ·{" "}
                            {formatDateBR(`${item.received_on}T12:00:00Z`)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(item.amount)}
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            treated ? "text-[#05875F]" : "text-[#C2410C]"
                          }`}
                        >
                          {treated ? "Tratado" : "Recebido"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* MODAL: TODOS OS LANÇAMENTOS (PESQUISA POR VENCIMENTO, CONDOMÍNIO OU EMPRESA) */}
      {showScannerModal && (
        <BoletoScannerModal
          onClose={() => setShowScannerModal(false)}
          onApply={handleApplyScannedBoleto}
        />
      )}
      {showAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Todos os Lançamentos da Triagem
                </h3>
                <p className="text-xs text-slate-500">
                  Pesquise por vencimento, nome do condomínio ou nome da empresa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAllDocumentsSearch({ page: 1 });
              }}
              className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-12"
            >
              <div className="relative sm:col-span-5">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <Input
                  list="condos-datalist"
                  value={allQuery}
                  onChange={(e) => setAllQuery(e.target.value)}
                  placeholder="Condomínio ou empresa (ex.: LIGHT, Moraes...)"
                  className="h-9 bg-white pl-9 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  type="date"
                  value={allDueDate}
                  onChange={(e) => setAllDueDate(e.target.value)}
                  title="Filtrar por vencimento"
                  aria-label="Filtrar por vencimento"
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={allAmount}
                  onChange={(e) => setAllAmount(e.target.value)}
                  placeholder="Valor (R$)"
                  className="h-9 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  value={allStatus}
                  onChange={(e) =>
                    setAllStatus(
                      e.target.value as "todos" | "em_aberto" | "tratado",
                    )
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                >
                  <option value="todos">Todos</option>
                  <option value="tratado">Tratados</option>
                  <option value="em_aberto">Em aberto</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5 sm:col-span-1">
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSearchingAll}
                  className="h-9 w-full"
                >
                  {isSearchingAll ? "..." : "Buscar"}
                </Button>
              </div>
              {(allQuery || allDueDate || allAmount || allStatus !== "todos") && (
                <div className="sm:col-span-12">
                  <button
                    type="button"
                    onClick={() => {
                      setAllQuery("");
                      setAllDueDate("");
                      setAllAmount("");
                      setAllStatus("todos");
                      runAllDocumentsSearch({
                        query: "",
                        dueDate: "",
                        amount: "",
                        treatmentStatus: "todos",
                        page: 1,
                      });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Limpar filtros
                  </button>
                </div>
              )}
            </form>

            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2 text-xs text-slate-600">
              <span>
                <strong>{allTotalCount}</strong> lançamento(s) · Página{" "}
                <strong>{allPage}</strong> de <strong>{allTotalPages}</strong>
              </span>
              <span>
                Soma da página:{" "}
                <strong className="font-mono text-[#C2410C]">
                  {formatCurrencyBRL(
                    allResults.reduce((acc, i) => acc + Number(i.amount), 0),
                  )}
                </strong>
              </span>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Dia</th>
                    <th className="px-4 py-2.5">Condomínio / Empresa</th>
                    <th className="px-4 py-2.5">Tipo</th>
                    <th className="px-4 py-2.5">Vencimento</th>
                    <th className="px-4 py-2.5 text-right">Valor</th>
                    <th className="px-4 py-2.5">Status</th>
                    {canEdit && <th className="px-4 py-2.5 text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allResults.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit ? 7 : 6}
                        className="px-4 py-10 text-center text-sm text-slate-400"
                      >
                        Nenhum lançamento encontrado para os filtros informados.
                      </td>
                    </tr>
                  ) : (
                    allResults.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-600 tabular-nums">
                          {formatDateBR(`${item.batch_date}T12:00:00Z`)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {item.condominium_name}
                          </div>
                          {item.notes && (
                            <div className="text-[11px] text-slate-500">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge>
                            {DOCUMENT_TYPE_LABELS[item.type] ?? item.type}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                          {formatDateBR(`${item.due_date}T12:00:00Z`)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrencyBRL(item.amount)}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={item.is_treated ? "success" : "muted"}
                          >
                            {item.is_treated ? "Tratado" : "Em aberto"}
                          </Badge>
                        </td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setShowAllModal(false);
                                  setEditingDoc(item);
                                }}
                                title="Editar lançamento"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteDocument(
                                    item.id,
                                    item.triage_batch_id === batch?.id,
                                  );
                                  setAllResults((prev) =>
                                    prev.filter((d) => d.id !== item.id),
                                  );
                                }}
                                disabled={isPending}
                                title="Excluir lançamento"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {allTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-600">
                <span>
                  Exibindo 20 por página · Total de {allTotalCount} registro(s)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSearchingAll || allPage <= 1}
                    onClick={() => runAllDocumentsSearch({ page: allPage - 1 })}
                  >
                    Anterior
                  </Button>
                  <span className="font-semibold tabular-nums">
                    {allPage} / {allTotalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSearchingAll || allPage >= allTotalPages}
                    onClick={() => runAllDocumentsSearch({ page: allPage + 1 })}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: EDITAR LANÇAMENTO */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                Editar Lançamento
              </div>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateDocument} className="space-y-3 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit_condo" className="text-xs">
                  Condomínio
                </Label>
                <select
                  id="edit_condo"
                  name="condominium_id"
                  defaultValue={editingDoc.condominium_id}
                  required
                  className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  {condominiums.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit_amount" className="text-xs">
                    Valor (R$)
                  </Label>
                  <Input
                    id="edit_amount"
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={editingDoc.amount}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit_due_date" className="text-xs">
                    Vencimento
                  </Label>
                  <Input
                    id="edit_due_date"
                    name="due_date"
                    type="date"
                    min={editingDoc.received_on}
                    defaultValue={editingDoc.due_date}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit_type" className="text-xs">
                  Tipo
                </Label>
                <select
                  id="edit_type"
                  name="type"
                  defaultValue={editingDoc.type}
                  required
                  className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  {TRIAGE_DOCUMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {DOCUMENT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit_notes" className="text-xs">
                  Observação
                </Label>
                <Input
                  id="edit_notes"
                  name="notes"
                  defaultValue={editingDoc.notes ?? ""}
                  placeholder="Observação opcional..."
                  className="h-9"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingDoc(null)}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENCAMINHAR RELATÓRIO POR E-MAIL */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Mail className="h-5 w-5 text-orange-500" />
                Encaminhar Relatório do Malote
              </div>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSendEmailReport} className="space-y-4 p-5">
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  emailConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                {emailConfigured ? (
                  <span>
                    <strong>E-mail conectado:</strong> o relatório será enviado
                    para a caixa de entrada informada.
                  </span>
                ) : (
                  <span>
                    <strong>Modo de teste ativo:</strong> conecte{" "}
                    <code>GMAIL_USER</code> e <code>GMAIL_APP_PASSWORD</code> no{" "}
                    <code>.env.local</code> para disparo real. Ao clicar abaixo,
                    geramos o teste e abrimos a prévia do e-mail.
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom_email">
                  E-mail de destino (separe por vírgula para vários)
                </Label>
                <Input
                  id="custom_email"
                  type="text"
                  placeholder="ex.: financeiro@indik.com.br"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  required={defaultRecipients.length === 0}
                />
                {defaultRecipients.length > 0 && (
                  <p className="text-xs text-slate-500">
                    Padrão: {defaultRecipients.join(", ")}
                  </p>
                )}
              </div>

              {!isBatchClosed && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={closeOnSend}
                    onChange={(e) => setCloseOnSend(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                  />
                  <span>
                    <strong>Fechar o lote ao enviar</strong> — marca os{" "}
                    {documents.length} lançamento(s) como{" "}
                    <strong>Tratados</strong>.
                  </span>
                </label>
              )}

              {sendError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {sendError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowEmailModal(false)}
                  disabled={isSendingEmail}
                >
                  Cancelar
                </Button>
                <Button type="submit" size="sm" disabled={isSendingEmail}>
                  <Send className="h-3.5 w-3.5" />
                  {isSendingEmail
                    ? "Enviando..."
                    : emailConfigured
                      ? "Enviar Agora"
                      : "Gerar Teste & Ver Prévia"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRÉ-VISUALIZAÇÃO DO E-MAIL */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Pré-visualização do Relatório (como sai no E-mail)
                </h3>
                <p className="text-xs text-slate-500">
                  {lastPreview
                    ? `Para: ${lastPreview.recipients.join(", ")} · ${lastPreview.subject}`
                    : `[Triagem Malote] ${organizationName} — ${formatDateBR(`${selectedDate}T12:00:00Z`)} (${documents.length} itens)`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openPdfReport(selectedDate)}
                >
                  <FileText className="h-3.5 w-3.5" />
                  PDF
                </Button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5">
              {lastPreview ? (
                <div dangerouslySetInnerHTML={{ __html: lastPreview.html }} />
              ) : (
                <div className="mx-auto max-w-2xl overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="bg-[#f36f21] px-6 py-4 text-white">
                    <div className="text-[11px] uppercase tracking-wider opacity-90">
                      Relatório de Triagem e Recebimento de Malote
                    </div>
                    <h2 className="mt-1 text-lg font-bold">
                      {organizationName}
                    </h2>
                  </div>
                  <div className="space-y-4 p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-slate-500">
                          Data do malote
                        </div>
                        <div className="text-base font-bold text-slate-900">
                          {formatDateBR(`${selectedDate}T12:00:00Z`)}
                        </div>
                      </div>
                      <Badge variant={isBatchClosed ? "success" : "default"}>
                        {isBatchClosed ? "Lote Fechado (Tratado)" : "Em Aberto"}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] uppercase text-slate-500">
                          Documentos
                        </div>
                        <div className="text-lg font-bold text-slate-900">
                          {documents.length}
                        </div>
                      </div>
                      <div className="rounded-md border border-orange-200 bg-orange-50 p-3">
                        <div className="text-[11px] uppercase text-orange-800">
                          Valor Total
                        </div>
                        <div className="text-lg font-bold text-orange-700">
                          {formatCurrencyBRL(totalAmount)}
                        </div>
                      </div>
                    </div>

                    <table className="w-full border-collapse border border-slate-200 text-left text-sm">
                      <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                        <tr>
                          <th className="border-b border-slate-200 px-3 py-2">
                            Condomínio / Obs.
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2">
                            Tipo
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2">
                            Vencimento
                          </th>
                          <th className="border-b border-slate-200 px-3 py-2 text-right">
                            Valor
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {documents.map((doc) => (
                          <tr key={doc.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {doc.condominium_name}
                              {doc.notes && (
                                <div className="text-xs font-normal text-slate-500">
                                  {doc.notes}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {DOCUMENT_TYPE_LABELS[doc.type]}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {formatDateBR(`${doc.due_date}T12:00:00Z`)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                              {formatCurrencyBRL(doc.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 font-bold">
                        <tr>
                          <td
                            colSpan={2}
                            className="border-t border-slate-300 px-3 py-2"
                          >
                            Total: {documents.length}
                          </td>
                          <td className="border-t border-slate-300 px-3 py-2 text-right">
                            Soma:
                          </td>
                          <td className="border-t border-slate-300 px-3 py-2 text-right font-mono">
                            {formatCurrencyBRL(totalAmount)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
