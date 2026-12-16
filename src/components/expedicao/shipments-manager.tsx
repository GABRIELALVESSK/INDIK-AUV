"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  LayoutGrid,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Route,
  Save,
  Search,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import {
  ExpeditionCalendar,
  formatPeriodTitle,
  getShipmentVisualStatus,
  getWeekDates,
  shiftAnchorDate,
  type AdminPeriod,
} from "@/src/components/expedicao/expedition-calendar";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type {
  CourierOption,
  DeliveryRouteWithStops,
  ShipmentWithCondo,
} from "@/src/services/shipments.service";
import {
  createShipmentAction,
  deleteDailyRouteAction,
  deleteShipmentAction,
  generateDailyRouteAction,
  manualDeliverShipmentAction,
  updateShipmentAction,
} from "@/app/(dashboard)/expedicao/actions";
import { formatDateBR, formatDateTimeBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface OfflineDelivery {
  id: string;
  receiver_name: string;
  delivered_at: string;
}

const OFFLINE_KEY = "gestao_condominial_offline_deliveries";

export function ShipmentsManager({
  initialItems,
  condominiums,
  couriers,
  routes,
  todayDate,
  canCreate,
  canDelete,
  canDeliver,
}: {
  initialItems: ShipmentWithCondo[];
  condominiums: CondominiumRow[];
  couriers: CourierOption[];
  routes: DeliveryRouteWithStops[];
  todayDate: string;
  canCreate: boolean;
  canDelete: boolean;
  canDeliver: boolean;
}) {
  const defaultCourierId =
    couriers.find((c) => c.role === "entregador")?.id ?? "";
  const isCourierOnly = canDeliver && !canCreate;
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [routeFilter, setRouteFilter] = useState<string>("todas");
  const [courierDate, setCourierDate] = useState<string>(() => {
    const hasToday = initialItems.some((i) => i.sent_on === todayDate);
    if (hasToday || initialItems.length === 0) return todayDate;
    // Se ainda não há paradas hoje mas já há rota gerada (ex.: amanhã), abre direto nessa data
    return initialItems[0]?.sent_on ?? todayDate;
  });
  const [courierShowAllDates, setCourierShowAllDates] = useState(false);
  const [courierStatusFilter, setCourierStatusFilter] = useState<
    "todas" | "pendentes" | "concluidas"
  >("todas");

  // Controles do Administrador: Dia / Semana / Mês + Calendário / Blocos / Pesquisar + Formulários recolhíveis
  const [adminPeriod, setAdminPeriod] = useState<AdminPeriod>("mes");
  const [adminView, setAdminView] = useState<"blocos" | "calendario" | "pesquisa">(
    "calendario",
  );
  const [historySearchDesc, setHistorySearchDesc] = useState("");
  const [historySearchNotes, setHistorySearchNotes] = useState("");
  const [historyCondoId, setHistoryCondoId] = useState("");
  const [historyStatus, setHistoryStatus] = useState<"todos" | "entregue" | "pendente">("todos");
  const [adminAnchorDate, setAdminAnchorDate] = useState<string>(() => {
    const hasToday = initialItems.some((i) => i.sent_on === todayDate);
    if (hasToday || initialItems.length === 0) return todayDate;
    return initialItems[0]?.sent_on ?? todayDate;
  });
  const [showRouteGenerator, setShowRouteGenerator] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [genRouteId, setGenRouteId] = useState(routes[0]?.id ?? "");
  const [genDate, setGenDate] = useState(todayDate);

  const [selectedCondoId, setSelectedCondoId] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [operationType, setOperationType] = useState<"entrega" | "retirada">("entrega");
  const [receiverById, setReceiverById] = useState<Record<string, string>>({});
  const [offlineQueue, setOfflineQueue] = useState<OfflineDelivery[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [editingShipment, setEditingShipment] = useState<ShipmentWithCondo | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleUpdateShipment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingShipment) return;
    const fd = new FormData(e.currentTarget);
    setFeedback(null);

    startTransition(async () => {
      const res = await updateShipmentAction(editingShipment.id, fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Não foi possível atualizar o lançamento.",
        });
        return;
      }

      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const courier = couriers.find((c) => c.id === res.data!.assigned_to);
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingShipment.id
            ? {
                ...item,
                ...res.data!,
                condominium_name: condo?.name ?? item.condominium_name,
                condominium_address: condo?.address ?? item.condominium_address,
                assigned_name: courier?.full_name ?? null,
              }
            : item,
        ),
      );
      setEditingShipment(null);
      setFeedback({ type: "ok", text: "Lançamento atualizado com sucesso." });
    });
  }

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const routedCondoIds = useMemo(
    () => new Set(routes.flatMap((r) => r.stops.map((s) => s.condominium_id))),
    [routes],
  );

  const remainingCondominiums = useMemo(
    () =>
      condominiums
        .filter((c) => c.active && !routedCondoIds.has(c.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [condominiums, routedCondoIds],
  );

  const courierDayItems = useMemo(() => {
    if (!isCourierOnly || courierShowAllDates) return items;
    return items.filter((i) => i.sent_on === courierDate);
  }, [items, isCourierOnly, courierShowAllDates, courierDate]);

  const courierSummary = useMemo(() => {
    const total = courierDayItems.length;
    const done = courierDayItems.filter((i) => i.status === "entregue").length;
    return { total, done, pending: total - done };
  }, [courierDayItems]);

  const adminPeriodItems = useMemo(() => {
    if (isCourierOnly) return items;
    if (adminPeriod === "dia") {
      return items.filter((i) => i.sent_on === adminAnchorDate);
    }
    if (adminPeriod === "semana") {
      const weekSet = new Set(getWeekDates(adminAnchorDate));
      return items.filter((i) => weekSet.has(i.sent_on));
    }
    const monthPrefix = adminAnchorDate.slice(0, 7);
    return items.filter((i) => i.sent_on.startsWith(monthPrefix));
  }, [items, isCourierOnly, adminPeriod, adminAnchorDate]);

  const filteredItems = useMemo(() => {
    let base = isCourierOnly ? courierDayItems : adminPeriodItems;
    if (routeFilter === "restantes") {
      base = base.filter((i) => !i.route_id);
    } else if (routeFilter !== "todas") {
      base = base.filter((i) => i.route_id === routeFilter);
    }

    if (isCourierOnly) {
      if (courierStatusFilter === "pendentes") {
        base = base.filter((i) => i.status !== "entregue");
      } else if (courierStatusFilter === "concluidas") {
        base = base.filter((i) => i.status === "entregue");
      }
      return [...base].sort((a, b) => {
        if (a.status === "entregue" && b.status !== "entregue") return 1;
        if (a.status !== "entregue" && b.status === "entregue") return -1;
        return (a.scheduled_time ?? "99:99").localeCompare(
          b.scheduled_time ?? "99:99",
        );
      });
    }

    return [...base].sort((a, b) => {
      const dateCmp = a.sent_on.localeCompare(b.sent_on);
      if (dateCmp !== 0) return dateCmp;
      return (a.scheduled_time ?? "99:99").localeCompare(
        b.scheduled_time ?? "99:99",
      );
    });
  }, [
    courierDayItems,
    adminPeriodItems,
    isCourierOnly,
    routeFilter,
    courierStatusFilter,
  ]);

  const historyItems = useMemo(() => {
    const descQ = historySearchDesc.trim().toLowerCase();
    const notesQ = historySearchNotes.trim().toLowerCase();

    return items
      .filter((item) => {
        if (historyCondoId && item.condominium_id !== historyCondoId) {
          return false;
        }
        if (historyStatus === "entregue" && item.status !== "entregue") {
          return false;
        }
        if (historyStatus === "pendente" && item.status === "entregue") {
          return false;
        }
        if (descQ) {
          const haystack = [
            item.description,
            item.condominium_name,
            item.receiver_name ?? "",
            item.operation_type,
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(descQ)) return false;
        }
        if (notesQ) {
          const notesText = (item.notes ?? "").toLowerCase();
          if (!notesText.includes(notesQ)) return false;
        }
        return true;
      })
      .sort((a, b) => b.sent_on.localeCompare(a.sent_on));
  }, [
    items,
    historyCondoId,
    historyStatus,
    historySearchDesc,
    historySearchNotes,
  ]);

  const syncOfflineQueue = useCallback(async () => {
    const raw = localStorage.getItem(OFFLINE_KEY);
    if (!raw) return;
    const queue = JSON.parse(raw) as OfflineDelivery[];
    if (queue.length === 0) return;

    const remaining: OfflineDelivery[] = [];
    for (const entry of queue) {
      try {
        const res = await fetch("/api/shipments/deliver", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        });
        if (!res.ok) remaining.push(entry);
      } catch {
        remaining.push(entry);
      }
    }

    localStorage.setItem(OFFLINE_KEY, JSON.stringify(remaining));
    setOfflineQueue(remaining);
    if (remaining.length === 0) {
      setFeedback({ type: "ok", text: "Baixas offline sincronizadas com sucesso." });
    }
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem(OFFLINE_KEY);
    if (raw) {
      try {
        setOfflineQueue(JSON.parse(raw) as OfflineDelivery[]);
      } catch {
        setOfflineQueue([]);
      }
    }

    const onOnline = () => {
      void syncOfflineQueue();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncOfflineQueue]);

  function handleCondoChange(condoId: string) {
    setSelectedCondoId(condoId);
    const condo = condominiums.find((c) => c.id === condoId);
    if (condo?.default_visit_time) {
      setScheduledTime(condo.default_visit_time);
    }
  }

  function submitForm(form: HTMLFormElement, keepOpen: boolean) {
    const fd = new FormData(form);
    fd.set("operation_type", operationType);
    fd.set("scheduled_time", scheduledTime);
    setFeedback(null);

    startTransition(async () => {
      const res = await createShipmentAction(fd);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao registrar tarefa de expedição.",
        });
        return;
      }

      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      const courier = couriers.find((c) => c.id === res.data!.assigned_to);

      setItems((prev) => [
        {
          ...res.data!,
          condominium_name: condo?.name ?? "-",
          condominium_address: condo?.address ?? "-",
          assigned_name: courier?.full_name ?? null,
          route_name: null,
        },
        ...prev,
      ]);

      form.reset();
      setSelectedCondoId("");
      setScheduledTime("");
      setOperationType("entrega");
      setFeedback({
        type: "ok",
        text: keepOpen
          ? "Tarefa salva! Você já pode lançar a próxima."
          : "Tarefa de expedição registrada com sucesso.",
      });
    });
  }

  function handleDelete(row: ShipmentWithCondo) {
    if (
      !window.confirm(
        `Deseja excluir o lançamento "${row.description}" de ${row.condominium_name}?`,
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteShipmentAction(row.id);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao excluir lançamento.",
        });
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== row.id));
      setFeedback({ type: "ok", text: "Lançamento excluído com sucesso." });
    });
  }

  function handleDeleteDailyRoute() {
    if (!genRouteId || !genDate) return;
    const route = routes.find((r) => r.id === genRouteId);
    const routeLabel = route?.name ?? "esta rota";
    const dateLabel = formatDateBR(`${genDate}T12:00:00Z`);
    if (
      !window.confirm(
        `Deseja excluir todos os lançamentos da ${routeLabel} no dia ${dateLabel}?`,
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteDailyRouteAction(genRouteId, genDate);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao excluir rota do dia.",
        });
        return;
      }
      if (res.data.deleted === 0) {
        setFeedback({
          type: "error",
          text: `Nenhum lançamento encontrado para ${routeLabel} em ${dateLabel}.`,
        });
        return;
      }
      setItems((prev) =>
        prev.filter((i) => !(i.route_id === genRouteId && i.sent_on === genDate)),
      );
      setFeedback({
        type: "ok",
        text: `${res.data.deleted} lançamento(s) da ${routeLabel} em ${dateLabel} excluído(s).`,
      });
      router.refresh();
    });
  }

  function handleManualDeliver(row: ShipmentWithCondo) {
    if (
      !window.confirm(
        `Dar baixa manual em "${row.condominium_name}"? Ele ficará sinalizado em cinza (Baixa manual).`,
      )
    ) {
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const res = await manualDeliverShipmentAction(row.id);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Erro ao dar baixa manual.",
        });
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? {
                ...item,
                status: "entregue",
                receiver_name: res.data!.receiver_name,
                delivered_at: res.data!.delivered_at,
                delivered_by: res.data!.delivered_by,
              }
            : item,
        ),
      );
      setFeedback({
        type: "ok",
        text: `Baixa manual registrada para ${row.condominium_name}.`,
      });
      router.refresh();
    });
  }

  async function handleDeliver(id: string) {
    const receiver = (receiverById[id] ?? "").trim();
    if (receiver.length < 2) {
      setFeedback({
        type: "error",
        text: "Informe o nome de quem recebeu/entregou o documento.",
      });
      return;
    }

    const payload: OfflineDelivery = {
      id,
      receiver_name: receiver,
      delivered_at: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/shipments/deliver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("offline");

      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "entregue",
                receiver_name: receiver,
                delivered_at: payload.delivered_at,
              }
            : item,
        ),
      );
      setFeedback({ type: "ok", text: "Baixa confirmada com sucesso." });
    } catch {
      const updated = [...offlineQueue, payload];
      localStorage.setItem(OFFLINE_KEY, JSON.stringify(updated));
      setOfflineQueue(updated);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "entregue",
                receiver_name: `${receiver} (aguardando sincronização)`,
                delivered_at: payload.delivered_at,
              }
            : item,
        ),
      );
      setFeedback({
        type: "ok",
        text: "Sem conexão no momento. A baixa foi salva no aparelho e será sincronizada ao reconectar.",
      });
    }
  }

  return (
    <div className="space-y-6">
      {offlineQueue.length > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="flex items-center gap-2">
            <CloudOff className="h-4 w-4" />
            {offlineQueue.length} baixa(s) salva(s) offline aguardando sincronização.
          </span>
          <Button size="sm" variant="outline" onClick={() => void syncOfflineQueue()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sincronizar
          </Button>
        </div>
      )}

      {canCreate && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          {/* Período (Dia / Semana / Mês) + Navegação */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { key: "dia", label: "Dia" },
                  { key: "semana", label: "Semana" },
                  { key: "mes", label: "Mês" },
                ] as const
              ).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setAdminPeriod(p.key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    adminPeriod === p.key
                      ? "bg-[#ea4c00] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() =>
                  setAdminAnchorDate((d) => shiftAnchorDate(d, adminPeriod, -1))
                }
                title="Período anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => setAdminAnchorDate(todayDate)}
              >
                Hoje
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() =>
                  setAdminAnchorDate((d) => shiftAnchorDate(d, adminPeriod, 1))
                }
                title="Próximo período"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <span className="text-xs font-semibold capitalize text-slate-800 sm:text-sm">
              {formatPeriodTitle(adminAnchorDate, adminPeriod)}
            </span>
          </div>

          {/* Alternar Calendário vs Blocos + Botões de Lançamento */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setAdminView("calendario")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  adminView === "calendario"
                    ? "bg-[#ea4c00] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                Calendário
              </button>
              <button
                type="button"
                onClick={() => setAdminView("blocos")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  adminView === "blocos"
                    ? "bg-[#ea4c00] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Blocos
              </button>
              <button
                type="button"
                onClick={() => setAdminView("pesquisa")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  adminView === "pesquisa"
                    ? "bg-[#ea4c00] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                Pesquisar
              </button>
            </div>

            {routes.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={showRouteGenerator ? "outline" : "default"}
                onClick={() => {
                  setShowRouteGenerator((v) => !v);
                  setShowTaskForm(false);
                }}
              >
                <Route className="h-3.5 w-3.5" />
                {showRouteGenerator ? "Fechar Rota" : "Gerar Rota"}
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setShowTaskForm((v) => !v);
                setShowRouteGenerator(false);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {showTaskForm ? "Fechar Tarefa" : "Nova Tarefa"}
            </Button>
          </div>
        </div>
      )}

      {canCreate && showRouteGenerator && routes.length > 0 && (
        <Card className="border-l-4 border-l-[#ea4c00]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Route className="h-4 w-4 text-[#ea4c00]" />
              Gerar Rota do Dia (em 1 clique)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                setFeedback(null);
                startTransition(async () => {
                  const res = await generateDailyRouteAction(fd);
                  if (!res.ok || !res.data) {
                    setFeedback({
                      type: "error",
                      text: res.error ?? "Erro ao gerar rota.",
                    });
                    return;
                  }
                  setFeedback({
                    type: "ok",
                    text:
                      res.data.created > 0
                        ? `${res.data.created} paradas geradas com horários fixos!`
                        : "Todas as paradas desta rota já estavam geradas para esta data.",
                  });
                  router.refresh();
                });
              }}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
            >
              <div className="space-y-1">
                <Label htmlFor="rt-select">Rota</Label>
                <select
                  id="rt-select"
                  name="route_id"
                  value={genRouteId}
                  onChange={(e) => setGenRouteId(e.target.value)}
                  required
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.stops.length} cond.)
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-date">Data</Label>
                <Input
                  id="rt-date"
                  name="sent_on"
                  type="date"
                  value={genDate}
                  onChange={(e) => setGenDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-courier">Entregador</Label>
                <select
                  id="rt-courier"
                  name="assigned_to"
                  defaultValue={defaultCourierId}
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Entregador padrão da rota</option>
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-type">Tipo</Label>
                <select
                  id="rt-type"
                  name="operation_type"
                  defaultValue="retirada"
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="retirada">Retirada</option>
                  <option value="entrega">Entrega</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-desc">Descrição</Label>
                <Input id="rt-desc" name="description" defaultValue="Retirar malote" required />
              </div>
              <div className="flex items-end gap-2">
                <Button type="submit" className="flex-1" disabled={isPending}>
                  <Play className="h-4 w-4" />
                  Gerar Rota
                </Button>
                {canDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    title="Excluir todos os lançamentos desta rota na data selecionada"
                    disabled={isPending || !genRouteId || !genDate}
                    onClick={handleDeleteDailyRoute}
                  >
                    <Trash2 className="h-4 w-4" />
                    Excluir
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {canCreate && showTaskForm && (
        <Card>
          <CardHeader className="border-b border-neutral-100 pb-4">
            <CardTitle className="text-base">Nova Tarefa de Expedição</CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitForm(e.currentTarget, false);
              }}
              className="space-y-5"
            >
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Coluna Esquerda: Condomínio, Executor, Agendamento */}
                <div className="space-y-4 rounded-xl border border-neutral-200/80 bg-neutral-50/40 p-4 lg:col-span-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="sh-condo">Condomínio *</Label>
                    <select
                      id="sh-condo"
                      name="condominium_id"
                      value={selectedCondoId}
                      onChange={(e) => handleCondoChange(e.target.value)}
                      required
                      className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:border-[#ea4c00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00]/20"
                    >
                      <option value="">Selecione o condomínio...</option>
                      {condominiums
                        .filter((c) => c.active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.default_visit_time ? ` (${c.default_visit_time})` : ""}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="sh-courier">Executada por (Entregador)</Label>
                    <select
                      id="sh-courier"
                      name="assigned_to"
                      defaultValue={defaultCourierId}
                      className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:border-[#ea4c00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00]/20"
                    >
                      <option value="">Entregador padrão</option>
                      {couriers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="sh-date">Data *</Label>
                      <Input
                        id="sh-date"
                        name="sent_on"
                        type="date"
                        defaultValue={todayDate}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sh-time">Hora</Label>
                      <Input
                        id="sh-time"
                        name="scheduled_time"
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Coluna Direita: Tipo (Entrega/Retirada), Descrição, Observações */}
                <div className="space-y-4 rounded-xl border border-neutral-200/80 bg-white p-4 lg:col-span-7">
                  <div className="space-y-1.5">
                    <Label>Tipo de Tarefa *</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setOperationType("entrega")}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                          operationType === "entrega"
                            ? "border-[#ea4c00] bg-[#fff4ed] text-[#ea4c00]"
                            : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                        }`}
                      >
                        <ArrowUpCircle className="h-4 w-4" />
                        Entrega
                      </button>
                      <button
                        type="button"
                        onClick={() => setOperationType("retirada")}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                          operationType === "retirada"
                            ? "border-[#ea4c00] bg-[#fff4ed] text-[#ea4c00]"
                            : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50"
                        }`}
                      >
                        <ArrowDownCircle className="h-4 w-4" />
                        Retirada
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="sh-desc">Descrição da Tarefa *</Label>
                    <Input
                      id="sh-desc"
                      name="description"
                      placeholder="Ex.: Pasta de balancete + cotas 12/2026"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="sh-notes">Observação (opcional)</Label>
                    <Input
                      id="sh-notes"
                      name="notes"
                      placeholder="Ex.: Deixar na portaria com o zelador / Retirar malote assinado"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={(e) => {
                    const form = e.currentTarget.closest("form");
                    if (form && form.reportValidity()) {
                      submitForm(form, true);
                    }
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Salvar e incluir outra
                </Button>
                <Button type="submit" disabled={isPending}>
                  <Save className="h-4 w-4" />
                  {isPending ? "Salvando..." : "Salvar"}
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
              ? "rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              : "rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          }
        >
          {feedback.text}
        </div>
      )}

      {isCourierOnly && (
        <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3.5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Route className="h-4 w-4 text-[#ea4c00]" />
                {courierShowAllDates
                  ? "Todas as Rotas"
                  : `Rota de ${formatDateBR(`${courierDate}T12:00:00Z`)}`}
              </div>
              <p className="text-xs text-slate-600">
                <strong>{courierSummary.done}</strong> de{" "}
                <strong>{courierSummary.total}</strong> concluída(s) ·{" "}
                <strong>{courierSummary.pending}</strong> pendente(s)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                type="date"
                value={courierDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setCourierDate(e.target.value);
                    setCourierShowAllDates(false);
                  }
                }}
                aria-label="Dia da rota"
                className="h-9 w-40 bg-white text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant={courierShowAllDates ? "default" : "outline"}
                onClick={() => setCourierShowAllDates((v) => !v)}
              >
                {courierShowAllDates ? "Só o dia" : "Todos os dias"}
              </Button>
            </div>
          </div>

          {courierSummary.total > 0 && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100">
              <div
                className="h-full rounded-full bg-[#ea4c00] transition-all"
                style={{
                  width: `${Math.round((courierSummary.done / courierSummary.total) * 100)}%`,
                }}
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "todas", label: `Todas (${courierSummary.total})` },
                {
                  key: "pendentes",
                  label: `Pendentes (${courierSummary.pending})`,
                },
                {
                  key: "concluidas",
                  label: `Concluídas (${courierSummary.done})`,
                },
              ] as const
            ).map((st) => (
              <Button
                key={st.key}
                type="button"
                size="sm"
                variant={courierStatusFilter === st.key ? "default" : "outline"}
                onClick={() => setCourierStatusFilter(st.key)}
              >
                {st.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      {routes.length > 0 && (
        <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto px-0.5 py-1 sm:flex-wrap">
          <Button
            size="sm"
            variant={routeFilter === "todas" ? "default" : "outline"}
            onClick={() => setRouteFilter("todas")}
          >
            Todas ({(isCourierOnly ? courierDayItems : adminPeriodItems).length})
          </Button>
          {routes.map((r) => {
            const count = (isCourierOnly ? courierDayItems : adminPeriodItems).filter(
              (i) => i.route_id === r.id,
            ).length;
            return (
              <Button
                key={r.id}
                size="sm"
                variant={routeFilter === r.id ? "default" : "outline"}
                onClick={() => setRouteFilter(r.id)}
              >
                {r.name} ({count})
              </Button>
            );
          })}
          {canCreate && (
            <Button
              size="sm"
              variant={routeFilter === "restantes" ? "default" : "outline"}
              onClick={() => setRouteFilter("restantes")}
            >
              Restantes ({remainingCondominiums.length})
            </Button>
          )}
        </div>
      )}

      {canCreate && routeFilter === "restantes" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Condomínios Restantes ({remainingCondominiums.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {remainingCondominiums.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-neutral-500">
                Todos os condomínios ativos já pertencem a uma rota fixa.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {remainingCondominiums.map((condo) => (
                  <div
                    key={condo.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-neutral-50/70"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-neutral-900">
                        {condo.name}
                        {condo.default_visit_time && (
                          <span className="ml-2 font-mono text-xs font-normal text-neutral-500">
                            {condo.default_visit_time}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-neutral-500">
                        {condo.address}
                      </div>
                    </div>
                    {canCreate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedCondoId(condo.id);
                          setScheduledTime(condo.default_visit_time ?? "");
                          setShowTaskForm(true);
                          setShowRouteGenerator(false);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Lançar Tarefa
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {canCreate && adminView === "pesquisa" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Search className="h-4 w-4 text-[#ea4c00]" />
                  Pesquisar Envios e Retiradas (Todo o Histórico)
                </CardTitle>
                {(historySearchDesc ||
                  historySearchNotes ||
                  historyCondoId ||
                  historyStatus !== "todos") && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistorySearchDesc("");
                      setHistorySearchNotes("");
                      setHistoryCondoId("");
                      setHistoryStatus("todos");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#ea4c00] hover:underline"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar filtros
                  </button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="hist-desc" className="text-xs">
                    Descrição / Documento / Recebedor
                  </Label>
                  <Input
                    id="hist-desc"
                    value={historySearchDesc}
                    onChange={(e) => setHistorySearchDesc(e.target.value)}
                    placeholder="Ex.: boleto, ata, malote, Maria..."
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="hist-notes" className="text-xs">
                    Observação
                  </Label>
                  <Input
                    id="hist-notes"
                    value={historySearchNotes}
                    onChange={(e) => setHistorySearchNotes(e.target.value)}
                    placeholder="Buscar nas observações..."
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="hist-condo" className="text-xs">
                    Condomínio
                  </Label>
                  <select
                    id="hist-condo"
                    value={historyCondoId}
                    onChange={(e) => setHistoryCondoId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="">Todos os condomínios</option>
                    {condominiums
                      .slice()
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="hist-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="hist-status"
                    value={historyStatus}
                    onChange={(e) =>
                      setHistoryStatus(
                        e.target.value as "todos" | "entregue" | "pendente",
                      )
                    }
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="todos">Todos ({items.length})</option>
                    <option value="entregue">Entregues / Concluídos</option>
                    <option value="pendente">Pendentes</option>
                  </select>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-slate-500">
                Exibindo <strong>{historyItems.length}</strong> registro(s) encontrado(s) em todo o histórico.
              </p>
            </CardContent>
          </Card>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Data</th>
                    <th className="px-4 py-2.5">Condomínio</th>
                    <th className="px-4 py-2.5">Tipo</th>
                    <th className="px-4 py-2.5">Descrição / Documento</th>
                    <th className="px-4 py-2.5">Observação</th>
                    <th className="px-4 py-2.5">Status / Baixa</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-400"
                      >
                        Nenhum envio encontrado com esses filtros.
                      </td>
                    </tr>
                  ) : (
                    historyItems.map((item) => {
                      const st = getShipmentVisualStatus(item);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-900">
                            {formatDateBR(`${item.sent_on}T12:00:00Z`)}
                            {item.scheduled_time && (
                              <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                                {item.scheduled_time}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">
                              {item.condominium_name}
                            </div>
                            {item.route_name && (
                              <div className="text-[11px] text-[#ea4c00]">
                                {item.route_name}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              variant={
                                item.operation_type === "retirada"
                                  ? "warning"
                                  : "default"
                              }
                            >
                              {item.operation_type === "retirada"
                                ? "Retirada"
                                : "Entrega"}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-slate-800">
                            {item.description}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {item.notes || <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-4 py-2.5">
                            {st !== "aberto" ? (
                              <div className="space-y-0.5">
                                <Badge variant={st === "manual" ? "warning" : "success"}>
                                  {st === "manual" ? "Baixa manual" : "Entregue"}
                                </Badge>
                                {item.receiver_name && (
                                  <div className="text-[11px] text-slate-600">
                                    Recebido por: {item.receiver_name}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <Badge variant="default">Pendente</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setEditingShipment(item)}
                              disabled={isPending}
                              title="Editar lançamento"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : canCreate && adminView === "calendario" && routeFilter !== "restantes" ? (
        <ExpeditionCalendar
          period={adminPeriod}
          anchorDate={adminAnchorDate}
          todayDate={todayDate}
          items={filteredItems}
          canDelete={canDelete}
          isPending={isPending}
          onSelectDay={(iso) => {
            setAdminAnchorDate(iso);
            setAdminPeriod("dia");
          }}
          onManualDeliver={canCreate ? handleManualDeliver : undefined}
          onEdit={canCreate ? setEditingShipment : undefined}
          onDelete={handleDelete}
        />
      ) : (
      <div className="grid gap-4 sm:grid-cols-2">
        {filteredItems.length === 0 ? (
          <Card className="sm:col-span-2">
            <CardContent className="py-8 text-center text-sm text-neutral-500">
              Nenhuma tarefa de expedição registrada para este filtro.
            </CardContent>
          </Card>
        ) : (
          filteredItems.map((item) => {
            const st = getShipmentVisualStatus(item);
            return (
            <Card key={item.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {item.route_name && (
                      <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#ea4c00]">
                        {item.route_name}
                        {item.scheduled_time ? ` · ${item.scheduled_time}` : ""}
                      </div>
                    )}
                    <CardTitle className="text-base leading-snug">
                      {item.condominium_name}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {item.condominium_address}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Badge
                      variant={
                        item.operation_type === "retirada" ? "muted" : "default"
                      }
                    >
                      {item.operation_type === "retirada"
                        ? "Retirada"
                        : "Entrega"}
                    </Badge>
                    <Badge
                      variant={
                        st === "entregue"
                          ? "success"
                          : st === "manual"
                            ? "muted"
                            : "danger"
                      }
                    >
                      {st === "entregue"
                        ? "Entregue"
                        : st === "manual"
                          ? "Baixa manual"
                          : "Em aberto"}
                    </Badge>
                    {canCreate && st === "aberto" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-neutral-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Dar baixa manual"
                        disabled={isPending}
                        onClick={() => handleManualDeliver(item)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                    {canCreate && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-neutral-400 hover:bg-orange-50 hover:text-orange-600"
                        title="Editar lançamento"
                        disabled={isPending}
                        onClick={() => setEditingShipment(item)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        title="Excluir lançamento"
                        disabled={isPending}
                        onClick={() => handleDelete(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <p className="flex items-center gap-2 font-medium text-neutral-800">
                    <Truck className="h-4 w-4 shrink-0 text-[#ea4c00]" />
                    {item.description}
                  </p>
                  {item.notes && (
                    <p className="mt-1 text-xs text-neutral-500">
                      Obs.: {item.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-neutral-400" />
                    {formatDateBR(`${item.sent_on}T12:00:00Z`)}
                    {item.scheduled_time ? ` às ${item.scheduled_time}` : ""}
                  </span>
                  {item.assigned_name && (
                    <span className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-neutral-400" />
                      {item.assigned_name}
                    </span>
                  )}
                </div>

                {item.status === "entregue" ? (
                  <div
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
                      st === "manual"
                        ? "bg-slate-100 text-slate-700"
                        : "bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {st === "manual"
                        ? "Baixa manual:"
                        : item.operation_type === "retirada"
                          ? "Retirado com"
                          : "Recebido por"}{" "}
                      <strong>{item.receiver_name}</strong>
                      {item.delivered_at
                        ? ` em ${formatDateTimeBR(item.delivered_at)}`
                        : ""}
                    </span>
                  </div>
                ) : canDeliver ? (
                  <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                    <Input
                      placeholder={
                        item.operation_type === "retirada"
                          ? "Nome de quem entregou o malote"
                          : "Nome de quem recebeu"
                      }
                      value={receiverById[item.id] ?? ""}
                      onChange={(e) =>
                        setReceiverById((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="h-10 sm:h-9"
                    />
                    <Button
                      size="sm"
                      className="h-10 w-full shrink-0 whitespace-nowrap sm:h-9 sm:w-auto"
                      onClick={() => void handleDeliver(item.id)}
                    >
                      Dar Baixa
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
            );
          })
        )}
      </div>
      )}

      {editingShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Pencil className="h-4 w-4 text-[#ea4c00]" />
                Editar Lançamento
              </div>
              <button
                type="button"
                onClick={() => setEditingShipment(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateShipment} className="space-y-3 p-5">
              <div className="space-y-1">
                <Label htmlFor="edit-ship-condo" className="text-xs">
                  Condomínio
                </Label>
                <select
                  id="edit-ship-condo"
                  name="condominium_id"
                  defaultValue={editingShipment.condominium_id}
                  required
                  className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                >
                  {condominiums
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="edit-ship-type" className="text-xs">
                    Tipo
                  </Label>
                  <select
                    id="edit-ship-type"
                    name="operation_type"
                    defaultValue={editingShipment.operation_type}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="entrega">Entrega</option>
                    <option value="retirada">Retirada</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-ship-date" className="text-xs">
                    Data
                  </Label>
                  <Input
                    id="edit-ship-date"
                    name="sent_on"
                    type="date"
                    defaultValue={editingShipment.sent_on}
                    className="h-9"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-ship-time" className="text-xs">
                    Horário
                  </Label>
                  <Input
                    id="edit-ship-time"
                    name="scheduled_time"
                    type="time"
                    defaultValue={editingShipment.scheduled_time ?? ""}
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-ship-courier" className="text-xs">
                    Entregador
                  </Label>
                  <select
                    id="edit-ship-courier"
                    name="assigned_to"
                    defaultValue={editingShipment.assigned_to ?? ""}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="">Padrão</option>
                    {couriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-ship-desc" className="text-xs">
                  Descrição / Documento
                </Label>
                <Input
                  id="edit-ship-desc"
                  name="description"
                  defaultValue={editingShipment.description}
                  className="h-9"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="edit-ship-notes" className="text-xs">
                  Observação (opcional)
                </Label>
                <Input
                  id="edit-ship-notes"
                  name="notes"
                  defaultValue={editingShipment.notes ?? ""}
                  placeholder="Observações do lançamento..."
                  className="h-9"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingShipment(null)}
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
    </div>
  );
}
