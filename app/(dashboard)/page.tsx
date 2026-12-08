import Link from "next/link";
import { Building2, ShieldCheck } from "lucide-react";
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
import { Button } from "@/src/components/ui/button";

export default async function DashboardHomePage() {
  const session = await getCurrentSessionContext();
  const condosResult = await listCondominiums();
  const totalCondos = condosResult.data?.length ?? 0;
  const activeCondos =
    condosResult.data?.filter((item) => item.active).length ?? 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Visão Geral
        </h1>
        <p className="text-sm text-slate-500">
          Bem-vindo, {session?.profile.full_name}. Organização ativa:{" "}
          <span className="font-medium text-slate-700">
            {session?.organization.name}
          </span>
          .
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Condomínios Cadastrados</CardDescription>
            <CardTitle className="text-3xl">{totalCondos}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {activeCondos} ativos na organização
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Seu Perfil</CardDescription>
            <CardTitle className="flex items-center gap-2 text-xl">
              <ShieldCheck className="h-5 w-5 text-slate-700" />
              {session ? ROLE_LABELS[session.profile.role] : "-"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Isolamento multiempresa ativo via RLS no Postgres
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Acesso Rápido</CardDescription>
            <CardTitle className="text-xl">Condomínios</CardTitle>
          </CardHeader>
          <CardContent>
            <Link href="/condominios">
              <Button size="sm" className="w-full">
                <Building2 className="h-4 w-4" />
                Gerenciar Condomínios
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
