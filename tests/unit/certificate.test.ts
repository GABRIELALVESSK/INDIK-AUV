import { describe, expect, it } from "vitest";
import {
  assemblySindicoFlowSchema,
  calculateCertificateExpiry,
  digitalCertificateUpdateSchema,
  isValidCpf,
} from "@/src/schemas/certificate.schema";
import {
  resolveCertificateExpiringAlerts,
  type AlertCertificateInput,
} from "@/src/lib/alerts-resolver";

describe("digital certificate schema & expiry", () => {
  it("calcula vencimento padrão de 1 ano a partir da emissão", () => {
    expect(calculateCertificateExpiry("2026-12-18")).toBe("2027-12-18");
    expect(calculateCertificateExpiry("2024-02-29")).toBe("2025-02-28");
  });

  it("valida CPF com dígitos verificadores", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("52998224726")).toBe(false);
    expect(isValidCpf("123")).toBe(false);
  });

  it("valida fluxo de síndico reeleito sem exigir dados de novo síndico", () => {
    const res = assemblySindicoFlowSchema.safeParse({
      assembly_id: "11111111-1111-4111-8111-111111111111",
      condominium_id: "22222222-2222-4222-8222-222222222222",
      reelected: true,
      mandate_months: 24,
      mandate_start: "2026-12-10",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.mandate_end).toBe("2028-12-10");
      expect(res.data.reelected).toBe(true);
    }
  });

  it("exige CPF, documento e pelo menos um contato para novo síndico", () => {
    const missingContact = assemblySindicoFlowSchema.safeParse({
      assembly_id: "11111111-1111-4111-8111-111111111111",
      condominium_id: "22222222-2222-4222-8222-222222222222",
      reelected: false,
      mandate_months: 12,
      mandate_start: "2026-12-10",
      full_name: "Maria Silva",
      doc_type: "CNH",
      doc_number: "123456789",
      cpf: "52998224725",
    });
    expect(missingContact.success).toBe(false);

    const invalidCpf = assemblySindicoFlowSchema.safeParse({
      assembly_id: "11111111-1111-4111-8111-111111111111",
      condominium_id: "22222222-2222-4222-8222-222222222222",
      reelected: false,
      mandate_months: 12,
      mandate_start: "2026-12-10",
      full_name: "Maria Silva",
      doc_type: "RG",
      doc_number: "123456789",
      cpf: "11111111111",
      email: "maria@indik.com.br",
    });
    expect(invalidCpf.success).toBe(false);

    const validNew = assemblySindicoFlowSchema.safeParse({
      assembly_id: "11111111-1111-4111-8111-111111111111",
      condominium_id: "22222222-2222-4222-8222-222222222222",
      reelected: false,
      mandate_months: 12,
      mandate_start: "2026-12-10",
      full_name: "Maria Silva",
      doc_type: "CNH",
      doc_number: "987654321",
      cpf: "529.982.247-25",
      phone: "(11) 99999-9999",
    });
    expect(validNew.success).toBe(true);
  });

  it("calcula expires_at = issued_at + 1 ano na atualização do certificado", () => {
    const parsed = digitalCertificateUpdateSchema.safeParse({
      id: "33333333-3333-4333-8333-333333333333",
      sindico_name: "Maria Silva",
      issued_at: "2026-12-18",
      status: "emitido",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.expires_at).toBe("2027-12-18");
    }
  });
});

describe("certificate_expiring alert resolver", () => {
  it("dispara alerta 30 dias antes do vencimento com pendências", () => {
    const certs: AlertCertificateInput[] = [
      {
        id: "cert-1",
        condominiumId: "c1",
        condominiumName: "Cerejeira",
        condominiumCode: "104",
        sindicoName: "Maria Silva",
        expiresAt: "2027-01-15", // 30 dias após 2026-12-16
        status: "emitido",
        missingDocsCount: 2,
        transmissionPending: true,
      },
    ];

    const alerts = resolveCertificateExpiringAlerts({
      certificates: certs,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      alertType: "certificate_expiring",
      entityId: "cert-1",
      dueDate: "2027-01-15",
      milestoneDays: 30,
    });
    expect(alerts[0].detail).toContain("2 doc(s) pendente(s)");
    expect(alerts[0].detail).toContain("transmissão ao governo pendente");
  });

  it("não dispara alerta antigo após renovação para novo vencimento", () => {
    const renewed: AlertCertificateInput[] = [
      {
        id: "cert-1",
        condominiumId: "c1",
        condominiumName: "Cerejeira",
        condominiumCode: "104",
        sindicoName: "Maria Silva",
        expiresAt: "2028-01-15", // renovado para +1 ano
        status: "emitido",
        missingDocsCount: 0,
        transmissionPending: false,
      },
    ];

    const alerts = resolveCertificateExpiringAlerts({
      certificates: renewed,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });

    expect(alerts).toHaveLength(0);
  });
});
