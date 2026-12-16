import { FileBarChart } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listBalanceSheets } from "@/src/services/operations.service";
import { BalanceSheetsManager } from "@/src/components/balancetes/balance-sheets-manager";
import { PageHeader } from "@/src/components/layout/page-header";

export default async function BalanceSheetsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listBalanceSheets(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Controle de Balancetes"
        description="Acompanhamento de recebimento e envio de balancetes por condomínio."
        icon={FileBarChart}
        badge={res.ok ? `${res.data?.length ?? 0} registros` : undefined}
      />
      {!res.ok ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute a migration 00008 no Supabase.
        </div>
      ) : (
        <BalanceSheetsManager initialItems={res.data ?? []} condominiums={condosRes.data ?? []} />
      )}
    </div>
  );
}
