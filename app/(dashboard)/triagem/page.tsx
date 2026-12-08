import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  getBatchByDate,
  getTodayDateSaoPaulo,
  listDocumentsByBatch,
  openDailyTriageBatch,
} from "@/src/services/triage.service";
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
  const [batchRes, condosRes] = await Promise.all([
    getBatchByDate(todayDate),
    listCondominiums(),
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Triagem Diária — Malote do Dia
        </h1>
        <p className="text-sm text-slate-500">
          Lance aqui os documentos recebidos no malote do dia. Itens com valor
          e vencimento são enviados automaticamente para Contas a Pagar.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          {loadError} — Verifique se as migrations da Fase 2
          (20261208000004 e 20261208000005) já foram executadas no Supabase.
        </div>
      )}

      <TriageManager
        todayDate={todayDate}
        initialBatch={batch}
        initialDocuments={documents}
        condominiums={condosRes.data ?? []}
        canEdit={canEdit}
      />
    </div>
  );
}
