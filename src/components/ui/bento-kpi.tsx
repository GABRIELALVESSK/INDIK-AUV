import type { LucideIcon } from "lucide-react";

export interface BentoKpiItem {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: "orange" | "amber" | "emerald" | "red" | "slate";
  progressPct?: number;
}

const TONE_CLASSES: Record<
  NonNullable<BentoKpiItem["tone"]>,
  { iconBg: string; hintText: string; bar: string }
> = {
  orange: {
    iconBg: "bg-[#fff4ed] text-[#ea4c00] ring-orange-200/70",
    hintText: "text-[#ea4c00]",
    bar: "bg-gradient-to-r from-[#ea4c00] to-[#fb923c]",
  },
  amber: {
    iconBg: "bg-amber-50 text-amber-600 ring-amber-200/70",
    hintText: "text-amber-600",
    bar: "bg-amber-500",
  },
  emerald: {
    iconBg: "bg-emerald-50 text-emerald-600 ring-emerald-200/70",
    hintText: "text-emerald-600",
    bar: "bg-emerald-500",
  },
  red: {
    iconBg: "bg-red-50 text-red-600 ring-red-200/70",
    hintText: "text-red-600",
    bar: "bg-red-500",
  },
  slate: {
    iconBg: "bg-slate-100 text-slate-700 ring-slate-200/80",
    hintText: "text-slate-500",
    bar: "bg-slate-400",
  },
};

export function BentoKpiGrid({
  items,
  columns = 4,
}: {
  items: BentoKpiItem[];
  columns?: 3 | 4;
}) {
  const gridCols =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : "grid-cols-2 lg:grid-cols-4";

  return (
    <div className={`grid gap-3 sm:gap-4 ${gridCols}`}>
      {items.map((item) => {
        const Icon = item.icon;
        const tone = TONE_CLASSES[item.tone ?? "orange"];
        return (
          <div
            key={item.label}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-500">
                  {item.label}
                </p>
                <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-2xl">
                  {item.value}
                </div>
              </div>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.iconBg}`}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>

            {typeof item.progressPct === "number" ? (
              <div className="mt-3 space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, item.progressPct))}%`,
                    }}
                    className={`h-full rounded-full transition-all ${tone.bar}`}
                  />
                </div>
                {item.hint && (
                  <p className={`truncate text-[11px] font-medium ${tone.hintText}`}>
                    {item.hint}
                  </p>
                )}
              </div>
            ) : (
              item.hint && (
                <p
                  className={`mt-2.5 truncate text-[11px] font-medium ${tone.hintText}`}
                >
                  {item.hint}
                </p>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
