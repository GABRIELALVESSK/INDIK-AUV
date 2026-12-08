import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listPayables } from "@/src/services/payables.service";
import { PayablesManager } from "@/src/components/contas-a-pagar/payables-manager";

export default async function PayablesPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  if (session.profile.role !== "admin" && session.profile.role !== "gestor") {
    redirect("/");
  }

  const res = await listPayables();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Contas a Pagar
        </h1>
        <p className="text-sm text-slate-500">
          Aprovação pelo gestor, baixa de pagamentos e visão semanal/mensal.
          Itens lançados na Triagem entram aqui automaticamente.
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {res.error}
        </div>
      ) : (
        <PayablesManager initialItems={res.data ?? []} />
      )}
    </div>
  );
}
