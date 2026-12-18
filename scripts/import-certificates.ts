import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";
import { diffDaysIso, getTodayIsoSaoPaulo } from "../src/lib/alerts-resolver";
import {
  computeCertificateStatus,
  normalizeCondoName,
  parseLegacySheetRow,
} from "../src/lib/certificates-import";

interface CliArgs {
  file: string;
  org: string;
  apply: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  let file = "";
  let org = "";
  let apply = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--file" && argv[i + 1]) {
      file = argv[i + 1];
      i += 1;
    } else if (arg === "--org" && argv[i + 1]) {
      org = argv[i + 1];
      i += 1;
    } else if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      apply = false;
    }
  }

  if (!file) {
    throw new Error("Parâmetro obrigatório ausente: --file <caminho>");
  }
  if (!org) {
    throw new Error("Parâmetro obrigatório ausente: --org <uuid>");
  }

  return { file, org, apply };
}

function loadEnvLocal(repoRoot: string): void {
  const envPath = path.join(repoRoot, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function escapeCsv(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

interface ReportEntry {
  excel_row: number;
  category:
    | "importavel"
    | "ignorado"
    | "nao_encontrado"
    | "ambiguo"
    | "divergencia_cnpj";
  code: string;
  condominium_name: string;
  status: string;
  media: string;
  validity_years: number | string;
  expires_at: string;
  portfolio_owner: string;
  reason: string;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const repoRoot = process.cwd();
  loadEnvLocal(repoRoot);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar definidos em .env.local.",
    );
  }

  const absFile = path.resolve(args.file);
  if (!fs.existsSync(absFile)) {
    throw new Error(`Planilha não encontrada: ${absFile}`);
  }

  const workbook = XLSX.readFile(absFile, { raw: true });
  const sheet = workbook.Sheets["ANO-2026"];
  if (!sheet) {
    throw new Error('Aba "ANO-2026" não encontrada na planilha.');
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });

  const admin = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [{ data: condos, error: condoErr }, { data: sindicos, error: sindErr }] =
    await Promise.all([
      admin
        .from("condominiums")
        .select("id, name, cnpj, external_code, sindico_name, manager_name, active")
        .eq("organization_id", args.org)
        .is("deleted_at", null),
      admin
        .from("sindico_history")
        .select(
          "id, condominium_id, full_name, doc_type, doc_number, cpf, email, phone, term_start, term_end",
        )
        .eq("organization_id", args.org)
        .eq("is_current", true)
        .is("deleted_at", null),
    ]);

  if (condoErr) {
    throw new Error(`Erro ao carregar condomínios: ${condoErr.message}`);
  }
  if (sindErr) {
    throw new Error(`Erro ao carregar síndicos: ${sindErr.message}`);
  }

  const condoByCnpj = new Map<string, (typeof condos)[number]>();
  const condoByCode = new Map<string, (typeof condos)[number]>();
  const condosByName = new Map<string, (typeof condos)[number][]>();

  for (const c of condos ?? []) {
    if (c.cnpj) {
      condoByCnpj.set(c.cnpj.replace(/\D/g, ""), c);
    }
    if (c.external_code) {
      condoByCode.set(c.external_code.trim(), c);
    }
    const norm = normalizeCondoName(c.name);
    if (norm) {
      const list = condosByName.get(norm) ?? [];
      list.push(c);
      condosByName.set(norm, list);
    }
  }

  const sindicoByCondo = new Map<string, (typeof sindicos)[number]>();
  for (const s of sindicos ?? []) {
    sindicoByCondo.set(s.condominium_id, s);
  }

  const todayIso = getTodayIsoSaoPaulo();
  const reportRows: ReportEntry[] = [];

  let totalRead = 0;
  let importableCount = 0;
  let ignoredCount = 0;
  let notFoundCount = 0;
  let ambiguousCount = 0;
  let cnpjDivergenceCount = 0;
  let expiredCount = 0;
  let expiring30Count = 0;
  let withoutSindicoCount = 0;
  let withoutContactCount = 0;
  let appliedUpserts = 0;

  // Linha 2 (índice 1) é cabeçalho; dados a partir da linha 3 (índice 2)
  for (let idx = 2; idx < matrix.length; idx += 1) {
    const cells = matrix[idx] ?? [];
    const hasAnyValue = cells.some(
      (v) => v !== null && v !== undefined && String(v).trim() !== "",
    );
    if (!hasAnyValue) continue;

    totalRead += 1;
    const excelRow = idx + 1;
    const parsed = parseLegacySheetRow(cells, excelRow);

    if (!parsed.isDataRow) {
      ignoredCount += 1;
      reportRows.push({
        excel_row: excelRow,
        category: "ignorado",
        code: "",
        condominium_name: parsed.rawName || "(vazio)",
        status: "",
        media: "",
        validity_years: "",
        expires_at: "",
        portfolio_owner: parsed.portfolioOwner ?? "",
        reason: "Coluna B não corresponde ao padrão [código]",
      });
      continue;
    }

    // Vínculo com o condomínio: (1) CNPJ -> (2) external_code -> (3) nome normalizado único
    let matchedCondo = parsed.cnpj ? condoByCnpj.get(parsed.cnpj) : undefined;
    if (!matchedCondo && parsed.code) {
      matchedCondo = condoByCode.get(parsed.code);
    }
    if (!matchedCondo && parsed.normalizedName) {
      const candidates = condosByName.get(parsed.normalizedName) ?? [];
      if (candidates.length === 1) {
        matchedCondo = candidates[0];
      } else if (candidates.length > 1) {
        ambiguousCount += 1;
        reportRows.push({
          excel_row: excelRow,
          category: "ambiguo",
          code: parsed.code ?? "",
          condominium_name: parsed.rawName,
          status: "",
          media: parsed.media,
          validity_years: parsed.validityYears,
          expires_at: parsed.expiresAt ?? "",
          portfolio_owner: parsed.portfolioOwner ?? "",
          reason: `Nome normalizado ambíguo (${candidates.length} condomínios encontrados)`,
        });
        continue;
      }
    }

    if (!matchedCondo) {
      notFoundCount += 1;
      reportRows.push({
        excel_row: excelRow,
        category: "nao_encontrado",
        code: parsed.code ?? "",
        condominium_name: parsed.rawName,
        status: "",
        media: parsed.media,
        validity_years: parsed.validityYears,
        expires_at: parsed.expiresAt ?? "",
        portfolio_owner: parsed.portfolioOwner ?? "",
        reason: "Condomínio não encontrado por CNPJ, código ou nome",
      });
      continue;
    }

    if (
      parsed.cnpj &&
      matchedCondo.cnpj &&
      parsed.cnpj !== matchedCondo.cnpj.replace(/\D/g, "")
    ) {
      cnpjDivergenceCount += 1;
      reportRows.push({
        excel_row: excelRow,
        category: "divergencia_cnpj",
        code: parsed.code ?? "",
        condominium_name: parsed.rawName,
        status: "",
        media: parsed.media,
        validity_years: parsed.validityYears,
        expires_at: parsed.expiresAt ?? "",
        portfolio_owner: parsed.portfolioOwner ?? "",
        reason: `CNPJ da planilha diverge do cadastrado (${matchedCondo.name})`,
      });
      continue;
    }

    const status = computeCertificateStatus(
      parsed.issuedAt,
      parsed.expiresAt,
      todayIso,
    );
    importableCount += 1;

    if (status === "vencido") expiredCount += 1;
    if (parsed.expiresAt) {
      const daysLeft = diffDaysIso(parsed.expiresAt, todayIso);
      if (daysLeft >= 0 && daysLeft <= 30) {
        expiring30Count += 1;
      }
    }

    const currentSindico = sindicoByCondo.get(matchedCondo.id) ?? null;
    if (!currentSindico) {
      withoutSindicoCount += 1;
    } else if (!currentSindico.email && !currentSindico.phone) {
      withoutContactCount += 1;
    }

    const notesParts: string[] = [];
    if (parsed.extraNote) notesParts.push(parsed.extraNote);
    if (parsed.validityDivergence) notesParts.push(parsed.validityDivergence);

    reportRows.push({
      excel_row: excelRow,
      category: "importavel",
      code: parsed.code ?? "",
      condominium_name: matchedCondo.name,
      status,
      media: parsed.media,
      validity_years: parsed.validityYears,
      expires_at: parsed.expiresAt ?? "",
      portfolio_owner: parsed.portfolioOwner ?? "",
      reason: [
        parsed.validityDivergence ?? "",
        !currentSindico ? "Sem síndico em sindico_history" : "",
        currentSindico && !currentSindico.email && !currentSindico.phone
          ? "Síndico sem e-mail/telefone"
          : "",
      ]
        .filter(Boolean)
        .join(" | "),
    });

    if (args.apply) {
      const fallbackSindicoName =
        currentSindico?.full_name ??
        matchedCondo.sindico_name ??
        matchedCondo.manager_name ??
        "Síndico a definir";

      const payload = {
        organization_id: args.org,
        condominium_id: matchedCondo.id,
        assembly_id: null,
        sindico_id: currentSindico?.id ?? null,
        sindico_name: fallbackSindicoName,
        sindico_doc_type:
          (currentSindico?.doc_type as "RG" | "CNH" | null) ?? null,
        sindico_doc_number: currentSindico?.doc_number ?? null,
        sindico_cpf: currentSindico?.cpf ?? null,
        sindico_email: currentSindico?.email ?? null,
        sindico_phone: currentSindico?.phone ?? null,
        mandate_start: currentSindico?.term_start ?? null,
        mandate_end: currentSindico?.term_end ?? null,
        issued_at: parsed.issuedAt,
        expires_at: parsed.expiresAt,
        status,
        media: parsed.media,
        validity_years: parsed.validityYears,
        portfolio_owner: parsed.portfolioOwner,
        legacy_status_note: parsed.legacyStatusNote,
        handled_by_sindico: parsed.handledBySindico,
        scheduling_pending: parsed.schedulingPending,
        fee_service: parsed.feeService,
        fee_certifier: parsed.feeCertifier,
        fee_billing: parsed.feeBilling,
        legacy_source: "planilha_2026",
        legacy_row: excelRow,
        notes: notesParts.length > 0 ? notesParts.join(" | ") : null,
      };

      const { data: existingLegacy } = await admin
        .from("digital_certificates")
        .select("id")
        .eq("organization_id", args.org)
        .eq("condominium_id", matchedCondo.id)
        .eq("legacy_source", "planilha_2026")
        .eq("legacy_row", excelRow)
        .is("deleted_at", null)
        .maybeSingle();

      // Respeita digital_certificates_one_active_per_condo_idx
      if (status === "emitido" || status === "a_vencer") {
        let query = admin
          .from("digital_certificates")
          .update({ status: "vencido" })
          .eq("organization_id", args.org)
          .eq("condominium_id", matchedCondo.id)
          .in("status", ["emitido", "a_vencer"])
          .is("deleted_at", null);
        if (existingLegacy?.id) {
          query = query.neq("id", existingLegacy.id);
        }
        await query;
      }

      if (existingLegacy?.id) {
        const updatePayload = {
          assembly_id: payload.assembly_id,
          sindico_id: payload.sindico_id,
          sindico_name: payload.sindico_name,
          sindico_doc_type: payload.sindico_doc_type,
          sindico_doc_number: payload.sindico_doc_number,
          sindico_cpf: payload.sindico_cpf,
          sindico_email: payload.sindico_email,
          sindico_phone: payload.sindico_phone,
          mandate_start: payload.mandate_start,
          mandate_end: payload.mandate_end,
          issued_at: payload.issued_at,
          expires_at: payload.expires_at,
          status: payload.status,
          media: payload.media,
          validity_years: payload.validity_years,
          portfolio_owner: payload.portfolio_owner,
          legacy_status_note: payload.legacy_status_note,
          handled_by_sindico: payload.handled_by_sindico,
          scheduling_pending: payload.scheduling_pending,
          fee_service: payload.fee_service,
          fee_certifier: payload.fee_certifier,
          fee_billing: payload.fee_billing,
          legacy_source: payload.legacy_source,
          legacy_row: payload.legacy_row,
          notes: payload.notes,
        };
        const { error: updErr } = await admin
          .from("digital_certificates")
          .update(updatePayload)
          .eq("id", existingLegacy.id);
        if (updErr) {
          throw new Error(
            `Erro ao atualizar linha ${excelRow} (${matchedCondo.name}): ${updErr.message}`,
          );
        }
      } else {
        const { error: insErr } = await admin
          .from("digital_certificates")
          .insert(payload);
        if (insErr) {
          throw new Error(
            `Erro ao inserir linha ${excelRow} (${matchedCondo.name}): ${insErr.message}`,
          );
        }
      }
      appliedUpserts += 1;
    }
  }

  // Em --apply, executa backfill para não disparar e-mails retroativos
  if (args.apply) {
    const cronSecret = process.env.CRON_SECRET;
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3005";
    if (cronSecret) {
      try {
        await fetch(`${appUrl}/api/cron/alerts/backfill`, {
          method: "POST",
          headers: { Authorization: `Bearer ${cronSecret}` },
        });
      } catch {
        console.warn(
          "Aviso: não foi possível acionar /api/cron/alerts/backfill automaticamente. Execute manualmente após o import.",
        );
      }
    }
  }

  const outDir = path.join(repoRoot, "scripts", "out");
  fs.mkdirSync(outDir, { recursive: true });
  const reportPath = path.join(outDir, "import-certificates-report.csv");
  const header = [
    "excel_row",
    "category",
    "code",
    "condominium_name",
    "status",
    "media",
    "validity_years",
    "expires_at",
    "portfolio_owner",
    "reason",
  ].join(",");
  const csvLines = [
    header,
    ...reportRows.map((r) =>
      [
        r.excel_row,
        r.category,
        r.code,
        r.condominium_name,
        r.status,
        r.media,
        r.validity_years,
        r.expires_at,
        r.portfolio_owner,
        r.reason,
      ]
        .map(escapeCsv)
        .join(","),
    ),
  ];
  fs.writeFileSync(reportPath, csvLines.join("\n"), "utf8");

  console.log("=== RELATÓRIO DE IMPORTAÇÃO DE CERTIFICADOS ===");
  console.log(`Modo: ${args.apply ? "APPLY (gravado no banco)" : "DRY-RUN (nenhuma gravação)"}`);
  console.log(`Data de referência (America/Sao_Paulo): ${todayIso}`);
  console.log(`Total de linhas lidas (não vazias): ${totalRead}`);
  console.log(`Importáveis: ${importableCount}`);
  console.log(`Ignoradas (sem código [nnnnn]): ${ignoredCount}`);
  console.log(`Não encontradas: ${notFoundCount}`);
  console.log(`Ambíguas: ${ambiguousCount}`);
  console.log(`Divergências de CNPJ: ${cnpjDivergenceCount}`);
  console.log(`Vencidos: ${expiredCount}`);
  console.log(`Vencem em até 30 dias: ${expiring30Count}`);
  console.log(`Sem síndico atual em sindico_history: ${withoutSindicoCount}`);
  console.log(`Síndico sem e-mail/telefone: ${withoutContactCount}`);
  if (args.apply) {
    console.log(`Registros gravados/atualizados: ${appliedUpserts}`);
  }
  console.log(`CSV salvo em: ${reportPath}`);
}

main().catch((err) => {
  console.error("Erro na importação:", err instanceof Error ? err.message : err);
  process.exit(1);
});
