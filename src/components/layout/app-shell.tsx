"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileBarChart,
  FileSpreadsheet,
  Home,
  LogOut,
  PackageCheck,
  Settings,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { AppRole } from "@/src/lib/database.types";
import { cn } from "@/src/lib/utils";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { logoutAction } from "@/app/(auth)/login/actions";

interface AppShellProps {
  organizationName: string;
  userName: string;
  role: AppRole;
  roleLabel: string;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
  ready: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Visão Geral",
    icon: Home,
    roles: ["admin", "gestor", "operador", "seguros", "entregador"],
    ready: true,
  },
  {
    href: "/condominios",
    label: "Condomínios",
    icon: Building2,
    roles: ["admin", "gestor", "operador", "seguros"],
    ready: true,
  },
  {
    href: "/triagem",
    label: "Triagem",
    icon: ClipboardList,
    roles: ["admin", "gestor", "operador"],
    ready: true,
  },
  {
    href: "/seguros",
    label: "Seguros",
    icon: ShieldCheck,
    roles: ["admin", "gestor", "seguros"],
    ready: true,
  },
  {
    href: "/cotas",
    label: "Cotas",
    icon: FileSpreadsheet,
    roles: ["admin", "gestor", "operador"],
    ready: true,
  },
  {
    href: "/balancetes",
    label: "Balancetes",
    icon: FileBarChart,
    roles: ["admin", "gestor", "operador"],
    ready: true,
  },
  {
    href: "/assembleias",
    label: "Assembleias",
    icon: CalendarDays,
    roles: ["admin", "gestor", "operador"],
    ready: true,
  },
  {
    href: "/contas-a-pagar",
    label: "Contas a Pagar",
    icon: CreditCard,
    roles: ["admin", "gestor"],
    ready: true,
  },
  {
    href: "/expedicao",
    label: "Expedição",
    icon: Truck,
    roles: ["admin", "gestor", "operador", "entregador"],
    ready: true,
  },
  {
    href: "/relatorios",
    label: "Relatórios",
    icon: PackageCheck,
    roles: ["admin", "gestor"],
    ready: true,
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    roles: ["admin"],
    ready: true,
  },
];

export function AppShell({
  organizationName,
  userName,
  role,
  roleLabel,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="border-b border-slate-200 px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Organização
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
            {organizationName}
          </p>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            if (!item.ready) {
              return (
                <div
                  key={item.href}
                  className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-slate-400"
                  title="Disponível nas próximas fases"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  <span className="text-[10px] uppercase tracking-wide">
                    Em breve
                  </span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-100",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">
                {userName}
              </p>
            </div>
            <Badge>{roleLabel}</Badge>
          </div>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="w-full"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </Button>
          </form>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {organizationName}
            </p>
            <p className="text-xs text-slate-500">
              {userName} · {roleLabel}
            </p>
          </div>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              Sair
            </Button>
          </form>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
