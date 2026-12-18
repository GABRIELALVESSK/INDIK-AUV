import { z } from "zod";
import { EMAIL_TOPIC_IDS } from "@/src/lib/email-topics";

export const emailTopicSchema = z.enum(EMAIL_TOPIC_IDS);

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
  topics: z.array(emailTopicSchema).optional().default(["daily_triage"]),
});

export const updateRecipientTopicsSchema = z.object({
  id: z.string().uuid("Destinatário inválido."),
  topics: z.array(emailTopicSchema),
});

const singleEmailSchema = z.string().trim().email();

export const sendReportInputSchema = z.object({
  report_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data do relatório inválida.")
    .optional(),
  custom_email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine(
      (v) => {
        if (!v) return true;
        const parts = v
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return (
          parts.length > 0 &&
          parts.every((email) => singleEmailSchema.safeParse(email).success)
        );
      },
      { message: "Informe um ou mais e-mails válidos (separados por vírgula)." },
    ),
  close_batch: z.boolean().optional().default(false),
});

export type ReportRecipientInput = z.infer<typeof reportRecipientInputSchema>;
