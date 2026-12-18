"use server";

import { revalidatePath } from "next/cache";
import {
  recordCertificateTransmission,
  updateDigitalCertificate,
} from "@/src/services/certificate.service";
import type {
  CertificateTransmissionInput,
  DigitalCertificateUpdateInput,
} from "@/src/schemas/certificate.schema";

export async function updateCertificateAction(
  input: DigitalCertificateUpdateInput,
) {
  const res = await updateDigitalCertificate(input);
  if (res.ok) {
    revalidatePath("/certificados");
    revalidatePath("/condominios");
  }
  return res;
}

export async function recordTransmissionAction(
  input: CertificateTransmissionInput,
) {
  const res = await recordCertificateTransmission(input);
  if (res.ok) {
    revalidatePath("/certificados");
  }
  return res;
}
