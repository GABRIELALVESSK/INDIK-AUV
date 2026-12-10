import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { sendReportInputSchema } from "@/src/schemas/report.schema";
import {
  buildDailyTriageReportHtml,
  getDailyTriageReportSummary,
} from "@/src/services/report.service";
import { closeTriageBatch } from "@/src/services/triage.service";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { logger } from "@/src/lib/logger";

function createSmtpTransporter() {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    return {
      from: process.env.SMTP_FROM?.trim() || gmailUser,
      transporter: nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      }),
    };
  }

  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (host && user && pass) {
    const port = Number(process.env.SMTP_PORT ?? "587");
    const secure =
      process.env.SMTP_SECURE === "true" || port === 465;
    return {
      from: process.env.SMTP_FROM?.trim() || user,
      transporter: nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      }),
    };
  }

  return null;
}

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
    session.profile.role !== "gestor" &&
    session.profile.role !== "operador"
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Seu perfil não tem permissão para enviar relatórios.",
      },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = sendReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos.",
      },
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

  const customRecipients = parsed.data.custom_email
    ? parsed.data.custom_email
        .split(/[,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];

  const targetRecipients =
    customRecipients.length > 0 ? customRecipients : summary.recipients;

  if (targetRecipients.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Informe um e-mail de destino ou cadastre um destinatário ativo em Configurações.",
      },
      { status: 400 },
    );
  }

  let effectiveBatchStatus = summary.batchStatus;
  let batchClosed = false;

  if (
    parsed.data.close_batch &&
    summary.batchId &&
    summary.batchStatus === "aberto"
  ) {
    const closeRes = await closeTriageBatch(summary.batchId);
    if (!closeRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            closeRes.error ??
            "Não foi possível fechar o lote antes de enviar o relatório.",
        },
        { status: 400 },
      );
    }
    effectiveBatchStatus = "fechado";
    batchClosed = true;
  }

  const rendered = buildDailyTriageReportHtml({
    organizationName: summary.organizationName,
    reportDate: summary.reportDate,
    items: summary.items,
    batchStatus: effectiveBatchStatus,
  });

  const admin = createSupabaseAdminClient();

  // 1) Envio real via SMTP / Gmail Senha de App (Nodemailer)
  const smtp = createSmtpTransporter();
  if (smtp) {
    try {
      await smtp.transporter.sendMail({
        from: smtp.from,
        to: targetRecipients.join(", "),
        subject: rendered.subject,
        html: rendered.html,
      });

      await admin.from("report_runs").insert({
        organization_id: session.organization.id,
        report_date: summary.reportDate,
        report_type: "daily_triage",
        recipients: targetRecipients,
        total_items: rendered.totalItems,
        total_amount: rendered.totalAmount,
        triggered_by: "manual",
        status: "sent",
        created_by: session.userId,
      });

      return NextResponse.json({
        ok: true,
        mode: "smtp",
        message: `Relatório enviado por e-mail para ${targetRecipients.join(", ")}.${batchClosed ? " Lote fechado e lançamentos marcados como tratados." : ""}`,
        recipients: targetRecipients,
        subject: rendered.subject,
        html: rendered.html,
        batchClosed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error("Erro ao enviar relatório via SMTP", {
        organizationId: session.organization.id,
        error: msg,
      });

      await admin.from("report_runs").insert({
        organization_id: session.organization.id,
        report_date: summary.reportDate,
        report_type: "daily_triage",
        recipients: targetRecipients,
        total_items: rendered.totalItems,
        total_amount: rendered.totalAmount,
        triggered_by: "manual",
        status: "failed",
        error_message: msg,
        created_by: session.userId,
      });

      return NextResponse.json(
        {
          ok: false,
          error: `Falha ao enviar via SMTP: ${msg}`,
        },
        { status: 500 },
      );
    }
  }

  // 2) Fallback: Edge Function (apenas quando não houver e-mail customizado)
  const edgeUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-daily-report`;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (serviceRoleKey && customRecipients.length === 0) {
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
          recipients: targetRecipients,
          subject: rendered.subject,
          html: rendered.html,
          batchClosed,
        });
      }
    } catch (err) {
      logger.warn("Edge Function indisponível; usando modo de teste local", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 3) Fallback local em modo de teste quando o e-mail ainda não foi conectado
  logger.info("Relatório diário gerado em modo de teste (e-mail ainda não conectado)", {
    organizationId: session.organization.id,
    reportDate: summary.reportDate,
    recipients: targetRecipients,
    subject: rendered.subject,
    totalItems: rendered.totalItems,
    totalAmount: rendered.totalAmount,
  });

  const { error: insertErr } = await admin.from("report_runs").insert({
    organization_id: session.organization.id,
    report_date: summary.reportDate,
    report_type: "daily_triage",
    recipients: targetRecipients,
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
    message: `Teste gerado para ${targetRecipients.join(", ")}.${batchClosed ? " Lote fechado e lançamentos marcados como tratados." : ""} Para disparo real na caixa de entrada, conecte GMAIL_USER e GMAIL_APP_PASSWORD no .env.local.`,
    recipients: targetRecipients,
    subject: rendered.subject,
    html: rendered.html,
    batchClosed,
  });
}
