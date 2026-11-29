import { useId, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { Eye, Hand, Lock, Monitor, MousePointerClick } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { SignalBadge, type SignalBadgeTone } from "./SignalBadge.tsx";

export type RemoteMirrorMode = "ViewOnly" | "CoPilotPointer" | "ActiveTakeover";

export type RemoteMirrorPhase = "Idle" | "Requested" | "Countdown" | "Live";

export type RemotePointerCoord = {
  /** Horizontal pointer coordinate as a `0`–`100` viewport percentage. */
  readonly x: number;
  /** Vertical pointer coordinate as a `0`–`100` viewport percentage. */
  readonly y: number;
};

export type RemoteMirrorFrameProps = Omit<ComponentProps<"section">, "children"> & {
  /** Active or requested remote assistance control mode. */
  mode: RemoteMirrorMode;
  /** Lifecycle phase of the screen mirror session; defaults to `"Live"`. */
  phase?: RemoteMirrorPhase;
  /** True when the senior tablet is showing a hardware `FLAG_SECURE` screen such as Passwords. */
  protectedSurface?: boolean;
  /** Monotonic viewport epoch number used for stale-tap protection. */
  viewportEpoch?: number;
  /** Sanitized live task-state sideband summary reported by the senior tablet. */
  sidebandSummary?: string;
  /** Senior's display name for dynamic status copy; falls back to `"Care recipient"`. */
  seniorName?: string;
  /** Remaining seconds during a pre-authorized `Countdown` phase. */
  countdownSec?: number;
  /** Current Co-Pilot pointer ring position in `0`–`100` viewport percentages. */
  pointer?: RemotePointerCoord;
  /** Called with normalized `0`–`100` coordinates when placing the Co-Pilot pointer on a live unredacted screen. */
  onPointerPlace?: (coord: RemotePointerCoord) => void;
  /** Called with normalized `0`–`100` coordinates when tapping during live unredacted `ActiveTakeover`. */
  onTakeoverTap?: (coord: RemotePointerCoord) => void;
  /** Optional mirrored video or preview node rendered inside the unredacted live viewport. */
  preview?: ReactNode;
  /** Optional footer slot outside the mirrored canvas, such as a `StopSafeZonePill`. */
  footer?: ReactNode;
};

const modeLabels: Record<RemoteMirrorMode, { label: string; tone: SignalBadgeTone }> = {
  ViewOnly: { label: "View Only", tone: "info" },
  CoPilotPointer: { label: "Co-Pilot Pointer", tone: "lavender" },
  ActiveTakeover: { label: "Active Takeover", tone: "warn" },
};

const clampPercent = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

function coordFromClick(event: MouseEvent<HTMLButtonElement>, fallback?: RemotePointerCoord): RemotePointerCoord {
  if (event.detail === 0) return fallback ?? { x: 50, y: 50 };
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return fallback ?? { x: 50, y: 50 };
  return {
    x: clampPercent(((event.clientX - rect.left) / rect.width) * 100),
    y: clampPercent(((event.clientY - rect.top) / rect.height) * 100),
  };
}

/**
 * Live remote screen mirror viewport for the caregiver companion Help & Screen view.
 * Renders `ViewOnly`, interactive `CoPilotPointer` ring placement, `ActiveTakeover` tap dispatch,
 * waiting/countdown phases, and the opaque hardware `FLAG_SECURE` blackout privacy slate (`Protected Screen`).
 * @model spec/companion/remoteHelp.md
 * @design packages/design-system/design.md#windows
 */
export function RemoteMirrorFrame({
  mode,
  phase = "Live",
  protectedSurface = false,
  viewportEpoch = 1,
  sidebandSummary,
  seniorName,
  countdownSec = 10,
  pointer,
  onPointerPlace,
  onTakeoverTap,
  preview,
  footer,
  className,
  ...props
}: RemoteMirrorFrameProps) {
  const headingId = useId();
  const resolvedSenior = seniorName?.trim() || "Care recipient";
  const modeMeta = modeLabels[mode];
  const live = phase === "Live";
  const interactive = live && !protectedSurface && (mode === "CoPilotPointer" || mode === "ActiveTakeover");
  const ModeIcon = mode === "ActiveTakeover" ? Hand : mode === "CoPilotPointer" ? MousePointerClick : Eye;

  const handleSurfaceClick = (event: MouseEvent<HTMLButtonElement>) => {
    const coord = coordFromClick(event, pointer);
    if (mode === "CoPilotPointer") onPointerPlace?.(coord);
    else if (mode === "ActiveTakeover") onTakeoverTap?.(coord);
  };

  const waitingHeadline =
    phase === "Countdown"
      ? `Starting in ${countdownSec}s`
      : phase === "Requested"
        ? `Waiting for ${resolvedSenior} to approve`
        : "No active screen share";

  return (
    <section
      aria-labelledby={headingId}
      className={cn("box-border flex flex-col gap-3 rounded-card border border-border bg-card p-4 font-sans text-card-foreground shadow-float", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id={headingId} className="m-0 text-control leading-6 font-bold text-foreground">
            {resolvedSenior}’s Screen
          </h3>
          {live ? (
            <SignalBadge tone="signal" size="sm" dot>
              Live · Epoch #{viewportEpoch}
            </SignalBadge>
          ) : (
            <SignalBadge tone="neutral" size="sm">
              {phase}
            </SignalBadge>
          )}
        </div>
        <SignalBadge tone={modeMeta.tone} size="sm" icon={<ModeIcon size={14} strokeWidth={2.2} />}>
          {modeMeta.label}
        </SignalBadge>
      </div>

      <div
        data-mirror-state={live ? (protectedSurface ? "protected" : mode) : phase}
        className="relative aspect-16/10 min-h-[220px] w-full overflow-hidden rounded-tile border border-border bg-gradient-frame-soft"
      >
        {!live ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-sleep p-6 text-center text-sleep-ink">
            <Monitor aria-hidden size={32} strokeWidth={2} className="text-sleep-date" />
            <p className="m-0 text-control leading-6 font-bold">{waitingHeadline}</p>
            {sidebandSummary ? <p className="m-0 text-detail leading-5 text-sleep-date">{sidebandSummary}</p> : null}
          </div>
        ) : protectedSurface ? (
          <div
            role="status"
            aria-live="polite"
            className="flex size-full flex-col items-center justify-center gap-2.5 bg-sleep p-6 text-center text-sleep-ink"
          >
            <Lock aria-hidden size={32} strokeWidth={2.2} className="text-signal" />
            <SignalBadge tone="signal" size="sm">
              FLAG_SECURE
            </SignalBadge>
            <p className="m-0 text-body leading-7 font-bold text-sleep-ink">Protected Screen</p>
            <p className="m-0 max-w-[34ch] text-detail leading-5 text-sleep-date">
              {resolvedSenior} opened a private view. Video is blacked out and remote input is blocked.
            </p>
          </div>
        ) : (
          <div className="relative flex size-full flex-col justify-between p-4">
            {preview ? (
              <div className="size-full">{preview}</div>
            ) : (
              <div className="my-auto rounded-row bg-card/92 p-4 shadow-elevation-panel">
                <p className="m-0 text-control leading-6 font-bold text-foreground">
                  {sidebandSummary ?? "Screen connected"}
                </p>
                <p className="mt-1 mb-0 text-detail leading-5 text-muted-foreground">
                  {mode === "CoPilotPointer"
                    ? `Tap anywhere in the frame to place the Co-Pilot ring for ${resolvedSenior}.`
                    : mode === "ActiveTakeover"
                      ? "Tap the mirrored surface to send a controlled touch."
                      : "View-only mode — remote touch injection is off."}
                </p>
              </div>
            )}
            {mode === "CoPilotPointer" && pointer ? (
              <span
                aria-hidden
                data-copilot-ring
                style={{ left: `${clampPercent(pointer.x)}%`, top: `${clampPercent(pointer.y)}%` }}
                className="pointer-events-none absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-guide bg-guide/20 shadow-elevation-guide"
              />
            ) : null}
            {interactive ? (
              <button
                type="button"
                aria-label={
                  mode === "CoPilotPointer"
                    ? `Place Co-Pilot pointer on ${resolvedSenior}'s screen`
                    : `Tap ${resolvedSenior}'s screen in Active Takeover`
                }
                onClick={handleSurfaceClick}
                className={cn(focusRing, "absolute inset-0 min-h-11 min-w-11 cursor-crosshair rounded-tile bg-transparent")}
              />
            ) : null}
          </div>
        )}
      </div>

      {footer ? <div className="flex flex-wrap items-center justify-between gap-2">{footer}</div> : null}
    </section>
  );
}
