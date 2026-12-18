import { describe, expect, it } from "vitest";
import {
  computeCertificateStatus,
  computeValidityYears,
  excelSerialToIsoDate,
  extractStatusFlags,
  mapCertificateMedia,
  normalizeCnpj,
  normalizeCondoCode,
  normalizeCondoName,
  normalizePortfolioOwner,
  parseCurrencyValue,
  parseLegacySheetRow,
} from "@/src/lib/certificates-import";
import {
  calculateCertificateExpiry,
  digitalCertificateUpdateSchema,
} from "@/src/schemas/certificate.schema";
import { resolveCertificateExpiringAlerts } from "@/src/lib/alerts-resolver";

describe("certificates-import (fixture sintética)", () => {
  it("converte serial do Excel para data ISO UTC sem deslocamento de fuso", () => {
    // 45000 em serial Excel (1899-12-30 + 45000 dias = 2023-03-15)
    expect(excelSerialToIsoDate(45000)).toBe("2023-03-15");
    expect(excelSerialToIsoDate("15/06/26")).toBe("2026-06-15");
    expect(excelSerialToIsoDate("07/22/2026")).toBe("2026-07-22");
    expect(excelSerialToIsoDate("")).toBeNull();
  });

  it("interpreta valores monetários tolerando texto e símbolos", () => {
    expect(parseCurrencyValue(810.5)).toBe(810.5);
    expect(parseCurrencyValue("R$ 1,621.00")).toBe(1621);
    expect(parseCurrencyValue("R$ 810,50")).toBe(810.5);
    expect(parseCurrencyValue("XXXXX")).toBeNull();
    expect(parseCurrencyValue("-")).toBeNull();
    expect(parseCurrencyValue("adm inicio 01.05.25")).toBeNull();
  });

  it("normaliza código, CNPJ, nome e carteira", () => {
    expect(normalizeCondoCode("[99901]")).toBe("99901");
    expect(normalizeCondoCode("SEM CODIGO")).toBeNull();
    expect(normalizeCnpj("12.345.678/0001-99")).toBe("12345678000199");
    expect(normalizeCnpj("NÃO TEM CNPJ")).toBeNull();
    expect(normalizeCondoName("Cond. Exemplo - (Nº 154)")).toBe("COND. EXEMPLO");
    expect(normalizePortfolioOwner("Jéssica ")).toBe("JESSICA");
  });

  it("mapeia mídia, validade variável e divergência em virtual", () => {
    expect(mapCertificateMedia("VIRTUAL")).toBe("virtual");
    expect(mapCertificateMedia("CARTÃO")).toBe("cartao");
    expect(mapCertificateMedia("TOKEN")).toBe("token");

    expect(
      computeValidityYears("cartao", "2024-03-10", "2027-03-10"),
    ).toEqual({ years: 3, divergence: null });

    const div = computeValidityYears("virtual", "2024-03-10", "2027-03-10");
    expect(div.years).toBe(1);
    expect(div.divergence).toContain("ajustado para 1 ano");
  });

  it("extrai flags de agendamento e feito pelo síndico", () => {
    expect(
      extractStatusFlags("CERTIF.FEITO DIRETO P/SINDICO/AGENDAR C/A SÍNDICA"),
    ).toEqual({
      legacyStatusNote: "CERTIF.FEITO DIRETO P/SINDICO/AGENDAR C/A SÍNDICA",
      schedulingPending: true,
      handledBySindico: true,
    });
  });

  it("ignora linha sem código [nnnnn] e trata linha sem datas como pendente", () => {
    const ignored = parseLegacySheetRow(
      ["Empresa Fictícia", null, "12.345.678/0001-99"],
      54,
    );
    expect(ignored.isDataRow).toBe(false);

    const pendingRow = parseLegacySheetRow(
      [
        "RESID. SINTÉTICO",
        "[99902]",
        "NÃO TEM CNPJ",
        "JÉSSICA",
        null,
        null,
        "",
        "FAZER DBE NÃO TEM CNPJ",
      ],
      32,
    );
    expect(pendingRow.isDataRow).toBe(true);
    expect(pendingRow.cnpj).toBeNull();
    expect(
      computeCertificateStatus(
        pendingRow.issuedAt,
        pendingRow.expiresAt,
        "2026-12-18",
      ),
    ).toBe("pendente");
  });

  it("valida schema Zod com validade variável e calcula vencimento de 3 anos", () => {
    expect(calculateCertificateExpiry("2026-01-15", 3)).toBe("2029-01-15");

    const parsed = digitalCertificateUpdateSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      sindico_name: "Maria Sintética",
      media: "cartao",
      validity_years: 3,
      issued_at: "2026-01-15",
      status: "emitido",
    });
    expect(parsed.validity_years).toBe(3);
    expect(parsed.expires_at).toBe("2029-01-15");

    // Virtual força 1 ano mesmo se vier 3
    const virtualParsed = digitalCertificateUpdateSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      sindico_name: "Maria Sintética",
      media: "virtual",
      validity_years: 3,
      issued_at: "2026-01-15",
      status: "emitido",
    });
    expect(virtualParsed.validity_years).toBe(1);
    expect(virtualParsed.expires_at).toBe("2027-01-15");
  });

  it("dispara alerta certificate_expiring em 30 dias independente da duração do certificado (ex.: A3 3 anos)", () => {
    const alerts = resolveCertificateExpiringAlerts({
      certificates: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          condominiumId: "33333333-3333-4333-8333-333333333333",
          condominiumName: "Condomínio Sintético A3",
          condominiumCode: "99901",
          sindicoName: "João Sintético",
          expiresAt: "2027-01-17",
          status: "emitido",
          missingDocsCount: 0,
          transmissionPending: false,
        },
      ],
      todayIso: "2026-12-18", // faltam exatamente 30 dias para 2027-01-17
      milestones: [30],
      mode: "dispatch",
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.alertType).toBe("certificate_expiring");
    expect(alerts[0]?.daysLeft).toBe(30);
  });
});
