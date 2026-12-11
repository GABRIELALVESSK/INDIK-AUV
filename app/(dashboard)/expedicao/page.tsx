import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  listCouriers,
  listDeliveryRoutes,
  listShipments,
} from "@/src/services/shipments.service";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";
import { ShipmentsManager } from "@/src/components/expedicao/shipments-manager";

export default async function ShipmentsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes, couriersRes, routesRes] = await Promise.all([
    listShipments(),
    listCondominiums(),
    listCouriers(),
    listDeliveryRoutes(),
  ]);

  const canCreate = ["admin", "gestor", "operador"].includes(
    session.profile.role,
  );
  const canDelete = ["admin", "gestor"].includes(session.profile.role);
  const canDeliver = ["entregador", "gestor"].includes(session.profile.role);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-[#262626]">
          Expedição e Rotas
        </h1>
        <p className="text-xs text-neutral-500">
          {canDeliver && !canCreate
            ? "Suas entregas e retiradas do dia com baixa offline pelo celular."
            : "Gere a Rota 1 ou Rota 2 em 1 clique ou lance tarefas avulsas para o entregador."}
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute as migrations 00009, 00010 e 00011 no Supabase.
        </div>
      ) : (
        <ShipmentsManager
          initialItems={res.data ?? []}
          condominiums={condosRes.data ?? []}
          couriers={couriersRes.data ?? []}
          routes={routesRes.data ?? []}
          todayDate={getTodayDateSaoPaulo()}
          canCreate={canCreate}
          canDelete={canDelete}
          canDeliver={canDeliver}
        />
      )}
    </div>
  );
}
