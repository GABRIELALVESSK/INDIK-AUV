import { logger } from "@/src/lib/logger";

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

export type AllowedFileKind = "pdf" | "png" | "jpeg" | "docx";

export function detectAllowedFileKind(
  bytes: Uint8Array,
  fileName?: string,
): AllowedFileKind | null {
  if (bytes.length < 4) return null;
  // PDF: %PDF
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "pdf";
  }
  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  // DOCX: ZIP container (PK\x03\x04) with .docx extension
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04 &&
    fileName?.toLowerCase().endsWith(".docx")
  ) {
    return "docx";
  }
  return null;
}

export function sanitizePathSegment(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "item";
}

export function buildNextcloudFilePath(params: {
  organizationSlug: string;
  condominiumName: string;
  type: string;
  dateIso: string;
  referenceNumber: string;
  extension: string;
}): { folderSegments: string[]; fullPath: string } {
  const year = params.dateIso.slice(0, 4);
  const folderSegments = [
    "Sistema",
    sanitizePathSegment(params.organizationSlug),
    sanitizePathSegment(params.condominiumName),
    sanitizePathSegment(params.type),
    year,
  ];
  const fileName = `${params.dateIso}_${sanitizePathSegment(params.type)}_${sanitizePathSegment(params.referenceNumber)}.${params.extension}`;
  return {
    folderSegments,
    fullPath: `/${folderSegments.join("/")}/${fileName}`,
  };
}

export interface NextcloudUploadResult {
  ok: boolean;
  pendingFallback?: boolean;
  path?: string;
  shareUrl?: string | null;
  error?: string;
}

export interface NextcloudFolderResult {
  ok: boolean;
  basePath?: string;
  error?: string;
}

function getNextcloudConfig(): {
  webdavBase: string;
  ocsUrl?: string;
  authHeader: string;
} | null {
  const webdavBase = process.env.NEXTCLOUD_WEBDAV_URL?.replace(/\/+$/, "");
  const ocsUrl = process.env.NEXTCLOUD_OCS_URL;
  const username = process.env.NEXTCLOUD_USERNAME;
  const appPassword = process.env.NEXTCLOUD_APP_PASSWORD;

  if (!webdavBase || !username || !appPassword) {
    return null;
  }

  return {
    webdavBase,
    ocsUrl,
    authHeader: `Basic ${Buffer.from(`${username}:${appPassword}`).toString("base64")}`,
  };
}

async function ensureWebdavFolders(
  webdavBase: string,
  authHeader: string,
  folderSegments: string[],
): Promise<void> {
  let current = "";
  for (const seg of folderSegments) {
    current += `/${encodeURIComponent(seg)}`;
    const mkcolRes = await fetch(`${webdavBase}${current}`, {
      method: "MKCOL",
      headers: { Authorization: authHeader },
    });
    if (!mkcolRes.ok && mkcolRes.status !== 405 && mkcolRes.status !== 301) {
      throw new Error(`MKCOL falhou (${mkcolRes.status}) em ${current}`);
    }
  }
}

const CONDOMINIUM_SUBFOLDERS = [
  "seguro",
  "triagem",
  "convocacoes",
  "atas",
] as const;

export async function ensureCondominiumFoldersInNextcloud(params: {
  organizationSlug: string;
  condominiumName: string;
}): Promise<NextcloudFolderResult> {
  const config = getNextcloudConfig();
  const baseSegments = [
    "Sistema",
    sanitizePathSegment(params.organizationSlug),
    sanitizePathSegment(params.condominiumName),
  ];
  const basePath = `/${baseSegments.join("/")}`;

  if (!config) {
    logger.warn("Nextcloud não configurado; criação de pastas ignorada", {
      basePath,
    });
    return {
      ok: false,
      basePath,
      error: "Nextcloud não configurado.",
    };
  }

  try {
    for (const subfolder of CONDOMINIUM_SUBFOLDERS) {
      await ensureWebdavFolders(config.webdavBase, config.authHeader, [
        ...baseSegments,
        subfolder,
      ]);
    }
    return { ok: true, basePath };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("Falha ao criar pastas do condomínio no Nextcloud", {
      basePath,
      error: message,
    });
    return { ok: false, basePath, error: message };
  }
}

export async function uploadToNextcloud(params: {
  bytes: Uint8Array;
  fileName?: string;
  organizationSlug: string;
  condominiumName: string;
  type: string;
  dateIso: string;
  referenceNumber: string;
}): Promise<NextcloudUploadResult> {
  if (params.bytes.byteLength > MAX_BYTES) {
    return { ok: false, error: "O arquivo excede o limite de 20 MB." };
  }

  const kind = detectAllowedFileKind(params.bytes, params.fileName);
  if (!kind) {
    return {
      ok: false,
      error: "Tipo de arquivo inválido. Envie apenas PDF, DOCX, PNG ou JPEG.",
    };
  }

  const ext = kind === "jpeg" ? "jpg" : kind;
  const { folderSegments, fullPath } = buildNextcloudFilePath({
    organizationSlug: params.organizationSlug,
    condominiumName: params.condominiumName,
    type: params.type,
    dateIso: params.dateIso,
    referenceNumber: params.referenceNumber,
    extension: ext,
  });

  const config = getNextcloudConfig();
  if (!config) {
    logger.warn("Nextcloud não configurado; marcando anexo como pendente", {
      fullPath,
    });
    return {
      ok: false,
      pendingFallback: true,
      path: fullPath,
      error: "Nextcloud não configurado. Registro salvo como pendente de anexo.",
    };
  }

  const { webdavBase, ocsUrl, authHeader } = config;

  try {
    // Cria pastas recursivamente via MKCOL
    await ensureWebdavFolders(webdavBase, authHeader, folderSegments);

    // Upload via PUT
    const encodedPath = fullPath
      .split("/")
      .map((s) => (s ? encodeURIComponent(s) : ""))
      .join("/");

    const contentType =
      kind === "pdf"
        ? "application/pdf"
        : kind === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : `image/${kind}`;

    const putRes = await fetch(`${webdavBase}${encodedPath}`, {
      method: "PUT",
      headers: {
        Authorization: authHeader,
        "Content-Type": contentType,
      },
      body: Buffer.from(params.bytes),
    });

    if (!putRes.ok) {
      throw new Error(`PUT falhou (${putRes.status})`);
    }

    // Link de compartilhamento pela API OCS (se configurada)
    let shareUrl: string | null = null;
    if (ocsUrl) {
      const ocsRes = await fetch(ocsUrl, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "OCS-APIRequest": "true",
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          path: fullPath,
          shareType: "3", // link público somente leitura
          permissions: "1",
        }),
      });
      if (ocsRes.ok) {
        const json = (await ocsRes.json()) as {
          ocs?: { data?: { url?: string } };
        };
        shareUrl = json.ocs?.data?.url ?? null;
      }
    }

    return { ok: true, path: fullPath, shareUrl };
  } catch (err) {
    logger.error("Falha ao enviar arquivo ao Nextcloud", {
      fullPath,
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      pendingFallback: true,
      path: fullPath,
      error: "Nextcloud indisponível. Registro salvo como pendente de anexo.",
    };
  }
}
