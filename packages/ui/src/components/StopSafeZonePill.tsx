import type { ComponentProps } from "react";
import { OctagonX, X } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { press } from "./buttonStyles.ts";

export type StopSafeZoneKind = "stop-sharing" | "emergency-cancel";

export type StopSafeZoneSize = "tablet" | "compact";

export type StopSafeZonePillProps = Omit<ComponentProps<"button">, "children"> & {
  /** Action label shown inside the pill; defaults by `kind` to `"Stop Sharing"` or `"Cancel Emergency"`. */
  label?: string;
  /** Whether the unstoppable safe-zone pill ends remote sharing or cancels an emergency alert. */
  kind?: StopSafeZoneKind;
  /** Optional short countdown readout displayed beside the label, such as `"8s"`. */
  countdown?: string;
  /** Touch-target height: `tablet` (`56px`) for the senior screen, `compact` (`48px`) for mobile companion. */
  size?: StopSafeZoneSize;
};

const defaultLabels: Record<StopSafeZoneKind, string> = {
  "stop-sharing": "Stop Sharing",
  "emergency-cancel": "Cancel Emergency",
};

const sizeStyles: Record<StopSafeZoneSize, string> = {
  tablet: "min-h-14 px-6 text-body leading-6",
  compact: "min-h-12 px-5 text-control leading-5",
};

/**
 * The persistent unstoppable `#141414` (`stop-ink`) safe-zone pill reserved exclusively for
 * Stop Sharing and Emergency Cancel controls across the senior tablet and caregiver companion.
 * Marks `data-safe-zone` so remote touch injection stays excluded from its bounds.
 * @model spec/shared/remoteSession.md
 * @design packages/design-system/design.md#buttons
 */
export function StopSafeZonePill({
  label,
  kind = "stop-sharing",
  countdown,
  size = "tablet",
  type = "button",
  className,
  ...props
}: StopSafeZonePillProps) {
  const Icon = kind === "emergency-cancel" ? OctagonX : X;
  const text = label ?? defaultLabels[kind];
  return (
    <button
      type={type}
      data-safe-zone={kind}
      className={cn(
        focusRing,
        press,
        "inline-flex min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-stop-ink font-sans font-bold whitespace-nowrap text-stop-ink-foreground shadow-prominent disabled:pointer-events-none disabled:opacity-50",
        sizeStyles[size],
        className,
      )}
      {...props}
    >
      <Icon aria-hidden size={size === "tablet" ? 22 : 19} strokeWidth={2.4} className="shrink-0" />
      <span>{text}</span>
      {countdown ? (
        <span className="rounded-full bg-stop-ink-foreground/15 px-2 py-0.5 text-detail leading-5 font-bold tabular-nums">
          {countdown}
        </span>
      ) : null}
    </button>
  );
}
