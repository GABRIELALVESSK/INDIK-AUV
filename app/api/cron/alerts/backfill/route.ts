import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { verifyCronBearerAuth } from "@/src/lib/cron-auth";
import { getTodayIsoSaoPaulo } from "@/src/lib/alerts-resolver";
import { logger } from "@/src/lib/logger";
import { sendUnifiedAlertsForOrganization } from "@/src/services/notifications.service";

export async function POST(request: Request) {
  const authError = verifyCronBearerAuth(request);
  if (authError) return authError;

  const executedAt = new Date().toISOString();
  const dispatchDate = getTodayIsoSaoPaulo();

  const admin = createSupabaseAdminClient();
  const { data: orgs, error } = await admin
    .from("organizations")
    .select("id")
    .is("deleted_at", null);

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Erro ao listar organizações." },
      { status: 500 },
    );
  }

  const results = [];
  for (const org of orgs ?? []) {
    const res = await sendUnifiedAlertsForOrganization({
      organizationId: org.id,
      backfill: true,
    });
    results.push({ organizationId: org.id, ...res });
  }

  logger.info("Backfill de alertas executado", {
    executedAt,
    dispatchDate,
    organizations: results.length,
  });

  return NextResponse.json({
    ok: true,
    executedAt,
    dispatchDate,
    results,
  });
}
