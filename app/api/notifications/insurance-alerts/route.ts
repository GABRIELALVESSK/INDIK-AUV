import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/src/services/auth.service";
import { sendInsuranceAlertsForOrganization } from "@/src/services/notifications.service";

const ALLOWED_ROLES = new Set(["admin", "gestor", "seguros"]);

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
      { ok: false, error: "Sem permissão para disparar avisos de seguro." },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    custom_email?: string;
  };

  const result = await sendInsuranceAlertsForOrganization({
    organizationId: session.organization.id,
    customEmail: body.custom_email,
  });

  if (!result.ok) {
    return NextResponse.json(result, {
      status: result.error?.includes("não configurado") ? 503 : 400,
    });
  }

  return NextResponse.json(result);
}
