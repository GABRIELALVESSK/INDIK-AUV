import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { createSupabaseServerClient } from "@/src/lib/supabase/server";
import { createAssemblyCalendarEvent } from "@/src/lib/google-calendar";

const ALLOWED_ROLES = new Set(["admin", "gestor", "operador"]);

export async function POST(request: Request) {
  const session = await getCurrentSessionContext();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Sessão expirada." },
      { status: 401 },
    );
  }
  if (!ALLOWED_ROLES.has(session.profile.role)) {
    return NextResponse.json(
      { ok: false, error: "Sem permissão para agendar no Google Agenda." },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    assembly_id?: string;
    time?: string;
  };
  const assemblyId = String(body.assembly_id ?? "");
  if (!assemblyId) {
    return NextResponse.json(
      { ok: false, error: "Informe o ID da assembleia." },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: assembly, error: asmErr } = await supabase
    .from("assemblies")
    .select("id, type, assembly_date, meeting_mode, notes, condominiums(name)")
    .eq("id", assemblyId)
    .eq("organization_id", session.organization.id)
    .is("deleted_at", null)
    .single();

  if (asmErr || !assembly) {
    return NextResponse.json(
      { ok: false, error: "Assembleia não encontrada." },
      { status: 404 },
    );
  }

  const condoName =
    (assembly.condominiums as unknown as { name: string } | null)?.name ??
    "Condomínio";
  const timeMatch = assembly.notes?.match(/\[HORA:(\d{2}:\d{2})\]/);
  const startTime = body.time || timeMatch?.[1] || "19:00";

  const calRes = await createAssemblyCalendarEvent({
    assemblyId: assembly.id,
    condominiumName: condoName,
    assemblyType: assembly.type,
    dateIso: assembly.assembly_date,
    startTime,
    meetingMode: assembly.meeting_mode ?? "presencial",
    description: assembly.notes,
  });

  if (!calRes.ok) {
    return NextResponse.json(
      {
        ok: false,
        notConfigured: calRes.notConfigured ?? false,
        error: calRes.error ?? "Erro ao criar evento no Google Agenda.",
      },
      { status: calRes.notConfigured ? 503 : 502 },
    );
  }

  const { error: updErr } = await supabase
    .from("assemblies")
    .update({
      google_calendar_event_id: calRes.eventId ?? null,
      google_calendar_event_url: calRes.htmlLink ?? null,
      meet_url: calRes.meetUrl ?? null,
    })
    .eq("id", assembly.id)
    .eq("organization_id", session.organization.id);

  if (updErr) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Evento criado no Google Agenda, mas falhou ao salvar no banco (aplique a migration 00014).",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    eventId: calRes.eventId ?? null,
    htmlLink: calRes.htmlLink ?? null,
    meetUrl: calRes.meetUrl ?? null,
    message: calRes.meetUrl
      ? "Evento criado na agenda INDIC com sala do Google Meet."
      : "Evento criado na agenda INDIC.",
  });
}
