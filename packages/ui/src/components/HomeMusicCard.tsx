import { useId, type ComponentProps } from "react";
import { Pause, Play, Radio } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { turnsNear } from "./launcherTurn.ts";

export type HomeMusicCardProps = Omit<ComponentProps<"div">, "title" | "onClick"> & {
  /** The app's name, defaulting to `"Music"`. */
  title?: string;
  /** The active station name or status line under the title. */
  status: string;
  /** Optional supporting line such as what is playing now or `"Paused"`. */
  detail?: string;
  /** Whether radio audio is currently playing (controls the Play / Pause button). */
  playing?: boolean;
  /** Whether Play / Pause is disabled (for example, while offline or loading). */
  toggleDisabled?: boolean;
  /** Opens the Music app when the card itself is tapped. */
  onClick?: () => void;
  /** Starts or pauses playback directly from the Home card without opening Music. */
  onTogglePlay?: () => void;
  /** Laid out flat above Grace's compact window rather than on Home's drum. */
  compact?: boolean;
};

const still = "group-data-dragging/home:[animation-play-state:paused] group-data-turning/home:[animation-play-state:paused] group-data-offpage/card:[animation-play-state:paused]";

/**
 * Home's Music launcher card: the one Home card that holds an inline Play / Pause control beside
 * opening the Music app (`spec/app/shell.md`, `spec/app/music.md`). Uses sibling buttons so no
 * interactive element is nested inside another.
 * @model spec/app/music.md
 * @design packages/design-system/design.md#glass
 */
export function HomeMusicCard({
  title = "Music",
  status,
  detail,
  playing = false,
  toggleDisabled = false,
  onClick,
  onTogglePlay,
  compact = false,
  className,
  ...props
}: HomeMusicCardProps) {
  const detailId = useId();
  const toggleLabel = playing ? "Pause" : "Play";
  return (
    <div
      className={cn(
        "relative rounded-card bg-glass/40 font-sans text-foreground",
        compact ? "shadow-launcher" : "shadow-float",
        className,
      )}
      {...props}
    >
      <span aria-hidden {...turnsNear} className={cn("pointer-events-none absolute inset-0 overflow-hidden rounded-card", turnsNear.className)}>
        <span className={cn("absolute inset-0 animate-sheen-pan bg-gradient-sheen bg-size-[400%_100%] bg-position-[50%_0] bg-no-repeat motion-reduce:animate-none", still)} />
      </span>
      <button
        type="button"
        aria-describedby={detail ? detailId : undefined}
        onClick={onClick}
        className={cn(
          focusRing,
          "relative block size-full cursor-pointer rounded-card p-0 text-left",
        )}
      >
        <span className="absolute top-[22px] right-[120px] left-[26px]">
          <span className="block text-title-sm leading-8 font-bold">{title}</span>
          <span className="mt-0.5 block truncate text-body leading-[26px] font-medium text-muted-foreground">{status}</span>
        </span>
        {detail ? (
          <span
            id={detailId}
            className="absolute right-[22px] bottom-[22px] left-[22px] flex items-center gap-3 rounded-row bg-card/85 px-4 py-3 shadow-tile"
          >
            <Radio aria-hidden size={22} strokeWidth={2} className="shrink-0 text-primary" />
            <span className="truncate text-control leading-6 font-semibold text-foreground">{detail}</span>
          </span>
        ) : null}
      </button>
      {onTogglePlay ? (
        <Button
          type="button"
          variant={playing ? "tinted" : "prominent"}
          size="compact"
          disabled={toggleDisabled}
          aria-label={toggleLabel}
          onClick={onTogglePlay}
          className="absolute top-5 right-5 z-[2] min-h-12 rounded-full px-5"
        >
          {playing ? <Pause aria-hidden size={20} strokeWidth={2.2} /> : <Play aria-hidden size={20} strokeWidth={2.2} />}
          {toggleLabel}
        </Button>
      ) : null}
    </div>
  );
}
