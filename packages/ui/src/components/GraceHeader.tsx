import type { ComponentProps, ReactNode } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import { PlayIcon } from "../icons.tsx";
import { cn } from "../lib/cn.ts";
import { Button, GracePill } from "./Button.tsx";
import { pillPress } from "./buttonStyles.ts";
import { GuideShowButton } from "./GuideShowButton.tsx";

const pauseIcon = (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </svg>
);
const playIcon = <PlayIcon className="size-5" fill="currentColor" stroke="none" />;

export type GraceCapsuleProps = ComponentProps<"div">;

/** Grace's Liquid Glass, as iOS draws its controls: clear, bright glass lit from above, with a soft shadow underneath.
 * While the window moves it turns nearly solid, with no blur. */
export const liquidGlass =
  "shadow-liquid-glass backdrop-blur-liquid backdrop-saturate-190 backdrop-brightness-106 group-data-moving/grace:bg-none group-data-moving/grace:bg-glass/92 group-data-moving/grace:backdrop-blur-none group-data-moving/grace:backdrop-saturate-100 group-data-moving/grace:backdrop-brightness-100";

/** One glass capsule of Grace's controls, such as her name with Pause and Voice, or Attach with Mic (prototype `.hgrp`). */
export function GraceCapsule({ className, ...props }: GraceCapsuleProps) {
  return (
    <div
      className={cn(
        "flex h-16 shrink-0 items-center gap-0.5 rounded-full bg-linear-to-b from-glass/58 via-glass/30 to-glass/40 p-1",
        liquidGlass,
        className,
      )}
      {...props}
    />
  );
}

export type GraceHeaderProps = ComponentProps<"div"> & {
  /** Her name, at the start of the first capsule. */
  title?: string;
  /** `live` while she speaks or works, so Pause works; `paused` offers Resume as the next step; `idle` dims Pause. */
  pause?: "idle" | "live" | "paused";
  onPause?: () => void;
  onResume?: () => void;
  pauseLabel?: string;
  resumeLabel?: string;
  /** Her voice and speed menu, a `GraceVoiceMenu`. */
  voice?: ReactNode;
  /** Offers Show me again after Voice, to bring back the tip Margaret closed; the host offers it only while that tip's
   * target is still current. */
  showGuide?: boolean;
  /** Called by Show me again. */
  onShowGuide?: () => void;
  /** The words on Show me again. */
  showGuideLabel?: string;
  /** Optional controls placed in the header row before the Expand/Close capsule. */
  trailing?: ReactNode;
  /** Whether the window fills the screen; the pill offers the other size. */
  expanded?: boolean;
  /** Called with the size the pill asks for. */
  onExpandedChange?: (expanded: boolean) => void;
  /** Rings and pulses Expand or Collapse, when Grace asks Margaret to change the size herself (prototype nudgeCollapse()). */
  nudge?: boolean;
  expandLabel?: string;
  collapseLabel?: string;
  /** Called by ✕. */
  onClose?: () => void;
  /** The accessible name of ✕. */
  closeLabel?: string;
};

/**
 * Grace's header: her name, Pause and Voice in one capsule; Expand or Collapse and ✕ in the other (prototype `#gwin .hdr`).
 * @model spec/app/assistant.md
 * @design packages/design-system/design.md#grace
 */
export function GraceHeader({
  title = "Grace",
  pause = "idle",
  onPause,
  onResume,
  pauseLabel = "Pause",
  resumeLabel = "Resume",
  voice,
  showGuide = false,
  onShowGuide,
  showGuideLabel,
  trailing,
  expanded = false,
  onExpandedChange,
  nudge = false,
  expandLabel = "Expand",
  collapseLabel = "Collapse",
  onClose,
  closeLabel = `Close ${title}`,
  className,
  ...props
}: GraceHeaderProps) {
  const paused = pause === "paused";
  const Size = expanded ? Minimize2 : Maximize2;
  return (
    <div className={cn("relative z-[2] flex h-16 shrink-0 items-center gap-3 font-sans", className)} {...props}>
      <GraceCapsule>
        <span className="mr-2 pr-2.5 pl-[18px] text-lead leading-8 font-bold text-grace-title">{title}</span>
        <Button
          variant={paused ? "prominent" : "plain"}
          size="compact"
          aria-label={`${paused ? resumeLabel : pauseLabel} ${title}`}
          aria-disabled={pause === "idle" || undefined}
          onClick={paused ? onResume : pause === "live" ? onPause : undefined}
          className={cn(
            "w-[150px] justify-center px-4 shadow-none",
            paused ? "active:bg-primary-pressed" : cn("text-grace-ink aria-disabled:text-grace-ink/32", pillPress),
            "[transition:transform_var(--transition-duration-press)_var(--ease-spring)]",
          )}
        >
          {paused ? playIcon : pauseIcon}
          {paused ? resumeLabel : pauseLabel}
        </Button>
        {voice}
        {showGuide && <GuideShowButton surface="header" label={showGuideLabel} onSelect={onShowGuide} />}
      </GraceCapsule>
      <span className="flex-1" />
      {trailing}
      <GraceCapsule>
        <GracePill
          aria-expanded={expanded}
          onClick={() => onExpandedChange?.(!expanded)}
          className={cn(nudge && "relative shadow-guide-nudge")}
        >
          {nudge && <span aria-hidden className="pointer-events-none absolute inset-0 animate-guide-pulse rounded-full shadow-guide-peak motion-reduce:animate-none" />}
          <Size size={20} strokeWidth={2.2} aria-hidden />
          {expanded ? collapseLabel : expandLabel}
        </GracePill>
        <Button variant="plain" size="compact-icon" className="transition-none" aria-label={closeLabel} onClick={onClose}>
          <X size={24} strokeWidth={1.75} aria-hidden />
        </Button>
      </GraceCapsule>
    </div>
  );
}
