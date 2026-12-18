"use server";

import { revalidatePath } from "next/cache";
import {
  createAssembly,
  deleteAssembly,
  deleteQuotaControl,
  updateAssembly,
  upsertBalanceSheet,
  upsertQuotaControl,
} from "@/src/services/operations.service";
import { updateCondominiumSindico } from "@/src/services/condominium.service";
import { saveAssemblySindicoFlow } from "@/src/services/certificate.service";
import type { AssemblySindicoFlowInput } from "@/src/schemas/certificate.schema";
import type {
  AssemblyStatus,
  AssemblyType,
  BalanceSheetStatus,
} from "@/src/lib/database.types";

export async function saveQuotaAction(formData: FormData) {
  const receivedQty = Number(formData.get("received_qty") ?? 0);
  const rawExpected = formData.get("expected_qty");
  const expectedQty =
    rawExpected !== null && String(rawExpected).trim() !== ""
      ? Number(rawExpected)
      : receivedQty;

  const res = await upsertQuotaControl({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    reference_month: String(formData.get("reference_month") ?? ""),
    expected_qty: expectedQty,
    received_qty: receivedQty,
    due_date: String(formData.get("due_date") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
  });
  if (res.ok) revalidatePath("/cotas");
  return res;
}

export async function deleteQuotaAction(quotaId: string) {
  const res = await deleteQuotaControl(quotaId);
  if (res.ok) revalidatePath("/cotas");
  return res;
}

export async function saveBalanceSheetAction(formData: FormData) {
  const received = String(formData.get("received_on") ?? "");
  const sent = String(formData.get("sent_on") ?? "");
  const refMonth = String(formData.get("reference_month") ?? "");
  const rawDue = String(formData.get("due_date") ?? "");
  const fallbackDue =
    rawDue.length > 0
      ? rawDue
      : sent.length > 0
        ? sent
        : received.length > 0
          ? received
          : refMonth
            ? `${refMonth}-01`
            : new Date().toISOString().slice(0, 10);

  const res = await upsertBalanceSheet({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    reference_month: refMonth,
    received_on: received.length > 0 ? received : null,
    due_date: fallbackDue,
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
    meeting_mode: (String(formData.get("meeting_mode") ?? "presencial") === "online"
      ? "online"
      : "presencial") as "presencial" | "online",
    notes: String(formData.get("notes") ?? "") || null,
    minutes_text: String(formData.get("minutes_text") ?? "").trim() || null,
  });
  if (res.ok) revalidatePath("/assembleias");
  return res;
}

export async function updateAssemblyAction(
  assemblyId: string,
  formData: FormData,
) {
  const condominiumId = String(formData.get("condominium_id") ?? "");
  const status = String(formData.get("status") ?? "agendada") as AssemblyStatus;
  const rawMonths = String(formData.get("mandate_months") ?? "").trim();
  const rawStart = String(formData.get("mandate_start") ?? "").trim();
  const rawEnd = String(formData.get("mandate_end") ?? "").trim();

  const res = await updateAssembly(assemblyId, {
    condominium_id: condominiumId,
    type: String(formData.get("type") ?? "AGO") as AssemblyType,
    assembly_date: String(formData.get("assembly_date") ?? ""),
    notice_deadline: String(formData.get("notice_deadline") ?? ""),
    status,
    meeting_mode: (String(formData.get("meeting_mode") ?? "presencial") === "online"
      ? "online"
      : "presencial") as "presencial" | "online",
    notes: String(formData.get("notes") ?? "") || null,
    minutes_text: String(formData.get("minutes_text") ?? "").trim() || null,
    mandate_months:
      status === "realizada" && rawMonths ? Number(rawMonths) : null,
    mandate_start: status === "realizada" && rawStart ? rawStart : null,
    mandate_end: status === "realizada" && rawEnd ? rawEnd : null,
  });

  if (!res.ok) return res;

  if (formData.get("sindico_changed") === "true" && condominiumId) {
    const sindicoRes = await updateCondominiumSindico({
      condominium_id: condominiumId,
      sindico_name: String(formData.get("sindico_name") ?? "") || null,
      sindico_cpf: String(formData.get("sindico_cpf") ?? "") || null,
      sindico_email: String(formData.get("sindico_email") ?? "") || null,
      sindico_phone: String(formData.get("sindico_phone") ?? "") || null,
      sindico_term_start: String(formData.get("sindico_term_start") ?? "") || null,
      sindico_term_end: String(formData.get("sindico_term_end") ?? "") || null,
      sindico_is_professional:
        formData.get("sindico_is_professional") === "true",
    });

    if (!sindicoRes.ok) {
      revalidatePath("/assembleias");
      return {
        ok: false,
        error:
          sindicoRes.error ??
          "Assembleia salva, mas não foi possível atualizar os dados do síndico.",
      };
    }

    revalidatePath("/condominios");
    revalidatePath("/configuracoes");
    revalidatePath("/");
  }

  revalidatePath("/assembleias");
  return res;
}

export async function deleteAssemblyAction(assemblyId: string) {
  const res = await deleteAssembly(assemblyId);
  if (res.ok) revalidatePath("/assembleias");
  return res;
}

export async function saveAssemblySindicoFlowAction(
  input: AssemblySindicoFlowInput,
) {
  const res = await saveAssemblySindicoFlow(input);
  if (res.ok) {
    revalidatePath("/assembleias");
    revalidatePath("/condominios");
    revalidatePath("/certificados");
  }
  return res;
}
