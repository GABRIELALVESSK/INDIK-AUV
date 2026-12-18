export const EMAIL_TOPIC_IDS = [
  "daily_triage",
  "insurance_due",
  "sindico_mandate",
  "assembly_notice",
  "ago_expected",
  "quota_overdue",
  "certificate_expiring",
] as const;

export type EmailTopic = (typeof EMAIL_TOPIC_IDS)[number];

export interface EmailTopicMeta {
  id: EmailTopic;
  label: string;
  shortLabel: string;
  description: string;
  schedule: string;
}

export const EMAIL_TOPICS: EmailTopicMeta[] = [
  {
    id: "daily_triage",
    label: "Relatório Diário de Triagem",
    shortLabel: "Relatório Diário",
    description: "Resumo diário dos malotes e documentos lançados.",
    schedule: "18h",
  },
  {
    id: "insurance_due",
    label: "Vencimento de Seguro",
    shortLabel: "Seguros",
    description: "Alertas de apólices próximas do vencimento.",
    schedule: "07h",
  },
  {
    id: "sindico_mandate",
    label: "Mandato de Síndico",
    shortLabel: "Mandatos",
    description: "Avisos de encerramento de mandato de síndico.",
    schedule: "07h",
  },
  {
    id: "assembly_notice",
    label: "Prazo de Edital de Assembleia",
    shortLabel: "Editais",
    description: "Lembretes do prazo limite de convocação.",
    schedule: "07h",
  },
  {
    id: "ago_expected",
    label: "Próxima AGO Esperada",
    shortLabel: "Próx. AGO",
    description: "Condomínios com mandato próximo do vencimento ou sem AGO recente.",
    schedule: "07h",
  },
  {
    id: "quota_overdue",
    label: "Cota Atrasada",
    shortLabel: "Cotas",
    description: "Alertas de cotas em atraso.",
    schedule: "07h",
  },
  {
    id: "certificate_expiring",
    label: "Vencimento de Certificado Digital",
    shortLabel: "Certificados",
    description: "Avisos de certificado digital do síndico próximo do vencimento.",
    schedule: "07h",
  },
];

export const EMAIL_TOPIC_MAP: Record<EmailTopic, EmailTopicMeta> =
  Object.fromEntries(EMAIL_TOPICS.map((t) => [t.id, t])) as Record<
    EmailTopic,
    EmailTopicMeta
  >;

export const DEFAULT_RECIPIENT_TOPICS: EmailTopic[] = ["daily_triage"];

const VALID_SET = new Set<string>(EMAIL_TOPIC_IDS);

/**
 * Normaliza a lista de assuntos vinda do banco (com fallback seguro para registros legados).
 */
export function normalizeRecipientTopics(
  raw: readonly string[] | null | undefined,
): EmailTopic[] {
  if (!raw) return [...DEFAULT_RECIPIENT_TOPICS];
  return raw.filter((t): t is EmailTopic => VALID_SET.has(t));
}
