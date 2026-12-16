"use server";

import { revalidatePath } from "next/cache";
import {
  addPolicyInstallment,
  createInsurancePolicy,
  deleteInsurancePolicy,
  updateInsurancePolicy,
} from "@/src/services/insurance.service";

export async function createPolicyAction(formData: FormData) {
  const res = await createInsurancePolicy({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    insurer: String(formData.get("insurer") ?? ""),
    policy_number: String(formData.get("policy_number") ?? ""),
    start_date: String(formData.get("start_date") ?? ""),
    end_date: String(formData.get("end_date") ?? ""),
    received_on: String(formData.get("received_on") ?? "") || null,
    premium: Number(String(formData.get("premium") ?? "0").replace(",", ".")),
    installments_count: Number(formData.get("installments_count") ?? 1),
    broker_type:
      (String(formData.get("broker_type") ?? "") as
        | "corretora"
        | "condominio"
        | "sindico"
        | "") || null,
    broker_name: String(formData.get("broker_name") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (res.ok) revalidatePath("/seguros");
  return res;
}

export async function updatePolicyAction(policyId: string, formData: FormData) {
  const res = await updateInsurancePolicy(policyId, {
    condominium_id: String(formData.get("condominium_id") ?? ""),
    insurer: String(formData.get("insurer") ?? ""),
    policy_number: String(formData.get("policy_number") ?? ""),
    start_date: String(formData.get("start_date") ?? ""),
    end_date: String(formData.get("end_date") ?? ""),
    received_on: String(formData.get("received_on") ?? "") || null,
    premium: Number(String(formData.get("premium") ?? "0").replace(",", ".")),
    installments_count: Number(formData.get("installments_count") ?? 1),
    broker_type:
      (String(formData.get("broker_type") ?? "") as
        | "corretora"
        | "condominio"
        | "sindico"
        | "") || null,
    broker_name: String(formData.get("broker_name") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (res.ok) revalidatePath("/seguros");
  return res;
}

export async function deletePolicyAction(policyId: string) {
  const res = await deleteInsurancePolicy(policyId);
  if (res.ok) revalidatePath("/seguros");
  return res;
}

export async function addInstallmentAction(formData: FormData) {
  const res = await addPolicyInstallment({
    policy_id: String(formData.get("policy_id") ?? ""),
    installment_number: Number(formData.get("installment_number") ?? 1),
    due_date: String(formData.get("due_date") ?? ""),
    amount: Number(String(formData.get("amount") ?? "0").replace(",", ".")),
  });

  if (res.ok) revalidatePath("/seguros");
  return res;
}
