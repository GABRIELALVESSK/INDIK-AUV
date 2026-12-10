import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listInsurancePolicies } from "@/src/services/insurance.service";
import { InsuranceManager } from "@/src/components/seguros/insurance-manager";

export default async function InsurancePage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  if (!["admin", "gestor", "seguros"].includes(session.profile.role)) {
    redirect("/");
  }

  const [policiesRes, condosRes] = await Promise.all([
    listInsurancePolicies(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Seguros e Apólices
        </h1>
        <p className="text-xs text-slate-500">
          Controle de vigência, parcelas, PDF no Nextcloud e alertas automáticos.
        </p>
      </div>

      {!policiesRes.ok ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {policiesRes.error} — Execute a migration 00007 no Supabase.
        </div>
      ) : (
        <InsuranceManager
          initialPolicies={policiesRes.data ?? []}
          condominiums={condosRes.data ?? []}
        />
      )}
    </div>
  );
}
