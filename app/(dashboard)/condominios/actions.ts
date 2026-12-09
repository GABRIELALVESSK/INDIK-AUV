"use server";

import { revalidatePath } from "next/cache";
import {
  createCondominium,
  softDeleteCondominium,
  updateCondominium,
  type ServiceResult,
  type CondominiumRow,
} from "@/src/services/condominium.service";

export async function createCondominiumAction(formData: FormData): Promise<ServiceResult<CondominiumRow>> {
  const result = await createCondominium({
    name: String(formData.get("name") ?? ""),
    cnpj: String(formData.get("cnpj") ?? ""),
    manager_name: String(formData.get("manager_name") ?? ""),
    manager_email: String(formData.get("manager_email") ?? ""),
    address: String(formData.get("address") ?? ""),
    default_visit_time: String(formData.get("default_visit_time") ?? "") || null,
    active: formData.get("active") !== "false",
  });

  if (result.ok) {
    revalidatePath("/condominios");
    revalidatePath("/");
  }
  return result;
}

export async function updateCondominiumAction(formData: FormData): Promise<ServiceResult<CondominiumRow>> {
  const result = await updateCondominium({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    cnpj: String(formData.get("cnpj") ?? ""),
    manager_name: String(formData.get("manager_name") ?? ""),
    manager_email: String(formData.get("manager_email") ?? ""),
    address: String(formData.get("address") ?? ""),
    default_visit_time: String(formData.get("default_visit_time") ?? "") || null,
    active: formData.get("active") !== "false",
  });

  if (result.ok) {
    revalidatePath("/condominios");
    revalidatePath("/");
  }
  return result;
}

export async function deleteCondominiumAction(id: string): Promise<ServiceResult<null>> {
  const result = await softDeleteCondominium(id);
  if (result.ok) {
    revalidatePath("/condominios");
    revalidatePath("/");
  }
  return result;
}
