import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { verifyCronBearerAuth } from "@/src/lib/cron-auth";
import { sendUnifiedAlertsForOrganization } from "@/src/services/notifications.service";

export async function GET(request: Request) {
  const authError = verifyCronBearerAuth(request);
  if (authError) return authError;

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
    });
    results.push({ organizationId: org.id, ...res });
  }

  return NextResponse.json({
    ok: true,
    executedAt: new Date().toISOString(),
    results,
  });
}
