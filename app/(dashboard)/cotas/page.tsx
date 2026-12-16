import { FileSpreadsheet } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listQuotaControls } from "@/src/services/operations.service";
import { QuotasManager } from "@/src/components/cotas/quotas-manager";
import { PageHeader } from "@/src/components/layout/page-header";

export default async function QuotasPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listQuotaControls(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Controle de Cotas Mensais"
        description="Cotas recebidas e pendentes por condomínio (mês de referência seguinte ao vigente)."
        icon={FileSpreadsheet}
      />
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
