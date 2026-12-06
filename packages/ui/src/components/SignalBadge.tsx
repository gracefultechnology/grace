import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn.ts";

export type SignalBadgeTone = "signal" | "ok" | "warn" | "info" | "destructive" | "lavender" | "neutral";

export type SignalBadgeSize = "sm" | "md";

const signalBadgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full font-sans font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        signal: "bg-signal text-signal-foreground",
        ok: "bg-ok-soft text-ok",
        warn: "bg-warn-soft text-warn",
        info: "bg-info-soft text-info",
        destructive: "bg-destructive-soft text-destructive",
        lavender: "bg-lavender-soft text-primary",
        neutral: "bg-surface-subtle text-foreground",
      },
      size: {
        sm: "px-2.5 py-0.5 text-detail leading-5",
        md: "px-3.5 py-1 text-caption leading-5",
      },
    },
    defaultVariants: {
      tone: "neutral",
      size: "md",
    },
  },
);

export type SignalBadgeProps = ComponentProps<"span"> &
  VariantProps<typeof signalBadgeVariants> & {
    /** Semantic status tone from the unified Grace token palette. */
    tone?: SignalBadgeTone;
    /** Pill size: `sm` for compact mobile badges and counts, `md` for tablet headers and rows. */
    size?: SignalBadgeSize;
    /** Optional leading icon displayed before the pill label. */
    icon?: ReactNode;
    /** Renders a small leading dot matching the semantic text ink for live indicators. */
    dot?: boolean;
  };

/**
 * Semantic status pill backed exclusively by the unified `@repo/design-system` status tokens.
 * Uses chartreuse `signal` for live cues and soft tinted surfaces for status, warning, info,
 * destructive, lavender, and neutral badges; never uses `stop-ink`.
 * @design packages/design-system/design.md
 */
export function SignalBadge({ tone = "neutral", size = "md", icon, dot = false, className, children, ...props }: SignalBadgeProps) {
  return (
    <span className={cn(signalBadgeVariants({ tone, size }), className)} {...props}>
      {dot && <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />}
      {icon ? <span aria-hidden className="inline-flex shrink-0 items-center">{icon}</span> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}
