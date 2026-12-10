import { z } from "zod";
import { normalizeCnpj } from "@/src/lib/format";

export function isValidCnpj(raw: string): boolean {
  const digits = normalizeCnpj(raw);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    const sum = base
      .split("")
      .reduce((acc, char, index) => acc + Number(char) * weights[index], 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  const d1 = calcDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigit(
    digits.slice(0, 13),
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  );

  return Number(digits[12]) === d1 && Number(digits[13]) === d2;
}

export const condominiumInputSchema = z.object({
  name: z
    .string({ required_error: "Informe o nome do condomínio." })
    .trim()
    .min(2, "O nome do condomínio deve ter pelo menos 2 caracteres.")
    .max(150, "O nome do condomínio deve ter no máximo 150 caracteres."),
  external_code: z
    .string()
    .trim()
    .max(30, "O código deve ter no máximo 30 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  cnpj: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((value) => {
      if (!value) return null;
      const digits = normalizeCnpj(value);
      return digits.length > 0 ? digits : null;
    })
    .refine((digits) => digits === null || isValidCnpj(digits), {
      message: "Informe um CNPJ válido com 14 dígitos.",
    }),
  manager_name: z
    .string()
    .trim()
    .max(120, "O nome do gestor deve ter no máximo 120 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  manager_email: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Informe um e-mail válido para o gestor.",
    ),
  address: z
    .string({ required_error: "Informe o endereço." })
    .trim()
    .min(5, "O endereço deve ter pelo menos 5 caracteres.")
    .max(250, "O endereço deve ter no máximo 250 caracteres."),
  default_visit_time: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
      "Informe um horário válido (HH:MM).",
    ),
  active: z.boolean().default(true),
});

export const condominiumUpdateSchema = condominiumInputSchema.extend({
  id: z.string().uuid("Identificador do condomínio inválido."),
});

export type CondominiumInput = z.infer<typeof condominiumInputSchema>;
export type CondominiumUpdateInput = z.infer<typeof condominiumUpdateSchema>;
