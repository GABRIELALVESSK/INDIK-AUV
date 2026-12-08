import { describe, expect, it } from "vitest";
import {
  buildNextcloudFilePath,
  detectAllowedFileKind,
} from "@/src/lib/nextcloud";

describe("nextcloud helpers", () => {
  it("detecta PDF, PNG e JPEG pelos magic bytes e rejeita outros", () => {
    expect(detectAllowedFileKind(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe("pdf");
    expect(detectAllowedFileKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("png");
    expect(detectAllowedFileKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectAllowedFileKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeNull();
  });

  it("monta caminho padronizado /Sistema/{org}/{condo}/{tipo}/{ano}/AAAA-MM-DD_tipo_numero.ext", () => {
    const built = buildNextcloudFilePath({
      organizationSlug: "adm-matriz",
      condominiumName: "Residencial São Paulo",
      type: "seguro",
      dateIso: "2026-12-07",
      referenceNumber: "AP/9988",
      extension: "pdf",
    });
    expect(built.fullPath).toBe(
      "/Sistema/adm-matriz/Residencial_Sao_Paulo/seguro/2026/2026-12-07_seguro_AP_9988.pdf",
    );
  });
});
