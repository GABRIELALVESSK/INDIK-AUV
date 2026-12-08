import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const BACKOFF_MINUTES = [5, 15, 60, 60, 60];
const MAX_ATTEMPTS = 5;

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sendGmail(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail: string;
  to: string[];
  subject: string;
  html: string;
}) {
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
  if (!tokenRes.ok) throw new Error(await tokenRes.text());
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const encodedSubject = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`;
  const raw = toBase64Url(
    [
      `From: ${params.senderEmail}`,
      `To: ${params.to.join(", ")}`,
      `Subject: ${encodedSubject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=UTF-8",
      "",
      params.html,
    ].join("\r\n"),
  );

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
  if (!sendRes.ok) throw new Error(await sendRes.text());
}

Deno.serve(async () => {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const clientId = Deno.env.get("GMAIL_CLIENT_ID");
    const clientSecret = Deno.env.get("GMAIL_CLIENT_SECRET");
    const refreshToken = Deno.env.get("GMAIL_REFRESH_TOKEN");
    const senderEmail = Deno.env.get("GMAIL_SENDER_EMAIL");
    const isTestMode =
      Deno.env.get("GMAIL_TEST_MODE") === "true" ||
      !clientId ||
      !clientSecret ||
      !refreshToken ||
      !senderEmail;

    // Lote de até 20 itens prontos para envio
    const { data: items, error } = await supabase
      .from("notification_queue")
      .select("*")
      .eq("status", "pending")
      .lte("next_attempt_at", new Date().toISOString())
      .order("next_attempt_at", { ascending: true })
      .limit(20);

    if (error) throw error;

    let processed = 0;

    for (const item of items ?? []) {
      // Verifica limite diário da organização (padrão 400)
      const { data: settings } = await supabase
        .from("organization_settings")
        .select("daily_email_limit")
        .eq("organization_id", item.organization_id)
        .maybeSingle();

      const dailyLimit = settings?.daily_email_limit ?? 400;
      const startOfDay = new Date();
      startOfDay.setUTCHours(3, 0, 0, 0);

      const { count: sentToday } = await supabase
        .from("notification_log")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", item.organization_id)
        .gte("sent_at", startOfDay.toISOString());

      if ((sentToday ?? 0) >= dailyLimit) {
        // Adia para o próximo dia
        const tomorrow = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
        await supabase
          .from("notification_queue")
          .update({ next_attempt_at: tomorrow })
          .eq("id", item.id);
        continue;
      }

      try {
        const finalStatus = isTestMode ? "logged_test" : "sent";
        if (isTestMode) {
          console.log(
            JSON.stringify({
              mode: "GMAIL_TEST_MODE",
              queueId: item.id,
              to: item.target_emails,
              subject: item.subject,
            }),
          );
        } else {
          await sendGmail({
            clientId: clientId!,
            clientSecret: clientSecret!,
            refreshToken: refreshToken!,
            senderEmail: senderEmail!,
            to: item.target_emails,
            subject: item.subject,
            html: item.body_html,
          });
        }

        await supabase.from("notification_log").upsert(
          {
            organization_id: item.organization_id,
            rule_id: item.rule_id,
            entity_type: item.entity_type,
            entity_id: item.entity_id,
            days_before: item.days_before,
            recipients: item.target_emails,
            status: finalStatus,
          },
          {
            onConflict: "organization_id,rule_id,entity_type,entity_id,days_before",
            ignoreDuplicates: true,
          },
        );

        await supabase
          .from("notification_queue")
          .update({ status: finalStatus, attempts: item.attempts + 1 })
          .eq("id", item.id);

        processed += 1;
      } catch (err) {
        const nextAttempts = item.attempts + 1;
        const msg = err instanceof Error ? err.message : String(err);

        if (nextAttempts >= MAX_ATTEMPTS) {
          await supabase
            .from("notification_queue")
            .update({
              status: "failed",
              attempts: nextAttempts,
              last_error: msg,
            })
            .eq("id", item.id);
        } else {
          const delayMin = BACKOFF_MINUTES[nextAttempts - 1] ?? 60;
          const nextTry = new Date(Date.now() + delayMin * 60_000).toISOString();
          await supabase
            .from("notification_queue")
            .update({
              attempts: nextAttempts,
              next_attempt_at: nextTry,
              last_error: msg,
            })
            .eq("id", item.id);
        }
      }
    }

    return new Response(JSON.stringify({ ok: true, processed }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
