"use client";

import { Printer, X } from "lucide-react";
import { Button } from "@/src/components/ui/button";

export function PrintReportBar({ reportDate }: { reportDate: string }) {
  return (
    <div className="print:hidden sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur">
      <div className="text-sm font-medium text-slate-700">
        Pré-visualização para PDF / Impressão — Triagem {reportDate}
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Salvar em PDF / Imprimir
        </Button>
        <Button variant="outline" onClick={() => window.close()}>
          <X className="h-4 w-4" />
          Fechar
        </Button>
      </div>
    </div>
  );
}
