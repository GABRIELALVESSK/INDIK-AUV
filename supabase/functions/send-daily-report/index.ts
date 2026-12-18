import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

interface ReportRequest {
  organization_id?: string;
  report_date?: string;
  triggered_by?: "cron" | "manual";
  user_id?: string;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  boleto: "Boleto",
  nota: "Nota",
  boleto_nota: "Boleto e Nota",
  recibo: "Recibo",
  balancete: "Balancete",
  cota: "Cota",
  seguro: "Seguro",
  outro: "Outro",
};

function getTodaySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function formatDateBR(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function buildMimeMessage(params: {
  from: string;
  to: string[];
  subject: string;
  html: string;
}): string {
  const encodedSubject = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`;
  const lines = [
    `From: ${params.from}`,
    `To: ${params.to.join(", ")}`,
    `Subject: ${encodedSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    "",
    params.html,
  ];
  return toBase64Url(lines.join("\r\n"));
}

async function sendViaGmailApi(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail: string;
  to: string[];
  subject: string;
  html: string;
}): Promise<void> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      refresh_token: params.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw new Error(`Falha ao obter access_token do Gmail: ${body}`);
  }

  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const raw = buildMimeMessage({
    from: params.senderEmail,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });

  const sendRes = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    },
  );

  if (!sendRes.ok) {
    const body = await sendRes.text();
    throw new Error(`Falha ao enviar e-mail pela Gmail API: ${body}`);
  }
}

Deno.serve(async (req) => {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const payload = (await req.json().catch(() => ({}))) as ReportRequest;
    const reportDate = payload.report_date ?? getTodaySaoPaulo();
    const triggeredBy = payload.triggered_by ?? "cron";

    const orgQuery = supabase
      .from("organizations")
      .select("id, name")
      .is("deleted_at", null)
      .eq("active", true);

    if (payload.organization_id) {
      orgQuery.eq("id", payload.organization_id);
    }

    const { data: orgs, error: orgErr } = await orgQuery;
    if (orgErr) throw orgErr;

    const gmailClientId = Deno.env.get("GMAIL_CLIENT_ID");
    const gmailClientSecret = Deno.env.get("GMAIL_CLIENT_SECRET");
    const gmailRefreshToken = Deno.env.get("GMAIL_REFRESH_TOKEN");
    const gmailSenderEmail = Deno.env.get("GMAIL_SENDER_EMAIL");
    const isTestMode =
      Deno.env.get("GMAIL_TEST_MODE") === "true" ||
      !gmailClientId ||
      !gmailClientSecret ||
      !gmailRefreshToken ||
      !gmailSenderEmail;

    const results = [];

    for (const org of orgs ?? []) {
      if (triggeredBy === "cron") {
        const { data: existingRun } = await supabase
          .from("report_runs")
          .select("id")
          .eq("organization_id", org.id)
          .eq("report_date", reportDate)
          .eq("report_type", "daily_triage")
          .eq("triggered_by", "cron")
          .in("status", ["sent", "logged_test"])
          .maybeSingle();

        if (existingRun) {
          results.push({ organization_id: org.id, status: "already_sent" });
          continue;
        }
      }

      const { data: batch } = await supabase
        .from("triage_batches")
        .select("id")
        .eq("organization_id", org.id)
        .eq("batch_date", reportDate)
        .is("deleted_at", null)
        .maybeSingle();

      if (!batch) {
        results.push({ organization_id: org.id, status: "skipped_empty" });
        continue;
      }

      const { data: docs } = await supabase
        .from("documents")
        .select("type, due_date, amount, condominiums(name)")
        .eq("triage_batch_id", batch.id)
        .is("deleted_at", null)
        .order("due_date", { ascending: true });

      if (!docs || docs.length === 0) {
        results.push({ organization_id: org.id, status: "skipped_empty" });
        continue;
      }

      const [{ data: gestores }, { data: extras }] = await Promise.all([
        supabase
          .from("profiles")
          .select("email")
          .eq("organization_id", org.id)
          .eq("role", "gestor")
          .eq("active", true)
          .is("deleted_at", null),
        supabase
          .from("report_recipients")
          .select("*")
          .eq("organization_id", org.id)
          .eq("active", true)
          .is("deleted_at", null),
      ]);

      const recipientSet = new Set<string>();
      const dailyExtras = (extras ?? []).filter((e) => {
        const topics = (e as { topics?: string[] | null }).topics;
        return !topics || topics.includes("daily_triage");
      });
      if (dailyExtras.length > 0) {
        for (const e of dailyExtras) recipientSet.add(e.email.toLowerCase());
      } else {
        for (const g of gestores ?? []) recipientSet.add(g.email.toLowerCase());
      }
      const recipients = Array.from(recipientSet);

      const totalItems = docs.length;
      const totalAmount = docs.reduce((acc, d) => acc + Number(d.amount), 0);
      const formattedDate = formatDateBR(reportDate);
      const subject = `[Triagem Diária] ${org.name} — ${formattedDate} (${totalItems} itens)`;

      const rowsHtml = docs
        .map((d) => {
          const condoName =
            (d.condominiums as unknown as { name: string } | null)?.name ?? "-";
          return `<tr>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${condoName}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${DOC_TYPE_LABELS[d.type] ?? d.type}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;">${formatDateBR(d.due_date)}</td>
            <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right;">${formatBRL(Number(d.amount))}</td>
          </tr>`;
        })
        .join("");

      const html = `
        <div style="font-family:Arial,sans-serif;color:#0f172a;">
          <h2>Relatório Diário de Triagem — ${org.name}</h2>
          <p>Data: <strong>${formattedDate}</strong></p>
          <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="padding:8px;text-align:left;">Condomínio</th>
                <th style="padding:8px;text-align:left;">Tipo</th>
                <th style="padding:8px;text-align:left;">Vencimento</th>
                <th style="padding:8px;text-align:right;">Valor</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr style="background:#f8fafc;font-weight:bold;">
                <td colspan="2" style="padding:8px;">Total: ${totalItems} documentos</td>
                <td style="padding:8px;text-align:right;">Soma:</td>
                <td style="padding:8px;text-align:right;">${formatBRL(totalAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>`;

      if (recipients.length === 0) {
        await supabase.from("report_runs").insert({
          organization_id: org.id,
          report_date: reportDate,
          report_type: "daily_triage",
          recipients: [],
          total_items: totalItems,
          total_amount: totalAmount,
          triggered_by: triggeredBy,
          status: "failed",
          error_message: "Nenhum destinatário ativo configurado.",
          created_by: payload.user_id ?? null,
        });
        results.push({ organization_id: org.id, status: "failed_no_recipients" });
        continue;
      }

      if (isTestMode) {
        console.log(
          JSON.stringify({
            mode: "GMAIL_TEST_MODE",
            organization_id: org.id,
            to: recipients,
            subject,
            totalItems,
            totalAmount,
          }),
        );

        await supabase.from("report_runs").insert({
          organization_id: org.id,
          report_date: reportDate,
          report_type: "daily_triage",
          recipients,
          total_items: totalItems,
          total_amount: totalAmount,
          triggered_by: triggeredBy,
          status: "logged_test",
          created_by: payload.user_id ?? null,
        });
        results.push({ organization_id: org.id, status: "logged_test" });
        continue;
      }

      try {
        await sendViaGmailApi({
          clientId: gmailClientId!,
          clientSecret: gmailClientSecret!,
          refreshToken: gmailRefreshToken!,
          senderEmail: gmailSenderEmail!,
          to: recipients,
          subject,
          html,
        });

        await supabase.from("report_runs").insert({
          organization_id: org.id,
          report_date: reportDate,
          report_type: "daily_triage",
          recipients,
          total_items: totalItems,
          total_amount: totalAmount,
          triggered_by: triggeredBy,
          status: "sent",
          created_by: payload.user_id ?? null,
        });
        results.push({ organization_id: org.id, status: "sent" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await supabase.from("report_runs").insert({
          organization_id: org.id,
          report_date: reportDate,
          report_type: "daily_triage",
          recipients,
          total_items: totalItems,
          total_amount: totalAmount,
          triggered_by: triggeredBy,
          status: "failed",
          error_message: msg,
          created_by: payload.user_id ?? null,
        });
        results.push({ organization_id: org.id, status: "failed", error: msg });
      }
    }

    return new Response(JSON.stringify({ ok: true, results }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Erro em send-daily-report:", msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
