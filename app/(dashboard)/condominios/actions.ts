"use server";

import { revalidatePath } from "next/cache";
import {
  createCondominium,
  createCouncilMember,
  getCondominiumDossier,
  setCondominiumActive,
  softDeleteCondominium,
  softDeleteCouncilMember,
  updateCondominium,
  updateCouncilMember,
  type CondominiumDossier,
  type CouncilMemberRow,
  type ServiceResult,
  type CondominiumRow,
} from "@/src/services/condominium.service";

function revalidateAllCondoRoutes() {
  revalidatePath("/condominios");
  revalidatePath("/configuracoes");
  revalidatePath("/triagem");
  revalidatePath("/seguros");
  revalidatePath("/cotas");
  revalidatePath("/balancetes");
  revalidatePath("/assembleias");
  revalidatePath("/expedicao");
  revalidatePath("/");
}

export async function createCondominiumAction(
  formData: FormData,
): Promise<ServiceResult<CondominiumRow>> {
  const result = await createCondominium({
    name: String(formData.get("name") ?? ""),
    external_code: String(formData.get("external_code") ?? "") || null,
    cnpj: String(formData.get("cnpj") ?? ""),
    manager_name: String(formData.get("manager_name") ?? ""),
    manager_email: String(formData.get("manager_email") ?? ""),
    address: String(formData.get("address") ?? ""),
    default_visit_time: String(formData.get("default_visit_time") ?? "") || null,
    sindico_name: String(formData.get("sindico_name") ?? "") || null,
    sindico_cpf: String(formData.get("sindico_cpf") ?? "") || null,
    sindico_email: String(formData.get("sindico_email") ?? "") || null,
    sindico_phone: String(formData.get("sindico_phone") ?? "") || null,
    sindico_term_start: String(formData.get("sindico_term_start") ?? "") || null,
    sindico_term_end: String(formData.get("sindico_term_end") ?? "") || null,
    sindico_is_professional: formData.get("sindico_is_professional") === "true",
    notice_days: Number(formData.get("notice_days") ?? 10) || 10,
    notice_days_confirmed: formData.get("notice_days_confirmed") === "true",
    active: formData.get("active") !== "false",
  });

  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function updateCondominiumAction(
  formData: FormData,
): Promise<ServiceResult<CondominiumRow>> {
  const result = await updateCondominium({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    external_code: String(formData.get("external_code") ?? "") || null,
    cnpj: String(formData.get("cnpj") ?? ""),
    manager_name: String(formData.get("manager_name") ?? ""),
    manager_email: String(formData.get("manager_email") ?? ""),
    address: String(formData.get("address") ?? ""),
    default_visit_time: String(formData.get("default_visit_time") ?? "") || null,
    sindico_name: String(formData.get("sindico_name") ?? "") || null,
    sindico_cpf: String(formData.get("sindico_cpf") ?? "") || null,
    sindico_email: String(formData.get("sindico_email") ?? "") || null,
    sindico_phone: String(formData.get("sindico_phone") ?? "") || null,
    sindico_term_start: String(formData.get("sindico_term_start") ?? "") || null,
    sindico_term_end: String(formData.get("sindico_term_end") ?? "") || null,
    sindico_is_professional: formData.get("sindico_is_professional") === "true",
    notice_days: Number(formData.get("notice_days") ?? 10) || 10,
    notice_days_confirmed: formData.get("notice_days_confirmed") === "true",
    active: formData.get("active") !== "false",
  });

  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function toggleCondominiumActiveAction(
  id: string,
  active: boolean,
): Promise<ServiceResult<CondominiumRow>> {
  const result = await setCondominiumActive(id, active);
  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function deleteCondominiumAction(
  id: string,
): Promise<ServiceResult<null>> {
  const result = await softDeleteCondominium(id);
  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function getCondominiumDossierAction(
  condominiumId: string,
): Promise<ServiceResult<CondominiumDossier>> {
  return getCondominiumDossier(condominiumId);
}

export async function createCouncilMemberAction(
  formData: FormData,
): Promise<ServiceResult<CouncilMemberRow>> {
  const result = await createCouncilMember({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: String(formData.get("role") ?? ""),
    cpf: String(formData.get("cpf") ?? "") || null,
    email: String(formData.get("email") ?? "") || null,
    phone: String(formData.get("phone") ?? "") || null,
    term_start: String(formData.get("term_start") ?? "") || null,
    term_end: String(formData.get("term_end") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function updateCouncilMemberAction(
  formData: FormData,
): Promise<ServiceResult<CouncilMemberRow>> {
  const result = await updateCouncilMember({
    id: String(formData.get("id") ?? ""),
    condominium_id: String(formData.get("condominium_id") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: String(formData.get("role") ?? ""),
    cpf: String(formData.get("cpf") ?? "") || null,
    email: String(formData.get("email") ?? "") || null,
    phone: String(formData.get("phone") ?? "") || null,
    term_start: String(formData.get("term_start") ?? "") || null,
    term_end: String(formData.get("term_end") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}

export async function deleteCouncilMemberAction(
  id: string,
): Promise<ServiceResult<null>> {
  const result = await softDeleteCouncilMember(id);
  if (result.ok) {
    revalidateAllCondoRoutes();
  }
  return result;
}
