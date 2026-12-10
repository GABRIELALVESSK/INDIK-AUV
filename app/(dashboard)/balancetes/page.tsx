import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listBalanceSheets } from "@/src/services/operations.service";
import { BalanceSheetsManager } from "@/src/components/balancetes/balance-sheets-manager";

export default async function BalanceSheetsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listBalanceSheets(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Controle de Balancetes
        </h1>
        <p className="text-xs text-slate-500">
          Acompanhamento de recebimento e envio de balancetes por condomínio.
        </p>
      </div>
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
