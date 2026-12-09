import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/src/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea4c00] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#ea4c00] text-white shadow-xs hover:bg-[#d14300] active:scale-[0.99]",
        secondary: "bg-neutral-100 text-[#4d4d4d] hover:bg-neutral-200",
        outline:
          "border border-neutral-200 bg-white text-[#4d4d4d] hover:border-[#ea4c00]/40 hover:bg-[#fff4ed] hover:text-[#ea4c00]",
        destructive: "bg-red-600 text-white hover:bg-red-700",
        ghost: "text-[#4d4d4d] hover:bg-[#fff4ed] hover:text-[#ea4c00]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
