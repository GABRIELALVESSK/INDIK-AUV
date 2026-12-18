import { revalidateTag } from "next/cache";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import type {
  CertificateDocumentKind,
  CertificateTransmissionStatus,
  Database,
} from "@/src/lib/database.types";
import {
  assemblySindicoFlowSchema,
  CERTIFICATE_DOCUMENT_KINDS,
  certificateTransmissionSchema,
  digitalCertificateUpdateSchema,
  type AssemblySindicoFlowInput,
  type CertificateTransmissionInput,
  type DigitalCertificateUpdateInput,
} from "@/src/schemas/certificate.schema";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import { getCondoCode } from "@/src/lib/condominium-format";
import { logger } from "@/src/lib/logger";

export type DigitalCertificateRow =
  Database["public"]["Tables"]["digital_certificates"]["Row"];
export type CertificateDocumentRow =
  Database["public"]["Tables"]["certificate_documents"]["Row"];
export type CertificateTransmissionRow =
  Database["public"]["Tables"]["certificate_transmissions"]["Row"];

export interface DigitalCertificateWithRelations extends DigitalCertificateRow {
  condominium_name: string;
  condominium_code: string;
  assembly_date: string | null;
  assembly_minutes_path: string | null;
  assembly_minutes_share_url: string | null;
  documents: CertificateDocumentRow[];
  transmissions: CertificateTransmissionRow[];
  latest_transmission_status: CertificateTransmissionStatus;
  missing_documents: CertificateDocumentKind[];
  is_documentation_complete: boolean;
}

export interface SaveAssemblySindicoResult {
  assemblyId: string;
  condominiumId: string;
  reelected: boolean;
  mandateMonths: number;
  mandateStart: string;
  mandateEnd: string;
  certificateId: string | null;
  redirectToCertificados: boolean;
}

const OP_ROLES = new Set(["admin", "gestor", "operador"]);

export async function listDigitalCertificates(): Promise<
  ServiceResult<DigitalCertificateWithRelations[]>
> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("digital_certificates")
    .select(
      "*, condominiums(name, external_code, active), assemblies(assembly_date, minutes_path, minutes_share_url)",
    )
    .is("deleted_at", null)
    .order("expires_at", { ascending: true, nullsFirst: true });

  if (error) {
    logger.error("Erro ao listar certificados digitais", {
      error: error.message,
    });
    return {
      ok: false,
      error: "Não foi possível carregar os certificados digitais.",
    };
  }

  const rows = (data ?? []).filter((r) => {
    const c = r.condominiums as unknown as { active?: boolean } | null;
    return c ? c.active !== false : true;
  });

  const certIds = rows.map((r) => r.id);
  const docsByCert = new Map<string, CertificateDocumentRow[]>();
  const transmissionsByCert = new Map<string, CertificateTransmissionRow[]>();

  if (certIds.length > 0) {
    const [{ data: docs }, { data: transmissions }] = await Promise.all([
      supabase
        .from("certificate_documents")
        .select("*")
        .in("certificate_id", certIds)
        .is("deleted_at", null),
      supabase
        .from("certificate_transmissions")
        .select("*")
        .in("certificate_id", certIds)
        .order("created_at", { ascending: false }),
    ]);

    for (const d of docs ?? []) {
      const list = docsByCert.get(d.certificate_id) ?? [];
      list.push(d);
      docsByCert.set(d.certificate_id, list);
    }
    for (const t of transmissions ?? []) {
      const list = transmissionsByCert.get(t.certificate_id) ?? [];
      list.push(t);
      transmissionsByCert.set(t.certificate_id, list);
    }
  }

  const enriched: DigitalCertificateWithRelations[] = rows.map((r) => {
    const condo = r.condominiums as unknown as {
      name: string;
      external_code: string | null;
    } | null;
    const asm = r.assemblies as unknown as {
      assembly_date: string;
      minutes_path: string | null;
      minutes_share_url: string | null;
    } | null;

    const docs = docsByCert.get(r.id) ?? [];
    const presentKinds = new Set(docs.map((d) => d.kind));
    // Considera ata_registrada presente se existir doc OU referência na assembleia vinculada
    if (asm?.minutes_path || asm?.minutes_share_url) {
      presentKinds.add("ata_registrada");
    }
    const missing = CERTIFICATE_DOCUMENT_KINDS.filter(
      (k) => !presentKinds.has(k),
    );
    const transmissions = transmissionsByCert.get(r.id) ?? [];
    const latestStatus: CertificateTransmissionStatus =
      transmissions[0]?.status ?? "nao_enviado";

    const code = condo
      ? getCondoCode({
          name: condo.name,
          external_code: condo.external_code,
        } as Parameters<typeof getCondoCode>[0])
      : "—";

    return {
      ...r,
      condominium_name: condo?.name ?? "-",
      condominium_code: code,
      assembly_date: asm?.assembly_date ?? null,
      assembly_minutes_path: asm?.minutes_path ?? null,
      assembly_minutes_share_url: asm?.minutes_share_url ?? null,
      documents: docs,
      transmissions,
      latest_transmission_status: latestStatus,
      missing_documents: missing,
      is_documentation_complete: missing.length === 0,
    };
  });

  return { ok: true, data: enriched };
}

export async function saveAssemblySindicoFlow(
  rawInput: AssemblySindicoFlowInput,
): Promise<ServiceResult<SaveAssemblySindicoResult>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Sem permissão para atualizar síndico e mandato.",
    };
  }

  const parsed = assemblySindicoFlowSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  const input = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: assembly, error: asmErr } = await admin
    .from("assemblies")
    .select(
      "id, condominium_id, type, status, assembly_date, minutes_path, minutes_share_url",
    )
    .eq("id", input.assembly_id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .single();

  if (asmErr || !assembly) {
    return { ok: false, error: "Assembleia não encontrada." };
  }
  if (assembly.type !== "AGO" || assembly.status !== "realizada") {
    return {
      ok: false,
      error:
        "O fluxo de síndico só está disponível para AGOs com status Realizada.",
    };
  }

  // 1) Atualiza período do mandato na assembleia
  const { error: updateAsmErr } = await admin
    .from("assemblies")
    .update({
      mandate_months: input.mandate_months,
      mandate_start: input.mandate_start,
      mandate_end: input.mandate_end,
    })
    .eq("id", assembly.id)
    .eq("organization_id", session.organization.id);

  if (updateAsmErr) {
    logger.error("Erro ao atualizar mandato da AGO", {
      assemblyId: assembly.id,
      error: updateAsmErr.message,
    });
    return {
      ok: false,
      error: "Não foi possível salvar o período do mandato na assembleia.",
    };
  }

  if (input.reelected) {
    // Reeleito: mantém síndico atual e apenas atualiza vigência do mandato
    await admin
      .from("condominiums")
      .update({
        sindico_term_start: input.mandate_start,
        sindico_term_end: input.mandate_end,
      })
      .eq("id", assembly.condominium_id)
      .eq("organization_id", session.organization.id)
      .is("deleted_at", null);

    await admin
      .from("sindico_history")
      .update({
        assembly_id: assembly.id,
        term_start: input.mandate_start,
        term_end: input.mandate_end,
      })
      .eq("condominium_id", assembly.condominium_id)
      .eq("organization_id", session.organization.id)
      .eq("is_current", true)
      .is("deleted_at", null);

    revalidateTag(`condominiums:${session.organization.id}`);

    return {
      ok: true,
      data: {
        assemblyId: assembly.id,
        condominiumId: assembly.condominium_id,
        reelected: true,
        mandateMonths: input.mandate_months,
        mandateStart: input.mandate_start,
        mandateEnd: input.mandate_end,
        certificateId: null,
        redirectToCertificados: false,
      },
    };
  }

  // 2) Novo síndico eleito: preserva histórico do anterior e cria novo registro atual
  await admin
    .from("sindico_history")
    .update({
      is_current: false,
      ended_at: new Date().toISOString(),
    })
    .eq("condominium_id", assembly.condominium_id)
    .eq("organization_id", session.organization.id)
    .eq("is_current", true)
    .is("deleted_at", null);

  const { data: newSindico, error: sindicoErr } = await admin
    .from("sindico_history")
    .insert({
      organization_id: session.organization.id,
      condominium_id: assembly.condominium_id,
      assembly_id: assembly.id,
      full_name: input.full_name!,
      doc_type: input.doc_type ?? null,
      doc_number: input.doc_number ?? null,
      cpf: input.cpf ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      term_start: input.mandate_start,
      term_end: input.mandate_end,
      is_current: true,
      created_by: session.userId,
    })
    .select("id")
    .single();

  if (sindicoErr || !newSindico) {
    logger.error("Erro ao registrar novo síndico no histórico", {
      condominiumId: assembly.condominium_id,
      error: sindicoErr?.message,
    });
    return { ok: false, error: "Não foi possível salvar o novo síndico." };
  }

  // Atualiza síndico atual em condominiums (compatibilidade com /condominios e alertas)
  await admin
    .from("condominiums")
    .update({
      sindico_name: input.full_name!,
      sindico_cpf: input.cpf ?? null,
      sindico_email: input.email ?? null,
      sindico_phone: input.phone ?? null,
      sindico_term_start: input.mandate_start,
      sindico_term_end: input.mandate_end,
    })
    .eq("id", assembly.condominium_id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null);

  revalidateTag(`condominiums:${session.organization.id}`);

  // 3) Cria registro pendente de Certificado Digital vinculado à AGO e ao novo síndico
  const { data: createdCert, error: certErr } = await admin
    .from("digital_certificates")
    .insert({
      organization_id: session.organization.id,
      condominium_id: assembly.condominium_id,
      assembly_id: assembly.id,
      sindico_id: newSindico.id,
      sindico_name: input.full_name!,
      sindico_doc_type: input.doc_type ?? null,
      sindico_doc_number: input.doc_number ?? null,
      sindico_cpf: input.cpf ?? null,
      sindico_email: input.email ?? null,
      sindico_phone: input.phone ?? null,
      mandate_start: input.mandate_start,
      mandate_end: input.mandate_end,
      status: "pendente",
      created_by: session.userId,
      updated_by: session.userId,
    })
    .select("id")
    .single();

  if (certErr || !createdCert) {
    logger.error("Erro ao criar certificado digital pendente", {
      condominiumId: assembly.condominium_id,
      error: certErr?.message,
    });
    return {
      ok: false,
      error:
        "Síndico atualizado, mas não foi possível gerar o certificado pendente.",
    };
  }

  // Reaproveita ata já anexada na assembleia sem duplicar arquivo
  if (assembly.minutes_path || assembly.minutes_share_url) {
    const fileName =
      assembly.minutes_path?.split("/").pop() ?? "ata_assembleia.pdf";
    await admin.from("certificate_documents").insert({
      organization_id: session.organization.id,
      certificate_id: createdCert.id,
      kind: "ata_registrada",
      assembly_id: assembly.id,
      nextcloud_path: assembly.minutes_path,
      share_url: assembly.minutes_share_url,
      file_name: fileName,
      uploaded_by: session.userId,
    });
  }

  return {
    ok: true,
    data: {
      assemblyId: assembly.id,
      condominiumId: assembly.condominium_id,
      reelected: false,
      mandateMonths: input.mandate_months,
      mandateStart: input.mandate_start,
      mandateEnd: input.mandate_end,
      certificateId: createdCert.id,
      redirectToCertificados: true,
    },
  };
}

export async function updateDigitalCertificate(
  rawInput: DigitalCertificateUpdateInput,
): Promise<ServiceResult<DigitalCertificateRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return { ok: false, error: "Sem permissão para editar certificados." };
  }

  const parsed = digitalCertificateUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do certificado inválidos.",
    };
  }

  const { id, ...fields } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: existing, error: findErr } = await admin
    .from("digital_certificates")
    .select("id, condominium_id")
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .single();

  if (findErr || !existing) {
    return { ok: false, error: "Certificado não encontrado." };
  }

  // Garante no máximo 1 certificado vigente (emitido/a_vencer) por condomínio
  if (fields.status === "emitido" || fields.status === "a_vencer") {
    await admin
      .from("digital_certificates")
      .update({ status: "vencido", updated_by: session.userId })
      .eq("organization_id", session.organization.id)
      .eq("condominium_id", existing.condominium_id)
      .neq("id", id)
      .in("status", ["emitido", "a_vencer"])
      .is("deleted_at", null);
  }

  const { data, error } = await admin
    .from("digital_certificates")
    .update({
      ...fields,
      updated_by: session.userId,
    })
    .eq("id", id)
    .eq("organization_id", session.organization.id)
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao atualizar certificado digital", {
      certificateId: id,
      error: error?.message,
    });
    return { ok: false, error: "Não foi possível atualizar o certificado." };
  }

  return { ok: true, data };
}

export async function recordCertificateTransmission(
  rawInput: CertificateTransmissionInput,
): Promise<ServiceResult<CertificateTransmissionRow>> {
  const session = await getCurrentSessionContext();
  if (!session) return { ok: false, error: "Sessão expirada." };
  if (!OP_ROLES.has(session.profile.role)) {
    return {
      ok: false,
      error: "Sem permissão para registrar transmissão ao governo.",
    };
  }

  const parsed = certificateTransmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados da transmissão inválidos.",
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: cert } = await admin
    .from("digital_certificates")
    .select("id")
    .eq("id", parsed.data.certificate_id)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!cert) {
    return { ok: false, error: "Certificado não encontrado." };
  }

  const transmittedAt =
    parsed.data.transmitted_at ??
    (parsed.data.status !== "nao_enviado" ? new Date().toISOString() : null);

  const { data, error } = await admin
    .from("certificate_transmissions")
    .insert({
      organization_id: session.organization.id,
      certificate_id: parsed.data.certificate_id,
      status: parsed.data.status,
      transmitted_at: transmittedAt,
      protocol_number: parsed.data.protocol_number,
      responsible_user_id: session.userId,
      notes: parsed.data.notes,
    })
    .select("*")
    .single();

  if (error || !data) {
    logger.error("Erro ao registrar transmissão ao governo", {
      certificateId: parsed.data.certificate_id,
      error: error?.message,
    });
    return {
      ok: false,
      error: "Não foi possível registrar a transmissão.",
    };
  }

  return { ok: true, data };
}
