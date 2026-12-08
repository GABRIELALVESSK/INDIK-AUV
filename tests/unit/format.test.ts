import { describe, expect, it } from "vitest";
import {
  formatCnpj,
  formatCurrencyBRL,
  formatDateBR,
  normalizeCnpj,
} from "@/src/lib/format";

describe("format helpers", () => {
  it("formata moeda em BRL", () => {
    expect(formatCurrencyBRL(1250.5)).toMatch(/R\$\s?1\.250,50/);
  });

  it("formata CNPJ corretamente", () => {
    expect(normalizeCnpj("11.222.333/0001-81")).toBe("11222333000181");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });

  it("formata data em pt-BR no fuso America/Sao_Paulo", () => {
    expect(formatDateBR("2026-12-08T15:00:00Z")).toBe("08/12/2026");
  });
});
