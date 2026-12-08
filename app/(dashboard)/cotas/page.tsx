import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listQuotaControls } from "@/src/services/operations.service";
import { QuotasManager } from "@/src/components/cotas/quotas-manager";

export default async function QuotasPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listQuotaControls(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Controle de Cotas Mensais
        </h1>
        <p className="text-sm text-slate-500">
          Acompanhe a quantidade esperada e recebida da gráfica por condomínio e mês.
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute a migration 00008 no Supabase.
        </div>
      ) : (
        <QuotasManager initialItems={res.data ?? []} condominiums={condosRes.data ?? []} />
      )}
    </div>
  );
}
