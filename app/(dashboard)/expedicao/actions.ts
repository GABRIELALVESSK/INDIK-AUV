"use server";

import { revalidatePath } from "next/cache";
import {
  createShipment,
  deleteShipmentsByRouteDate,
  generateShipmentsFromRoute,
  manualDeliverShipment,
  softDeleteShipment,
  updateShipment,
} from "@/src/services/shipments.service";
import type { ShipmentOperationType } from "@/src/lib/database.types";

export async function createShipmentAction(formData: FormData) {
  const res = await createShipment({
    condominium_id: String(formData.get("condominium_id") ?? ""),
    operation_type: String(
      formData.get("operation_type") ?? "entrega",
    ) as ShipmentOperationType,
    description: String(formData.get("description") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
    sent_on: String(formData.get("sent_on") ?? ""),
    scheduled_time: String(formData.get("scheduled_time") ?? "") || null,
    assigned_to: String(formData.get("assigned_to") ?? "") || null,
  });
  if (res.ok) revalidatePath("/expedicao");
  return res;
}

export async function generateDailyRouteAction(formData: FormData) {
  const res = await generateShipmentsFromRoute({
    route_id: String(formData.get("route_id") ?? ""),
    sent_on: String(formData.get("sent_on") ?? ""),
    operation_type: String(
      formData.get("operation_type") ?? "retirada",
    ) as ShipmentOperationType,
    description: String(formData.get("description") ?? "Retirar malote"),
    assigned_to: String(formData.get("assigned_to") ?? "") || null,
  });
  if (res.ok) revalidatePath("/expedicao");
  return res;
}

export async function deleteDailyRouteAction(routeId: string, sentOn: string) {
  const res = await deleteShipmentsByRouteDate(routeId, sentOn);
  if (res.ok) revalidatePath("/expedicao");
  return res;
}

export async function manualDeliverShipmentAction(id: string, note?: string) {
  const res = await manualDeliverShipment(id, note);
  if (res.ok) revalidatePath("/expedicao");
  return res;
}

export async function deleteShipmentAction(id: string) {
  const res = await softDeleteShipment(id);
  if (res.ok) revalidatePath("/expedicao");
  return res;
}

export async function updateShipmentAction(id: string, formData: FormData) {
  const res = await updateShipment(id, {
    condominium_id: String(formData.get("condominium_id") ?? ""),
    operation_type: String(
      formData.get("operation_type") ?? "entrega",
    ) as ShipmentOperationType,
    description: String(formData.get("description") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
    sent_on: String(formData.get("sent_on") ?? ""),
    scheduled_time: String(formData.get("scheduled_time") ?? "") || null,
    assigned_to: String(formData.get("assigned_to") ?? "") || null,
  });
  if (res.ok) revalidatePath("/expedicao");
  return res;
}
