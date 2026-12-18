import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  calcMod10,
  calcMod11Bancario,
  calcMod11Convenio,
  parseBoleto,
  resolveBoletoDueDate,
} from "@/src/lib/boleto";

function makeBankBarcode(params: {
  bank: string;
  currency?: string;
  factor: string;
  amount: string;
  freeField?: string;
}): string {
  const currency = params.currency ?? "9";
  const free = (params.freeField ?? "1234567890123456789012345").slice(0, 25);
  const withoutDv = `${params.bank}${currency}${params.factor}${params.amount}${free}`;
  const dv = calcMod11Bancario(withoutDv);
  return `${params.bank}${currency}${dv}${params.factor}${params.amount}${free}`;
}

function makeConvenioLine48(params: {
  segment?: string;
  idValor: "6" | "7" | "8" | "9";
  amount: string;
  freeField?: string;
}): string {
  const seg = params.segment ?? "2";
  const free = (params.freeField ?? "00000000000000000000000000000").slice(
    0,
    29,
  );
  const useMod10 = params.idValor === "6" || params.idValor === "7";
  const calc = useMod10 ? calcMod10 : calcMod11Convenio;
  const withoutDv = `8${seg}${params.idValor}${params.amount}${free}`;
  const dvGeral = calc(withoutDv);
  const barcode = `8${seg}${params.idValor}${dvGeral}${params.amount}${free}`;
  const blocks = [
    barcode.slice(0, 11),
    barcode.slice(11, 22),
    barcode.slice(22, 33),
    barcode.slice(33, 44),
  ];
  return blocks.map((b) => `${b}${calc(b)}`).join("");
}

describe("boleto parser (pure)", () => {
  it("resolve fator de vencimento antes e depois do reinício de 22/02/2025", () => {
    expect(resolveBoletoDueDate(0, "2026-12-18")).toBeNull();
    expect(resolveBoletoDueDate(9000, "2022-05-01")).toBe("2022-05-29");
    expect(resolveBoletoDueDate(1000, "2025-02-22")).toBe("2025-02-22");
    expect(resolveBoletoDueDate(1665, "2026-12-18")).toBe("2026-12-19");
  });

  it("interpreta boleto bancário de 44 dígitos e converte para linha digitável", () => {
    const barcode = makeBankBarcode({
      bank: "237",
      factor: "1665",
      amount: "0000071964",
    });

    const parsed = parseBoleto(barcode, { referenceTodayIso: "2026-12-18" });
    expect(parsed.valid).toBe(true);
    expect(parsed.kind).toBe("bancario");
    expect(parsed.bankCode).toBe("237");
    expect(parsed.bankName).toBe("Bradesco");
    expect(parsed.amountCents).toBe(71964);
    expect(parsed.dueDate).toBe("2026-12-19");
    expect(parsed.barcode).toBe(barcode);
    expect(parsed.digitableLine).toHaveLength(47);
  });

  it("aceita linha digitável de 47 dígitos com espaços e pontos", () => {
    const barcode = makeBankBarcode({
      bank: "341",
      factor: "1665",
      amount: "0000125000",
    });
    const base = parseBoleto(barcode, { referenceTodayIso: "2026-12-18" });
    const l = base.digitableLine;
    const formatted = `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;

    const parsed = parseBoleto(formatted, { referenceTodayIso: "2026-12-18" });
    expect(parsed.valid).toBe(true);
    expect(parsed.bankCode).toBe("341");
    expect(parsed.bankName).toBe("Itaú");
    expect(parsed.amountCents).toBe(125000);
    expect(parsed.barcode).toBe(barcode);
  });

  it("trata valor 0 (em aberto) e fator 0000 (sem vencimento)", () => {
    const barcode = makeBankBarcode({
      bank: "001",
      factor: "0000",
      amount: "0000000000",
    });
    const parsed = parseBoleto(barcode, { referenceTodayIso: "2026-12-18" });
    expect(parsed.valid).toBe(true);
    expect(parsed.amountCents).toBeNull();
    expect(parsed.dueDate).toBeNull();
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("rejeita boleto bancário com DV inválido", () => {
    const barcode = makeBankBarcode({
      bank: "237",
      factor: "1665",
      amount: "0000010000",
    });
    const badDv = barcode.slice(0, 4) + ((Number(barcode[4]) + 1) % 10) + barcode.slice(5);
    const parsed = parseBoleto(badDv, { referenceTodayIso: "2026-12-18" });
    expect(parsed.valid).toBe(false);
    expect(parsed.validation.generalDvValid).toBe(false);
    expect(parsed.barcode).toBeNull();
  });

  it("interpreta boleto de convênio de 48 dígitos (módulo 10 e módulo 11)", () => {
    const lineMod10 = makeConvenioLine48({
      idValor: "6",
      amount: "00000034990",
      freeField: "12342026122500000000000000000",
    });
    const parsed10 = parseBoleto(lineMod10, {
      referenceTodayIso: "2026-12-18",
    });
    expect(parsed10.valid).toBe(true);
    expect(parsed10.kind).toBe("convenio");
    expect(parsed10.amountCents).toBe(34990);
    expect(parsed10.dueDate).toBe("2026-12-25");

    const lineMod11 = makeConvenioLine48({
      idValor: "8",
      amount: "00000019900",
      freeField: "99999999999999999999999999999",
    });
    const parsed11 = parseBoleto(lineMod11, {
      referenceTodayIso: "2026-12-18",
    });
    expect(parsed11.valid).toBe(true);
    expect(parsed11.amountCents).toBe(19900);
    expect(parsed11.dueDate).toBeNull();
  });
});

// Teste da regra de duplicidade por barcode na mesma organização
let mockDuplicateFound: {
  id: string;
  triage_batch_id: string;
  received_on: string;
  due_date: string;
  amount: number;
  condominiums: { name: string };
} | null = null;

vi.mock("@/src/services/auth.service", () => ({
  getCurrentSessionContext: vi.fn(async () => ({
    userId: "u1",
    email: "op@indik.com.br",
    profile: { role: "operador" },
    organization: { id: "org-1", name: "INDIK", slug: "indik" },
  })),
}));

vi.mock("@/src/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    from: (table: string) => {
      if (table === "triage_batches") {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                maybeSingle: async () => ({
                  data: { id: "11111111-1111-4111-8111-111111111111", status: "aberto" },
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              is: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: mockDuplicateFound,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: {
                id: "doc-new",
                organization_id: "org-1",
                triage_batch_id: "11111111-1111-4111-8111-111111111111",
                condominium_id: "22222222-2222-4222-8222-222222222222",
                type: "boleto",
                received_on: "2026-12-18",
                due_date: "2026-12-19",
                amount: 719.64,
                status: "recebido",
                barcode: "23791166500000719641234567890123456789012345",
              },
              error: null,
            }),
          }),
        }),
      };
    },
  })),
}));

import { addDocumentToBatch } from "@/src/services/triage.service";

describe("boleto duplicate detection", () => {
  beforeEach(() => {
    mockDuplicateFound = null;
  });

  it("bloqueia duplicidade por padrão e permite quando allowDuplicate = true", async () => {
    mockDuplicateFound = {
      id: "doc-prev",
      triage_batch_id: "11111111-1111-4111-8111-111111111111",
      received_on: "2026-12-17",
      due_date: "2026-12-19",
      amount: 719.64,
      condominiums: { name: "Brigitte" },
    };

    const payload = {
      triage_batch_id: "11111111-1111-4111-8111-111111111111",
      condominium_id: "22222222-2222-4222-8222-222222222222",
      type: "boleto" as const,
      reference_month: null,
      received_on: "2026-12-18",
      due_date: "2026-12-19",
      amount: 719.64,
      notes: null,
      barcode: "23791166500000719641234567890123456789012345",
    };

    const blocked = await addDocumentToBatch(payload);
    expect(blocked.ok).toBe(false);
    expect(blocked.duplicate?.id).toBe("doc-prev");
    expect(blocked.duplicate?.condominium_name).toBe("Brigitte");

    const allowed = await addDocumentToBatch(payload, { allowDuplicate: true });
    expect(allowed.ok).toBe(true);
    expect(allowed.data?.id).toBe("doc-new");
  });
});
