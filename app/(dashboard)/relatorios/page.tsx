import { PackageCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { getDailyTriageReportSummary } from "@/src/services/report.service";
import { DailyReportView } from "@/src/components/relatorios/daily-report-view";
import { PageHeader } from "@/src/components/layout/page-header";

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
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Relatório Diário de Triagem"
        description="Acompanhe os documentos recebidos no dia e dispare o resumo para os gestores."
        icon={PackageCheck}
      />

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
