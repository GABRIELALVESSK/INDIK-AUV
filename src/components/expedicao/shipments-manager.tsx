"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { CheckCircle2, CloudOff, Plus, RefreshCw, Truck } from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { ShipmentWithCondo } from "@/src/services/shipments.service";
import { createShipmentAction } from "@/app/(dashboard)/expedicao/actions";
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
  todayDate,
  canCreate,
}: {
  initialItems: ShipmentWithCondo[];
  condominiums: CondominiumRow[];
  todayDate: string;
  canCreate: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [receiverById, setReceiverById] = useState<Record<string, string>>({});
  const [offlineQueue, setOfflineQueue] = useState<OfflineDelivery[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
      setFeedback("Baixas offline sincronizadas com sucesso.");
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

  function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setFeedback(null);

    startTransition(async () => {
      const res = await createShipmentAction(fd);
      if (!res.ok || !res.data) {
        setFeedback(res.error ?? "Erro ao registrar envio.");
        return;
      }
      const condo = condominiums.find((c) => c.id === res.data!.condominium_id);
      setItems((prev) => [
        {
          ...res.data!,
          condominium_name: condo?.name ?? "-",
          condominium_address: condo?.address ?? "-",
        },
        ...prev,
      ]);
      form.reset();
    });
  }

  async function handleDeliver(id: string) {
    const receiver = (receiverById[id] ?? "").trim();
    if (receiver.length < 2) {
      setFeedback("Informe o nome de quem recebeu o documento.");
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
      setFeedback("Entrega confirmada com sucesso.");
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
      setFeedback(
        "Sem conexão no momento. A baixa foi salva no aparelho e será sincronizada assim que a internet voltar.",
      );
    }
  }

  return (
    <div className="space-y-6">
      {offlineQueue.length > 0 && (
        <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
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
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Novo Envio de Expedição</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="sh-condo">Condomínio</Label>
                <select id="sh-condo" name="condominium_id" required className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="">Selecione...</option>
                  {condominiums.filter((c) => c.active).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sh-desc">Documento / Malote</Label>
                <Input id="sh-desc" name="description" placeholder="Ex.: Pasta de balancete + cotas 12/2026" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sh-date">Data de Envio</Label>
                <Input id="sh-date" name="sent_on" type="date" defaultValue={todayDate} required />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <Button type="submit" disabled={isPending}>
                  <Plus className="h-4 w-4" />
                  Registrar Envio
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {feedback && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {items.length === 0 ? (
          <Card className="sm:col-span-2">
            <CardContent className="py-8 text-center text-sm text-slate-500">
              Nenhuma entrega registrada.
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{item.condominium_name}</CardTitle>
                    <p className="text-xs text-slate-500">{item.condominium_address}</p>
                  </div>
                  <Badge variant={item.status === "entregue" ? "success" : "default"}>
                    {item.status === "entregue" ? "Entregue" : item.status === "em_rota" ? "Em rota" : "Pendente"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="flex items-center gap-2 text-slate-700">
                  <Truck className="h-4 w-4 shrink-0 text-slate-400" />
                  {item.description}
                </p>
                <p className="text-xs text-slate-500">
                  Enviado em {formatDateBR(`${item.sent_on}T12:00:00Z`)}
                </p>

                {item.status === "entregue" ? (
                  <div className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Recebido por <strong>{item.receiver_name}</strong>
                    {item.delivered_at ? ` em ${formatDateTimeBR(item.delivered_at)}` : ""}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                    <Input
                      placeholder="Nome de quem recebeu"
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
