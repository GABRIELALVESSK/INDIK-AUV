import { Info } from "lucide-react";

export function LimitNotice({
  count,
  limit = 500,
}: {
  count: number;
  limit?: number;
}) {
  if (count < limit) return null;

  return (
    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-800">
      <Info className="h-4 w-4 shrink-0 text-amber-600" />
      <span>
        Exibindo os {limit} mais recentes. Use os filtros ou busca para localizar registros específicos.
      </span>
    </div>
  );
}
