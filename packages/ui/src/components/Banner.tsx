import type { ComponentProps, ReactNode } from "react";
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";

const banner = cva("box-border flex items-center", {
  variants: {
    tone: {
      dark: "min-h-[92px] gap-5 rounded-row bg-primary px-[22px] py-4 shadow-raised",
      system: "min-h-[92px] gap-5 rounded-row bg-bubble-system px-[22px] py-4",
    },
  },
});

const tile = cva("flex flex-none items-center justify-center", {
  variants: {
    tone: {
      dark: "size-[52px] rounded-tile bg-primary-foreground/14 text-primary-foreground",
      system: "size-[52px] rounded-tile bg-card text-chrome",
    },
  },
});

export type BannerTone = "dark" | "system";

export type BannerProps = Omit<ComponentProps<"div">, "title"> & {
  /** The mark in the tile at the start: a bell for a reminder, Wi-Fi off. */
  icon: ReactNode;
  /** What it is about, in bold. */
  title: string;
  /** One line under the title. */
  line?: string;
  /** `dark`, for what needs her: sign in again, connect email (prototype `.acban`); `system` (grey), for how the tablet is: no internet. */
  tone?: BannerTone;
  /** The banner's buttons at its end: one prominent, or a `BannerButton` on a dark or `system` banner. */
  actions?: ReactNode;
  /** Puts it away for now: a round ✕ after the actions. */
  onDismiss?: () => void;
  /** The ✕'s accessible name. */
  dismissLabel?: string;
};

/**
 * A notice inside an app window, above what it is about (prototype `acBan()`).
 * @model spec/app/surface.md
 * @design packages/design-system/design.md#windows
 */
export function Banner({ icon, title, line, tone = "dark", actions, onDismiss, dismissLabel = "Not now", className, ...props }: BannerProps) {
  const dark = tone === "dark";
  return (
    <div role="status" className={cn(banner({ tone }), className)} {...props}>
      <span aria-hidden className={tile({ tone })}>
        {icon}
      </span>
      <span className="min-w-0">
        <b className={cn("block text-lead leading-[30px] font-bold", dark ? "text-primary-foreground" : "text-foreground")}>{title}</b>
        {line && <span className={cn("mt-0.5 block text-body leading-[26px] font-medium", dark ? "text-primary-foreground/80" : "text-muted-foreground")}>{line}</span>}
      </span>
      {actions || onDismiss ? (
        <span className="ml-auto flex flex-none items-center gap-3">
          {actions}
          {onDismiss && (
            <Button
              variant="plain"
              size="compact-icon"
              aria-label={dismissLabel}
              onClick={onDismiss}
              className={dark ? "size-[52px] bg-primary-foreground/14 text-primary-foreground active:bg-primary-foreground/24" : undefined}
            >
              <X aria-hidden size={dark ? 22 : 24} strokeWidth={dark ? 2 : 1.75} />
            </Button>
          )}
        </span>
      ) : null}
    </div>
  );
}

export type BannerButtonProps = Omit<ButtonProps, "variant" | "size">;

/** A dark or `system` banner's button: white, with `primary` words (prototype `.acban .a-btn`). */
export function BannerButton({ className, ...props }: BannerButtonProps) {
  return <Button variant="plain" size="compact" className={cn("bg-card px-6 text-primary active:bg-card/85", className)} {...props} />;
}
