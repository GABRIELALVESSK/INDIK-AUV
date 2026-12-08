import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { getDailyTriageReportSummary } from "@/src/services/report.service";
import { DailyReportView } from "@/src/components/relatorios/daily-report-view";

export default async function ReportsPage() {
  const session = await getCurrentSessionContext();
  if (!session) {
    redirect("/login");
  }

  if (
    session.profile.role !== "admin" &&
    session.profile.role !== "gestor"
  ) {
    redirect("/");
  }

  const res = await getDailyTriageReportSummary();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Relatório Diário de Triagem
        </h1>
        <p className="text-sm text-slate-500">
          Acompanhe os documentos recebidos no dia e dispare o resumo para os
          gestores.
        </p>
      </div>

      {!res.ok || !res.data ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {res.error ?? "Não foi possível carregar o relatório."}
        </div>
      ) : (
        <DailyReportView summary={res.data} />
      )}
    </div>
  );
}
