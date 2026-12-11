import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { uploadToNextcloud } from "@/src/lib/nextcloud";

const ALLOWED_ROLES = new Set(["admin", "gestor", "operador"]);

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
      { ok: false, error: "Sem permissão para anexar documentos de assembleia." },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const assemblyId = String(formData.get("assembly_id") ?? "");
  const docKind = String(formData.get("doc_kind") ?? "");
  const file = formData.get("file");

  if (
    !assemblyId ||
    (docKind !== "convocation" && docKind !== "minutes") ||
    !(file instanceof File)
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Informe a assembleia, o tipo (convocação ou ata) e o arquivo PDF/imagem.",
      },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: assembly, error: asmErr } = await supabase
    .from("assemblies")
    .select("id, assembly_date, type, condominiums(name)")
    .eq("id", assemblyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .single();

  if (asmErr || !assembly) {
    return NextResponse.json(
      { ok: false, error: "Assembleia não encontrada." },
      { status: 404 },
    );
  }

  const condoName =
    (assembly.condominiums as unknown as { name: string } | null)?.name ??
    "condominio";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const folderType = docKind === "convocation" ? "convocacoes" : "atas";

  const upload = await uploadToNextcloud({
    bytes,
    fileName: file.name,
    organizationSlug: session.organization.slug,
    condominiumName: condoName,
    type: folderType,
    dateIso: assembly.assembly_date,
    referenceNumber: `${assembly.type}_${assembly.id.slice(0, 8)}`,
  });

  if (!upload.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: upload.error ?? "Não foi possível enviar o arquivo ao Nextcloud.",
      },
      { status: upload.pendingFallback ? 502 : 400 },
    );
  }

  const updateFields =
    docKind === "convocation"
      ? {
          convocation_path: upload.path ?? null,
          convocation_share_url: upload.shareUrl ?? null,
        }
      : {
          minutes_path: upload.path ?? null,
          minutes_share_url: upload.shareUrl ?? null,
        };

  const { error: updateErr } = await supabase
    .from("assemblies")
    .update(updateFields)
    .eq("id", assembly.id)
    .eq("organization_id", session.organization.id);

  if (updateErr) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Arquivo salvo no Nextcloud, mas não foi possível atualizar o registro da assembleia (aplique a migration 00013).",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    doc_kind: docKind,
    path: upload.path ?? null,
    shareUrl: upload.shareUrl ?? null,
    message:
      docKind === "convocation"
        ? "Convocação enviada ao Nextcloud com sucesso."
        : "Ata enviada ao Nextcloud com sucesso.",
  });
}
