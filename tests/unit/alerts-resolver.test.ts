import { describe, expect, it } from "vitest";
import {
  addMonthsClampedIso,
  diffDaysIso,
  getTodayIsoSaoPaulo,
  groupAlertsByRecipient,
  resolveAssemblyNoticeAlerts,
  resolveDigitalCertificateAlerts,
  resolveInsuranceAlerts,
  resolveNextAgoAlerts,
  resolveSindicoMandateAlerts,
  type AlertAssemblyInput,
  type AlertCondoInput,
} from "@/src/lib/alerts-resolver";

describe("alert dates in America/Sao_Paulo", () => {
  it("respeita virada de dia entre UTC e America/Sao_Paulo", () => {
    // 01:30 UTC em 17/12 ainda é 22:30 do dia 16/12 em São Paulo
    const beforeMidnightSp = new Date("2026-12-17T01:30:00Z");
    expect(getTodayIsoSaoPaulo(beforeMidnightSp)).toBe("2026-12-16");

    // 03:00 UTC em 17/12 já é 00:00 do dia 17/12 em São Paulo
    const atMidnightSp = new Date("2026-12-17T03:00:00Z");
    expect(getTodayIsoSaoPaulo(atMidnightSp)).toBe("2026-12-17");
  });

  it("faz clamp de 1 mês de 31/03 para 28/02 (ano comum) e 29/02 (ano bissexto)", () => {
    expect(addMonthsClampedIso("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonthsClampedIso("2024-03-31", -1)).toBe("2024-02-29");
    expect(addMonthsClampedIso("2024-02-29", 12)).toBe("2025-02-28");
  });

  it("calcula diferença em dias sem deslocamento de fuso", () => {
    expect(diffDaysIso("2026-12-23", "2026-12-16")).toBe(7);
    expect(diffDaysIso("2026-12-09", "2026-12-16")).toBe(-7);
  });
});

describe("unified alert resolvers", () => {
  const condos: AlertCondoInput[] = [
    {
      id: "c1",
      name: "Cerejeira",
      active: true,
      noticeDays: 15,
      noticeDaysConfirmed: true,
      sindicoName: "Guilherme",
      sindicoTermEnd: "2026-12-09", // -7 dias em 2026-12-16
    },
    {
      id: "c2",
      name: "Aiuka",
      active: true,
      noticeDays: 8,
      noticeDaysConfirmed: false,
      sindicoName: "Cesar",
      sindicoTermEnd: "2027-01-30", // +45 dias em 2026-12-16
    },
  ];
  const condosById = new Map(condos.map((c) => [c.id, c]));

  it("dispara sindico_mandate nos marcos [45, 30, 15, 0, -7]", () => {
    const alerts = resolveSindicoMandateAlerts({
      condos,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({
      condominiumId: "c1",
      milestoneDays: -7,
      severity: "danger",
    });
    expect(alerts[1]).toMatchObject({
      condominiumId: "c2",
      milestoneDays: 45,
      severity: "warning",
    });
  });

  it("usa noticeDays de cada condomínio para calcular prazo de edital", () => {
    const assemblies: AlertAssemblyInput[] = [
      {
        id: "a1",
        condominiumId: "c1", // noticeDays = 15 -> edital em 2026-12-23 -> faltam 7d
        condominiumName: "Cerejeira",
        type: "AGO",
        assemblyDate: "2027-01-07",
        noticeDeadline: null,
        status: "agendada",
      },
      {
        id: "a2",
        condominiumId: "c2", // noticeDays = 8 -> edital em 2026-12-16 -> vence hoje (0d)
        condominiumName: "Aiuka",
        type: "AGE",
        assemblyDate: "2026-12-24",
        noticeDeadline: null,
        status: "agendada",
      },
    ];

    const alerts = resolveAssemblyNoticeAlerts({
      assemblies,
      condosById,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({ entityId: "a2", milestoneDays: 0 });
    expect(alerts[1]).toMatchObject({ entityId: "a1", milestoneDays: 7 });
  });

  it("calcula próxima AGO esperada com fallback de 12 meses quando não há mandato", () => {
    const assemblies: AlertAssemblyInput[] = [
      {
        id: "ago-old",
        condominiumId: "c2",
        condominiumName: "Aiuka",
        type: "AGO",
        assemblyDate: "2026-01-15", // +12m = 2027-01-15 (30d em 2026-12-16)
        noticeDeadline: "2026-01-05",
        status: "realizada",
      },
    ];

    const alerts = resolveNextAgoAlerts({
      condos,
      assemblies,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      condominiumId: "c2",
      targetDate: "2027-01-15",
      milestoneDays: 30,
    });
  });

  it("usa mandateEnd da última AGO realizada para mandatos de 12, 24 e 36 meses", () => {
    const assemblies12: AlertAssemblyInput[] = [
      {
        id: "ago-12",
        condominiumId: "c1",
        condominiumName: "Cerejeira",
        type: "AGO",
        assemblyDate: "2026-01-15",
        noticeDeadline: "2026-01-05",
        status: "realizada",
        mandateMonths: 12,
        mandateEnd: "2027-01-15", // 30d em 2026-12-16
      },
    ];
    const alerts12 = resolveNextAgoAlerts({
      condos,
      assemblies: assemblies12,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });
    expect(alerts12).toHaveLength(1);
    expect(alerts12[0]).toMatchObject({
      condominiumId: "c1",
      targetDate: "2027-01-15",
      milestoneDays: 30,
    });

    const assemblies24: AlertAssemblyInput[] = [
      {
        id: "ago-24",
        condominiumId: "c1",
        condominiumName: "Cerejeira",
        type: "AGO",
        assemblyDate: "2026-01-15",
        noticeDeadline: "2026-01-05",
        status: "realizada",
        mandateMonths: 24,
        mandateEnd: "2028-01-15",
      },
    ];
    // Em 2026-12-16 (11 meses depois), não deve disparar pois mandato é de 24m
    expect(
      resolveNextAgoAlerts({
        condos,
        assemblies: assemblies24,
        todayIso: "2026-12-16",
        mode: "dispatch",
      }),
    ).toHaveLength(0);
    // Em 2027-12-16 (faltam 30d para 2028-01-15), deve disparar
    const alerts24 = resolveNextAgoAlerts({
      condos,
      assemblies: assemblies24,
      todayIso: "2027-12-16",
      mode: "dispatch",
    });
    expect(alerts24).toHaveLength(1);
    expect(alerts24[0]).toMatchObject({
      condominiumId: "c1",
      targetDate: "2028-01-15",
      milestoneDays: 30,
    });

    const assemblies36: AlertAssemblyInput[] = [
      {
        id: "ago-36",
        condominiumId: "c2",
        condominiumName: "Aiuka",
        type: "AGO",
        assemblyDate: "2026-01-15",
        noticeDeadline: "2026-01-05",
        status: "realizada",
        mandateMonths: 36,
        mandateEnd: "2029-01-15",
      },
    ];
    const alerts36 = resolveNextAgoAlerts({
      condos,
      assemblies: assemblies36,
      todayIso: "2028-12-16", // faltam 30d para 2029-01-15
      mode: "dispatch",
    });
    expect(alerts36).toHaveLength(1);
    expect(alerts36[0]).toMatchObject({
      condominiumId: "c2",
      targetDate: "2029-01-15",
      milestoneDays: 30,
    });
  });

  it("retorna digital_certificate explicitamente como stub para Prioridade 2", () => {
    const stub = resolveDigitalCertificateAlerts();
    expect(stub.status).toBe("stub");
    expect(stub.items).toEqual([]);
  });

  it("consolida todos os alertas do dia em UM lote por destinatário", () => {
    const insurance = resolveInsuranceAlerts({
      policies: [
        {
          id: "p1",
          condominiumId: "c1",
          condominiumName: "Cerejeira",
          insurer: "Tokio Marine",
          policyNumber: "123",
          endDate: "2027-01-15", // 30d
        },
      ],
      todayIso: "2026-12-16",
      mode: "dispatch",
    });
    const mandate = resolveSindicoMandateAlerts({
      condos,
      todayIso: "2026-12-16",
      mode: "dispatch",
    });

    const batches = groupAlertsByRecipient([
      { item: insurance[0], recipients: ["gestor@indik.com.br"] },
      { item: mandate[0], recipients: ["gestor@indik.com.br"] },
    ]);

    expect(batches).toHaveLength(1);
    expect(batches[0].recipientEmail).toBe("gestor@indik.com.br");
    expect(batches[0].items).toHaveLength(2);
  });
});
