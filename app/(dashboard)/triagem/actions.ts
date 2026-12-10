"use server";

import { revalidatePath } from "next/cache";
import {
  addDocumentToBatch,
  closeTriageBatch,
  deleteTriageDocument,
  getOrOpenBatchWithDocs,
  openDailyTriageBatch,
  reopenTriageBatch,
  searchTriageDocuments,
  updateTriageDocument,
  type DocumentRow,
  type DocumentWithCondo,
  type TriageBatchRow,
  type TriageDocumentSearchItem,
  type TriageSearchFilters,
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
    revalidatePath("/contas-a-pagar");
  }
  return res;
}

export async function updateDocumentAction(
  documentId: string,
  formData: FormData,
): Promise<ServiceResult<DocumentRow>> {
  const res = await updateTriageDocument(documentId, {
    condominium_id: String(formData.get("condominium_id") ?? ""),
    type: String(formData.get("type") ?? "boleto") as DocumentType,
    due_date: String(formData.get("due_date") ?? ""),
    amount: Number(String(formData.get("amount") ?? "0").replace(",", ".")),
    notes: String(formData.get("notes") ?? "") || null,
  });

  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
    revalidatePath("/contas-a-pagar");
  }
  return res;
}

export async function deleteDocumentAction(
  documentId: string,
  allowClosedBatch = false,
): Promise<ServiceResult<null>> {
  const res = await deleteTriageDocument(documentId, { allowClosedBatch });
  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
    revalidatePath("/contas-a-pagar");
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

export async function reopenBatchAction(
  batchId: string,
): Promise<ServiceResult<TriageBatchRow>> {
  const res = await reopenTriageBatch(batchId);
  if (res.ok) {
    revalidatePath("/triagem");
    revalidatePath("/relatorios");
  }
  return res;
}

export async function loadBatchByDateAction(batchDate: string): Promise<
  ServiceResult<{ batch: TriageBatchRow | null; documents: DocumentWithCondo[] }>
> {
  return getOrOpenBatchWithDocs(batchDate);
}

export async function searchTriageDocumentsAction(
  filters: TriageSearchFilters,
): Promise<ServiceResult<TriageDocumentSearchItem[]>> {
  return searchTriageDocuments(filters);
}
