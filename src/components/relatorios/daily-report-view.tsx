"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Mail, Send } from "lucide-react";
import type { DailyReportSummary } from "@/src/services/report.service";
import { DOCUMENT_TYPE_LABELS } from "@/src/schemas/triage.schema";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
} from "@/src/lib/format";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/src/components/ui/card";
import { PaginationBar } from "@/src/components/ui/pagination-bar";

interface DailyReportViewProps {
  summary: DailyReportSummary;
}

const STATUS_BADGE: Record<
  string,
  { label: string; variant: "success" | "default" | "muted" | "danger" }
> = {
  sent: { label: "Enviado (Gmail)", variant: "success" },
  logged_test: { label: "Modo Teste (Log)", variant: "default" },
  skipped_empty: { label: "Sem itens", variant: "muted" },
  failed: { label: "Falha", variant: "danger" },
};

export function DailyReportView({ summary }: DailyReportViewProps) {
  const [runs, setRuns] = useState(summary.recentRuns);
  const [itemsPage, setItemsPage] = useState(1);
  const [itemsPageSize, setItemsPageSize] = useState<5 | 10 | 15>(10);
  const [runsPage, setRunsPage] = useState(1);
  const [runsPageSize, setRunsPageSize] = useState<5 | 10 | 15>(5);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSendNow() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/reports/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ report_date: summary.reportDate }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          message?: string;
          error?: string;
          mode?: string;
        };

        if (!res.ok || !data.ok) {
          setFeedback({
            type: "error",
            text: data.error ?? "Não foi possível enviar o relatório.",
          });
          return;
        }

        setFeedback({
          type: "ok",
          text:
            data.message ??
            "Relatório diário disparado com sucesso para os destinatários.",
        });

        setRuns((prev) => [
          {
            id: crypto.randomUUID(),
            organization_id: "",
            report_date: summary.reportDate,
            report_type: "daily_triage",
            recipients: summary.recipients,
            total_items: summary.totalItems,
            total_amount: summary.totalAmount,
            triggered_by: "manual",
            status: data.mode === "logged_test" ? "logged_test" : "sent",
            error_message: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            created_by: null,
          },
          ...prev,
        ]);
      } catch {
        setFeedback({
          type: "error",
          text: "Erro de comunicação ao tentar enviar o relatório.",
        });
      }
    });
  }

  const itemsTotalPages = Math.max(
    1,
    Math.ceil(summary.items.length / itemsPageSize),
  );
  const safeItemsPage = Math.min(itemsPage, itemsTotalPages);
  const paginatedItems = summary.items.slice(
    (safeItemsPage - 1) * itemsPageSize,
    safeItemsPage * itemsPageSize,
  );

  const runsTotalPages = Math.max(1, Math.ceil(runs.length / runsPageSize));
  const safeRunsPage = Math.min(runsPage, runsTotalPages);
  const paginatedRuns = runs.slice(
    (safeRunsPage - 1) * runsPageSize,
    safeRunsPage * runsPageSize,
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>
              Resumo de {formatDateBR(`${summary.reportDate}T12:00:00Z`)}
            </CardTitle>
            <CardDescription className="mt-1">
              Envio automático diário às 18:00 (America/Sao_Paulo). Destinatários
              ativos:{" "}
              {summary.recipients.length > 0
                ? summary.recipients.join(", ")
                : "Nenhum configurado"}
              .
            </CardDescription>
          </div>

          <Button
            onClick={handleSendNow}
            disabled={isPending || summary.totalItems === 0}
          >
            <Send className="h-4 w-4" />
            {isPending ? "Enviando..." : "Enviar Relatório Agora"}
          </Button>
        </CardHeader>
      </Card>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              : "flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          }
        >
          {feedback.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          {feedback.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Pré-visualização do Corpo do E-mail (ordenado por vencimento)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Condomínio</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {summary.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Nenhum documento lançado na triagem de hoje.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((item, idx) => (
                    <tr key={`${item.condominiumName}-${idx}`}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {item.condominiumName}
                      </td>
                      <td className="px-4 py-3">
                        <Badge>{DOCUMENT_TYPE_LABELS[item.type]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDateBR(`${item.dueDate}T12:00:00Z`)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900">
                        {formatCurrencyBRL(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {summary.items.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <tr>
                    <td colSpan={2} className="px-4 py-3 text-slate-700">
                      Total de documentos: {summary.totalItems}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      Soma:
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900">
                      {formatCurrencyBRL(summary.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </CardContent>
      </Card>

      {summary.items.length > 0 && (
        <PaginationBar
          totalItems={summary.items.length}
          currentPage={safeItemsPage}
          pageSize={itemsPageSize}
          onPageChange={setItemsPage}
          onPageSizeChange={setItemsPageSize}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-4 w-4" />
            Histórico de Envios (report_runs)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Executado em</th>
                  <th className="px-4 py-3">Ref.</th>
                  <th className="px-4 py-3">Origem</th>
                  <th className="px-4 py-3">Itens</th>
                  <th className="px-4 py-3 text-right">Soma</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {runs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      Nenhum envio registrado ainda.
                    </td>
                  </tr>
                ) : (
                  paginatedRuns.map((run) => {
                    const badge = STATUS_BADGE[run.status] ?? {
                      label: run.status,
                      variant: "default" as const,
                    };
                    return (
                      <tr key={run.id}>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDateTimeBR(run.created_at)}
                        </td>
                        <td className="px-4 py-3 text-slate-900">
                          {formatDateBR(`${run.report_date}T12:00:00Z`)}
                        </td>
                        <td className="px-4 py-3 uppercase text-xs text-slate-500">
                          {run.triggered_by}
                        </td>
                        <td className="px-4 py-3">{run.total_items}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {formatCurrencyBRL(run.total_amount)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {runs.length > 0 && (
        <PaginationBar
          totalItems={runs.length}
          currentPage={safeRunsPage}
          pageSize={runsPageSize}
          onPageChange={setRunsPage}
          onPageSizeChange={setRunsPageSize}
        />
      )}
    </div>
  );
}
