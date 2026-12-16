"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: 5 | 10 | 15;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: 5 | 10 | 15) => void;
}

export function PaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-2">
        <span>Mostrar</span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
          {([5, 10, 15] as const).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => {
                onPageSizeChange(size);
                onPageChange(1);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                pageSize === size
                  ? "bg-gradient-to-r from-[#ea4c00] to-[#f97316] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {size}
            </button>
          ))}
        </div>
        <span className="text-slate-400">por página</span>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-slate-500 tabular-nums">
          {totalItems === 0
            ? "0 registros"
            : `${startIndex + 1}–${Math.min(startIndex + pageSize, totalItems)} de ${totalItems}`}
        </span>
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00] disabled:opacity-40"
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 font-medium text-slate-700 tabular-nums">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00] disabled:opacity-40"
            aria-label="Próxima página"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
