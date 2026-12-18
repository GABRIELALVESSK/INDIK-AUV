import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { uploadToNextcloud } from "@/src/lib/nextcloud";
import {
  CERTIFICATE_DOCUMENT_KINDS,
  type CertificateDocKind,
} from "@/src/schemas/certificate.schema";

const ALLOWED_ROLES = new Set(["admin", "gestor", "operador"]);
const VALID_KINDS = new Set<string>(CERTIFICATE_DOCUMENT_KINDS);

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
      {
        ok: false,
        error: "Sem permissão para anexar documentos do certificado.",
      },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const certificateId = String(formData.get("certificate_id") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const validUntilRaw = String(formData.get("valid_until") ?? "").trim();
  const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(validUntilRaw)
    ? validUntilRaw
    : null;
  const file = formData.get("file");

  if (!certificateId || !VALID_KINDS.has(kind) || !(file instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Informe o certificado, o tipo de documento e o arquivo (PDF, PNG, JPEG ou DOCX).",
      },
      { status: 400 },
    );
  }

  const docKind = kind as CertificateDocKind;
  const admin = createSupabaseAdminClient();

  const { data: cert, error: certErr } = await admin
    .from("digital_certificates")
    .select("id, assembly_id, condominiums(name)")
    .eq("id", certificateId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .single();

  if (certErr || !cert) {
    return NextResponse.json(
      { ok: false, error: "Certificado digital não encontrado." },
      { status: 404 },
    );
  }

  const condoName =
    (cert.condominiums as unknown as { name: string } | null)?.name ??
    "condominio";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const todayIso = new Date().toISOString().slice(0, 10);

  const upload = await uploadToNextcloud({
    bytes,
    fileName: file.name,
    organizationSlug: session.organization.slug,
    condominiumName: condoName,
    type: `certificado_${docKind}`,
    dateIso: todayIso,
    referenceNumber: `${docKind}_${cert.id.slice(0, 8)}`,
  });

  if (!upload.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          upload.error ?? "Não foi possível enviar o arquivo ao Nextcloud.",
      },
      { status: upload.pendingFallback ? 502 : 400 },
    );
  }

  // Substitui documento anterior do mesmo tipo, se existir
  await admin
    .from("certificate_documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("certificate_id", cert.id)
    .eq("organization_id", session.organization.id)
    .eq("kind", docKind)
    .is("deleted_at", null);

  const { data: insertedDoc, error: docErr } = await admin
    .from("certificate_documents")
    .insert({
      organization_id: session.organization.id,
      certificate_id: cert.id,
      kind: docKind,
      assembly_id: docKind === "ata_registrada" ? cert.assembly_id : null,
      nextcloud_path: upload.path ?? null,
      share_url: upload.shareUrl ?? null,
      file_name: file.name,
      valid_until: validUntil,
      uploaded_by: session.userId,
    })
    .select("*")
    .single();

  if (docErr || !insertedDoc) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Arquivo salvo no Nextcloud, mas não foi possível vincular ao certificado.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    document: insertedDoc,
    message: "Documento anexado ao certificado com sucesso.",
  });
}
