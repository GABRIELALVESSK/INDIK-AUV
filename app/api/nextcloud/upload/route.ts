import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { uploadToNextcloud } from "@/src/lib/nextcloud";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";

const ALLOWED_ROLES = new Set(["admin", "gestor", "seguros"]);

export async function POST(request: Request) {
  const session = await getCurrentSessionContext();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Sessão expirada." },
      { status: 401 },
    );
  }
  if (!ALLOWED_ROLES.has(session.profile.role)) {
    return NextResponse.json(
      { ok: false, error: "Sem permissão para anexar apólices." },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const policyId = String(formData.get("policy_id") ?? "");
  const file = formData.get("file");

  if (!policyId || !(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "Informe a apólice e o arquivo PDF/imagem." },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: policy, error: polErr } = await supabase
    .from("insurance_policies")
    .select("id, policy_number, condominiums(name)")
    .eq("id", policyId)
    .is("deleted_at", null)
    .single();

  if (polErr || !policy) {
    return NextResponse.json(
      { ok: false, error: "Apólice não encontrada." },
      { status: 404 },
    );
  }

  const condoName =
    (policy.condominiums as unknown as { name: string } | null)?.name ??
    "condominio";
  const bytes = new Uint8Array(await file.arrayBuffer());

  const upload = await uploadToNextcloud({
    bytes,
    fileName: file.name,
    organizationSlug: session.organization.slug,
    condominiumName: condoName,
    type: "seguro",
    dateIso: getTodayDateSaoPaulo(),
    referenceNumber: policy.policy_number,
  });

  if (!upload.ok && !upload.pendingFallback) {
    return NextResponse.json(
      { ok: false, error: upload.error ?? "Arquivo inválido." },
      { status: 400 },
    );
  }

  const attachmentStatus = upload.ok ? "ok" : "pendente_anexo";
  await supabase
    .from("insurance_policies")
    .update({
      attachment_path: upload.path ?? null,
      attachment_share_url: upload.shareUrl ?? null,
      attachment_status: attachmentStatus,
    })
    .eq("id", policy.id);

  return NextResponse.json({
    ok: true,
    attachment_status: attachmentStatus,
    attachment_path: upload.path ?? null,
    attachment_share_url: upload.shareUrl ?? null,
    message: upload.ok
      ? "Apólice enviada ao Nextcloud com sucesso."
      : upload.error,
  });
}
