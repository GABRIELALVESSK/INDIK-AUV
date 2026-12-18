import { z } from "zod";
import { addMonthsClampedIso } from "@/src/lib/alerts-resolver";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida (AAAA-MM-DD).");
const optionalIsoDate = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: "Informe uma data válida (AAAA-MM-DD).",
  });

export function calculateMandateEnd(startIso: string, months: number): string {
  return addMonthsClampedIso(startIso, months);
}
const refMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Informe o mês no formato AAAA-MM.");

export const insurancePolicySchema = z
  .object({
    condominium_id: z.string().uuid("Selecione um condomínio válido."),
    insurer: z
      .string()
      .trim()
      .min(2, "Informe o nome da seguradora.")
      .max(120),
    policy_number: z
      .string()
      .trim()
      .min(1, "Informe o número da apólice.")
      .max(80),
    start_date: isoDate,
    end_date: isoDate,
    received_on: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null))
      .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), {
        message: "Informe uma data de recebimento válida (AAAA-MM-DD).",
      }),
    premium: z.coerce.number().min(0, "O prêmio não pode ser negativo."),
    installments_count: z.coerce.number().int().min(1).max(36),
    broker_type: z
      .enum(["corretora", "condominio", "sindico"])
      .nullable()
      .optional(),
    broker_name: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    notes: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .refine((d) => d.end_date > d.start_date, {
    path: ["end_date"],
    message: "O fim da vigência deve ser posterior ao início.",
  });

export const policyInstallmentSchema = z.object({
  policy_id: z.string().uuid("Apólice inválida."),
  installment_number: z.coerce.number().int().min(1),
  due_date: isoDate,
  amount: z.coerce.number().min(0, "O valor da parcela não pode ser negativo."),
});

export const quotaControlSchema = z.object({
  condominium_id: z.string().uuid("Selecione um condomínio válido."),
  reference_month: refMonth,
  expected_qty: z.coerce.number().int().min(0),
  received_qty: z.coerce.number().int().min(0),
  due_date: isoDate,
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export function computeQuotaStatus(
  expected: number,
  received: number,
): "pendente" | "parcial" | "completo" {
  if (received <= 0) return "pendente";
  if (expected > 0 && received >= expected) return "completo";
  return "parcial";
}

export const balanceSheetSchema = z.object({
  condominium_id: z.string().uuid("Selecione um condomínio válido."),
  reference_month: refMonth,
  received_on: isoDate.nullable().optional(),
  due_date: isoDate,
  sent_on: isoDate.nullable().optional(),
  status: z.enum(["pendente", "recebido", "enviado", "atrasado"]),
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const assemblySchema = z
  .object({
    condominium_id: z.string().uuid("Selecione um condomínio válido."),
    type: z.enum(["AGO", "AGE"]),
    assembly_date: isoDate,
    notice_deadline: isoDate,
    status: z.enum(["agendada", "convocada", "realizada", "cancelada"]),
    meeting_mode: z.enum(["presencial", "online"]).default("presencial"),
    notes: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    minutes_text: z
      .string()
      .trim()
      .max(50000, "Texto da ata muito longo.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    mandate_months: z
      .preprocess(
        (v) => (v === "" || v === undefined ? null : v),
        z.coerce
          .number()
          .int("A duração do mandato deve ser um número inteiro.")
          .min(1, "A duração do mandato deve ser maior que zero.")
          .max(120, "A duração do mandato deve ser de no máximo 120 meses.")
          .nullable(),
      )
      .optional()
      .transform((v) => (v === undefined ? null : v)),
    mandate_start: optionalIsoDate,
    mandate_end: optionalIsoDate,
  })
  .transform((d) => ({
    ...d,
    mandate_end:
      d.mandate_end ??
      (d.mandate_months !== null && d.mandate_start
        ? calculateMandateEnd(d.mandate_start, d.mandate_months)
        : null),
  }))
  .superRefine((d, ctx) => {
    if (d.notice_deadline > d.assembly_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notice_deadline"],
        message:
          "O prazo do edital não pode ser posterior à data da assembleia.",
      });
    }

    const hasMandate =
      d.mandate_months !== null ||
      d.mandate_start !== null ||
      d.mandate_end !== null;

    if (hasMandate && d.status !== "realizada") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mandate_months"],
        message:
          "O período do mandato só pode ser preenchido em assembleias realizadas.",
      });
    }

    if (d.mandate_start && d.mandate_end && d.mandate_end < d.mandate_start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mandate_end"],
        message:
          "A data de fim do mandato deve ser igual ou posterior ao início.",
      });
    }
  });

export const shipmentCreateSchema = z.object({
  condominium_id: z.string().uuid("Selecione um condomínio válido."),
  operation_type: z.enum(["entrega", "retirada"]).default("entrega"),
  description: z
    .string()
    .trim()
    .min(2, "Descreva a tarefa/documento.")
    .max(250),
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sent_on: isoDate,
  scheduled_time: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
      "Informe um horário válido (HH:MM).",
    ),
  assigned_to: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || z.string().uuid().safeParse(v).success,
      "Entregador inválido.",
    ),
});

export const courierCreateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Informe o nome do entregador.")
    .max(120),
  email: z.string().trim().email("Informe um e-mail válido.").toLowerCase(),
  password: z.string().min(6, "A senha deve ter pelo menos 6 caracteres."),
});

export const shipmentDeliverSchema = z.object({
  id: z.string().uuid("Entrega inválida."),
  receiver_name: z
    .string()
    .trim()
    .min(2, "Informe quem recebeu o documento.")
    .max(120),
  delivered_at: z.string().datetime({ message: "Data/hora de entrega inválida." }),
});

export const notificationRuleSchema = z.object({
  event_type: z.enum([
    "insurance_due",
    "quota_overdue",
    "assembly_notice",
    "sindico_mandate",
    "ago_expected",
    "certificate_expiring",
  ]),
  days_before: z
    .array(z.coerce.number().int().min(-30).max(365))
    .min(1, "Informe pelo menos um prazo em dias."),
  target_role: z.enum(["admin", "gestor", "operador", "seguros", "entregador"]),
  active: z.boolean(),
});

export type InsurancePolicyInput = z.infer<typeof insurancePolicySchema>;
export type PolicyInstallmentInput = z.infer<typeof policyInstallmentSchema>;
export type QuotaControlInput = z.infer<typeof quotaControlSchema>;
export type BalanceSheetInput = z.infer<typeof balanceSheetSchema>;
export type AssemblyInput = z.input<typeof assemblySchema>;
export type ShipmentCreateInput = z.infer<typeof shipmentCreateSchema>;
export type ShipmentDeliverInput = z.infer<typeof shipmentDeliverSchema>;
export type NotificationRuleInput = z.infer<typeof notificationRuleSchema>;
