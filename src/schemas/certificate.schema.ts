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

export function normalizeDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isValidCpf(raw: string): boolean {
  const digits = normalizeDigits(raw);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += Number(digits[i]) * (11 - i);
  }
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(digits[10]);
}

export function calculateCertificateExpiry(
  issuedAtIso: string,
  validityYears = 1,
): string {
  const safeYears = Math.max(1, Math.min(3, Math.trunc(validityYears || 1)));
  return addMonthsClampedIso(issuedAtIso, safeYears * 12);
}

export const CERTIFICATE_MEDIA_TYPES = ["virtual", "cartao", "token"] as const;
export type CertificateMediaType = (typeof CERTIFICATE_MEDIA_TYPES)[number];

export const CERTIFICATE_MEDIA_LABELS: Record<CertificateMediaType, string> = {
  virtual: "Virtual (A1)",
  cartao: "Cartão (A3)",
  token: "Token (A3)",
};

export const CERTIFICATE_DOCUMENT_KINDS = [
  "rg_cnh",
  "ata_registrada",
  "pgr",
  "pcmso",
  "ltcat",
] as const;

export type CertificateDocKind = (typeof CERTIFICATE_DOCUMENT_KINDS)[number];

export const CERTIFICATE_DOC_LABELS: Record<CertificateDocKind, string> = {
  rg_cnh: "RG / CNH",
  ata_registrada: "Ata Registrada",
  pgr: "PGR",
  pcmso: "PCMSO",
  ltcat: "LTCAT",
};

export const assemblySindicoFlowSchema = z
  .object({
    assembly_id: z.string().uuid("Assembleia inválida."),
    condominium_id: z.string().uuid("Condomínio inválido."),
    reelected: z.boolean(),
    mandate_months: z.coerce
      .number()
      .int("A duração do mandato deve ser um número inteiro.")
      .min(1, "A duração do mandato deve ser maior que zero.")
      .max(120, "A duração do mandato deve ser de no máximo 120 meses."),
    mandate_start: isoDate,
    mandate_end: optionalIsoDate,
    full_name: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    doc_type: z.enum(["RG", "CNH"]).nullable().optional(),
    doc_number: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    cpf: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    email: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
      .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: "Informe um e-mail válido.",
      }),
    phone: z
      .string()
      .trim()
      .max(30)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .transform((d) => ({
    ...d,
    mandate_end:
      d.mandate_end ?? addMonthsClampedIso(d.mandate_start, d.mandate_months),
  }))
  .superRefine((d, ctx) => {
    if (d.mandate_end < d.mandate_start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mandate_end"],
        message:
          "A data de fim do mandato deve ser igual ou posterior ao início.",
      });
    }

    if (!d.reelected) {
      if (!d.full_name || d.full_name.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["full_name"],
          message: "Informe o nome completo do novo síndico.",
        });
      }
      if (!d.doc_type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["doc_type"],
          message: "Selecione o tipo de documento (RG ou CNH).",
        });
      }
      if (!d.doc_number || d.doc_number.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["doc_number"],
          message: "Informe o número do RG ou CNH.",
        });
      }
      if (!d.cpf || !isValidCpf(d.cpf)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cpf"],
          message: "Informe um CPF válido (11 dígitos).",
        });
      }
      if (!d.email && !d.phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phone"],
          message: "Informe pelo menos um telefone ou e-mail de contato.",
        });
      }
    }
  });

export const digitalCertificateUpdateSchema = z
  .object({
    id: z.string().uuid("Certificado inválido."),
    sindico_name: z
      .string()
      .trim()
      .min(2, "Informe o nome do síndico.")
      .max(120),
    sindico_doc_type: z.enum(["RG", "CNH"]).nullable().optional(),
    sindico_doc_number: z
      .string()
      .trim()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    sindico_cpf: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null))
      .refine((v) => v === null || isValidCpf(v), {
        message: "CPF inválido.",
      }),
    sindico_email: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null))
      .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: "E-mail inválido.",
      }),
    sindico_phone: z
      .string()
      .trim()
      .max(30)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    mandate_start: optionalIsoDate,
    mandate_end: optionalIsoDate,
    issued_at: optionalIsoDate,
    expires_at: optionalIsoDate,
    media: z.enum(["virtual", "cartao", "token"]).default("virtual"),
    validity_years: z.coerce
      .number()
      .int("A validade deve ser um número inteiro de anos.")
      .min(1, "A validade mínima é de 1 ano.")
      .max(3, "A validade máxima é de 3 anos.")
      .default(1),
    portfolio_owner: z
      .string()
      .trim()
      .max(60)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null)),
    handled_by_sindico: z.boolean().optional().default(false),
    scheduling_pending: z.boolean().optional().default(false),
    status: z.enum([
      "pendente",
      "emitido",
      "a_vencer",
      "vencido",
      "em_renovacao",
    ]),
    notes: z
      .string()
      .trim()
      .max(1000)
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .transform((d) => {
    const normalizedYears = d.media === "virtual" ? 1 : d.validity_years;
    return {
      ...d,
      validity_years: normalizedYears,
      expires_at:
        d.expires_at ??
        (d.issued_at
          ? calculateCertificateExpiry(d.issued_at, normalizedYears)
          : null),
    };
  })
  .superRefine((d, ctx) => {
    if (d.status !== "pendente" && (!d.issued_at || !d.expires_at)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expires_at"],
        message:
          "Informe as datas de emissão e vencimento quando o certificado não estiver pendente.",
      });
    }
    if (d.issued_at && d.expires_at && d.expires_at < d.issued_at) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expires_at"],
        message: "O vencimento do certificado não pode ser anterior à emissão.",
      });
    }
    if (d.mandate_start && d.mandate_end && d.mandate_end < d.mandate_start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mandate_end"],
        message: "O fim do mandato não pode ser anterior ao início.",
      });
    }
  });

export const certificateTransmissionSchema = z.object({
  certificate_id: z.string().uuid("Certificado inválido."),
  status: z.enum(["nao_enviado", "enviado", "confirmado", "rejeitado"]),
  transmitted_at: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  protocol_number: z
    .string()
    .trim()
    .max(100)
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
});

export type AssemblySindicoFlowInput = z.input<typeof assemblySindicoFlowSchema>;
export type DigitalCertificateUpdateInput = z.input<
  typeof digitalCertificateUpdateSchema
>;
export type CertificateTransmissionInput = z.input<
  typeof certificateTransmissionSchema
>;
