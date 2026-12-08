"use server";

import { revalidatePath } from "next/cache";
import { createShipment } from "@/src/services/shipments.service";

export async function createShipmentAction(formData: FormData) {
  const res = await createShipment({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    description: String(formData.get("description") ?? ""),
    sent_on: String(formData.get("sent_on") ?? ""),
    assigned_to: String(formData.get("assigned_to") ?? "") || null,
  });
  if (res.ok) revalidatePath("/expedicao");
  return res;
}
