"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  CloudOff,
  Play,
  Plus,
  RefreshCw,
  Route,
  Save,
  Trash2,
  Truck,
  User,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type {
  CourierOption,
  DeliveryRouteWithStops,
  ShipmentWithCondo,
} from "@/src/services/shipments.service";
import {
  createShipmentAction,
  deleteShipmentAction,
  generateDailyRouteAction,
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
}: {
  initialItems: ShipmentWithCondo[];
  condominiums: CondominiumRow[];
  couriers: CourierOption[];
  routes: DeliveryRouteWithStops[];
  todayDate: string;
  canCreate: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [routeFilter, setRouteFilter] = useState<string>("todas");
  const [selectedCondoId, setSelectedCondoId] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [operationType, setOperationType] = useState<"entrega" | "retirada">("entrega");
  const [receiverById, setReceiverById] = useState<Record<string, string>>({});
  const [offlineQueue, setOfflineQueue] = useState<OfflineDelivery[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const filteredItems = useMemo(() => {
    if (routeFilter === "todas") return items;
    if (routeFilter === "avulsas") return items.filter((i) => !i.route_id);
    return items.filter((i) => i.route_id === routeFilter);
  }, [items, routeFilter]);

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

      {canCreate && routes.length > 0 && (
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
                <Input id="rt-date" name="sent_on" type="date" defaultValue={todayDate} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-courier">Entregador</Label>
                <select
                  id="rt-courier"
                  name="assigned_to"
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Padrão / Próprio</option>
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
                  defaultValue="entrega"
                  className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="entrega">Entrega</option>
                  <option value="retirada">Retirada</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rt-desc">Descrição</Label>
                <Input id="rt-desc" name="description" defaultValue="Malote diário" required />
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={isPending}>
                  <Play className="h-4 w-4" />
                  Gerar Rota
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {canCreate && (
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
                      className="flex h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 focus-visible:border-[#ea4c00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00]/20"
                    >
                      <option value="">Selecione o entregador...</option>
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

      {routes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={routeFilter === "todas" ? "default" : "outline"}
            onClick={() => setRouteFilter("todas")}
          >
            Todas ({items.length})
          </Button>
          {routes.map((r) => {
            const count = items.filter((i) => i.route_id === r.id).length;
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
          <Button
            size="sm"
            variant={routeFilter === "avulsas" ? "default" : "outline"}
            onClick={() => setRouteFilter("avulsas")}
          >
            Avulsas ({items.filter((i) => !i.route_id).length})
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {filteredItems.length === 0 ? (
          <Card className="sm:col-span-2">
            <CardContent className="py-8 text-center text-sm text-neutral-500">
              Nenhuma tarefa de expedição registrada para este filtro.
            </CardContent>
          </Card>
        ) : (
          filteredItems.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base truncate">
                      {item.condominium_name}
                    </CardTitle>
                    <p className="text-xs text-neutral-500">
                      {item.condominium_address}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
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
                        item.status === "entregue" ? "success" : "default"
                      }
                    >
                      {item.status === "entregue"
                        ? "Concluída"
                        : item.status === "em_rota"
                          ? "Em rota"
                          : "Pendente"}
                    </Badge>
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
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {item.operation_type === "retirada"
                      ? "Retirado com"
                      : "Recebido por"}{" "}
                    <strong>{item.receiver_name}</strong>
                    {item.delivered_at
                      ? ` em ${formatDateTimeBR(item.delivered_at)}`
                      : ""}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-1">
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
                    />
                    <Button
                      size="sm"
                      className="shrink-0 whitespace-nowrap"
                      onClick={() => void handleDeliver(item.id)}
                    >
                      Dar Baixa
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
