import { describe, expect, it } from "vitest";
import {
  assemblySchema,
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
});
