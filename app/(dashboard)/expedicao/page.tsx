import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listShipments } from "@/src/services/shipments.service";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";
import { ShipmentsManager } from "@/src/components/expedicao/shipments-manager";

export default async function ShipmentsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listShipments(),
    listCondominiums(),
  ]);

  const canCreate = ["admin", "gestor", "operador"].includes(
    session.profile.role,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Expedição e Entregas (PWA)
        </h1>
        <p className="text-sm text-slate-500">
          Controle de envios e baixa pelo celular com suporte a conexão instável
          (sincronização offline).
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute a migration 00009 no Supabase.
        </div>
      ) : (
        <ShipmentsManager
          initialItems={res.data ?? []}
          condominiums={condosRes.data ?? []}
          todayDate={getTodayDateSaoPaulo()}
          canCreate={canCreate}
        />
      )}
    </div>
  );
}
