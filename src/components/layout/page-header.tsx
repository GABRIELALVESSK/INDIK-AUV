import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  title: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
}

export function PageHeader({
  title,
  description,
  icon: Icon,
  badge,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
      <div className="flex min-w-0 items-center gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff4ed] text-[#ea4c00] ring-1 ring-orange-200/70">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center rounded-full border border-orange-200/80 bg-[#fff4ed] px-2 py-0.5 text-[11px] font-semibold text-[#ea4c00]">
                {badge}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>

      <Link
        href="/"
        className="inline-flex h-8.5 w-fit shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-xs font-medium text-slate-600 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Visão Geral</span>
      </Link>
    </div>
  );
}
