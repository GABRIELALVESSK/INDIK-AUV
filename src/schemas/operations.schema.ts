import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida (AAAA-MM-DD).");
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
  })
  .refine((d) => d.notice_deadline <= d.assembly_date, {
    path: ["notice_deadline"],
    message: "O prazo do edital não pode ser posterior à data da assembleia.",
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
export type AssemblyInput = z.infer<typeof assemblySchema>;
export type ShipmentCreateInput = z.infer<typeof shipmentCreateSchema>;
export type ShipmentDeliverInput = z.infer<typeof shipmentDeliverSchema>;
export type NotificationRuleInput = z.infer<typeof notificationRuleSchema>;
