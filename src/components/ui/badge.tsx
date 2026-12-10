import * as React from "react";
import { cn } from "@/src/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "success" | "warning" | "muted" | "danger";
}

const variantMap: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-[#fff4ed] text-[#c2410c] border-[#fed7aa]",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-300",
  muted: "bg-neutral-100 text-neutral-600 border-neutral-200",
  danger: "bg-red-50 text-red-700 border-red-200",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        variantMap[variant],
        className,
      )}
      {...props}
    />
  );
}
