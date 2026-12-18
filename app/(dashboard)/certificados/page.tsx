import { redirect } from "next/navigation";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { listDigitalCertificates } from "@/src/services/certificate.service";
import { CertificatesManager } from "@/src/components/certificados/certificates-manager";

export default async function CertificadosPage({
  searchParams,
}: {
  searchParams: Promise<{ certificateId?: string; condominiumId?: string }>;
}) {
  const session = await getCurrentSessionContext();
  if (!session) redirect("/login");

  const params = await searchParams;
  const res = await listDigitalCertificates();

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5">
      {!res.ok ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {res.error} — Aplique a migration 00021 no Supabase.
        </div>
      ) : (
        <CertificatesManager
          initialItems={res.data ?? []}
          initialCertificateId={params.certificateId ?? null}
          initialCondominiumId={params.condominiumId ?? null}
        />
      )}
    </div>
  );
}
