import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  getBatchByDate,
  getTodayDateSaoPaulo,
  listDocumentsByBatch,
  openDailyTriageBatch,
  searchTriageDocuments,
} from "@/src/services/triage.service";
import {
  getDailyTriageReportSummary,
  isEmailTransportConfigured,
} from "@/src/services/report.service";
import { TriageManager } from "@/src/components/triagem/triage-manager";

export default async function TriagePage() {
  const session = await getCurrentSessionContext();
  if (!session) {
    redirect("/login");
  }

  const canEdit =
    session.profile.role === "admin" ||
    session.profile.role === "gestor" ||
    session.profile.role === "operador";

  const todayDate = getTodayDateSaoPaulo();
  const [batchRes, condosRes, historyRes, reportSummaryRes] = await Promise.all([
    getBatchByDate(todayDate),
    listCondominiums(),
    searchTriageDocuments({}),
    getDailyTriageReportSummary(todayDate),
  ]);

  let batch = batchRes.ok ? (batchRes.data ?? null) : null;
  let loadError = !batchRes.ok ? batchRes.error : undefined;

  if (batchRes.ok && !batch && canEdit) {
    const opened = await openDailyTriageBatch(todayDate);
    if (opened.ok && opened.data) {
      batch = opened.data;
    } else if (!opened.ok) {
      loadError = opened.error;
    }
  }

  const docsRes = batch ? await listDocumentsByBatch(batch.id) : null;
  const documents = docsRes?.ok && docsRes.data ? docsRes.data : [];
  const initialHistory =
    historyRes.ok && historyRes.data ? historyRes.data : [];
  const defaultRecipients =
    reportSummaryRes.ok && reportSummaryRes.data
      ? reportSummaryRes.data.recipients
      : [];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Triagem de Malote
        </h1>
        <p className="text-xs text-slate-500">
          Lançamento diário, envio de relatório por e-mail/PDF e consulta de
          lançamentos.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          {loadError} — Verifique se as migrations da Fase 2
          (20261208000004 e 20261208000005) já foram executadas no Supabase.
        </div>
      )}

      <TriageManager
        todayDate={todayDate}
        organizationName={session.organization.name}
        initialBatch={batch}
        initialDocuments={documents}
        initialHistory={initialHistory}
        condominiums={condosRes.data ?? []}
        defaultRecipients={defaultRecipients}
        emailConfigured={isEmailTransportConfigured()}
        canEdit={canEdit}
      />
    </div>
  );
}
