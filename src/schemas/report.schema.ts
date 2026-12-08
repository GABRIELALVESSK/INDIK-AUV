import { z } from "zod";

export const reportRecipientInputSchema = z.object({
  name: z
    .string({ required_error: "Informe o nome do destinatário." })
    .trim()
    .min(2, "O nome deve ter pelo menos 2 caracteres.")
    .max(120, "O nome deve ter no máximo 120 caracteres."),
  email: z
    .string({ required_error: "Informe o e-mail." })
    .trim()
    .email("Informe um e-mail válido.")
    .toLowerCase(),
});

export const sendReportInputSchema = z.object({
  report_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data do relatório inválida.")
    .optional(),
});

export type ReportRecipientInput = z.infer<typeof reportRecipientInputSchema>;
