import { describe, expect, it } from "vitest";
import {
  condominiumInputSchema,
  isValidCnpj,
} from "@/src/schemas/condominium.schema";

describe("isValidCnpj", () => {
  it("aceita CNPJ válido formatado ou apenas dígitos", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
  });

  it("rejeita CNPJs com dígitos repetidos ou verificador inválido", () => {
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
    expect(isValidCnpj("11222333000180")).toBe(false);
    expect(isValidCnpj("123")).toBe(false);
  });
});

describe("condominiumInputSchema", () => {
  it("normaliza CNPJ e e-mail do gestor", () => {
    const parsed = condominiumInputSchema.safeParse({
      name: "  Condomínio Sol Nascente ",
      cnpj: "11.222.333/0001-81",
      manager_name: "Ana Souza",
      manager_email: "ANA@SOL.COM.BR ",
      address: "Rua das Palmeiras, 120 - Centro",
      active: true,
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Condomínio Sol Nascente");
      expect(parsed.data.cnpj).toBe("11222333000181");
      expect(parsed.data.manager_email).toBe("ana@sol.com.br");
    }
  });

  it("retorna mensagem em português quando CNPJ é inválido", () => {
    const parsed = condominiumInputSchema.safeParse({
      name: "Condomínio Teste",
      cnpj: "12.345.678/0001-00",
      manager_name: "Ana Souza",
      manager_email: "ana@sol.com.br",
      address: "Rua das Palmeiras, 120",
      active: true,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toContain("CNPJ válido");
    }
  });
});
