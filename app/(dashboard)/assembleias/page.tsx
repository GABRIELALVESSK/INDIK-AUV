import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listAssemblies } from "@/src/services/operations.service";
import { AssembliesManager } from "@/src/components/assembleias/assemblies-manager";

export default async function AssembliesPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listAssemblies(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Controle de Assembleias
        </h1>
        <p className="text-xs text-slate-500">
          Calendário de AGO e AGE com representante, prazo de edital e histórico por condomínio.
        </p>
      </div>
      {!res.ok ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute a migration 00008 no Supabase.
        </div>
      ) : (
        <AssembliesManager initialItems={res.data ?? []} condominiums={condosRes.data ?? []} />
      )}
    </div>
  );
}
