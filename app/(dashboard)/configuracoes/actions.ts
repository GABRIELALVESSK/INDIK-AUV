"use server";

import { revalidatePath } from "next/cache";
import {
  addReportRecipient,
  removeReportRecipient,
  type ReportRecipientRow,
} from "@/src/services/report.service";
import { upsertNotificationRule } from "@/src/services/settings.service";
import { createCourier } from "@/src/services/shipments.service";
import type {
  AppRole,
  NotificationEventType,
} from "@/src/lib/database.types";
import type { ServiceResult } from "@/src/services/condominium.service";

export async function addRecipientAction(
  formData: FormData,
): Promise<ServiceResult<ReportRecipientRow>> {
  const res = await addReportRecipient({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  });

  if (res.ok) {
    revalidatePath("/configuracoes");
    revalidatePath("/relatorios");
  }
  return res;
}

export async function removeRecipientAction(
  id: string,
): Promise<ServiceResult<null>> {
  const res = await removeReportRecipient(id);
  if (res.ok) {
    revalidatePath("/configuracoes");
    revalidatePath("/relatorios");
  }
  return res;
}

export async function saveNotificationRuleAction(formData: FormData) {
  const daysRaw = String(formData.get("days_before") ?? "60,30,15");
  const days = daysRaw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);

  const res = await upsertNotificationRule({
    event_type: String(
      formData.get("event_type") ?? "insurance_due",
    ) as NotificationEventType,
    days_before: days,
    target_role: String(formData.get("target_role") ?? "seguros") as AppRole,
    active: formData.get("active") !== "false",
  });

  if (res.ok) revalidatePath("/configuracoes");
  return res;
}

export async function createCourierAction(formData: FormData) {
  const res = await createCourier({
    full_name: String(formData.get("full_name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (res.ok) {
    revalidatePath("/configuracoes");
    revalidatePath("/expedicao");
  }
  return res;
}
