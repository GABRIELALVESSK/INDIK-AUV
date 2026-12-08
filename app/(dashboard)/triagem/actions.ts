"use server";

import { revalidatePath } from "next/cache";
import {
  addDocumentToBatch,
  closeTriageBatch,
  openDailyTriageBatch,
  type DocumentRow,
  type TriageBatchRow,
} from "@/src/services/triage.service";
import type { ServiceResult } from "@/src/services/condominium.service";
import type { DocumentType } from "@/src/lib/database.types";

export async function openDailyBatchAction(
  batchDate?: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const res = await openDailyTriageBatch(batchDate);
  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
  }
  return res;
}

export async function addDocumentAction(
  formData: FormData,
): Promise<ServiceResult<DocumentRow>> {
  const res = await addDocumentToBatch({
    triage_batch_id: String(formData.get("triage_batch_id") ?? ""),
    condominium_id: String(formData.get("condominium_id") ?? ""),
    type: String(formData.get("type") ?? "boleto") as DocumentType,
    reference_month: String(formData.get("reference_month") ?? "") || null,
    received_on: String(formData.get("received_on") ?? ""),
    due_date: String(formData.get("due_date") ?? ""),
    amount: Number(String(formData.get("amount") ?? "0").replace(",", ".")),
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
  }
  return res;
}

export async function closeBatchAction(
  batchId: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const res = await closeTriageBatch(batchId);
  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
  }
  return res;
}
