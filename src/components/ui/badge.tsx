import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[11px] font-medium leading-none",
  {
    variants: {
      variant: {
        neutral:
          "border-[var(--border)] bg-[var(--muted)] text-[var(--muted-foreground)]",
        outline:
          "border-[var(--border)] bg-transparent text-[var(--foreground)]",
        ok: "border-[var(--status-ok)]/30 bg-[var(--status-ok)]/10 text-[var(--status-ok)]",
        warn: "border-[var(--status-warn)]/35 bg-[var(--status-warn)]/10 text-[var(--status-warn)]",
        error:
          "border-[var(--status-error)]/35 bg-[var(--status-error)]/10 text-[var(--status-error)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
