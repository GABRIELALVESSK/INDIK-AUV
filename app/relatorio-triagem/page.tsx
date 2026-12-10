import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import {
  buildDailyTriageReportHtml,
  getDailyTriageReportSummary,
} from "@/src/services/report.service";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";
import { formatDateBR } from "@/src/lib/format";
import { PrintReportBar } from "@/src/components/relatorios/print-report-bar";

interface RelatorioTriagemPageProps {
  searchParams: Promise<{ date?: string }>;
}

export default async function RelatorioTriagemPrintPage({
  searchParams,
}: RelatorioTriagemPageProps) {
  const session = await getCurrentSessionContext();
  if (!session) {
    redirect("/login");
  }

  const params = await searchParams;
  const targetDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : getTodayDateSaoPaulo();

  const summaryRes = await getDailyTriageReportSummary(targetDate);

  if (!summaryRes.ok || !summaryRes.data) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">
          Não foi possível carregar o relatório
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {summaryRes.error ?? "Erro desconhecido."}
        </p>
      </div>
    );
  }

  const summary = summaryRes.data;
  const formattedDate = formatDateBR(`${summary.reportDate}T12:00:00Z`);
  const rendered = buildDailyTriageReportHtml({
    organizationName: summary.organizationName,
    reportDate: summary.reportDate,
    items: summary.items,
    batchStatus: summary.batchStatus,
  });

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PrintReportBar reportDate={formattedDate} />

      <main className="mx-auto max-w-4xl p-6 print:max-w-none print:p-0">
        {summary.items.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-slate-500">
            Nenhum documento lançado na triagem do dia {formattedDate}.
          </div>
        ) : (
          <div className="rounded-xl bg-white p-4 shadow-sm print:rounded-none print:p-0 print:shadow-none">
            <div className="mb-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 print:hidden">
              <strong>Assunto do e-mail:</strong> {rendered.subject}
            </div>
            <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
          </div>
        )}
      </main>
    </div>
  );
}
