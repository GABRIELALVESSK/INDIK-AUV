import type {
  CertificateMedia,
  DigitalCertificateStatus,
} from "./database.types";
import { diffDaysIso } from "./alerts-resolver";

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeCondoCode(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  const match = str.match(/^\[(\d+)\]$/);
  return match ? match[1] : null;
}

export function normalizeCnpj(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/\D/g, "");
  return digits.length === 14 ? digits : null;
}

export function normalizeCondoName(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  const cleaned = stripAccents(String(raw))
    .toUpperCase()
    // Remove sufixos como "- (Nº 154)" ou "(Nº 154)"
    .replace(/-\s*\(\s*N[ºO°.]?\s*\d+\s*\)/gi, "")
    .replace(/\(\s*N[ºO°.]?\s*\d+\s*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned;
}

export function normalizePortfolioOwner(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = stripAccents(String(raw))
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function excelSerialToIsoDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;

  if (typeof raw === "number" && Number.isFinite(raw)) {
    // Epoch Excel (sistema 1900 com ajuste de 1900-02-29): 1899-12-30 UTC
    const wholeDays = Math.trunc(raw);
    if (wholeDays <= 0) return null;
    const utcMs = Date.UTC(1899, 11, 30) + wholeDays * 86400000;
    return new Date(utcMs).toISOString().slice(0, 10);
  }

  const str = String(raw).trim();
  if (!str) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // DD/MM/YYYY ou DD/MM/YY (ou MM/DD/YYYY quando o segundo grupo > 12)
  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;

    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      // Formato MM/DD/YYYY
      month = p1;
      day = p2;
    }

    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }
    return dt.toISOString().slice(0, 10);
  }

  // Serial numérico em string
  if (/^\d+(\.\d+)?$/.test(str)) {
    return excelSerialToIsoDate(Number(str));
  }

  return null;
}

export function parseCurrencyValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
  }

  const str = String(raw).trim();
  if (!str) return null;
  if (/^[xX\-\s.]+$/.test(str)) return null;

  // Remove R$ e espaços
  const withoutSymbol = str.replace(/R\$/gi, "").trim();
  // Se tiver texto explicativo sem padrão monetário claro, ignora
  if (/[a-zA-Z]/.test(withoutSymbol)) return null;

  const cleaned = withoutSymbol.replace(/[^\d.,-]/g, "");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // Formato BR: 1.621,00
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato US: 1,621.00
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100) / 100;
}

export function mapCertificateMedia(raw: unknown): CertificateMedia {
  const norm = stripAccents(String(raw ?? ""))
    .toUpperCase()
    .trim();
  if (norm.includes("CARTAO")) return "cartao";
  if (norm.includes("TOKEN")) return "token";
  return "virtual";
}

export function computeValidityYears(
  media: CertificateMedia,
  issuedAt: string | null,
  expiresAt: string | null,
): { years: number; divergence: string | null } {
  if (!issuedAt || !expiresAt) {
    return { years: 1, divergence: null };
  }

  const diffDays = diffDaysIso(expiresAt, issuedAt);
  const rawYears = Math.round(diffDays / 365.25);
  const clamped = Math.max(1, Math.min(3, rawYears || 1));

  if (media === "virtual" && rawYears !== 1) {
    return {
      years: 1,
      divergence: `Mídia VIRTUAL com duração calculada de ${rawYears} ano(s); ajustado para 1 ano.`,
    };
  }

  return { years: clamped, divergence: null };
}

export function extractStatusFlags(rawStatus: unknown): {
  legacyStatusNote: string | null;
  schedulingPending: boolean;
  handledBySindico: boolean;
} {
  const original = String(rawStatus ?? "").trim();
  if (!original) {
    return {
      legacyStatusNote: null,
      schedulingPending: false,
      handledBySindico: false,
    };
  }
  const upper = stripAccents(original).toUpperCase();
  const schedulingPending = upper.includes("AGENDAR");
  const handledBySindico =
    upper.includes("DIRETO") ||
    upper.includes("FEZ DIRETO") ||
    /FEITO\s*P\/\s*SINDIC/.test(upper);

  return {
    legacyStatusNote: original,
    schedulingPending,
    handledBySindico,
  };
}

export function computeCertificateStatus(
  issuedAt: string | null,
  expiresAt: string | null,
  todayIso: string,
  expiringWindowDays = 60,
): DigitalCertificateStatus {
  if (!issuedAt || !expiresAt) return "pendente";
  const daysLeft = diffDaysIso(expiresAt, todayIso);
  if (daysLeft < 0) return "vencido";
  if (daysLeft <= expiringWindowDays) return "a_vencer";
  return "emitido";
}

export interface ParsedLegacyRow {
  excelRow: number;
  rawName: string;
  normalizedName: string;
  code: string | null;
  cnpj: string | null;
  rawCnpj: string;
  portfolioOwner: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  media: CertificateMedia;
  validityYears: number;
  validityDivergence: string | null;
  legacyStatusNote: string | null;
  schedulingPending: boolean;
  handledBySindico: boolean;
  feeService: number | null;
  feeCertifier: number | null;
  feeBilling: number | null;
  extraNote: string | null;
  isDataRow: boolean;
}

export function parseLegacySheetRow(
  cells: unknown[],
  excelRow: number,
): ParsedLegacyRow {
  const rawName = String(cells[0] ?? "").trim();
  const code = normalizeCondoCode(cells[1]);
  const rawCnpj = String(cells[2] ?? "").trim();
  const cnpj = normalizeCnpj(cells[2]);
  const portfolioOwner = normalizePortfolioOwner(cells[3]);
  const issuedAt = excelSerialToIsoDate(cells[4]);
  const expiresAt = excelSerialToIsoDate(cells[5]);
  const media = mapCertificateMedia(cells[6]);
  const flags = extractStatusFlags(cells[7]);
  const feeService = parseCurrencyValue(cells[8]);
  const feeCertifier = parseCurrencyValue(cells[9]);
  const feeBilling = parseCurrencyValue(cells[47]);
  const extraRaw = String(cells[48] ?? "").trim();
  const { years, divergence } = computeValidityYears(
    media,
    issuedAt,
    expiresAt,
  );

  return {
    excelRow,
    rawName,
    normalizedName: normalizeCondoName(rawName),
    code,
    cnpj,
    rawCnpj,
    portfolioOwner,
    issuedAt,
    expiresAt,
    media,
    validityYears: years,
    validityDivergence: divergence,
    legacyStatusNote: flags.legacyStatusNote,
    schedulingPending: flags.schedulingPending,
    handledBySindico: flags.handledBySindico,
    feeService,
    feeCertifier,
    feeBilling,
    extraNote: extraRaw.length > 0 ? extraRaw : null,
    isDataRow: code !== null,
  };
}
