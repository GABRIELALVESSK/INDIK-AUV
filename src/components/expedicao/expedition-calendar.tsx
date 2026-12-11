"use client";

import { Check, CheckCircle2, Pencil, Trash2, User } from "lucide-react";
import type { ShipmentWithCondo } from "@/src/services/shipments.service";
import { formatDateBR } from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";

export type AdminPeriod = "dia" | "semana" | "mes";
export type ShipmentVisualStatus = "aberto" | "entregue" | "manual";

export function getShipmentVisualStatus(
  item: ShipmentWithCondo,
): ShipmentVisualStatus {
  if (item.status !== "entregue") return "aberto";
  const isManualReceiver = (item.receiver_name ?? "").startsWith("Manual");
  const isDifferentUser =
    Boolean(item.delivered_by) &&
    Boolean(item.assigned_to) &&
    item.delivered_by !== item.assigned_to;
  if (isManualReceiver || isDifferentUser) return "manual";
  return "entregue";
}

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function toIsoUtc(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function getWeekDates(anchorIso: string): string[] {
  const dt = parseIsoUtc(anchorIso);
  const dow = dt.getUTCDay(); // 0=Dom..6=Sab
  // Semana começa na Segunda-feira (1)
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + diffToMonday),
  );
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(
      Date.UTC(
        monday.getUTCFullYear(),
        monday.getUTCMonth(),
        monday.getUTCDate() + i,
      ),
    );
    return toIsoUtc(d);
  });
}

export function getMonthGridDates(anchorIso: string): {
  monthPrefix: string;
  cells: Array<{ iso: string; day: number; inMonth: boolean }>;
} {
  const dt = parseIsoUtc(anchorIso);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const startOffset = firstDay.getUTCDay(); // 0=Dom
  const gridStart = new Date(Date.UTC(year, month, 1 - startOffset));

  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(
      Date.UTC(
        gridStart.getUTCFullYear(),
        gridStart.getUTCMonth(),
        gridStart.getUTCDate() + i,
      ),
    );
    return {
      iso: toIsoUtc(d),
      day: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month,
    };
  });

  // Remove última semana se estiver 100% fora do mês
  const trimmed =
    cells.slice(35).every((c) => !c.inMonth) ? cells.slice(0, 35) : cells;

  return {
    monthPrefix: `${year}-${String(month + 1).padStart(2, "0")}`,
    cells: trimmed,
  };
}

export function shiftAnchorDate(
  anchorIso: string,
  period: AdminPeriod,
  direction: -1 | 1,
): string {
  const dt = parseIsoUtc(anchorIso);
  if (period === "dia") {
    dt.setUTCDate(dt.getUTCDate() + direction);
  } else if (period === "semana") {
    dt.setUTCDate(dt.getUTCDate() + direction * 7);
  } else {
    dt.setUTCMonth(dt.getUTCMonth() + direction, 1);
  }
  return toIsoUtc(dt);
}

export function formatPeriodTitle(anchorIso: string, period: AdminPeriod): string {
  const dt = parseIsoUtc(anchorIso);
  if (period === "dia") {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "UTC",
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(dt);
  }
  if (period === "semana") {
    const days = getWeekDates(anchorIso);
    return `${formatDateBR(`${days[0]}T12:00:00Z`)} a ${formatDateBR(`${days[6]}T12:00:00Z`)}`;
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

interface ExpeditionCalendarProps {
  period: AdminPeriod;
  anchorDate: string;
  todayDate: string;
  items: ShipmentWithCondo[];
  canDelete: boolean;
  isPending: boolean;
  onSelectDay: (isoDate: string) => void;
  onDelete: (item: ShipmentWithCondo) => void;
  onEdit?: (item: ShipmentWithCondo) => void;
  onManualDeliver?: (item: ShipmentWithCondo) => void;
}

export function ExpeditionCalendar({
  period,
  anchorDate,
  todayDate,
  items,
  canDelete,
  isPending,
  onSelectDay,
  onDelete,
  onEdit,
  onManualDeliver,
}: ExpeditionCalendarProps) {
  const itemsByDate = new Map<string, ShipmentWithCondo[]>();
  for (const item of items) {
    const list = itemsByDate.get(item.sent_on) ?? [];
    list.push(item);
    itemsByDate.set(item.sent_on, list);
  }
  for (const list of itemsByDate.values()) {
    list.sort((a, b) =>
      (a.scheduled_time ?? "99:99").localeCompare(b.scheduled_time ?? "99:99"),
    );
  }

  const legend = (
    <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
        Em aberto (não entregue)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
        Entregue (entregador)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
        Baixa manual
      </span>
    </div>
  );

  // VISÃO DIA (Agenda por horário estilo Google Calendar)
  if (period === "dia") {
    const dayItems = itemsByDate.get(anchorDate) ?? [];
    return (
      <div>
        {legend}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {dayItems.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-400">
              Nenhuma parada agendada para{" "}
              {formatDateBR(`${anchorDate}T12:00:00Z`)}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {dayItems.map((item) => {
                const st = getShipmentVisualStatus(item);
                const dotColor =
                  st === "entregue"
                    ? "bg-emerald-500"
                    : st === "manual"
                      ? "bg-slate-400"
                      : "bg-red-500";
                const boxBg =
                  st === "entregue"
                    ? "bg-emerald-50 text-emerald-700"
                    : st === "manual"
                      ? "bg-slate-100 text-slate-600"
                      : "bg-red-50 text-red-600";
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={`flex w-14 shrink-0 flex-col items-center rounded-lg px-2 py-1 text-center ${boxBg}`}
                      >
                        <span className="font-mono text-xs font-bold">
                          {item.scheduled_time ?? "--:--"}
                        </span>
                        <span className="text-[10px] opacity-80">
                          {item.operation_type === "retirada" ? "Ret." : "Ent."}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                          />
                          <span className="font-semibold text-slate-900">
                            {item.condominium_name}
                          </span>
                          {item.route_name && (
                            <Badge variant="muted">{item.route_name}</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {item.description}
                          {item.assigned_name ? ` · ${item.assigned_name}` : ""}
                        </div>
                        {st !== "aberto" && item.receiver_name && (
                          <div
                            className={`mt-1 flex items-center gap-1 text-xs ${
                              st === "manual"
                                ? "text-slate-600"
                                : "text-emerald-700"
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {item.receiver_name}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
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
                      {st === "aberto" && onManualDeliver && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          disabled={isPending}
                          onClick={() => onManualDeliver(item)}
                          title="Dar baixa manual"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                      )}
                      {onEdit && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                          disabled={isPending}
                          onClick={() => onEdit(item)}
                          title="Editar lançamento"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          disabled={isPending}
                          onClick={() => onDelete(item)}
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // VISÃO SEMANA (7 colunas estilo Google Calendar)
  if (period === "semana") {
    const weekDates = getWeekDates(anchorDate);
    return (
      <div>
        {legend}
        <div className="grid gap-2.5 md:grid-cols-7">
          {weekDates.map((iso) => {
            const dt = parseIsoUtc(iso);
            const dayItems = itemsByDate.get(iso) ?? [];
            const doneCount = dayItems.filter(
              (i) => i.status === "entregue",
            ).length;
            const isToday = iso === todayDate;

            return (
              <div
                key={iso}
                className={`flex flex-col rounded-xl border bg-white shadow-xs ${
                  isToday
                    ? "border-[#ea4c00] ring-1 ring-[#ea4c00]/30"
                    : "border-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDay(iso)}
                  className={`flex items-center justify-between border-b px-3 py-2 text-left transition-colors hover:bg-slate-50 ${
                    isToday
                      ? "border-orange-200 bg-orange-50/70"
                      : "border-slate-100 bg-slate-50/60"
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                      {WEEKDAY_SHORT[dt.getUTCDay()]}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {String(dt.getUTCDate()).padStart(2, "0")}/
                      {String(dt.getUTCMonth() + 1).padStart(2, "0")}
                    </div>
                  </div>
                  {dayItems.length > 0 && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {doneCount}/{dayItems.length}
                    </span>
                  )}
                </button>

                <div className="max-h-72 flex-1 space-y-1.5 overflow-y-auto p-2">
                  {dayItems.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      Sem rotas
                    </p>
                  ) : (
                    dayItems.map((item) => {
                      const st = getShipmentVisualStatus(item);
                      const cardStyle =
                        st === "entregue"
                          ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                          : st === "manual"
                            ? "border-slate-200 bg-slate-100/80 text-slate-700"
                            : "border-red-200 bg-red-50/70 text-slate-900 hover:bg-red-50";
                      const dotStyle =
                        st === "entregue"
                          ? "bg-emerald-500"
                          : st === "manual"
                            ? "bg-slate-400"
                            : "bg-red-500";
                      const timeStyle =
                        st === "entregue"
                          ? "text-emerald-700"
                          : st === "manual"
                            ? "text-slate-600"
                            : "text-red-600";
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectDay(iso)}
                          className={`w-full rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${cardStyle}`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${dotStyle}`}
                            />
                            <span className={`font-mono ${timeStyle}`}>
                              {item.scheduled_time ?? "--:--"}
                            </span>
                            {item.route_name && (
                              <span className="truncate text-slate-500">
                                {item.route_name}
                              </span>
                            )}
                          </div>
                          <div className="truncate font-medium">
                            {item.condominium_name}
                          </div>
                          {item.assigned_name && (
                            <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-500">
                              <User className="h-2.5 w-2.5" />
                              {item.assigned_name}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // VISÃO MÊS (Grade 7 colunas estilo Auvo / Google Calendar com bolinhas vermelha/verde)
  const { cells } = getMonthGridDates(anchorDate);
  const MAX_MONTH_ROWS = 6;
  return (
    <div>
      {legend}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold uppercase text-slate-500">
          {WEEKDAY_SHORT.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {cells.map((cell) => {
            const dayItems = itemsByDate.get(cell.iso) ?? [];
            const visibleDayItems = dayItems.slice(0, MAX_MONTH_ROWS);
            const extraCount = dayItems.length - visibleDayItems.length;
            const isToday = cell.iso === todayDate;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onSelectDay(cell.iso)}
                className={`min-h-[92px] p-1.5 text-left align-top transition-colors hover:bg-slate-50 sm:min-h-[130px] sm:p-2 ${
                  !cell.inMonth ? "bg-slate-50/60 text-slate-400" : "bg-white"
                }`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isToday
                        ? "bg-[#ea4c00] text-white"
                        : cell.inMonth
                          ? "text-slate-800"
                          : "text-slate-400"
                    }`}
                  >
                    {cell.day}
                  </span>
                </div>

                {visibleDayItems.length > 0 && (
                  <div className="space-y-0.5">
                    {visibleDayItems.map((it) => {
                      const st = getShipmentVisualStatus(it);
                      const dotStyle =
                        st === "entregue"
                          ? "bg-emerald-500"
                          : st === "manual"
                            ? "bg-slate-400"
                            : "bg-red-500";
                      return (
                        <div
                          key={it.id}
                          className="flex items-center gap-1 truncate text-[10px] leading-tight text-slate-700"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${dotStyle}`}
                          />
                          <span className="hidden font-mono font-semibold text-slate-900 sm:inline">
                            {it.scheduled_time ?? ""}
                          </span>
                          <span className="truncate">{it.condominium_name}</span>
                        </div>
                      );
                    })}
                    {extraCount > 0 && (
                      <div className="pt-0.5 text-[10px] font-semibold text-slate-500">
                        mais +{extraCount}
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
