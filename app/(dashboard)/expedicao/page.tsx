import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  listCouriers,
  listShipments,
} from "@/src/services/shipments.service";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";
import { ShipmentsManager } from "@/src/components/expedicao/shipments-manager";

export default async function ShipmentsPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes, couriersRes] = await Promise.all([
    listShipments(),
    listCondominiums(),
    listCouriers(),
  ]);

  const canCreate = ["admin", "gestor", "operador"].includes(
    session.profile.role,
  );
  const canDelete = ["admin", "gestor"].includes(session.profile.role);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#262626]">
          Expedição e Entregas (PWA)
        </h1>
        <p className="text-sm text-neutral-500">
          Agende entregas e retiradas com horário pré-definido por condomínio e
          baixa pelo celular (funciona offline).
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute as migrations 00009 e 00010 no Supabase.
        </div>
      ) : (
        <ShipmentsManager
          initialItems={res.data ?? []}
          condominiums={condosRes.data ?? []}
          couriers={couriersRes.data ?? []}
          todayDate={getTodayDateSaoPaulo()}
          canCreate={canCreate}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
