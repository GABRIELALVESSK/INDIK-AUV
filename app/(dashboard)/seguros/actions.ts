"use server";

import { revalidatePath } from "next/cache";
import {
  addPolicyInstallment,
  createInsurancePolicy,
} from "@/src/services/insurance.service";

export async function createPolicyAction(formData: FormData) {
  const res = await createInsurancePolicy({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    insurer: String(formData.get("insurer") ?? ""),
    policy_number: String(formData.get("policy_number") ?? ""),
    start_date: String(formData.get("start_date") ?? ""),
    end_date: String(formData.get("end_date") ?? ""),
    premium: Number(String(formData.get("premium") ?? "0").replace(",", ".")),
    installments_count: Number(formData.get("installments_count") ?? 1),
    notes: String(formData.get("notes") ?? "") || null,
  });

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
