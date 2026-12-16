import { beforeEach, describe, expect, it, vi } from "vitest";

interface DispatchMemRow {
  id: string;
  organization_id: string;
  alert_type: string;
  entity_id: string;
  due_date: string;
  dispatch_date: string;
  milestone_days: number;
  recipients: string[];
  fallback_used: boolean;
  status: "pending" | "sent" | "failed" | "logged_test";
  error_message: string | null;
}

const state = {
  orgName: "Administradora Matriz",
  rules: [] as Array<{
    event_type: string;
    days_before: number[];
    target_role: string;
    active: boolean;
  }>,
  condos: [] as Array<{
    id: string;
    name: string;
    active: boolean;
    notice_days: number;
    notice_days_confirmed: boolean;
    sindico_name: string | null;
    sindico_term_end: string | null;
  }>,
  policies: [] as Array<{
    id: string;
    condominium_id: string;
    insurer: string;
    policy_number: string;
    end_date: string;
    condominiums: { name: string; active: boolean };
  }>,
  assemblies: [] as Array<{
    id: string;
    condominium_id: string;
    type: "AGO" | "AGE";
    assembly_date: string;
    notice_deadline: string | null;
    status: "agendada" | "convocada" | "realizada" | "cancelada";
    condominiums: { name: string };
  }>,
  profiles: [] as Array<{
    email: string;
    role: string;
    active: boolean;
  }>,
  dispatches: [] as DispatchMemRow[],
  sentMails: [] as Array<{ to: string; subject: string; html: string }>,
  smtpConfigured: true,
};

function makeQuery(table: string) {
  const filters: Record<string, unknown> = {};
  const chain = {
    select: () => chain,
    eq: (col: string, val: unknown) => {
      filters[col] = val;
      return chain;
    },
    is: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => {
      if (table === "organizations") {
        return { data: { name: state.orgName }, error: null };
      }
      return { data: null, error: null };
    },
    update: (patch: Partial<DispatchMemRow>) => ({
      eq: async (_col: string, id: string) => {
        const row = state.dispatches.find((d) => d.id === id);
        if (row) Object.assign(row, patch);
        return { data: row ? [row] : [], error: null };
      },
    }),
    upsert: async (rows: DispatchMemRow[]) => {
      for (const r of rows) {
        const exists = state.dispatches.some(
          (d) =>
            d.organization_id === r.organization_id &&
            d.alert_type === r.alert_type &&
            d.entity_id === r.entity_id &&
            d.due_date === r.due_date &&
            d.milestone_days === r.milestone_days,
        );
        if (!exists) {
          state.dispatches.push({ ...r, id: `disp-${state.dispatches.length + 1}` });
        }
      }
      return { data: rows, error: null };
    },
    then: (resolve: (val: { data: unknown[]; error: null }) => void) => {
      let data: unknown[] = [];
      if (table === "notification_rules") data = state.rules;
      else if (table === "condominiums") data = state.condos;
      else if (table === "insurance_policies") data = state.policies;
      else if (table === "assemblies") data = state.assemblies;
      else if (table === "profiles") data = state.profiles;
      else if (table === "alert_dispatches") data = state.dispatches;
      resolve({ data, error: null });
    },
  };
  return chain;
}

vi.mock("@/src/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => makeQuery(table),
    rpc: async (
      fn: string,
      args: {
        p_organization_id: string;
        p_alert_type: string;
        p_entity_id: string;
        p_due_date: string;
        p_dispatch_date: string;
        p_milestone_days: number;
        p_recipients: string[];
        p_fallback_used: boolean;
      },
    ) => {
      if (fn !== "reserve_alert_dispatch") {
        return { data: null, error: { message: "Unknown RPC" } };
      }
      const existing = state.dispatches.find(
        (d) =>
          d.organization_id === args.p_organization_id &&
          d.alert_type === args.p_alert_type &&
          d.entity_id === args.p_entity_id &&
          d.due_date === args.p_due_date &&
          d.milestone_days === args.p_milestone_days,
      );
      if (!existing) {
        const id = `disp-${state.dispatches.length + 1}`;
        state.dispatches.push({
          id,
          organization_id: args.p_organization_id,
          alert_type: args.p_alert_type,
          entity_id: args.p_entity_id,
          due_date: args.p_due_date,
          dispatch_date: args.p_dispatch_date,
          milestone_days: args.p_milestone_days,
          recipients: args.p_recipients,
          fallback_used: args.p_fallback_used,
          status: "pending",
          error_message: null,
        });
        return { data: id, error: null };
      }
      if (existing.status === "failed") {
        existing.status = "pending";
        existing.error_message = null;
        existing.recipients = args.p_recipients;
        existing.fallback_used = args.p_fallback_used;
        existing.dispatch_date = args.p_dispatch_date;
        return { data: existing.id, error: null };
      }
      // sent ou pending recente -> retorna null (não duplica)
      return { data: null, error: null };
    },
  }),
}));

vi.mock("@/src/lib/mailer", () => ({
  createSmtpTransporter: () =>
    state.smtpConfigured
      ? {
          from: "no-reply@indik.com.br",
          transporter: {
            sendMail: async (mail: { to: string; subject: string; html: string }) => {
              state.sentMails.push(mail);
              return { messageId: "ok" };
            },
          },
        }
      : null,
}));

import { sendUnifiedAlertsForOrganization } from "@/src/services/notifications.service";

const ORG_ID = "11111111-1111-4111-8111-111111111111";

describe("sendUnifiedAlertsForOrganization", () => {
  beforeEach(() => {
    state.rules = [];
    state.condos = [];
    state.policies = [];
    state.assemblies = [];
    state.profiles = [{ email: "seguros@indik.com.br", role: "seguros", active: true }];
    state.dispatches = [];
    state.sentMails = [];
    state.smtpConfigured = true;
  });

  it("pula quando já existe disparo 'sent' no ciclo", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Tokio Marine",
        policy_number: "100",
        end_date: "2027-01-15", // 30d em 2026-12-16
        condominiums: { name: "Cerejeira", active: true },
      },
    ];
    state.dispatches = [
      {
        id: "disp-old",
        organization_id: ORG_ID,
        alert_type: "insurance_due",
        entity_id: "pol-1",
        due_date: "2027-01-15",
        dispatch_date: "2026-12-16",
        milestone_days: 30,
        recipients: ["seguros@indik.com.br"],
        fallback_used: false,
        status: "sent",
        error_message: null,
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.sentCount).toBe(0);
    expect(res.skippedCount).toBe(1);
    expect(state.sentMails).toHaveLength(0);
  });

  it("reprocessa disparo 'failed' e atualiza para 'sent'", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Tokio Marine",
        policy_number: "100",
        end_date: "2027-01-15",
        condominiums: { name: "Cerejeira", active: true },
      },
    ];
    state.dispatches = [
      {
        id: "disp-fail",
        organization_id: ORG_ID,
        alert_type: "insurance_due",
        entity_id: "pol-1",
        due_date: "2027-01-15",
        dispatch_date: "2026-12-16",
        milestone_days: 30,
        recipients: ["seguros@indik.com.br"],
        fallback_used: false,
        status: "failed",
        error_message: "Timeout SMTP",
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.ok).toBe(true);
    expect(res.sentCount).toBe(1);
    expect(state.sentMails).toHaveLength(1);
    expect(state.dispatches[0].status).toBe("sent");
    expect(state.dispatches[0].error_message).toBeNull();
  });

  it("usa fallback para gestor/admin quando target_role não tem usuário ativo", async () => {
    state.profiles = [{ email: "gestor@indik.com.br", role: "gestor", active: true }];
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Allianz",
        policy_number: "200",
        end_date: "2027-01-15",
        condominiums: { name: "Aiuka", active: true },
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.ok).toBe(true);
    expect(res.sentCount).toBe(1);
    expect(res.recipients).toEqual(["gestor@indik.com.br"]);
    expect(state.dispatches[0].fallback_used).toBe(true);
  });

  it("grava 'failed' com error_message quando não há destinatários nem fallback", async () => {
    state.profiles = [];
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Allianz",
        policy_number: "200",
        end_date: "2027-01-15",
        condominiums: { name: "Aiuka", active: true },
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.ok).toBe(false);
    expect(res.failedCount).toBe(1);
    expect(state.dispatches[0].status).toBe("failed");
    expect(state.dispatches[0].error_message).toContain("Nenhum destinatário");
  });

  it("duas execuções concorrentes não enviam e-mail duplicado", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Porto",
        policy_number: "300",
        end_date: "2027-01-15",
        condominiums: { name: "Mirante", active: true },
      },
    ];

    const [r1, r2] = await Promise.all([
      sendUnifiedAlertsForOrganization({
        organizationId: ORG_ID,
        todayIsoOverride: "2026-12-16",
      }),
      sendUnifiedAlertsForOrganization({
        organizationId: ORG_ID,
        todayIsoOverride: "2026-12-16",
      }),
    ]);

    expect(r1.sentCount + r2.sentCount).toBe(1);
    expect(r1.skippedCount + r2.skippedCount).toBe(1);
    expect(state.sentMails).toHaveLength(1);
  });

  it("ciclo novo (due_date diferente) volta a alertar mesmo após ciclo anterior 'sent'", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Tokio Marine",
        policy_number: "100",
        end_date: "2028-01-15", // apólice renovada!
        condominiums: { name: "Cerejeira", active: true },
      },
    ];
    state.dispatches = [
      {
        id: "disp-prev-cycle",
        organization_id: ORG_ID,
        alert_type: "insurance_due",
        entity_id: "pol-1",
        due_date: "2027-01-15",
        dispatch_date: "2026-12-16",
        milestone_days: 30,
        recipients: ["seguros@indik.com.br"],
        fallback_used: false,
        status: "sent",
        error_message: null,
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2027-12-16", // 30d antes de 2028-01-15
    });

    expect(res.sentCount).toBe(1);
    expect(state.dispatches).toHaveLength(2);
  });

  it("não envia quando atraso passa da janela de tolerância (> 3 dias)", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Tokio Marine",
        policy_number: "100",
        end_date: "2027-01-11", // 26 dias em 2026-12-16 -> atraso de 4d em relação ao marco 30
        condominiums: { name: "Cerejeira", active: true },
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.sentCount).toBe(0);
    expect(state.sentMails).toHaveLength(0);
  });

  it("envia quando atraso é de 1–2 dias dentro da janela de tolerância", async () => {
    state.policies = [
      {
        id: "pol-1",
        condominium_id: "c1",
        insurer: "Tokio Marine",
        policy_number: "100",
        end_date: "2027-01-13", // 28 dias em 2026-12-16 -> atraso de 2d em relação ao marco 30
        condominiums: { name: "Cerejeira", active: true },
      },
    ];

    const res = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(res.sentCount).toBe(1);
    expect(state.sentMails).toHaveLength(1);
    expect(state.dispatches[0].milestone_days).toBe(30);
  });

  it("backfill ignora mandato atingido há 2 dias (que ainda deve alertar normalmente) e marca como skipped mandato atingido há 10 dias", async () => {
    state.profiles = [{ email: "gestor@indik.com.br", role: "gestor", active: true }];
    state.condos = [
      {
        id: "c-2d",
        name: "Condo Marco 2d",
        active: true,
        notice_days: 10,
        notice_days_confirmed: true,
        sindico_name: "Ana",
        sindico_term_end: "2027-01-28", // 43 dias em 2026-12-16 -> marco 45 atingido há 2d (dentro da janela)
      },
      {
        id: "c-10d",
        name: "Condo Marco 10d",
        active: true,
        notice_days: 10,
        notice_days_confirmed: true,
        sindico_name: "Bruno",
        sindico_term_end: "2027-01-20", // 35 dias em 2026-12-16 -> marco 45 atingido há 10d (fora da janela)
      },
    ];

    const backfillRes = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      backfill: true,
      todayIsoOverride: "2026-12-16",
    });

    expect(backfillRes.ok).toBe(true);
    expect(backfillRes.backfilledCount).toBe(1);
    expect(state.sentMails).toHaveLength(0);
    expect(state.dispatches).toHaveLength(1);
    expect(state.dispatches[0]).toMatchObject({
      entity_id: "c-10d",
      milestone_days: 45,
      status: "skipped",
      error_message: "backfill",
    });

    // Em seguida, o envio normal deve alertar o mandato de 2 dias atrás normalmente
    const dispatchRes = await sendUnifiedAlertsForOrganization({
      organizationId: ORG_ID,
      todayIsoOverride: "2026-12-16",
    });

    expect(dispatchRes.ok).toBe(true);
    expect(dispatchRes.sentCount).toBe(1);
    expect(state.sentMails).toHaveLength(1);
    expect(
      state.dispatches.find((d) => d.entity_id === "c-2d")?.status,
    ).toBe("sent");
  });
});
