"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ClipboardList,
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
    roles: ["admin", "gestor"],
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

  const quickBottomItems = visibleItems.slice(0, 4);

  return (
    <div className="flex min-h-[100dvh] bg-white">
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
          <div className="mt-3 rounded-lg border border-[#fed7aa]/70 bg-[#fff4ed] px-3 py-2 text-center">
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

      {/* Main Content (min-w-0 impede overflow horizontal em tabelas no mobile) */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Barra superior de destaque laranja sutil */}
        <div className="h-1 w-full shrink-0 bg-gradient-to-r from-[#ea4c00] via-[#ff6a1a] to-[#ea4c00]" />

        {/* Mobile Header fixo no topo */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-neutral-200 bg-white/95 px-3.5 py-2.5 backdrop-blur md:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 text-[#4d4d4d] active:bg-neutral-100"
              aria-label="Abrir menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-indik.png"
              alt="Indik"
              className="h-7 w-auto object-contain"
            />
          </div>
          <Badge>{roleLabel}</Badge>
        </header>

        {/* Mobile Drawer Overlay */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#262626]">
                    {organizationName}
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {userName} · {roleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {renderLinks(() => setMobileOpen(false))}
              </nav>
              <div className="safe-pb border-t border-neutral-200 p-3">
                <form action={logoutAction}>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-10 w-full"
                  >
                    <LogOut className="h-4 w-4" />
                    Sair ({userName})
                  </Button>
                </form>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 bg-white px-3.5 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8 lg:px-8">
          {children}
        </main>

        {/* Barra de Navegação Inferior Mobile */}
        <nav
          aria-label="Navegação rápida"
          className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 backdrop-blur md:hidden"
        >
          <div className="grid grid-cols-5">
            {quickBottomItems.map((item) => {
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
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors",
                    active ? "text-[#ea4c00]" : "text-neutral-500",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="max-w-full truncate px-1">{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium text-neutral-500 active:text-[#ea4c00]"
            >
              <Menu className="h-5 w-5" />
              <span>Mais</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
