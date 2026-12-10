"use server";

import { revalidatePath } from "next/cache";
import {
  createCondominium,
  getCondominiumDossier,
  setCondominiumActive,
  softDeleteCondominium,
  updateCondominium,
  type CondominiumDossier,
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
