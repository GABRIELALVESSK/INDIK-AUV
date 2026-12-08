import { describe, expect, it } from "vitest";
import { documentInputSchema } from "@/src/schemas/triage.schema";
import { buildDailyTriageReportHtml } from "@/src/services/report.service";

describe("documentInputSchema", () => {
  const validBase = {
    triage_batch_id: "11111111-1111-4111-8111-111111111111",
    condominium_id: "22222222-2222-4222-8222-222222222222",
    type: "boleto" as const,
    reference_month: "2026-12",
    received_on: "2026-12-07",
    due_date: "2026-12-15",
    amount: 450.75,
  };

  it("aceita documento válido sem mês de referência e sem observações (null)", () => {
    const res = documentInputSchema.safeParse({
      ...validBase,
      reference_month: null,
      notes: null,
    });
    expect(res.success).toBe(true);
  });

  it("rejeita vencimento anterior ao recebimento", () => {
    const res = documentInputSchema.safeParse({
      ...validBase,
      due_date: "2026-12-01",
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.message).toContain("anterior");
    }
  });

  it("rejeita valor negativo", () => {
    const res = documentInputSchema.safeParse({
      ...validBase,
      amount: -10,
    });
    expect(res.success).toBe(false);
  });
});

describe("buildDailyTriageReportHtml", () => {
  it("ordena por vencimento e soma corretamente itens e valores", () => {
    const rendered = buildDailyTriageReportHtml({
      organizationName: "Administradora Teste",
      reportDate: "2026-12-07",
      items: [
        {
          condominiumName: "Condomínio B",
          type: "boleto",
          dueDate: "2026-12-20",
          amount: 200,
        },
        {
          condominiumName: "Condomínio A",
          type: "cota",
          dueDate: "2026-12-10",
          amount: 150.5,
        },
      ],
    });

    expect(rendered.totalItems).toBe(2);
    expect(rendered.totalAmount).toBe(350.5);
    expect(rendered.subject).toContain("2 itens");
    expect(rendered.html.indexOf("Condomínio A")).toBeLessThan(
      rendered.html.indexOf("Condomínio B"),
    );
  });
});
