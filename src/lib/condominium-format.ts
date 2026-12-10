import type { CondominiumRow } from "@/src/services/condominium.service";

const LOWERCASE_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "em"]);
const UPPERCASE_WORDS = new Set(["rj", "sp", "mg", "ns", "n.s.", "aa"]);

export function toStandardText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((part, idx) => {
      if (!part || /^\s+$/.test(part) || part === "-") return part;
      const clean = part.replace(/[.,]/g, "");
      if (UPPERCASE_WORDS.has(clean)) return part.toUpperCase();
      if (idx > 0 && LOWERCASE_WORDS.has(clean)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");
}

export function getCondoCode(row: CondominiumRow): string {
  if (row.external_code) return row.external_code;
  const bracketMatch = row.name.match(/\[\s*(\d+)\s*\]/);
  if (bracketMatch?.[1]) return bracketMatch[1];
  const dashMatch = row.name.match(/-(\d{4,6})$/);
  if (dashMatch?.[1]) return dashMatch[1];
  return "—";
}

export function getCleanCondoName(row: CondominiumRow): string {
  const withoutCode = row.name
    .replace(/\s*-\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*\[\s*\d+\s*\]\s*/g, "")
    .replace(/\s*-\d{4,6}$/g, "")
    .trim();
  return toStandardText(withoutCode || row.name);
}
