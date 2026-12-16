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
  sindico_name: z
    .string()
    .trim()
    .max(150, "O nome do síndico deve ter no máximo 150 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sindico_cpf: z
    .string()
    .trim()
    .max(20, "O CPF deve ter no máximo 20 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sindico_email: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Informe um e-mail válido para o síndico.",
    ),
  sindico_phone: z
    .string()
    .trim()
    .max(60, "O telefone deve ter no máximo 60 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sindico_term_start: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Informe uma data válida de início de mandato.",
    ),
  sindico_term_end: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Informe uma data válida de término de mandato.",
    ),
  sindico_is_professional: z.boolean().default(false),
  notice_days: z.coerce
    .number()
    .int()
    .min(1, "O prazo do edital deve ser de pelo menos 1 dia.")
    .max(90, "O prazo do edital deve ser de no máximo 90 dias.")
    .default(10),
  notice_days_confirmed: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const condominiumUpdateSchema = condominiumInputSchema.extend({
  id: z.string().uuid("Identificador do condomínio inválido."),
});

export const sindicoUpdateSchema = condominiumInputSchema
  .pick({
    sindico_name: true,
    sindico_cpf: true,
    sindico_email: true,
    sindico_phone: true,
    sindico_term_start: true,
    sindico_term_end: true,
    sindico_is_professional: true,
  })
  .extend({
    condominium_id: z.string().uuid("Condomínio inválido."),
  });

export const councilMemberInputSchema = z.object({
  condominium_id: z.string().uuid("Condomínio inválido."),
  name: z
    .string({ required_error: "Informe o nome do conselheiro." })
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres.")
    .max(150, "O nome deve ter no máximo 150 caracteres."),
  role: z
    .string({ required_error: "Informe o cargo." })
    .trim()
    .min(2, "O cargo deve ter pelo menos 2 caracteres.")
    .max(100, "O cargo deve ter no máximo 100 caracteres."),
  cpf: z
    .string()
    .trim()
    .max(20, "O CPF deve ter no máximo 20 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  email: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
    .refine(
      (v) => v === null || z.string().email().safeParse(v).success,
      "Informe um e-mail válido.",
    ),
  phone: z
    .string()
    .trim()
    .max(60, "O telefone deve ter no máximo 60 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  term_start: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Informe uma data válida de início de vigência.",
    ),
  term_end: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Informe uma data válida de término de vigência.",
    ),
  notes: z
    .string()
    .trim()
    .max(500, "As observações devem ter no máximo 500 caracteres.")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const councilMemberUpdateSchema = councilMemberInputSchema.extend({
  id: z.string().uuid("Identificador do conselheiro inválido."),
});

export type CondominiumInput = z.infer<typeof condominiumInputSchema>;
export type CondominiumUpdateInput = z.infer<typeof condominiumUpdateSchema>;
export type SindicoUpdateInput = z.infer<typeof sindicoUpdateSchema>;
export type CouncilMemberInput = z.infer<typeof councilMemberInputSchema>;
export type CouncilMemberUpdateInput = z.infer<typeof councilMemberUpdateSchema>;
