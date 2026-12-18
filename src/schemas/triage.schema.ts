import { z } from "zod";

export const TRIAGE_DOCUMENT_TYPES = [
  "boleto",
  "nota",
  "boleto_nota",
  "recibo",
] as const;

export const DOCUMENT_TYPES = [
  "boleto",
  "nota",
  "boleto_nota",
  "recibo",
  "balancete",
  "cota",
  "seguro",
  "outro",
] as const;

export const DOCUMENT_TYPE_LABELS: Record<
  (typeof DOCUMENT_TYPES)[number],
  string
> = {
  boleto: "Boleto",
  nota: "Nota",
  boleto_nota: "Boleto e Nota",
  recibo: "Recibo",
  balancete: "Balancete",
  cota: "Cota",
  seguro: "Seguro",
  outro: "Outro",
};

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const refMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const openBatchSchema = z.object({
  batch_date: z
    .string()
    .regex(isoDateRegex, "Informe uma data válida (AAAA-MM-DD).")
    .optional(),
});

export const documentInputSchema = z
  .object({
    triage_batch_id: z.string().uuid("Lote de triagem inválido."),
    condominium_id: z.string().uuid("Selecione um condomínio válido."),
    type: z.enum(DOCUMENT_TYPES, {
      errorMap: () => ({ message: "Selecione um tipo de documento válido." }),
    }),
    reference_month: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null))
      .refine((v) => v === null || refMonthRegex.test(v), {
        message: "Mês de referência deve estar no formato AAAA-MM.",
      }),
    received_on: z
      .string()
      .regex(isoDateRegex, "Informe a data de recebimento válida."),
    due_date: z
      .string()
      .regex(isoDateRegex, "Informe a data de vencimento válida."),
    amount: z.coerce
      .number({ invalid_type_error: "Informe um valor numérico válido." })
      .min(0, "O valor não pode ser negativo.")
      .max(999999999.99, "Valor acima do limite permitido."),
    notes: z
      .string()
      .trim()
      .max(500, "Observações devem ter no máximo 500 caracteres.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    barcode: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => {
        if (!v) return null;
        const digits = v.replace(/\D/g, "");
        return digits.length > 0 ? digits : null;
      })
      .refine((v) => v === null || v.length === 44 || v.length === 47 || v.length === 48, {
        message: "Código de barras/linha digitável deve ter 44, 47 ou 48 dígitos.",
      }),
  })
  .refine((data) => data.due_date >= data.received_on, {
    path: ["due_date"],
    message: "O vencimento não pode ser anterior à data de recebimento.",
  });

export type DocumentInput = z.infer<typeof documentInputSchema>;
