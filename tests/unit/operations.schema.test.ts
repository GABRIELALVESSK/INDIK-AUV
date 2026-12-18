import { describe, expect, it } from "vitest";
import {
  assemblySchema,
  calculateMandateEnd,
  computeQuotaStatus,
  insurancePolicySchema,
} from "@/src/schemas/operations.schema";

describe("operations schemas", () => {
  it("valida vigência de seguro (end_date > start_date)", () => {
    const ok = insurancePolicySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      insurer: "Porto Seguro",
      policy_number: "AP-1234",
      start_date: "2026-01-01",
      end_date: "2027-01-01",
      premium: 5400,
      installments_count: 6,
    });
    expect(ok.success).toBe(true);

    const invalid = insurancePolicySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      insurer: "Porto Seguro",
      policy_number: "AP-1234",
      start_date: "2027-01-01",
      end_date: "2026-01-01",
      premium: 5400,
      installments_count: 6,
    });
    expect(invalid.success).toBe(false);
  });

  it("calcula status de cota corretamente", () => {
    expect(computeQuotaStatus(100, 0)).toBe("pendente");
    expect(computeQuotaStatus(100, 40)).toBe("parcial");
    expect(computeQuotaStatus(100, 100)).toBe("completo");
  });

  it("valida prazo de edital anterior ou igual à data da assembleia", () => {
    const ok = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-12-10",
      assembly_date: "2026-12-20",
      status: "agendada",
    });
    expect(ok.success).toBe(true);

    const invalid = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGE",
      notice_deadline: "2026-12-25",
      assembly_date: "2026-12-20",
      status: "agendada",
    });
    expect(invalid.success).toBe(false);
  });

  it("calcula mandate_end automaticamente e valida período do mandato na assembleia", () => {
    expect(calculateMandateEnd("2026-01-15", 12)).toBe("2027-01-15");
    expect(calculateMandateEnd("2026-01-15", 24)).toBe("2028-01-15");
    expect(calculateMandateEnd("2026-01-15", 36)).toBe("2029-01-15");
    expect(calculateMandateEnd("2024-02-29", 12)).toBe("2025-02-28");

    const autoEnd = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-01-05",
      assembly_date: "2026-01-15",
      status: "realizada",
      mandate_months: 24,
      mandate_start: "2026-01-15",
    });
    expect(autoEnd.success).toBe(true);
    if (autoEnd.success) {
      expect(autoEnd.data.mandate_end).toBe("2028-01-15");
    }

    const manualEnd = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-01-05",
      assembly_date: "2026-01-15",
      status: "realizada",
      mandate_months: 24,
      mandate_start: "2026-01-15",
      mandate_end: "2028-01-20",
    });
    expect(manualEnd.success).toBe(true);
    if (manualEnd.success) {
      expect(manualEnd.data.mandate_end).toBe("2028-01-20");
    }

    const notRealized = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-01-05",
      assembly_date: "2026-01-15",
      status: "agendada",
      mandate_months: 12,
      mandate_start: "2026-01-15",
    });
    expect(notRealized.success).toBe(false);

    const invalidMonths = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-01-05",
      assembly_date: "2026-01-15",
      status: "realizada",
      mandate_months: 0,
      mandate_start: "2026-01-15",
    });
    expect(invalidMonths.success).toBe(false);

    const invalidOrder = assemblySchema.safeParse({
      condominium_id: "11111111-1111-4111-8111-111111111111",
      type: "AGO",
      notice_deadline: "2026-01-05",
      assembly_date: "2026-01-15",
      status: "realizada",
      mandate_months: 12,
      mandate_start: "2026-05-15",
      mandate_end: "2026-05-10",
    });
    expect(invalidOrder.success).toBe(false);
  });
});
