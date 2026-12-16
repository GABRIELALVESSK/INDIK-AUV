import { Building2 } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import {
  getCondominiumDossier,
  listCondominiums,
} from "@/src/services/condominium.service";
import { CondominiumHub } from "@/src/components/condominios/condominium-hub";
import { PageHeader } from "@/src/components/layout/page-header";

export default async function CondominiumsPage() {
  const session = await getCurrentSessionContext();
  if (!session) {
    redirect("/login");
  }

  const result = await listCondominiums();
  const canManage =
    session.profile.role === "admin" || session.profile.role === "gestor";

  const condos = result.data ?? [];
  const firstActive = condos.find((c) => c.active) ?? condos[0] ?? null;
  const dossierRes = firstActive
    ? await getCondominiumDossier(firstActive.id)
    : null;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Condomínios — Painel Consolidado"
        description="Consulte triagem, seguros, cotas, balancetes, assembleias, síndicos e conselheiros de cada condomínio."
        icon={Building2}
        badge={`${condos.filter((c) => c.active).length} ativos`}
      />

      {!result.ok ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {result.error}
        </div>
      ) : (
        <CondominiumHub
          condominiums={condos}
          initialSelectedId={firstActive?.id ?? null}
          initialDossier={dossierRes?.ok ? (dossierRes.data ?? null) : null}
          canManage={canManage}
        />
      )}
    </div>
  );
}
