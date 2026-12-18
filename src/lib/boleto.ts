export type BoletoKind = "bancario" | "convenio";

export interface ParsedBoleto {
  valid: boolean;
  kind: BoletoKind | null;
  bankCode: string | null;
  bankName: string | null;
  currencyCode: string | null;
  amountCents: number | null;
  dueDate: string | null;
  digitableLine: string;
  barcode: string | null;
  warnings: string[];
  error: string | null;
  validation: {
    formatValid: boolean;
    fieldDvsValid: boolean;
    generalDvValid: boolean;
  };
}

const BANK_NAMES: Record<string, string> = {
  "001": "Banco do Brasil",
  "033": "Santander",
  "041": "Banrisul",
  "070": "BRB",
  "077": "Banco Inter",
  "104": "Caixa Econômica",
  "208": "BTG Pactual",
  "212": "Banco Original",
  "237": "Bradesco",
  "260": "Nubank",
  "290": "PagSeguro",
  "318": "BMG",
  "336": "C6 Bank",
  "341": "Itaú",
  "380": "PicPay",
  "422": "Safra",
  "655": "Neon / Votorantim",
  "745": "Citibank",
  "748": "Sicredi",
  "756": "Sicoob",
};

const BASE_1997_MS = Date.UTC(1997, 9, 7, 12, 0, 0); // 07/10/1997
const BASE_2025_MS = Date.UTC(2025, 1, 22, 12, 0, 0); // 22/02/2025 (fator reiniciou em 1000)
const DAY_MS = 86400000;

export function normalizeBoletoDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function calcMod10(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    const prod = Number(digits[i]) * weight;
    sum += prod >= 10 ? Math.floor(prod / 10) + (prod % 10) : prod;
    weight = weight === 2 ? 1 : 2;
  }
  const rem = sum % 10;
  return rem === 0 ? 0 : 10 - rem;
}

export function calcMod11Bancario(digits43: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits43.length - 1; i >= 0; i -= 1) {
    sum += Number(digits43[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const dv = 11 - (sum % 11);
  if (dv === 0 || dv === 10 || dv === 11) return 1;
  return dv;
}

export function calcMod11Convenio(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += Number(digits[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rem = sum % 11;
  if (rem === 0 || rem === 1) return 0;
  if (rem === 10) return 1;
  return 11 - rem;
}

function getTodayIsoLocal(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Resolve o fator de vencimento considerando o reinício para 1000 em 22/02/2025.
 * Janela de resolução: -3.000 dias a +5.500 dias em torno da data de referência.
 */
export function resolveBoletoDueDate(
  factor: number,
  referenceTodayIso: string = getTodayIsoLocal(),
): string | null {
  if (!Number.isInteger(factor) || factor <= 0) return null;

  const refMs = Date.parse(`${referenceTodayIso}T12:00:00Z`);
  const candidates: number[] = [];

  // Candidato 1: base original 07/10/1997
  candidates.push(BASE_1997_MS + factor * DAY_MS);

  // Candidato 2: base pós-reinício 22/02/2025 (fator 1000 = 22/02/2025)
  if (factor >= 1000) {
    candidates.push(BASE_2025_MS + (factor - 1000) * DAY_MS);
  }

  const inWindow = candidates.filter((ms) => {
    const diffDays = (ms - refMs) / DAY_MS;
    return diffDays >= -3000 && diffDays <= 5500;
  });

  if (inWindow.length === 0) return null;

  // Se ambos estiverem na janela, escolhe o mais próximo da data de referência
  inWindow.sort((a, b) => Math.abs(a - refMs) - Math.abs(b - refMs));
  return new Date(inWindow[0]).toISOString().slice(0, 10);
}

function bankBarcodeToDigitableLine(b: string): string {
  const f1Base = b.slice(0, 4) + b.slice(19, 24);
  const f1 = f1Base + String(calcMod10(f1Base));
  const f2Base = b.slice(24, 34);
  const f2 = f2Base + String(calcMod10(f2Base));
  const f3Base = b.slice(34, 44);
  const f3 = f3Base + String(calcMod10(f3Base));
  const f4 = b[4];
  const f5 = b.slice(5, 19);
  return `${f1}${f2}${f3}${f4}${f5}`;
}

function bankDigitableLineToBarcode(l: string): string {
  return (
    l.slice(0, 4) +
    l[32] +
    l.slice(33, 47) +
    l.slice(4, 9) +
    l.slice(10, 20) +
    l.slice(21, 31)
  );
}

function convenioBarcodeToDigitableLine(b: string, useMod10: boolean): string {
  const calc = useMod10 ? calcMod10 : calcMod11Convenio;
  const blocks = [
    b.slice(0, 11),
    b.slice(11, 22),
    b.slice(22, 33),
    b.slice(33, 44),
  ];
  return blocks.map((blk) => `${blk}${calc(blk)}`).join("");
}

function convenioDigitableLineToBarcode(l: string): string {
  return (
    l.slice(0, 11) + l.slice(12, 23) + l.slice(24, 35) + l.slice(36, 47)
  );
}

function tryExtractConvenioDueDate(
  barcode: string,
  refTodayIso: string,
): string | null {
  // Nos boletos de convênio (segmento 8), o campo livre (pos 19..44, ou 15..44)
  // pode trazer AAAAMMDD ou DDMMAAAA em posições variadas conforme a concessionária.
  const refMs = Date.parse(`${refTodayIso}T12:00:00Z`);
  const freeField = barcode.slice(15, 44);

  const tryBuildDate = (year: number, month: number, day: number): string | null => {
    if (year < 2022 || year > 2032 || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }
    const diffDays = (dt.getTime() - refMs) / DAY_MS;
    if (diffDays < -180 || diffDays > 365) {
      return null;
    }
    return dt.toISOString().slice(0, 10);
  };

  // 1) Procura AAAAMMDD (priorizando pos 19..27, depois demais posições)
  const offsets = [4, ...Array.from({ length: freeField.length - 7 }, (_, i) => i).filter((i) => i !== 4)];
  for (const i of offsets) {
    const sub = freeField.slice(i, i + 8);
    if (!/^\d{8}$/.test(sub)) continue;
    const iso = tryBuildDate(
      Number(sub.slice(0, 4)),
      Number(sub.slice(4, 6)),
      Number(sub.slice(6, 8)),
    );
    if (iso) return iso;
  }

  // 2) Procura DDMMAAAA
  for (const i of offsets) {
    const sub = freeField.slice(i, i + 8);
    if (!/^\d{8}$/.test(sub)) continue;
    const iso = tryBuildDate(
      Number(sub.slice(4, 8)),
      Number(sub.slice(2, 4)),
      Number(sub.slice(0, 2)),
    );
    if (iso) return iso;
  }

  return null;
}

function invalidResult(
  digitableLine: string,
  error: string,
  validation: ParsedBoleto["validation"],
): ParsedBoleto {
  return {
    valid: false,
    kind: null,
    bankCode: null,
    bankName: null,
    currencyCode: null,
    amountCents: null,
    dueDate: null,
    digitableLine,
    barcode: null,
    warnings: [],
    error,
    validation,
  };
}

export function parseBoleto(
  rawInput: string,
  options?: { referenceTodayIso?: string },
): ParsedBoleto {
  const digits = normalizeBoletoDigits(rawInput);
  const refToday = options?.referenceTodayIso ?? getTodayIsoLocal();

  if (digits.length !== 44 && digits.length !== 47 && digits.length !== 48) {
    return invalidResult(
      digits,
      "Código inválido: informe 44 dígitos (código de barras) ou 47/48 dígitos (linha digitável).",
      { formatValid: false, fieldDvsValid: false, generalDvValid: false },
    );
  }

  // Convênio (começa com '8', 48 dígitos ou 44 dígitos)
  if (digits.startsWith("8") && (digits.length === 48 || digits.length === 44)) {
    const barcode =
      digits.length === 48 ? convenioDigitableLineToBarcode(digits) : digits;
    const idValor = barcode[2];
    const useMod10 = idValor === "6" || idValor === "7";
    const useMod11 = idValor === "8" || idValor === "9";

    if (!useMod10 && !useMod11) {
      return invalidResult(
        digits,
        "Identificador de valor efetivo inválido no boleto de convênio.",
        { formatValid: false, fieldDvsValid: false, generalDvValid: false },
      );
    }

    const calc = useMod10 ? calcMod10 : calcMod11Convenio;
    let fieldDvsValid = true;
    if (digits.length === 48) {
      const blocks = [
        [digits.slice(0, 11), digits[11]],
        [digits.slice(12, 23), digits[23]],
        [digits.slice(24, 35), digits[35]],
        [digits.slice(36, 47), digits[47]],
      ];
      fieldDvsValid = blocks.every(([b, dv]) => calc(b) === Number(dv));
    }

    const barcodeWithoutDv = barcode.slice(0, 3) + barcode.slice(4);
    const generalDvValid = calc(barcodeWithoutDv) === Number(barcode[3]);

    if (!fieldDvsValid || !generalDvValid) {
      return invalidResult(
        digits,
        "Dígito verificador do boleto de convênio inválido. Confira a digitação.",
        { formatValid: true, fieldDvsValid, generalDvValid },
      );
    }

    const digitableLine =
      digits.length === 48
        ? digits
        : convenioBarcodeToDigitableLine(barcode, useMod10);

    const hasRealAmount = idValor === "6" || idValor === "8";
    const rawAmount = Number(barcode.slice(4, 15));
    const amountCents = hasRealAmount && rawAmount > 0 ? rawAmount : null;
    const dueDate = tryExtractConvenioDueDate(barcode, refToday);
    const warnings: string[] = [];

    if (amountCents === null) {
      warnings.push("Valor em aberto ou referencial; preencha o valor manualmente.");
    }
    if (!dueDate) {
      warnings.push(
        "Data de vencimento não identificada no código de convênio; informe manualmente.",
      );
    } else if (dueDate < refToday) {
      warnings.push("Atenção: este boleto já está vencido.");
    }

    return {
      valid: true,
      kind: "convenio",
      bankCode: null,
      bankName: "Convênio / Concessionária",
      currencyCode: idValor,
      amountCents,
      dueDate,
      digitableLine,
      barcode,
      warnings,
      error: null,
      validation: {
        formatValid: true,
        fieldDvsValid: true,
        generalDvValid: true,
      },
    };
  }

  // Boleto Bancário (47 dígitos linha digitável ou 44 dígitos código de barras)
  if (digits.length === 48) {
    return invalidResult(
      digits,
      "Código de 48 dígitos deve iniciar com 8 (boleto de convênio).",
      { formatValid: false, fieldDvsValid: false, generalDvValid: false },
    );
  }

  let fieldDvsValid = true;
  if (digits.length === 47) {
    const dv1 = calcMod10(digits.slice(0, 9)) === Number(digits[9]);
    const dv2 = calcMod10(digits.slice(10, 20)) === Number(digits[20]);
    const dv3 = calcMod10(digits.slice(21, 31)) === Number(digits[31]);
    fieldDvsValid = dv1 && dv2 && dv3;
  }

  const barcode =
    digits.length === 47 ? bankDigitableLineToBarcode(digits) : digits;
  const barcode43 = barcode.slice(0, 4) + barcode.slice(5);
  const generalDvValid = calcMod11Bancario(barcode43) === Number(barcode[4]);

  if (!fieldDvsValid || !generalDvValid) {
    return invalidResult(
      digits,
      "Dígito verificador inválido no boleto bancário. Confira os números.",
      { formatValid: true, fieldDvsValid, generalDvValid },
    );
  }

  const digitableLine =
    digits.length === 47 ? digits : bankBarcodeToDigitableLine(barcode);
  const bankCode = barcode.slice(0, 3);
  const currencyCode = barcode[3];
  const dueFactor = Number(barcode.slice(5, 9));
  const rawAmount = Number(barcode.slice(9, 19));

  const amountCents = rawAmount > 0 ? rawAmount : null;
  const dueDate = resolveBoletoDueDate(dueFactor, refToday);
  const warnings: string[] = [];

  if (amountCents === null) {
    warnings.push("Boleto com valor em aberto; informe o valor manualmente.");
  }
  if (dueFactor === 0) {
    warnings.push("Boleto sem data de vencimento (fator 0000).");
  } else if (dueDate && dueDate < refToday) {
    warnings.push("Atenção: este boleto já está vencido.");
  }

  return {
    valid: true,
    kind: "bancario",
    bankCode,
    bankName: BANK_NAMES[bankCode] ?? `Banco ${bankCode}`,
    currencyCode,
    amountCents,
    dueDate,
    digitableLine,
    barcode,
    warnings,
    error: null,
    validation: {
      formatValid: true,
      fieldDvsValid: true,
      generalDvValid: true,
    },
  };
}
