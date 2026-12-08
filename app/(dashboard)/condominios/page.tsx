import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { CondominiumsManager } from "@/src/components/condominios/condominiums-manager";

export default async function CondominiumsPage() {
  const session = await getCurrentSessionContext();
  if (!session) {
    redirect("/login");
  }

  const result = await listCondominiums();
  const canManage =
    session.profile.role === "admin" || session.profile.role === "gestor";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Condomínios
        </h1>
        <p className="text-sm text-slate-500">
          Cadastro de condomínios da organização {session.organization.name}.
        </p>
      </div>

      {!result.ok ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {result.error}
        </div>
      ) : (
        <CondominiumsManager
          initialItems={result.data ?? []}
          canManage={canManage}
        />
      )}
    </div>
  );
}
