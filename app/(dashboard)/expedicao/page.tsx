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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#262626]">
          Expedição e Rotas (PWA)
        </h1>
        <p className="text-sm text-neutral-500">
          Gere a Rota 1 ou Rota 2 em um clique ou lance tarefas avulsas com
          horário pré-definido por condomínio e baixa offline no celular.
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
        />
      )}
    </div>
  );
}
