export type BrokerOrigin = "corretora" | "condominio" | "sindico";

const BROKER_TAG_REGEX = /\[CONTRATACAO:(corretora|condominio|sindico)(?:\|([^\]]*))?\]/;

export function extractBrokerFromNotes(notes: string | null | undefined): {
  brokerType: BrokerOrigin | null;
  brokerName: string | null;
} {
  if (!notes) return { brokerType: null, brokerName: null };
  const match = notes.match(BROKER_TAG_REGEX);
  if (!match) return { brokerType: null, brokerName: null };
  const brokerType = match[1] as BrokerOrigin;
  const brokerName = match[2]?.trim() || null;
  return { brokerType, brokerName };
}

export function applyBrokerToNotes(
  existingNotes: string | null | undefined,
  brokerType: BrokerOrigin | null | undefined,
  brokerName: string | null | undefined,
): string | null {
  const cleaned = (existingNotes ?? "")
    .replace(/\[CONTRATACAO:(?:corretora|condominio|sindico)(?:\|[^\]]*)?\]/g, "")
    .trim();

  if (!brokerType) {
    return cleaned || null;
  }

  const safeName = (brokerName ?? "").replace(/[\[\]|]/g, "").trim();
  const tag =
    brokerType === "corretora" && safeName
      ? `[CONTRATACAO:corretora|${safeName}]`
      : `[CONTRATACAO:${brokerType}]`;

  return [cleaned, tag].filter(Boolean).join(" ").trim();
}

export function formatBrokerLabel(
  brokerType: BrokerOrigin | null,
  brokerName: string | null,
): string | null {
  if (!brokerType) return null;
  if (brokerType === "condominio") return "Condomínio (conta própria)";
  if (brokerType === "sindico") return "Síndico (conta própria)";
  return brokerName ? `Corretora: ${brokerName}` : "Corretora";
}
