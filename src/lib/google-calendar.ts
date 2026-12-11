import { logger } from "@/src/lib/logger";

export interface CalendarEventResult {
  ok: boolean;
  notConfigured?: boolean;
  eventId?: string;
  htmlLink?: string | null;
  meetUrl?: string | null;
  error?: string;
}

function getGoogleCalendarConfig() {
  const clientId =
    process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim() ||
    process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret =
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() ||
    process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken =
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN?.trim() ||
    process.env.GMAIL_REFRESH_TOKEN?.trim();
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  const calendarName = process.env.GOOGLE_CALENDAR_NAME?.trim() || "INDIK";

  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }
  return { clientId, clientSecret, refreshToken, calendarId, calendarName };
}

async function getAccessToken(config: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Falha ao renovar token Google (${res.status}): ${body}`);
  }

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error("Token de acesso do Google não retornado.");
  }
  return json.access_token;
}

async function resolveCalendarId(
  accessToken: string,
  preferredId: string | undefined,
  calendarName: string,
): Promise<string> {
  if (preferredId) return preferredId;

  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=writer",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!res.ok) {
    throw new Error(`Erro ao listar agendas do Google (${res.status}).`);
  }

  const json = (await res.json()) as {
    items?: Array<{ id?: string; summary?: string }>;
  };

  const match = json.items?.find(
    (c) => c.summary?.trim().toLowerCase() === calendarName.trim().toLowerCase(),
  );
  if (match?.id) return match.id;

  throw new Error(
    `Agenda "${calendarName}" não encontrada na conta Google conectada.`,
  );
}

function addHoursToIsoTime(dateIso: string, timeHHMM: string, hours: number): {
  startDateTime: string;
  endDateTime: string;
} {
  const [y, m, d] = dateIso.split("-").map(Number);
  const [hh, mm] = (timeHHMM || "19:00").split(":").map(Number);
  const startUtc = new Date(Date.UTC(y, m - 1, d, (hh || 19) + 3, mm || 0, 0));
  const endUtc = new Date(startUtc.getTime() + hours * 3600 * 1000);

  const fmt = (dt: Date) => {
    const sp = new Date(dt.getTime() - 3 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${sp.getUTCFullYear()}-${pad(sp.getUTCMonth() + 1)}-${pad(sp.getUTCDate())}T${pad(sp.getUTCHours())}:${pad(sp.getUTCMinutes())}:00-03:00`;
  };

  return {
    startDateTime: fmt(startUtc),
    endDateTime: fmt(endUtc),
  };
}

export async function createAssemblyCalendarEvent(params: {
  assemblyId: string;
  condominiumName: string;
  assemblyType: string;
  dateIso: string;
  startTime: string;
  meetingMode: "presencial" | "online";
  description?: string | null;
}): Promise<CalendarEventResult> {
  const config = getGoogleCalendarConfig();
  if (!config) {
    return {
      ok: false,
      notConfigured: true,
      error:
        "Google Agenda não configurado (faltam GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET e GOOGLE_CALENDAR_REFRESH_TOKEN).",
    };
  }

  try {
    const accessToken = await getAccessToken(config);
    const calendarId = await resolveCalendarId(
      accessToken,
      config.calendarId,
      config.calendarName,
    );

    const { startDateTime, endDateTime } = addHoursToIsoTime(
      params.dateIso,
      params.startTime,
      2,
    );

    const payload: Record<string, unknown> = {
      summary: `${params.assemblyType} - ${params.condominiumName}`,
      description: [
        `Assembleia ${params.assemblyType} — ${params.condominiumName}`,
        `Modalidade: ${params.meetingMode === "online" ? "Online (Google Meet)" : "Presencial"}`,
        params.description ? `Observações: ${params.description}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      start: {
        dateTime: startDateTime,
        timeZone: "America/Sao_Paulo",
      },
      end: {
        dateTime: endDateTime,
        timeZone: "America/Sao_Paulo",
      },
    };

    if (params.meetingMode === "online") {
      payload.conferenceData = {
        createRequest: {
          requestId: `indik-${params.assemblyId}-${Date.now()}`,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      };
    }

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google Calendar API (${res.status}): ${errText}`);
    }

    const created = (await res.json()) as {
      id?: string;
      htmlLink?: string;
      hangoutLink?: string;
      conferenceData?: {
        entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
      };
    };

    const meetUrl =
      created.hangoutLink ??
      created.conferenceData?.entryPoints?.find(
        (ep) => ep.entryPointType === "video",
      )?.uri ??
      null;

    return {
      ok: true,
      eventId: created.id,
      htmlLink: created.htmlLink ?? null,
      meetUrl,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("Erro ao criar evento no Google Agenda", {
      assemblyId: params.assemblyId,
      error: message,
    });
    return { ok: false, error: message };
  }
}
