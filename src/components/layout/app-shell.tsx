"use client";

import { useState } from "react";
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
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  Truck,
  X,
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
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Visão Geral",
    icon: Home,
    roles: ["admin", "gestor", "operador", "seguros", "entregador"],
  },
  {
    href: "/condominios",
    label: "Condomínios",
    icon: Building2,
    roles: ["admin", "gestor", "operador", "seguros"],
  },
  {
    href: "/triagem",
    label: "Triagem",
    icon: ClipboardList,
    roles: ["admin", "gestor", "operador"],
  },
  {
    href: "/seguros",
    label: "Seguros",
    icon: ShieldCheck,
    roles: ["admin", "gestor", "seguros"],
  },
  {
    href: "/cotas",
    label: "Cotas",
    icon: FileSpreadsheet,
    roles: ["admin", "gestor", "operador"],
  },
  {
    href: "/balancetes",
    label: "Balancetes",
    icon: FileBarChart,
    roles: ["admin", "gestor", "operador"],
  },
  {
    href: "/assembleias",
    label: "Assembleias",
    icon: CalendarDays,
    roles: ["admin", "gestor", "operador"],
  },
  {
    href: "/contas-a-pagar",
    label: "Contas a Pagar",
    icon: CreditCard,
    roles: ["admin", "gestor"],
  },
  {
    href: "/expedicao",
    label: "Expedição",
    icon: Truck,
    roles: ["admin", "gestor", "operador", "entregador"],
  },
  {
    href: "/relatorios",
    label: "Relatórios",
    icon: PackageCheck,
    roles: ["admin", "gestor"],
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    roles: ["admin"],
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

  const renderLinks = (onNavigate?: () => void) =>
    visibleItems.map((item) => {
      const Icon = item.icon;
      const active =
        item.href === "/"
          ? pathname === "/"
          : pathname.startsWith(item.href);

      return (
        <Link
          key={item.href}
          href={item.href}
          prefetch={true}
          onClick={onNavigate}
          className={cn(
            "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
            active
              ? "bg-[#ea4c00] text-white shadow-xs"
              : "text-[#4d4d4d] hover:bg-[#fff4ed] hover:text-[#ea4c00]",
          )}
        >
          <Icon
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              active
                ? "text-white"
                : "text-neutral-400 group-hover:text-[#ea4c00]",
            )}
          />
          {item.label}
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen bg-white">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-neutral-200 bg-white md:flex">
        <div className="border-b border-neutral-200 px-5 py-4">
          <div className="flex items-center justify-center py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-indik.png"
              alt="Indik Assessoria Imobiliária"
              className="h-12 w-auto object-contain"
            />
          </div>
          <div className="mt-3 rounded-lg bg-[#fff4ed] px-3 py-2 text-center border border-[#fed7aa]/70">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#ea4c00]">
              Organização Ativa
            </p>
            <p className="truncate text-xs font-semibold text-[#4d4d4d]">
              {organizationName}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {renderLinks()}
        </nav>

        <div className="border-t border-neutral-200 bg-neutral-50/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#262626]">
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

      {/* Main Content */}
      <div className="flex flex-1 flex-col bg-white">
        {/* Barra superior de destaque laranja sutil */}
        <div className="h-1 w-full bg-gradient-to-r from-[#ea4c00] via-[#ff6a1a] to-[#ea4c00]" />

        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg border border-neutral-200 p-2 text-[#4d4d4d]"
              aria-label="Abrir menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-indik.png"
              alt="Indik"
              className="h-8 w-auto object-contain"
            />
          </div>
          <Badge>{roleLabel}</Badge>
        </header>

        {mobileOpen && (
          <div className="border-b border-neutral-200 bg-white p-3 md:hidden">
            <nav className="space-y-1">{renderLinks(() => setMobileOpen(false))}</nav>
            <div className="mt-3 border-t border-neutral-200 pt-3">
              <form action={logoutAction}>
                <Button type="submit" variant="outline" size="sm" className="w-full">
                  <LogOut className="h-3.5 w-3.5" />
                  Sair ({userName})
                </Button>
              </form>
            </div>
          </div>
        )}

        <main className="flex-1 bg-white p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
