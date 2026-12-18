import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import {
  getCondominiumDossier,
  listCondominiums,
} from "@/src/services/condominium.service";
import { CondominiumHub } from "@/src/components/condominios/condominium-hub";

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
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      {!result.ok ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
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
