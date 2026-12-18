import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import { listAssemblies } from "@/src/services/operations.service";
import { AssembliesManager } from "@/src/components/assembleias/assemblies-manager";
import { LimitNotice } from "@/src/components/ui/limit-notice";

export default async function AssembliesPage() {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const [res, condosRes] = await Promise.all([
    listAssemblies(),
    listCondominiums(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      {!res.ok ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Execute a migration 00008 no Supabase.
        </div>
      ) : (
        <>
          <LimitNotice count={res.data?.length ?? 0} />
          <AssembliesManager initialItems={res.data ?? []} condominiums={condosRes.data ?? []} />
        </>
      )}
    </div>
  );
}
