import { useId, useState, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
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
  /** True when the senior is on a private screen, such as Passwords, that is hidden from the helper. */
  protectedSurface?: boolean;
  /** Sanitized live task-state sideband summary reported by the senior tablet. */
  sidebandSummary?: string;
  /** Senior's display name for dynamic status copy; falls back to `"Her screen"`. */
  seniorName?: string;
  /** Alias for `seniorName` when naming the person whose screen is shared. */
  recipientName?: string;
  /** Remaining seconds during a pre-authorized `Countdown` phase. */
  countdownSec?: number;
  /** Current Co-Pilot pointer ring position in `0`–`100` viewport percentages. */
  pointer?: RemotePointerCoord;
  /** Called with normalized `0`–`100` coordinates when placing the Co-Pilot pointer on a live unredacted screen. */
  onPointerPlace?: (coord: RemotePointerCoord) => void;
  /** Called with normalized `0`–`100` coordinates when tapping during live unredacted `ActiveTakeover`. */
  onTakeoverTap?: (coord: RemotePointerCoord) => void;
  /** Optional mirrored video, `block w-full` at its own height: the live viewport takes the picture's exact shape, so a touch lands where it was aimed. */
  preview?: ReactNode;
  /** Optional footer slot outside the mirrored canvas, such as a `StopSafeZonePill`. */
  footer?: ReactNode;
};

const modeLabels: Record<RemoteMirrorMode, { label: string; tone: SignalBadgeTone }> = {
  ViewOnly: { label: "Watching screen", tone: "info" },
  CoPilotPointer: { label: "Pointing on screen", tone: "lavender" },
  ActiveTakeover: { label: "Helping on screen", tone: "warn" },
};

const phaseLabels: Record<RemoteMirrorPhase, string> = { Idle: "Not sharing", Requested: "Waiting", Countdown: "Starting", Live: "Live" };

const arrowSteps: Record<string, RemotePointerCoord> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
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
 * waiting/countdown phases, and the opaque privacy slate (`Protected Screen`) shown while the senior is on a private view.
 * The mirrored surface also answers to the arrow keys (Shift for bigger steps) and Enter, and shows a ring where the next touch lands.
 * @model spec/shared/calling.md
 * @design packages/design-system/design.md#windows
 */
export function RemoteMirrorFrame({
  mode,
  phase = "Live",
  protectedSurface = false,
  sidebandSummary,
  seniorName,
  recipientName,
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
  const customName = seniorName?.trim() || recipientName?.trim();
  const screenHeading = customName ? `${customName}’s Screen` : "Her screen";
  const modeMeta = modeLabels[mode];
  const live = phase === "Live";
  const interactive = live && !protectedSurface && (mode === "CoPilotPointer" || mode === "ActiveTakeover");
  const mirrored = live && !protectedSurface && preview != null;
  const ModeIcon = mode === "ActiveTakeover" ? Hand : mode === "CoPilotPointer" ? MousePointerClick : Eye;
  const hintId = useId();
  const [aim, setAim] = useState<RemotePointerCoord | undefined>(undefined);
  const aimed = mode === "CoPilotPointer" ? (pointer ?? aim) : (aim ?? pointer);
  const copilotRing = mode === "CoPilotPointer" ? (pointer ?? aim) : undefined;
  const takeoverRing = mode === "ActiveTakeover" ? (aim ?? pointer) : undefined;

  const handleSurfaceClick = (event: MouseEvent<HTMLButtonElement>) => {
    const coord = coordFromClick(event, aimed);
    setAim(coord);
    if (mode === "CoPilotPointer") onPointerPlace?.(coord);
    else if (mode === "ActiveTakeover") onTakeoverTap?.(coord);
  };

  const handleSurfaceKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = arrowSteps[event.key];
    if (!step) return;
    event.preventDefault();
    const size = event.shiftKey ? 10 : 5;
    const from = aimed ?? { x: 50, y: 50 };
    const next = { x: clampPercent(from.x + step.x * size), y: clampPercent(from.y + step.y * size) };
    setAim(next);
    if (mode === "CoPilotPointer") onPointerPlace?.(next);
  };

  const waitingHeadline =
    phase === "Countdown"
      ? `Starting in ${countdownSec} ${countdownSec === 1 ? "second" : "seconds"}`
      : phase === "Requested"
        ? customName
          ? `Waiting for ${customName} to approve`
          : "Waiting for her to approve"
        : "Not sharing right now";

  return (
    <section
      aria-labelledby={headingId}
      className={cn("box-border flex flex-col gap-3 rounded-card border border-border bg-card p-4 font-sans text-card-foreground shadow-float", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id={headingId} className="m-0 text-control leading-6 font-bold text-foreground">
            {screenHeading}
          </h3>
          {live ? (
            <SignalBadge tone="signal" size="sm" dot>
              Live
            </SignalBadge>
          ) : (
            <SignalBadge tone="neutral" size="sm">
              {phaseLabels[phase]}
            </SignalBadge>
          )}
        </div>
        <SignalBadge tone={modeMeta.tone} size="sm" icon={<ModeIcon size={14} strokeWidth={2.2} />}>
          {modeMeta.label}
        </SignalBadge>
      </div>

      <div
        data-mirror-state={live ? (protectedSurface ? "protected" : mode) : phase}
        className={cn("relative w-full overflow-hidden rounded-tile border border-border bg-gradient-frame-soft", !mirrored && "aspect-16/10 min-h-[220px]")}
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
            <p className="m-0 text-body leading-7 font-bold text-sleep-ink">Protected Screen</p>
            <p className="m-0 max-w-[34ch] text-detail leading-5 text-sleep-date">
              {customName
                ? `${customName} is on a private screen, so it is hidden from you. Touch is paused until they leave it.`
                : "She is on a private screen, so it is hidden from you. Touch is paused until she leaves it."}
            </p>
          </div>
        ) : (
          <div className={mirrored ? "relative" : "relative flex size-full flex-col justify-between p-4"}>
            {preview ?? (
              <div className="my-auto rounded-row bg-card/92 p-4 shadow-elevation-panel">
                <p className="m-0 text-control leading-6 font-bold text-foreground">
                  {sidebandSummary ?? "Screen connected"}
                </p>
                <p className="mt-1 mb-0 text-detail leading-5 text-muted-foreground">
                  {mode === "CoPilotPointer"
                    ? customName
                      ? `Tap anywhere to show ${customName} where to look. Arrow keys work too.`
                      : "Tap anywhere to show her where to look. Arrow keys work too."
                    : mode === "ActiveTakeover"
                      ? "Tap the screen to touch it for them. Arrow keys work too, then press Enter."
                      : "You can watch, but not touch."}
                </p>
              </div>
            )}
            {copilotRing ? (
              <span
                aria-hidden
                data-copilot-ring
                style={{ left: `${clampPercent(copilotRing.x)}%`, top: `${clampPercent(copilotRing.y)}%` }}
                className="pointer-events-none absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-guide bg-guide/20 shadow-elevation-guide"
              />
            ) : null}
            {takeoverRing ? (
              <span
                aria-hidden
                data-takeover-ring
                style={{ left: `${clampPercent(takeoverRing.x)}%`, top: `${clampPercent(takeoverRing.y)}%` }}
                className="pointer-events-none absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-primary bg-primary/20 shadow-elevation-guide"
              />
            ) : null}
            {interactive ? (
              <>
                <button
                  type="button"
                  aria-label={
                    mode === "CoPilotPointer"
                      ? customName
                        ? `Point at a spot on ${customName}'s screen`
                        : "Point at a spot on her screen"
                      : customName
                        ? `Tap ${customName}'s screen`
                        : "Tap her screen"
                  }
                  aria-describedby={hintId}
                  onClick={handleSurfaceClick}
                  onKeyDown={handleSurfaceKeyDown}
                  className={cn(focusRing, "absolute inset-0 min-h-11 min-w-11 cursor-crosshair rounded-tile bg-transparent")}
                />
                <span id={hintId} className="sr-only">
                  Use the arrow keys to move, hold Shift to move further, then press Enter to {mode === "CoPilotPointer" ? "point" : "tap"}.
                </span>
              </>
            ) : null}
          </div>
        )}
      </div>

      {footer ? <div className="flex flex-wrap items-center justify-between gap-2">{footer}</div> : null}
    </section>
  );
}
