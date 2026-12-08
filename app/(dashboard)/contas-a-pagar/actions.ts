"use server";

import { revalidatePath } from "next/cache";
import {
  approvePayable,
  markPayablePaid,
} from "@/src/services/payables.service";
import { getTodayDateSaoPaulo } from "@/src/services/triage.service";

export async function approvePayableAction(id: string) {
  const res = await approvePayable(id);
  if (res.ok) revalidatePath("/contas-a-pagar");
  return res;
}

export async function payPayableAction(id: string) {
  const res = await markPayablePaid(id, getTodayDateSaoPaulo());
  if (res.ok) revalidatePath("/contas-a-pagar");
  return res;
}
