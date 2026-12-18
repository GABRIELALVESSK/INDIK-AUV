"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  Home,
  KeyRound,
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
    href: "/certificados",
    label: "Certificados",
    icon: KeyRound,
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "IN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({
  organizationName,
  userName,
  role,
  roleLabel,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("indik-sidebar-collapsed");
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          "indik-sidebar-collapsed",
          next ? "1" : "0",
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const renderLinks = (opts?: { onNavigate?: () => void; compact?: boolean }) =>
    visibleItems.map((item) => {
      const Icon = item.icon;
      const active =
        item.href === "/"
          ? pathname === "/"
          : pathname.startsWith(item.href);
      const isCompact = opts?.compact ?? false;

      return (
        <Link
          key={item.href}
          href={item.href}
          prefetch={true}
          title={isCompact ? item.label : undefined}
          onClick={opts?.onNavigate}
          className={cn(
            "group relative flex items-center rounded-xl text-[13.5px] transition-all duration-150",
            isCompact ? "justify-center px-2 py-2.5" : "gap-3 px-3.5 py-2.5",
            active
              ? "bg-[#fff4ed] font-semibold text-slate-900 shadow-[inset_0_0_0_1px_rgba(234,76,0,0.12)]"
              : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
          )}
        >
          {/* Indicador vertical na lateral esquerda (estilo referência) */}
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-1/2 left-0 -translate-y-1/2 rounded-r-full transition-all duration-150",
              active
                ? "h-5 w-[3px] bg-[#ea4c00] opacity-100"
                : "h-3.5 w-[2.5px] bg-[#fb923c] opacity-0 group-hover:opacity-100",
            )}
          />

          <Icon
            className={cn(
              "h-[18px] w-[18px] shrink-0 transition-all duration-150",
              active
                ? "text-[#ea4c00]"
                : "text-slate-400 group-hover:scale-105 group-hover:text-[#ea4c00]",
            )}
          />
          {!isCompact && <span className="truncate">{item.label}</span>}
        </Link>
      );
    });

  const quickBottomItems = visibleItems.slice(0, 4);

  return (
    <div className="flex min-h-[100dvh] bg-white">
      {/* Sidebar Desktop (fixa na altura da tela para manter rodapé e botão minimizar sempre visíveis) */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 ease-out md:sticky md:top-0 md:flex md:h-dvh",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <div
          className={cn(
            "border-b border-slate-100 transition-all",
            collapsed ? "px-2.5 py-3.5" : "px-4 py-3.5",
          )}
        >
          <div
            className={cn(
              "flex items-center",
              collapsed ? "flex-col gap-2" : "justify-between gap-2",
            )}
          >
            <div className={cn("flex items-center", collapsed ? "justify-center" : "pl-1")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-indik.png"
                alt="Indik Assessoria Imobiliária"
                className={cn(
                  "w-auto object-contain transition-all duration-200",
                  collapsed ? "h-8" : "h-10",
                )}
              />
            </div>

            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? "Expandir barra lateral" : "Minimizar barra lateral"}
              aria-label={collapsed ? "Expandir barra lateral" : "Minimizar barra lateral"}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-500 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3.5">
          {renderLinks({ compact: collapsed })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          {!collapsed ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff4ed] text-xs font-bold text-[#ea4c00] ring-1 ring-orange-200/80">
                  {getInitials(userName)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {userName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {roleLabel}
                  </p>
                </div>
                <form action={logoutAction}>
                  <button
                    type="submit"
                    title="Sair"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-500 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <form action={logoutAction} className="flex justify-center">
              <button
                type="submit"
                title={`Sair (${userName})`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-500 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          )}

          {/* Botão Recolher/Expandir sidebar (estilo referência) */}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Expandir menu" : "Minimizar menu"}
            className={cn(
              "mt-2.5 flex w-full items-center rounded-xl border border-slate-200/70 bg-slate-50/50 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-[#ea4c00]/35 hover:bg-[#fff4ed] hover:text-[#ea4c00]",
              collapsed ? "justify-center px-2" : "justify-center gap-2 px-3",
            )}
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronsLeft className="h-4 w-4" />
                <span>Minimizar menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content (min-w-0 impede overflow horizontal em tabelas no mobile) */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Mobile Header fixo no topo */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-3.5 py-2.5 backdrop-blur md:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/90 text-slate-600 transition-colors active:bg-slate-100"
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
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {organizationName}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {userName} · {roleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {renderLinks({ onNavigate: () => setMobileOpen(false) })}
              </nav>
              <div className="safe-pb border-t border-slate-100 p-3">
                <form action={logoutAction}>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-10 w-full rounded-xl"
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
          className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur md:hidden"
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
                    "relative flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors",
                    active ? "text-[#ea4c00]" : "text-slate-500",
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 h-[2.5px] w-7 rounded-b-full bg-[#ea4c00]"
                    />
                  )}
                  <Icon className="h-5 w-5" />
                  <span className="max-w-full truncate px-1">{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium text-slate-500 active:text-[#ea4c00]"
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
