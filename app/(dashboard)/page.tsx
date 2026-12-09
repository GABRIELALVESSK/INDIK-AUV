import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardList,
  CreditCard,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  getCurrentSessionContext,
  ROLE_LABELS,
} from "@/src/services/auth.service";
import { listCondominiums } from "@/src/services/condominium.service";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/src/components/ui/card";

export default async function DashboardHomePage() {
  const [session, condosResult] = await Promise.all([
    getCurrentSessionContext(),
    listCondominiums(),
  ]);

  const totalCondos = condosResult.data?.length ?? 0;
  const activeCondos =
    condosResult.data?.filter((item) => item.active).length ?? 0;

  const quickLinks = [
    {
      href: "/triagem",
      title: "Triagem do Malote",
      desc: "Lançar boletos, notas e recibos do dia",
      icon: ClipboardList,
    },
    {
      href: "/seguros",
      title: "Seguros e Apólices",
      desc: "Vigências, parcelas e PDFs no Nextcloud",
      icon: ShieldCheck,
    },
    {
      href: "/assembleias",
      title: "Assembleias",
      desc: "Calendário de AGO/AGE e prazos de edital",
      icon: CalendarDays,
    },
    {
      href: "/contas-a-pagar",
      title: "Contas a Pagar",
      desc: "Aprovações e baixas semanais/mensais",
      icon: CreditCard,
    },
    {
      href: "/expedicao",
      title: "Expedição PWA",
      desc: "Envios e baixa offline pelo celular",
      icon: Truck,
    },
    {
      href: "/condominios",
      title: "Condomínios",
      desc: `${activeCondos} ativos de ${totalCondos} cadastrados`,
      icon: Building2,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-1 border-b border-neutral-200 pb-5">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#ea4c00]">
          Painel Operacional
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-[#262626]">
          Olá, {session?.profile.full_name}
        </h1>
        <p className="text-sm text-neutral-500">
          Organização:{" "}
          <span className="font-medium text-[#4d4d4d]">
            {session?.organization.name}
          </span>{" "}
          · Perfil:{" "}
          <span className="font-medium text-[#ea4c00]">
            {session ? ROLE_LABELS[session.profile.role] : "-"}
          </span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="border-l-4 border-l-[#ea4c00]">
          <CardHeader className="pb-2">
            <CardDescription>Condomínios Ativos</CardDescription>
            <CardTitle className="text-3xl text-[#262626]">
              {activeCondos}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            Total de {totalCondos} cadastrados na organização
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-[#4d4d4d]">
          <CardHeader className="pb-2">
            <CardDescription>Segurança Multiempresa</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg text-[#262626]">
              <ShieldCheck className="h-5 w-5 text-[#ea4c00]" />
              RLS Ativo
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            Dados isolados por organização no Postgres
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-[#ea4c00]/60">
          <CardHeader className="pb-2">
            <CardDescription>Relatório Diário</CardDescription>
            <CardTitle className="text-lg text-[#262626]">
              18:00 (Brasília)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-neutral-500">
            Resumo automático da triagem enviado aos gestores
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#4d4d4d]">
          Acesso Rápido aos Módulos
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className="group rounded-xl border border-neutral-200 bg-white p-5 transition-all hover:border-[#ea4c00]/60 hover:bg-[#fff4ed]/40 hover:shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#fff4ed] text-[#ea4c00] transition-colors group-hover:bg-[#ea4c00] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-neutral-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#ea4c00]" />
                </div>
                <h3 className="mt-4 font-semibold text-[#262626]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs text-neutral-500">{item.desc}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
