import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/src/lib/supabase/admin";
import { sendInsuranceAlertsForOrganization } from "@/src/services/notifications.service";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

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
    const res = await sendInsuranceAlertsForOrganization({
      organizationId: org.id,
      exactMilestonesOnly: true,
    });
    results.push({ organizationId: org.id, ...res });
  }

  return NextResponse.json({ ok: true, results });
}
