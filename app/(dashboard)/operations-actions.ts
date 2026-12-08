"use server";

import { revalidatePath } from "next/cache";
import {
  createAssembly,
  upsertBalanceSheet,
  upsertQuotaControl,
} from "@/src/services/operations.service";
import type {
  AssemblyStatus,
  AssemblyType,
  BalanceSheetStatus,
} from "@/src/lib/database.types";

export async function saveQuotaAction(formData: FormData) {
  const res = await upsertQuotaControl({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    reference_month: String(formData.get("reference_month") ?? ""),
    expected_qty: Number(formData.get("expected_qty") ?? 0),
    received_qty: Number(formData.get("received_qty") ?? 0),
    due_date: String(formData.get("due_date") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
  });
  if (res.ok) revalidatePath("/cotas");
  return res;
}

export async function saveBalanceSheetAction(formData: FormData) {
  const received = String(formData.get("received_on") ?? "");
  const sent = String(formData.get("sent_on") ?? "");
  const res = await upsertBalanceSheet({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    reference_month: String(formData.get("reference_month") ?? ""),
    received_on: received.length > 0 ? received : null,
    due_date: String(formData.get("due_date") ?? ""),
    sent_on: sent.length > 0 ? sent : null,
    status: String(formData.get("status") ?? "pendente") as BalanceSheetStatus,
    notes: String(formData.get("notes") ?? "") || null,
  });
  if (res.ok) revalidatePath("/balancetes");
  return res;
}

export async function createAssemblyAction(formData: FormData) {
  const res = await createAssembly({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    type: String(formData.get("type") ?? "AGO") as AssemblyType,
    assembly_date: String(formData.get("assembly_date") ?? ""),
    notice_deadline: String(formData.get("notice_deadline") ?? ""),
    status: String(formData.get("status") ?? "agendada") as AssemblyStatus,
    notes: String(formData.get("notes") ?? "") || null,
  });
  if (res.ok) revalidatePath("/assembleias");
  return res;
}
