import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { sendReportInputSchema } from "@/src/schemas/report.schema";
import {
  buildDailyTriageReportHtml,
  getDailyTriageReportSummary,
} from "@/src/services/report.service";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { logger } from "@/src/lib/logger";

export async function POST(request: Request) {
  const session = await getCurrentSessionContext();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: "Sessão expirada. Faça login novamente." },
      { status: 401 },
    );
  }

  if (
    session.profile.role !== "admin" &&
    session.profile.role !== "gestor"
  ) {
    return NextResponse.json(
      { ok: false, error: "Apenas administradores e gestores podem enviar relatórios." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = sendReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." },
      { status: 400 },
    );
  }

  const summaryRes = await getDailyTriageReportSummary(parsed.data.report_date);
  if (!summaryRes.ok || !summaryRes.data) {
    return NextResponse.json(
      { ok: false, error: summaryRes.error ?? "Erro ao montar relatório." },
      { status: 400 },
    );
  }

  const summary = summaryRes.data;
  if (summary.totalItems === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: "Não há documentos lançados para esta data.",
      },
      { status: 400 },
    );
  }

  if (summary.recipients.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Nenhum destinatário ativo configurado (cadastre um gestor ou destinatário em Configurações).",
      },
      { status: 400 },
    );
  }

  const edgeUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-daily-report`;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (serviceRoleKey) {
    try {
      const edgeRes = await fetch(edgeUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          organization_id: session.organization.id,
          report_date: summary.reportDate,
          triggered_by: "manual",
          user_id: session.userId,
        }),
      });

      if (edgeRes.ok) {
        const data = await edgeRes.json();
        return NextResponse.json({
          ok: true,
          mode: "edge_function",
          data,
        });
      }
    } catch (err) {
      logger.warn("Edge Function indisponível; usando modo de log local", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Fallback local em modo de teste quando a Edge Function ainda não foi publicada
  const rendered = buildDailyTriageReportHtml({
    organizationName: summary.organizationName,
    reportDate: summary.reportDate,
    items: summary.items,
  });

  logger.info("Relatório diário registrado em modo de teste (Gmail não conectado)", {
    organizationId: session.organization.id,
    reportDate: summary.reportDate,
    recipients: summary.recipients,
    subject: rendered.subject,
    totalItems: rendered.totalItems,
    totalAmount: rendered.totalAmount,
  });

  const admin = createSupabaseAdminClient();
  const { error: insertErr } = await admin.from("report_runs").insert({
    organization_id: session.organization.id,
    report_date: summary.reportDate,
    report_type: "daily_triage",
    recipients: summary.recipients,
    total_items: rendered.totalItems,
    total_amount: rendered.totalAmount,
    triggered_by: "manual",
    status: "logged_test",
    created_by: session.userId,
  });

  if (insertErr) {
    logger.error("Erro ao gravar histórico de report_runs", {
      error: insertErr.message,
    });
    return NextResponse.json(
      { ok: false, error: "Não foi possível registrar o envio do relatório." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    mode: "logged_test",
    message:
      "Relatório registrado em modo de teste (conecte o Gmail OAuth2 para envio real).",
  });
}
