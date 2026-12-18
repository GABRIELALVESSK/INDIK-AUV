"use client";

import { useState, useTransition } from "react";
import {
  Ban,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { AssemblyRow } from "@/src/services/operations.service";
import {
  createAssemblyAction,
  deleteAssemblyAction,
  updateAssemblyAction,
} from "@/app/(dashboard)/operations-actions";
import { formatDateBR } from "@/src/lib/format";
import { diffDaysIso } from "@/src/lib/alerts-resolver";
import { calculateMandateEnd } from "@/src/schemas/operations.schema";
import { AssemblySindicoModal } from "@/src/components/assembleias/assembly-sindico-modal";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

type StatusFilter = "todos" | "agendada" | "realizada" | "cancelada" | "restantes";

function addYearsIso(isoDate: string, years: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y + years, m - 1, 1));
  const lastDay = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
  ).getUTCDate();
  dt.setUTCDate(Math.min(d, lastDay));
  return dt.toISOString().slice(0, 10);
}

function addOneYearIso(isoDate: string): string {
  return addYearsIso(isoDate, 1);
}

function subtractDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return dt.toISOString().slice(0, 10);
}

function getNowSaoPaulo(): { date: string; time: string } {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return { date, time };
}

function parseAssemblyNotes(raw: string | null): {
  representative: "com" | "sem";
  time: string;
  observation: string;
} {
  if (!raw) return { representative: "com", time: "", observation: "" };

  const text = raw;
  let representative: "com" | "sem" = "com";
  if (text.includes("[SEM_REP]") || text === "Sem representante") {
    representative = "sem";
  }

  const timeMatch = text.match(/\[HORA:(\d{2}:\d{2})\]/);
  const time = timeMatch?.[1] ?? "";

  const observation = text
    .replace(/\[SEM_REP\]/g, "")
    .replace(/\[COM_REP\]/g, "")
    .replace(/\[HORA:\d{2}:\d{2}\]/g, "")
    .replace(/^(Sem representante|Com representante)$/g, "")
    .trim();

  return { representative, time, observation };
}

function formatAssemblyNotes(
  representative: string,
  time: string,
  observation: string,
): string {
  const parts: string[] = [
    representative === "sem" ? "[SEM_REP]" : "[COM_REP]",
  ];
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    parts.push(`[HORA:${time}]`);
  }
  const cleanObs = observation.trim();
  if (cleanObs) {
    parts.push(cleanObs);
  }
  return parts.join(" ");
}

function getEffectiveStatus(
  row: AssemblyRow,
  parsedTime: string,
  nowSp: { date: string; time: string },
): "agendada" | "realizada" | "cancelada" {
  if (row.status === "cancelada") return "cancelada";
  if (row.status === "realizada") return "realizada";

  const targetTime = parsedTime || "23:59";
  if (
    nowSp.date > row.assembly_date ||
    (nowSp.date === row.assembly_date && nowSp.time >= targetTime)
  ) {
    return "realizada";
  }
  return "agendada";
}

function formatMandateRemaining(
  mandateEnd: string,
  todayIso: string,
): { label: string; variant: "danger" | "warning" | "success" } {
  const days = diffDaysIso(mandateEnd, todayIso);
  if (days < 0) {
    return { label: `Vencido há ${Math.abs(days)}d`, variant: "danger" };
  }
  if (days === 0) {
    return { label: "Vence hoje", variant: "warning" };
  }
  if (days <= 60) {
    return { label: `Faltam ${days}d`, variant: "warning" };
  }
  const months = Math.floor(days / 30);
  return {
    label: months >= 2 ? `Faltam ${months}m` : `Faltam ${days}d`,
    variant: "success",
  };
}

const STATUS_LABELS: Record<string, string> = {
  agendada: "Agendada",
  convocada: "Convocada",
  realizada: "Realizada",
  cancelada: "Cancelada",
};

export function AssembliesManager({
  initialItems,
  condominiums,
}: {
  initialItems: AssemblyRow[];
  condominiums: CondominiumRow[];
}) {
  const nowSp = getNowSaoPaulo();
  const todayIso = nowSp.date;

  const [items, setItems] = useState(initialItems);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<5 | 10 | 15>(10);
  const [historyCondo, setHistoryCondo] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [editingAssembly, setEditingAssembly] = useState<AssemblyRow | null>(
    null,
  );
  const [sindicoModalAssembly, setSindicoModalAssembly] =
    useState<AssemblyRow | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Estado controlado do formulário de cadastro
  const [createCondoId, setCreateCondoId] = useState("");
  const [createType, setCreateType] = useState<"AGO" | "AGE">("AGO");
  const [createNoticeDate, setCreateNoticeDate] = useState(todayIso);
  const [createAssemblyDate, setCreateAssemblyDate] = useState(todayIso);
  const [createConvocationFile, setCreateConvocationFile] = useState<File | null>(null);
  const [condoList, setCondoList] = useState<CondominiumRow[]>(condominiums);
  const [editConvocationFile, setEditConvocationFile] = useState<File | null>(null);
  const [editMinutesFile, setEditMinutesFile] = useState<File | null>(null);
  const [editStatus, setEditStatus] = useState<"agendada" | "realizada" | "cancelada">("agendada");
  const [editCondoId, setEditCondoId] = useState("");
  const [editAssemblyDate, setEditAssemblyDate] = useState("");
  const [editMandateMonths, setEditMandateMonths] = useState("");
  const [editMandateStart, setEditMandateStart] = useState("");
  const [editMandateEnd, setEditMandateEnd] = useState("");
  const [sindicoElectionEnabled, setSindicoElectionEnabled] = useState(false);
  const [sindicoName, setSindicoName] = useState("");
  const [sindicoIsProfessional, setSindicoIsProfessional] = useState(false);
  const [sindicoCpf, setSindicoCpf] = useState("");
  const [sindicoPhone, setSindicoPhone] = useState("");
  const [sindicoEmail, setSindicoEmail] = useState("");
  const [sindicoTermStart, setSindicoTermStart] = useState("");
  const [sindicoTermEnd, setSindicoTermEnd] = useState("");

  function loadSindicoFromCondo(condoId: string, assemblyDate: string, clearPerson = false) {
    const condo = condoList.find((c) => c.id === condoId);
    if (clearPerson || !condo) {
      setSindicoName("");
      setSindicoIsProfessional(false);
      setSindicoCpf("");
      setSindicoPhone("");
      setSindicoEmail("");
    } else {
      setSindicoName(condo.sindico_name ?? "");
      setSindicoIsProfessional(Boolean(condo.sindico_is_professional));
      setSindicoCpf(condo.sindico_cpf ?? "");
      setSindicoPhone(condo.sindico_phone ?? "");
      setSindicoEmail(condo.sindico_email ?? "");
    }
    const start = assemblyDate || todayIso;
    setSindicoTermStart(start);
    setSindicoTermEnd(addYearsIso(start, 1));
  }

  function openEditModal(row: AssemblyRow, openElection = false) {
    const normalizedStatus =
      row.status === "cancelada"
        ? "cancelada"
        : row.status === "realizada"
          ? "realizada"
          : "agendada";
    setEditingAssembly(row);
    setEditStatus(normalizedStatus);
    setEditCondoId(row.condominium_id);
    setEditAssemblyDate(row.assembly_date);
    setEditMandateMonths(
      row.mandate_months !== null && row.mandate_months !== undefined
        ? String(row.mandate_months)
        : "",
    );
    setEditMandateStart(
      row.mandate_start ??
        (normalizedStatus === "realizada" ? row.assembly_date : ""),
    );
    setEditMandateEnd(row.mandate_end ?? "");
    setSindicoElectionEnabled(openElection);
    loadSindicoFromCondo(row.condominium_id, row.assembly_date, false);
  }

  async function uploadAssemblyFile(
    assemblyId: string,
    docKind: "convocation" | "minutes",
    file: File,
  ): Promise<{ ok: boolean; path?: string | null; shareUrl?: string | null; error?: string }> {
    const fd = new FormData();
    fd.set("assembly_id", assemblyId);
    fd.set("doc_kind", docKind);
    fd.set("file", file);
    const res = await fetch("/api/nextcloud/assembly", {
      method: "POST",
      body: fd,
    });
    return (await res.json()) as {
      ok: boolean;
      path?: string | null;
      shareUrl?: string | null;
      error?: string;
    };
  }

  async function syncAssemblyCalendar(assemblyId: string, time?: string): Promise<{
    ok: boolean;
    notConfigured?: boolean;
    eventId?: string | null;
    htmlLink?: string | null;
    meetUrl?: string | null;
    error?: string;
  }> {
    const res = await fetch("/api/assemblies/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assembly_id: assemblyId, time }),
    });
    return (await res.json()) as {
      ok: boolean;
      notConfigured?: boolean;
      eventId?: string | null;
      htmlLink?: string | null;
      meetUrl?: string | null;
      error?: string;
    };
  }

  function handleSyncCalendarRow(row: AssemblyRow) {
    const parsed = parseAssemblyNotes(row.notes);
    setFeedback(null);
    startTransition(async () => {
      const cal = await syncAssemblyCalendar(row.id, parsed.time || undefined);
      if (!cal.ok) {
        setFeedback({
          type: "error",
          text: cal.error ?? "Não foi possível agendar no Google Agenda.",
        });
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? {
                ...item,
                google_calendar_event_id: cal.eventId ?? null,
                google_calendar_event_url: cal.htmlLink ?? null,
                meet_url: cal.meetUrl ?? null,
              }
            : item,
        ),
      );
      setFeedback({
        type: "ok",
        text: cal.meetUrl
          ? "Evento criado na agenda INDIC com link do Google Meet!"
          : "Evento criado na agenda INDIC!",
      });
    });
  }

  const itemsWithComputed = items.map((row) => {
    const parsed = parseAssemblyNotes(row.notes);
    const effectiveStatus = getEffectiveStatus(row, parsed.time, nowSp);
    return { row, parsed, effectiveStatus };
  });

  // Condomínios restantes (sem AGO agendada no momento) + previsão de 1 ano da última AGO realizada
  const remainingCondos = condominiums
    .filter((c) => c.active)
    .map((condo) => {
      const condoAgos = itemsWithComputed.filter(
        (i) =>
          i.row.condominium_id === condo.id &&
          i.row.type === "AGO" &&
          i.effectiveStatus !== "cancelada",
      );
      const hasScheduledAgo = condoAgos.some(
        (i) => i.effectiveStatus === "agendada",
      );
      const lastRealizedAgo = condoAgos
        .filter((i) => i.effectiveStatus === "realizada")
        .sort((a, b) => b.row.assembly_date.localeCompare(a.row.assembly_date))[0];

      const nextAgoLimit = lastRealizedAgo
        ? lastRealizedAgo.row.mandate_end ??
          addOneYearIso(lastRealizedAgo.row.assembly_date)
        : null;

      return {
        condo,
        hasScheduledAgo,
        lastRealizedDate: lastRealizedAgo?.row.assembly_date ?? null,
        nextAgoLimit,
      };
    })
    .filter((entry) => !entry.hasScheduledAgo)
    .sort((a, b) => a.condo.name.localeCompare(b.condo.name));

  const counts = {
    todos: itemsWithComputed.length,
    agendada: itemsWithComputed.filter((i) => i.effectiveStatus === "agendada")
      .length,
    realizada: itemsWithComputed.filter(
      (i) => i.effectiveStatus === "realizada",
    ).length,
    cancelada: itemsWithComputed.filter(
      (i) => i.effectiveStatus === "cancelada",
    ).length,
    restantes: remainingCondos.length,
  };

  const statusVisible =
    statusFilter === "todos"
      ? itemsWithComputed
      : statusFilter === "restantes"
        ? []
        : itemsWithComputed.filter((i) => i.effectiveStatus === statusFilter);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const visible = normalizedSearch
    ? statusVisible.filter((i) =>
        i.row.condominium_name.toLowerCase().includes(normalizedSearch),
      )
    : statusVisible;

  const filteredRemaining = normalizedSearch
    ? remainingCondos.filter(({ condo }) =>
        condo.name.toLowerCase().includes(normalizedSearch),
      )
    : remainingCondos;

  const activeListLength =
    statusFilter === "restantes" ? filteredRemaining.length : visible.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = visible.slice(startIndex, startIndex + pageSize);
  const paginatedRemaining = filteredRemaining.slice(
    startIndex,
    startIndex + pageSize,
  );

  const countByCondo = items.reduce<Record<string, number>>((acc, item) => {
    acc[item.condominium_id] = (acc[item.condominium_id] ?? 0) + 1;
    return acc;
  }, {});

  const condoHistoryItems = historyCondo
    ? items
        .filter((i) => i.condominium_id === historyCondo.id)
        .sort((a, b) => b.assembly_date.localeCompare(a.assembly_date))
    : [];

  function handleScheduleForCondo(
    condoId: string,
    suggestedDate?: string,
    type: "AGO" | "AGE" = "AGO",
  ) {
    const targetDate = suggestedDate || todayIso;
    const noticeDate =
      suggestedDate && suggestedDate > todayIso
        ? subtractDaysIso(suggestedDate, 10)
        : todayIso;
    setCreateCondoId(condoId);
    setCreateType(type);
    setCreateNoticeDate(noticeDate);
    setCreateAssemblyDate(targetDate);
    setHistoryCondo(null);
    setShowCreateForm(true);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const rawFd = new FormData(form);
    const rep = String(rawFd.get("representative") ?? "com");
    const time = String(rawFd.get("assembly_time") ?? "");
    const obs = String(rawFd.get("observation") ?? "");

    const fd = new FormData();
    fd.set("condominium_id", String(rawFd.get("condominium_id") ?? ""));
    fd.set("type", String(rawFd.get("type") ?? "AGO"));
    fd.set("status", String(rawFd.get("status") ?? "agendada"));
    fd.set("meeting_mode", String(rawFd.get("meeting_mode") ?? "presencial"));
    fd.set("notice_deadline", String(rawFd.get("notice_deadline") ?? ""));
    fd.set("assembly_date", String(rawFd.get("assembly_date") ?? ""));
    fd.set("notes", formatAssemblyNotes(rep, time, obs));
    fd.set("minutes_text", String(rawFd.get("minutes_text") ?? ""));

    if (editStatus === "realizada") {
      fd.set("mandate_months", editMandateMonths.trim());
      fd.set("mandate_start", editMandateStart.trim());
      fd.set("mandate_end", editMandateEnd.trim());
    } else {
      fd.set("mandate_months", "");
      fd.set("mandate_start", "");
      fd.set("mandate_end", "");
    }

    if (sindicoElectionEnabled) {
      fd.set("sindico_changed", "true");
      fd.set("sindico_name", sindicoName);
      fd.set(
        "sindico_is_professional",
        sindicoIsProfessional ? "true" : "false",
      );
      fd.set("sindico_cpf", sindicoCpf);
      fd.set("sindico_phone", sindicoPhone);
      fd.set("sindico_email", sindicoEmail);
      fd.set("sindico_term_start", sindicoTermStart);
      fd.set("sindico_term_end", sindicoTermEnd);
    }

    setFeedback(null);

    startTransition(async () => {
      const res = await createAssemblyAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao registrar assembleia.",
        });
        return;
      }

      let createdRow = res.data;
      let uploadWarning = "";

      if (createConvocationFile) {
        const up = await uploadAssemblyFile(
          createdRow.id,
          "convocation",
          createConvocationFile,
        );
        if (up.ok) {
          createdRow = {
            ...createdRow,
            convocation_path: up.path ?? null,
            convocation_share_url: up.shareUrl ?? null,
          };
        } else {
          uploadWarning = ` (Assembleia salva, mas convocação falhou: ${up.error ?? "erro no envio"})`;
        }
      }

      const cal = await syncAssemblyCalendar(createdRow.id, time);
      if (cal.ok) {
        createdRow = {
          ...createdRow,
          google_calendar_event_id: cal.eventId ?? null,
          google_calendar_event_url: cal.htmlLink ?? null,
          meet_url: cal.meetUrl ?? null,
        };
      } else if (!cal.notConfigured) {
        uploadWarning += ` (Google Agenda: ${cal.error ?? "erro ao agendar"})`;
      }

      const condo = condominiums.find((c) => c.id === createdRow.condominium_id);
      setItems((prev) =>
        [...prev, { ...createdRow, condominium_name: condo?.name ?? "-" }].sort(
          (a, b) => a.assembly_date.localeCompare(b.assembly_date),
        ),
      );
      form.reset();
      setCreateCondoId("");
      setCreateType("AGO");
      setCreateNoticeDate(todayIso);
      setCreateAssemblyDate(todayIso);
      setCreateConvocationFile(null);
      setShowCreateForm(false);
      setFeedback({
        type: uploadWarning ? "error" : "ok",
        text: uploadWarning
          ? `Assembleia registrada.${uploadWarning}`
          : "Assembleia registrada com sucesso.",
      });
    });
  }

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingAssembly) return;

    const rawFd = new FormData(e.currentTarget);
    const rep = String(rawFd.get("representative") ?? "com");
    const time = String(rawFd.get("assembly_time") ?? "");
    const obs = String(rawFd.get("observation") ?? "");

    const fd = new FormData();
    fd.set("condominium_id", String(rawFd.get("condominium_id") ?? ""));
    fd.set("type", String(rawFd.get("type") ?? "AGO"));
    fd.set("status", String(rawFd.get("status") ?? "agendada"));
    fd.set("meeting_mode", String(rawFd.get("meeting_mode") ?? "presencial"));
    fd.set("notice_deadline", String(rawFd.get("notice_deadline") ?? ""));
    fd.set("assembly_date", String(rawFd.get("assembly_date") ?? ""));
    fd.set("notes", formatAssemblyNotes(rep, time, obs));
    fd.set("minutes_text", String(rawFd.get("minutes_text") ?? ""));

    if (editStatus === "realizada") {
      fd.set("mandate_months", editMandateMonths.trim());
      fd.set("mandate_start", editMandateStart.trim());
      fd.set("mandate_end", editMandateEnd.trim());
    } else {
      fd.set("mandate_months", "");
      fd.set("mandate_start", "");
      fd.set("mandate_end", "");
    }

    if (sindicoElectionEnabled) {
      fd.set("sindico_changed", "true");
      fd.set("sindico_name", sindicoName);
      fd.set(
        "sindico_is_professional",
        sindicoIsProfessional ? "true" : "false",
      );
      fd.set("sindico_cpf", sindicoCpf);
      fd.set("sindico_phone", sindicoPhone);
      fd.set("sindico_email", sindicoEmail);
      fd.set("sindico_term_start", sindicoTermStart);
      fd.set("sindico_term_end", sindicoTermEnd);
    }

    setFeedback(null);

    startTransition(async () => {
      const res = await updateAssemblyAction(editingAssembly.id, fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível atualizar a assembleia.",
        });
        return;
      }

      let updatedRow = res.data;
      const uploadErrors: string[] = [];

      if (editConvocationFile) {
        const upConv = await uploadAssemblyFile(
          updatedRow.id,
          "convocation",
          editConvocationFile,
        );
        if (upConv.ok) {
          updatedRow = {
            ...updatedRow,
            convocation_path: upConv.path ?? null,
            convocation_share_url: upConv.shareUrl ?? null,
          };
        } else {
          uploadErrors.push(`Convocação: ${upConv.error ?? "erro no envio"}`);
        }
      }

      if (editMinutesFile) {
        const upMin = await uploadAssemblyFile(
          updatedRow.id,
          "minutes",
          editMinutesFile,
        );
        if (upMin.ok) {
          updatedRow = {
            ...updatedRow,
            minutes_path: upMin.path ?? null,
            minutes_share_url: upMin.shareUrl ?? null,
          };
        } else {
          uploadErrors.push(`Ata: ${upMin.error ?? "erro no envio"}`);
        }
      }

      const condo = condoList.find((c) => c.id === updatedRow.condominium_id);
      if (sindicoElectionEnabled) {
        setCondoList((prev) =>
          prev.map((c) =>
            c.id === updatedRow.condominium_id
              ? {
                  ...c,
                  sindico_name: sindicoName.trim() || null,
                  sindico_is_professional: sindicoIsProfessional,
                  sindico_cpf: sindicoCpf.trim() || null,
                  sindico_phone: sindicoPhone.trim() || null,
                  sindico_email: sindicoEmail.trim().toLowerCase() || null,
                  sindico_term_start: sindicoTermStart || null,
                  sindico_term_end: sindicoTermEnd || null,
                }
              : c,
          ),
        );
      }
      setItems((prev) =>
        prev
          .map((item) =>
            item.id === editingAssembly.id
              ? {
                  ...updatedRow,
                  condominium_name:
                    condo?.name ?? editingAssembly.condominium_name,
                }
              : item,
          )
          .sort((a, b) => a.assembly_date.localeCompare(b.assembly_date)),
      );
      setEditConvocationFile(null);
      setEditMinutesFile(null);
      setSindicoElectionEnabled(false);
      setEditingAssembly(null);
      setFeedback({
        type: uploadErrors.length > 0 ? "error" : "ok",
        text:
          uploadErrors.length > 0
            ? `Assembleia atualizada, mas houve erro no envio: ${uploadErrors.join("; ")}`
            : sindicoElectionEnabled
              ? "Assembleia e dados do síndico atualizados em todo o sistema."
              : "Assembleia atualizada com sucesso.",
      });
    });
  }

  function handleCancelAssembly(row: AssemblyRow) {
    if (!window.confirm(`Cancelar a assembleia de ${row.condominium_name}?`)) {
      return;
    }
    const fd = new FormData();
    fd.set("condominium_id", row.condominium_id);
    fd.set("type", row.type);
    fd.set("status", "cancelada");
    fd.set("notice_deadline", row.notice_deadline);
    fd.set("assembly_date", row.assembly_date);
    fd.set("notes", row.notes ?? "");

    setFeedback(null);
    startTransition(async () => {
      const res = await updateAssemblyAction(row.id, fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível cancelar a assembleia.",
        });
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...res.data!, condominium_name: row.condominium_name }
            : item,
        ),
      );
      setFeedback({ type: "ok", text: "Assembleia cancelada." });
    });
  }

  function handleDelete(assemblyId: string) {
    if (!window.confirm("Deseja excluir este registro de assembleia?")) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAssemblyAction(assemblyId);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível excluir a assembleia.",
        });
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== assemblyId));
      setFeedback({ type: "ok", text: "Assembleia excluída." });
    });
  }

  const editingParsed = editingAssembly
    ? parseAssemblyNotes(editingAssembly.notes)
    : null;

  const realizedPct =
    counts.todos > 0 ? Math.round((counts.realizada / counts.todos) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* KPI Strip (4 Colunas) */}
      <section
        className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-4"
        aria-label="Resumo de assembleias"
      >
        {/* Hero Card: Realizadas */}
        <article
          className="flex h-full flex-col justify-between gap-3 rounded-2xl p-5 text-white shadow-xs"
          style={{
            background: "linear-gradient(135deg, #C2410C 0%, #9A3412 100%)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white/90">
              Realizadas
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#C2410C]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tracking-tight text-white tabular-nums">
              {counts.realizada}
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
              {realizedPct}% concluídas
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${realizedPct}%`,
                  backgroundImage:
                    "repeating-linear-gradient(-45deg, #F97316, #F97316 6px, #FB923C 6px, #FB923C 12px)",
                }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-white/85 tabular-nums">
              <span>de {counts.todos} registradas</span>
              <span>{counts.agendada} agendadas</span>
            </div>
          </div>
        </article>

        {/* KPI 2: Total de Assembleias */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Total de Assembleias
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <CalendarDays className="h-4 w-4" />
            </div>
          </div>
          <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {counts.todos}
          </span>
          <span className="text-xs text-slate-500">AGO e AGE registradas</span>
        </article>

        {/* KPI 3: Agendadas */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Agendadas
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF7ED] text-[#C2410C]">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {counts.agendada}
          </span>
          <span className="text-xs font-semibold text-[#C2410C]">
            Em preparação / convocação
          </span>
        </article>

        {/* KPI 4: Condomínios Restantes */}
        <article className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Condomínios Restantes
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#B36205]">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {counts.restantes}
          </span>
          <span className="text-xs font-semibold text-[#B36205]">
            Sem assembleia cadastrada
          </span>
        </article>
      </section>

      {/* Card Unificado: Cabeçalho + Formulário Recolhível + Filtros + Tabela */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  Controle de Assembleias
                </h1>
                <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 text-xs font-semibold text-[#C2410C] tabular-nums">
                  {counts.todos} assembleias
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Calendário de AGO e AGE com representante, prazo de edital, atas e eleição de síndico.
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant={showCreateForm ? "outline" : "default"}
            className={
              showCreateForm
                ? undefined
                : "bg-[#C2410C] text-white hover:bg-[#EA580C]"
            }
            onClick={() => setShowCreateForm((prev) => !prev)}
          >
            {showCreateForm ? (
              <>
                <ChevronUp className="h-4 w-4" />
                Ocultar Cadastro
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Nova Assembleia
              </>
            )}
          </Button>
        </div>

        {/* Formulário recolhível compacto */}
        {showCreateForm && (
          <form
            onSubmit={handleSubmit}
            className="border-b border-slate-200 bg-slate-50/70 p-5"
          >
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Label
                htmlFor="as-condo"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Condomínio
              </Label>
              <select
                id="as-condo"
                name="condominium_id"
                value={createCondoId}
                onChange={(e) => setCreateCondoId(e.target.value)}
                required
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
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

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-type"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Tipo
              </Label>
              <select
                id="as-type"
                name="type"
                value={createType}
                onChange={(e) => setCreateType(e.target.value as "AGO" | "AGE")}
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="AGO">AGO (Ordinária)</option>
                <option value="AGE">AGE (Extraordinária)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-rep"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Representante
              </Label>
              <select
                id="as-rep"
                name="representative"
                defaultValue="com"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="com">Com representante</option>
                <option value="sem">Sem representante</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-status"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Status
              </Label>
              <select
                id="as-status"
                name="status"
                defaultValue="agendada"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="agendada">Agendada</option>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label
                  htmlFor="as-notice"
                  className="text-[11px] font-medium text-slate-500"
                >
                  Prazo Edital
                </Label>
                <button
                  type="button"
                  onClick={() => setCreateNoticeDate(todayIso)}
                  className="text-[10px] font-semibold text-orange-600 hover:underline"
                >
                  Hoje
                </button>
              </div>
              <Input
                id="as-notice"
                name="notice_deadline"
                type="date"
                value={createNoticeDate}
                onChange={(e) => setCreateNoticeDate(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <Label
                  htmlFor="as-date"
                  className="text-[11px] font-medium text-slate-500"
                >
                  Data Assembleia
                </Label>
                <button
                  type="button"
                  onClick={() => setCreateAssemblyDate(todayIso)}
                  className="text-[10px] font-semibold text-orange-600 hover:underline"
                >
                  Hoje
                </button>
              </div>
              <Input
                id="as-date"
                name="assembly_date"
                type="date"
                value={createAssemblyDate}
                onChange={(e) => setCreateAssemblyDate(e.target.value)}
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-time"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Horário (1ª Chamada)
              </Label>
              <Input
                id="as-time"
                name="assembly_time"
                type="time"
                defaultValue="19:00"
                className="h-9"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <Label
                htmlFor="as-mode"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Modalidade
              </Label>
              <select
                id="as-mode"
                name="meeting_mode"
                defaultValue="presencial"
                className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <option value="presencial">Presencial</option>
                <option value="online">Online (Google Meet)</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <Label
                htmlFor="as-obs"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Observação (opcional)
              </Label>
              <Input
                id="as-obs"
                name="observation"
                placeholder="Ex.: Observações gerais sobre a assembleia..."
                className="h-9"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <Label
                htmlFor="as-convocation-file"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Arquivo da Convocação (opcional)
              </Label>
              <input
                id="as-convocation-file"
                type="file"
                accept=".pdf,.docx,image/png,image/jpeg"
                onChange={(e) =>
                  setCreateConvocationFile(e.target.files?.[0] ?? null)
                }
                className="block h-9 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-orange-50 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-orange-700 hover:file:bg-orange-100"
              />
            </div>

            <div className="flex items-end lg:col-span-2">
              <Button
                type="submit"
                size="sm"
                className="h-9 w-full"
                disabled={isPending}
              >
                <Plus className="h-4 w-4" />
                {isPending ? "Salvando..." : "Agendar"}
              </Button>
            </div>

            <div className="sm:col-span-2 lg:col-span-8">
              <Label
                htmlFor="as-minutes-text"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Texto da Ata (opcional — pode ser preenchido depois)
              </Label>
              <textarea
                id="as-minutes-text"
                name="minutes_text"
                rows={2}
                placeholder="Registre aqui o texto/resumo da ata (será usado futuramente na integração com a Superlógica)..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              />
            </div>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700"
              : "flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800"
          }
        >
          <span className="flex items-center gap-1.5">
            {feedback.type === "ok" && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Barra de Filtros e Busca */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div
          className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto py-0.5 sm:flex-wrap"
          role="tablist"
          aria-label="Filtrar assembleias por status"
        >
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "agendada", label: "Agendadas" },
              { key: "realizada", label: "Realizadas" },
              { key: "cancelada", label: "Canceladas" },
              { key: "restantes", label: "Restantes" },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#C2410C] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? "bg-white text-[#C2410C]"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            placeholder="Filtrar condomínio..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="h-8 bg-white pl-9 text-xs"
          />
        </div>
      </div>

      {/* Aba Restantes: Condomínios sem AGO agendada + prazo de 1 ano */}
      {statusFilter === "restantes" ? (
        <>
          <div className="space-y-2.5 p-3.5 md:hidden">
            {filteredRemaining.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Todos os condomínios ativos já possuem AGO agendada.
              </div>
            ) : (
              paginatedRemaining.map(({ condo, lastRealizedDate, nextAgoLimit }) => {
                const isOverdue = Boolean(
                  nextAgoLimit && todayIso > nextAgoLimit,
                );
                return (
                  <div
                    key={condo.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({ id: condo.id, name: condo.name })
                        }
                        className="text-left font-semibold text-slate-900 hover:text-orange-600 hover:underline"
                      >
                        {condo.name}
                      </button>
                      {nextAgoLimit ? (
                        <Badge variant={isOverdue ? "danger" : "default"}>
                          Até {formatDateBR(`${nextAgoLimit}T12:00:00Z`)}
                        </Badge>
                      ) : (
                        <Badge variant="danger">Pendente de AGO</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                      <span>
                        Última AGO:{" "}
                        {lastRealizedDate
                          ? formatDateBR(`${lastRealizedDate}T12:00:00Z`)
                          : "Nenhuma"}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleScheduleForCondo(
                            condo.id,
                            nextAgoLimit ?? todayIso,
                            "AGO",
                          )
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agendar AGO
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Condomínio</th>
                  <th className="px-4 py-3">Última AGO Realizada</th>
                  <th className="px-4 py-3">Próxima AGO (até 1 ano)</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRemaining.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-8 text-center text-sm text-slate-400"
                    >
                      Todos os condomínios ativos já possuem AGO agendada.
                    </td>
                  </tr>
                ) : (
                  paginatedRemaining.map(
                    ({ condo, lastRealizedDate, nextAgoLimit }) => {
                      const isOverdue = Boolean(
                        nextAgoLimit && todayIso > nextAgoLimit,
                      );
                      return (
                        <tr key={condo.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryCondo({
                                  id: condo.id,
                                  name: condo.name,
                                })
                              }
                              className="text-left hover:text-orange-600 hover:underline"
                            >
                              {condo.name}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {lastRealizedDate ? (
                              formatDateBR(`${lastRealizedDate}T12:00:00Z`)
                            ) : (
                              <span className="text-xs text-slate-400">
                                Nenhuma AGO registrada
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {nextAgoLimit ? (
                              <Badge variant={isOverdue ? "danger" : "default"}>
                                Até {formatDateBR(`${nextAgoLimit}T12:00:00Z`)}
                              </Badge>
                            ) : (
                              <Badge variant="danger">Pendente de AGO</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleScheduleForCondo(
                                  condo.id,
                                  nextAgoLimit ?? todayIso,
                                  "AGO",
                                )
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Agendar AGO
                            </Button>
                          </td>
                        </tr>
                      );
                    },
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      ) : (
        <>
          {/* Lista Mobile em Cards de Assembleias */}
          <div className="space-y-2.5 p-3.5 md:hidden">
            {visible.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-400">
                Nenhuma assembleia encontrada para este filtro.
              </div>
            ) : (
              paginated.map(({ row, parsed, effectiveStatus }) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({
                            id: row.condominium_id,
                            name: row.condominium_name,
                          })
                        }
                        className="text-left font-semibold text-slate-900 hover:text-orange-600 hover:underline"
                      >
                        {row.condominium_name}
                      </button>
                      {parsed.observation && (
                        <div className="text-xs text-slate-500">
                          {parsed.observation}
                        </div>
                      )}
                    </div>
                    <Badge
                      variant={
                        effectiveStatus === "realizada"
                          ? "success"
                          : effectiveStatus === "cancelada"
                            ? "muted"
                            : "default"
                      }
                    >
                      {STATUS_LABELS[effectiveStatus]}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{row.type}</Badge>
                    <Badge
                      variant={
                        parsed.representative === "sem" ? "muted" : "default"
                      }
                    >
                      {parsed.representative === "sem"
                        ? "Sem representante"
                        : "Com representante"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <div>
                      <strong className="text-slate-900">
                        {formatDateBR(`${row.assembly_date}T12:00:00Z`)}
                        {parsed.time ? ` · ${parsed.time}` : ""}
                      </strong>
                      <div className="text-[11px] text-slate-400">
                        Edital: {formatDateBR(`${row.notice_deadline}T12:00:00Z`)}
                      </div>
                      {row.mandate_start && row.mandate_end && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-600">
                            Mandato: {formatDateBR(`${row.mandate_start}T12:00:00Z`)} –{" "}
                            {formatDateBR(`${row.mandate_end}T12:00:00Z`)}
                          </span>
                          <Badge
                            variant={
                              formatMandateRemaining(row.mandate_end, todayIso)
                                .variant
                            }
                          >
                            {
                              formatMandateRemaining(row.mandate_end, todayIso)
                                .label
                            }
                          </Badge>
                        </div>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1">
                      {effectiveStatus === "agendada" && (
                        <button
                          type="button"
                          onClick={() => handleCancelAssembly(row)}
                          disabled={isPending}
                          title="Cancelar"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setHistoryCondo({
                            id: row.condominium_id,
                            name: row.condominium_name,
                          })
                        }
                        title="Histórico"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <History className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAssembly(row)}
                        disabled={isPending}
                        title="Editar"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        disabled={isPending}
                        title="Excluir"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Tabela principal de Assembleias (Desktop) */}
          <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Condomínio</th>
                <th className="px-3 py-3">Tipo</th>
                <th className="px-3 py-3">Representante</th>
                <th className="px-3 py-3">Prazo Edital</th>
                <th className="px-3 py-3">Data / 1ª Chamada</th>
                <th className="px-3 py-3">Mandato</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-center text-sm text-slate-400"
                  >
                    Nenhuma assembleia encontrada para este filtro.
                  </td>
                </tr>
              ) : (
                paginated.map(({ row, parsed, effectiveStatus }) => {
                  const totalForCondo = countByCondo[row.condominium_id] ?? 1;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() =>
                            setHistoryCondo({
                              id: row.condominium_id,
                              name: row.condominium_name,
                            })
                          }
                          className="text-left hover:text-orange-600 hover:underline"
                          title="Ver histórico de assembleias deste condomínio"
                        >
                          {row.condominium_name}
                        </button>
                        {parsed.observation && (
                          <div className="text-xs font-normal text-slate-500">
                            {parsed.observation}
                          </div>
                        )}
                        {totalForCondo > 1 && (
                          <div className="text-[11px] font-normal text-slate-400">
                            {totalForCondo} assembleias no histórico
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge>{row.type}</Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            parsed.representative === "sem"
                              ? "muted"
                              : "default"
                          }
                        >
                          {parsed.representative === "sem"
                            ? "Sem representante"
                            : "Com representante"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {formatDateBR(`${row.notice_deadline}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {formatDateBR(`${row.assembly_date}T12:00:00Z`)}
                        {parsed.time && (
                          <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                            {parsed.time}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {row.mandate_start && row.mandate_end ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-slate-800">
                              {formatDateBR(`${row.mandate_start}T12:00:00Z`)} –{" "}
                              {formatDateBR(`${row.mandate_end}T12:00:00Z`)}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {row.mandate_months && (
                                <span className="text-[11px] text-slate-500">
                                  {row.mandate_months}m
                                </span>
                              )}
                              <Badge
                                variant={
                                  formatMandateRemaining(
                                    row.mandate_end,
                                    todayIso,
                                  ).variant
                                }
                              >
                                {
                                  formatMandateRemaining(
                                    row.mandate_end,
                                    todayIso,
                                  ).label
                                }
                              </Badge>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-1">
                          <Badge
                            variant={
                              effectiveStatus === "realizada"
                                ? "success"
                                : effectiveStatus === "cancelada"
                                  ? "muted"
                                  : "default"
                            }
                          >
                            {STATUS_LABELS[effectiveStatus]}
                          </Badge>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {row.convocation_share_url ? (
                              <a
                                href={row.convocation_share_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-orange-600 hover:underline"
                              >
                                Convocação
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : row.convocation_path ? (
                              <span className="text-slate-500">Convocação ok</span>
                            ) : null}
                            {row.minutes_share_url ? (
                              <a
                                href={row.minutes_share_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-emerald-700 hover:underline"
                              >
                                Ata
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : row.minutes_path || row.minutes_text ? (
                              <span className="text-emerald-700">Ata preenchida</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditConvocationFile(null);
                                  setEditMinutesFile(null);
                                  setEditingAssembly(row);
                                }}
                                className="inline-flex items-center gap-0.5 text-slate-400 hover:text-orange-600 hover:underline"
                              >
                                <Upload className="h-3 w-3" />
                                Inserir ata
                              </button>
                            )}
                            {row.meet_url ? (
                              <a
                                href={row.meet_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-sky-700 hover:underline"
                              >
                                <Video className="h-3 w-3" />
                                Meet
                              </a>
                            ) : row.google_calendar_event_url ? (
                              <a
                                href={row.google_calendar_event_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-slate-600 hover:underline"
                              >
                                <Calendar className="h-3 w-3" />
                                INDIC
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSyncCalendarRow(row)}
                                disabled={isPending}
                                className="inline-flex items-center gap-0.5 text-slate-400 hover:text-sky-700 hover:underline"
                                title="Criar evento na agenda INDIC do Google"
                              >
                                <Calendar className="h-3 w-3" />
                                Agenda
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {effectiveStatus === "agendada" && (
                            <button
                              type="button"
                              onClick={() => handleCancelAssembly(row)}
                              disabled={isPending}
                              title="Cancelar assembleia"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-700"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryCondo({
                                id: row.condominium_id,
                                name: row.condominium_name,
                              })
                            }
                            title="Histórico de assembleias do condomínio"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          {effectiveStatus === "realizada" && row.type === "AGO" && (
                            <button
                              type="button"
                              onClick={() => setSindicoModalAssembly(row)}
                              disabled={isPending}
                              title="Registrar reeleição ou novo síndico"
                              className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-orange-700 bg-orange-50 transition-colors hover:bg-orange-100"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Síndico</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(row, false)}
                            disabled={isPending}
                            title="Editar assembleia"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-orange-50 hover:text-orange-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id)}
                            disabled={isPending}
                            title="Excluir assembleia"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {activeListLength > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              Mostrando{" "}
              <strong>
                {Math.min(pageSize, activeListLength - startIndex)}
              </strong>{" "}
              de <strong>{activeListLength}</strong>{" "}
              {statusFilter === "restantes" ? "condomínios" : "assembleias"} •
              Página {safePage} de {totalPages}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) as 5 | 10 | 15);
                setCurrentPage(1);
              }}
              aria-label="Itens por página"
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700"
            >
              <option value={5}>5 por página</option>
              <option value={10}>10 por página</option>
              <option value={15}>15 por página</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      </section>

      {/* Modal: Histórico de Assembleias por Condomínio */}
      {historyCondo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="h-4 w-4 text-orange-500" />
                  Histórico de Assembleias — {historyCondo.name}
                </div>
                <p className="text-xs text-slate-500">
                  {condoHistoryItems.length} assembleia(s) registrada(s) para
                  este condomínio.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleScheduleForCondo(historyCondo.id)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova Assembleia
                </Button>
                <button
                  type="button"
                  onClick={() => setHistoryCondo(null)}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5">
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2">Data</th>
                      <th className="px-3.5 py-2">Tipo</th>
                      <th className="px-3.5 py-2">Representante</th>
                      <th className="px-3.5 py-2">Prazo Edital</th>
                      <th className="px-3.5 py-2">Status</th>
                      <th className="px-3.5 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {condoHistoryItems.map((hi) => {
                      const hiParsed = parseAssemblyNotes(hi.notes);
                      const hiStatus = getEffectiveStatus(
                        hi,
                        hiParsed.time,
                        nowSp,
                      );
                      return (
                        <tr key={hi.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-medium text-slate-900">
                            {formatDateBR(`${hi.assembly_date}T12:00:00Z`)}
                            {hiParsed.time && (
                              <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                                {hiParsed.time}
                              </span>
                            )}
                            {hiParsed.observation && (
                              <div className="text-xs font-normal text-slate-500">
                                {hiParsed.observation}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge>{hi.type}</Badge>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge
                              variant={
                                hiParsed.representative === "sem"
                                  ? "muted"
                                  : "default"
                              }
                            >
                              {hiParsed.representative === "sem"
                                ? "Sem representante"
                                : "Com representante"}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">
                            {formatDateBR(`${hi.notice_deadline}T12:00:00Z`)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <Badge
                              variant={
                                hiStatus === "realizada"
                                  ? "success"
                                  : hiStatus === "cancelada"
                                    ? "muted"
                                    : "default"
                              }
                            >
                              {STATUS_LABELS[hiStatus]}
                            </Badge>
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryCondo(null);
                                setEditingAssembly(hi);
                              }}
                              title="Editar"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editar Assembleia */}
      {editingAssembly && editingParsed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-orange-500" />
                Editar Assembleia, Convocação e Ata
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditConvocationFile(null);
                  setEditMinutesFile(null);
                  setEditingAssembly(null);
                }}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-3 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit-as-condo" className="text-xs">
                  Condomínio
                </Label>
                <select
                  id="edit-as-condo"
                  name="condominium_id"
                  value={editCondoId}
                  onChange={(e) => {
                    setEditCondoId(e.target.value);
                    loadSindicoFromCondo(e.target.value, editAssemblyDate, false);
                  }}
                  required
                  className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                >
                  {condoList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-as-type" className="text-xs">
                    Tipo
                  </Label>
                  <select
                    id="edit-as-type"
                    name="type"
                    defaultValue={editingAssembly.type}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="AGO">AGO</option>
                    <option value="AGE">AGE</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-rep" className="text-xs">
                    Representante
                  </Label>
                  <select
                    id="edit-as-rep"
                    name="representative"
                    defaultValue={editingParsed.representative}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="com">Com representante</option>
                    <option value="sem">Sem representante</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="edit-as-status"
                    name="status"
                    value={editStatus}
                    onChange={(e) => {
                      const next = e.target.value as
                        | "agendada"
                        | "realizada"
                        | "cancelada";
                      setEditStatus(next);
                      if (next === "realizada") {
                        setEditMandateStart(
                          (prev) => prev || editAssemblyDate || todayIso,
                        );
                      } else {
                        setSindicoElectionEnabled(false);
                        setEditMandateMonths("");
                        setEditMandateStart("");
                        setEditMandateEnd("");
                      }
                    }}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="agendada">Agendada</option>
                    <option value="realizada">Realizada</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="edit-as-notice" className="text-xs">
                    Prazo Edital
                  </Label>
                  <Input
                    id="edit-as-notice"
                    name="notice_deadline"
                    type="date"
                    defaultValue={editingAssembly.notice_deadline}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-date" className="text-xs">
                    Data Assembleia
                  </Label>
                  <Input
                    id="edit-as-date"
                    name="assembly_date"
                    type="date"
                    value={editAssemblyDate}
                    onChange={(e) => setEditAssemblyDate(e.target.value)}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-as-time" className="text-xs">
                    Horário (1ª Ch.)
                  </Label>
                  <Input
                    id="edit-as-time"
                    name="assembly_time"
                    type="time"
                    defaultValue={editingParsed.time || "19:00"}
                    className="h-9"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-as-mode" className="text-xs">
                    Modalidade
                  </Label>
                  <select
                    id="edit-as-mode"
                    name="meeting_mode"
                    defaultValue={editingAssembly.meeting_mode ?? "presencial"}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="presencial">Presencial</option>
                    <option value="online">Online (Google Meet)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Google Agenda (INDIC)</Label>
                  <div className="flex h-9 items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs">
                    {editingAssembly.meet_url ? (
                      <a
                        href={editingAssembly.meet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Abrir Google Meet
                      </a>
                    ) : editingAssembly.google_calendar_event_url ? (
                      <a
                        href={editingAssembly.google_calendar_event_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Ver evento na INDIC
                      </a>
                    ) : (
                      <span className="text-slate-400">Ainda não agendada</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-as-obs" className="text-xs">
                  Observação (opcional)
                </Label>
                <Input
                  id="edit-as-obs"
                  name="observation"
                  defaultValue={editingParsed.observation}
                  placeholder="Observação opcional..."
                  className="h-9"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-as-minutes-text" className="text-xs">
                  Texto da Ata (para publicação futura na Superlógica)
                </Label>
                <textarea
                  id="edit-as-minutes-text"
                  name="minutes_text"
                  rows={4}
                  defaultValue={editingAssembly.minutes_text ?? ""}
                  placeholder="Preencha aqui o texto completo ou resumo da ata..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="edit-as-convocation-file" className="flex items-center gap-1 text-xs">
                      <FileText className="h-3.5 w-3.5 text-orange-500" />
                      Arquivo da Convocação
                    </Label>
                    {editingAssembly.convocation_share_url && (
                      <a
                        href={editingAssembly.convocation_share_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-orange-600 hover:underline"
                      >
                        Abrir atual
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <input
                    id="edit-as-convocation-file"
                    type="file"
                    accept=".pdf,.docx,image/png,image/jpeg"
                    onChange={(e) =>
                      setEditConvocationFile(e.target.files?.[0] ?? null)
                    }
                    className="block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-orange-50 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-orange-700 hover:file:bg-orange-100"
                  />
                  {editingAssembly.convocation_path && !editConvocationFile && (
                    <p className="truncate text-[11px] text-slate-500">
                      Salvo em: {editingAssembly.convocation_path}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="edit-as-minutes-file" className="flex items-center gap-1 text-xs">
                      <FileText className="h-3.5 w-3.5 text-emerald-600" />
                      Arquivo da Ata (posterior)
                    </Label>
                    {editingAssembly.minutes_share_url && (
                      <a
                        href={editingAssembly.minutes_share_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
                      >
                        Abrir atual
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <input
                    id="edit-as-minutes-file"
                    type="file"
                    accept=".pdf,.docx,image/png,image/jpeg"
                    onChange={(e) =>
                      setEditMinutesFile(e.target.files?.[0] ?? null)
                    }
                    className="block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-emerald-50 file:px-2 file:py-0.5 file:text-xs file:font-medium file:text-emerald-700 hover:file:bg-emerald-100"
                  />
                  {editingAssembly.minutes_path && !editMinutesFile && (
                    <p className="truncate text-[11px] text-slate-500">
                      Salvo em: {editingAssembly.minutes_path}
                    </p>
                  )}
                </div>
              </div>

              {/* Período do mandato (visível apenas quando a assembleia estiver realizada) */}
              {editStatus === "realizada" && (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-orange-600" />
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Período do mandato
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Define o prazo da próxima AGO e prepara os dados para o certificado digital.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[12, 24, 36].map((months) => {
                        const active = Number(editMandateMonths) === months;
                        return (
                          <button
                            key={months}
                            type="button"
                            onClick={() => {
                              const start =
                                editMandateStart || editAssemblyDate || todayIso;
                              setEditMandateMonths(String(months));
                              setEditMandateStart(start);
                              setEditMandateEnd(calculateMandateEnd(start, months));
                            }}
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              active
                                ? "border-orange-500 bg-orange-500 text-white"
                                : "border-orange-300 bg-white text-orange-700 hover:bg-orange-50"
                            }`}
                          >
                            {months} meses
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="edit-mandate-months" className="text-xs">
                        Duração (meses)
                      </Label>
                      <Input
                        id="edit-mandate-months"
                        type="number"
                        min={1}
                        max={120}
                        value={editMandateMonths}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditMandateMonths(val);
                          const num = Number(val);
                          const start =
                            editMandateStart || editAssemblyDate || todayIso;
                          if (Number.isInteger(num) && num > 0 && start) {
                            if (!editMandateStart) setEditMandateStart(start);
                            setEditMandateEnd(calculateMandateEnd(start, num));
                          }
                        }}
                        placeholder="Ex.: 12, 24, 36"
                        className="h-9 bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-mandate-start" className="text-xs">
                        Início do mandato
                      </Label>
                      <Input
                        id="edit-mandate-start"
                        type="date"
                        value={editMandateStart}
                        onChange={(e) => {
                          const nextStart = e.target.value;
                          setEditMandateStart(nextStart);
                          const num = Number(editMandateMonths);
                          if (
                            Number.isInteger(num) &&
                            num > 0 &&
                            /^\d{4}-\d{2}-\d{2}$/.test(nextStart)
                          ) {
                            setEditMandateEnd(
                              calculateMandateEnd(nextStart, num),
                            );
                          }
                        }}
                        className="h-9 bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-mandate-end" className="text-xs">
                        Fim do mandato
                      </Label>
                      <Input
                        id="edit-mandate-end"
                        type="date"
                        value={editMandateEnd}
                        onChange={(e) => setEditMandateEnd(e.target.value)}
                        className="h-9 bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Eleição / Alteração de Síndico (disponível em assembleias realizadas) */}
              {editStatus === "realizada" && (
                <div className="space-y-3 rounded-lg border border-orange-200 bg-orange-50/40 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-orange-600" />
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Houve eleição ou alteração de síndico?
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Atualiza automaticamente o cadastro do condomínio e os alertas de mandato.
                        </p>
                      </div>
                    </div>
                    <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setSindicoElectionEnabled(false)}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          !sindicoElectionEnabled
                            ? "bg-slate-800 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Não houve
                      </button>
                      <button
                        type="button"
                        onClick={() => setSindicoElectionEnabled(true)}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                          sindicoElectionEnabled
                            ? "bg-orange-500 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Sim, atualizar síndico
                      </button>
                    </div>
                  </div>

                  {sindicoElectionEnabled && (
                    <div className="space-y-3 border-t border-orange-200/70 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              loadSindicoFromCondo(
                                editCondoId,
                                editAssemblyDate,
                                false,
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Reeleição (manter atual)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              loadSindicoFromCondo(
                                editCondoId,
                                editAssemblyDate,
                                true,
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Novo síndico (limpar)
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">
                            Mandato:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSindicoTermEnd(
                                addYearsIso(
                                  sindicoTermStart || editAssemblyDate || todayIso,
                                  1,
                                ),
                              )
                            }
                            className="rounded border border-orange-300 bg-white px-2 py-0.5 text-[11px] font-medium text-orange-700 hover:bg-orange-50"
                          >
                            +1 ano
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSindicoTermEnd(
                                addYearsIso(
                                  sindicoTermStart || editAssemblyDate || todayIso,
                                  2,
                                ),
                              )
                            }
                            className="rounded border border-orange-300 bg-white px-2 py-0.5 text-[11px] font-medium text-orange-700 hover:bg-orange-50"
                          >
                            +2 anos
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-name" className="text-xs">
                            Nome do Síndico
                          </Label>
                          <Input
                            id="edit-sindico-name"
                            value={sindicoName}
                            onChange={(e) => setSindicoName(e.target.value)}
                            placeholder="Nome completo"
                            className="h-9 bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-prof" className="text-xs">
                            Tipo de Síndico
                          </Label>
                          <select
                            id="edit-sindico-prof"
                            value={sindicoIsProfessional ? "true" : "false"}
                            onChange={(e) =>
                              setSindicoIsProfessional(e.target.value === "true")
                            }
                            className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                          >
                            <option value="true">Síndico Profissional</option>
                            <option value="false">Morador / Não Profissional</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-cpf" className="text-xs">
                            CPF
                          </Label>
                          <Input
                            id="edit-sindico-cpf"
                            value={sindicoCpf}
                            onChange={(e) => setSindicoCpf(e.target.value)}
                            placeholder="000.000.000-00"
                            className="h-9 bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-phone" className="text-xs">
                            Telefone
                          </Label>
                          <Input
                            id="edit-sindico-phone"
                            value={sindicoPhone}
                            onChange={(e) => setSindicoPhone(e.target.value)}
                            placeholder="+55 21 99999-9999"
                            className="h-9 bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-email" className="text-xs">
                            E-mail
                          </Label>
                          <Input
                            id="edit-sindico-email"
                            type="email"
                            value={sindicoEmail}
                            onChange={(e) => setSindicoEmail(e.target.value)}
                            placeholder="email@exemplo.com"
                            className="h-9 bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-start" className="text-xs">
                            Início do Mandato
                          </Label>
                          <Input
                            id="edit-sindico-start"
                            type="date"
                            value={sindicoTermStart}
                            onChange={(e) => setSindicoTermStart(e.target.value)}
                            className="h-9 bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="edit-sindico-end" className="text-xs">
                            Eleito até (Término do Mandato)
                          </Label>
                          <Input
                            id="edit-sindico-end"
                            type="date"
                            value={sindicoTermEnd}
                            onChange={(e) => setSindicoTermEnd(e.target.value)}
                            className="h-9 bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditConvocationFile(null);
                    setEditMinutesFile(null);
                    setEditingAssembly(null);
                  }}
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

      {sindicoModalAssembly && (
        <AssemblySindicoModal
          assembly={sindicoModalAssembly}
          condominium={condoList.find(
            (c) => c.id === sindicoModalAssembly.condominium_id,
          )}
          onClose={() => setSindicoModalAssembly(null)}
          onSaved={(result) => {
            setItems((prev) =>
              prev.map((item) =>
                item.id === result.assemblyId
                  ? {
                      ...item,
                      mandate_months: result.mandateMonths,
                      mandate_start: result.mandateStart,
                      mandate_end: result.mandateEnd,
                      minutes_path:
                        result.minutesPath !== undefined
                          ? result.minutesPath
                          : item.minutes_path,
                      minutes_share_url:
                        result.minutesShareUrl !== undefined
                          ? result.minutesShareUrl
                          : item.minutes_share_url,
                    }
                  : item,
              ),
            );
            setFeedback({
              type: "ok",
              text: "Mandato e dados do síndico salvos com sucesso.",
            });
          }}
        />
      )}
    </div>
  );
}
