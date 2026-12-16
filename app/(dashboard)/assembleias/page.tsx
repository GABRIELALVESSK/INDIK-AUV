import { CalendarDays } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listAssemblies } from "@/src/services/operations.service";
import { AssembliesManager } from "@/src/components/assembleias/assemblies-manager";
import { PageHeader } from "@/src/components/layout/page-header";

export default async function AssembliesPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listAssemblies(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4">
      <PageHeader
        title="Controle de Assembleias"
        description="Calendário de AGO e AGE com representante, prazo de edital, atas e eleição de síndico."
        icon={CalendarDays}
        badge={res.ok ? `${res.data?.length ?? 0} assembleias` : undefined}
      />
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
