import { cn, withKeys } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { LauncherCard, LauncherRows, type LauncherCardProps } from "./LauncherCard.tsx";
import { Panel } from "./Panel.tsx";
import { SignalBadge, type SignalBadgeTone } from "./SignalBadge.tsx";

export type HomeServiceTone = "default" | "emergency";

export type HomeServiceRow = {
  /** Stable key for the row; defaults to `label` when omitted. */
  id?: string;
  /** Primary label rendered in bold on the white preview panel. */
  label: string;
  /** Optional supporting line rendered under the row label. */
  detail?: string;
  /** Optional trailing semantic pill text on the row. */
  badge?: string;
  /** Semantic tone for the trailing row pill. */
  badgeTone?: SignalBadgeTone;
};

export type HomeServiceCardProps = Omit<LauncherCardProps, "children" | "art"> & {
  /** Optional top-right semantic status pill on the card, such as `"Live"` or `"2 due"`. */
  badge?: string;
  /** Tone for the top-right status pill; defaults to `"destructive"` for emergency cards and `"lavender"` otherwise. */
  badgeTone?: SignalBadgeTone;
  /** Visual emphasis: `"default"` frosted glass or `"emergency"` alert tint for SOS help. */
  tone?: HomeServiceTone;
  /** Preview rows rendered inside white `Panel` surfaces below the card header. */
  rows?: readonly HomeServiceRow[];
  /** Label for the card's bottom action pill, such as `"Open"` or `"Call Help"`. */
  actionLabel?: string;
};

/**
 * A Home drum launcher card for Grace's extended tablet services (`Call Family`, `Medications`,
 * `Rides & Groceries`, `Emergency Help`, `Music`, and `Home & Concierge`). Built directly on
 * `LauncherCard`, `Panel`, and `Button` so extended Home pages match Grace's frosted-glass cards.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#glass
 */
export function HomeServiceCard({
  title,
  status,
  badge,
  badgeTone,
  tone = "default",
  rows = [],
  actionLabel,
  compact = false,
  size = "medium",
  headClassName,
  titleClassName,
  className,
  ...props
}: HomeServiceCardProps) {
  const emergency = tone === "emergency";
  const resolvedBadgeTone = badgeTone ?? (emergency ? "destructive" : "lavender");
  const visibleRows = actionLabel ? rows.slice(0, 1) : rows.slice(0, 2);
  const badgeArt = badge ? (
    <SignalBadge
      aria-hidden
      tone={resolvedBadgeTone}
      size="sm"
      className={cn(compact ? "mt-2 mr-2" : "mt-[56px] mr-[42px]")}
    >
      {badge}
    </SignalBadge>
  ) : undefined;
  return (
    <LauncherCard
      title={title}
      status={status}
      size={size}
      compact={compact}
      art={badgeArt}
      headClassName={cn(badge && "right-[150px]", headClassName)}
      titleClassName={cn(emergency && "text-destructive", titleClassName)}
      className={cn(
        "min-h-11 min-w-11",
        emergency && "bg-destructive-soft/85 inset-ring-2 inset-ring-destructive/30",
        className,
      )}
      {...props}
    >
      {badge ? <span className="sr-only">{badge}</span> : null}
      {visibleRows.length > 0 && (
        <LauncherRows className={cn("gap-y-2", actionLabel ? "mb-2" : "-mb-1")}>
          {withKeys(visibleRows, (row) => row.id ?? row.label).map(({ item, key }) => (
            <Panel key={key} variant="white" className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-control leading-6 font-bold text-foreground">{item.label}</span>
                {item.detail ? (
                  <span className="block truncate text-detail leading-5 font-medium text-muted-foreground">{item.detail}</span>
                ) : null}
              </span>
              {item.badge ? (
                <SignalBadge tone={item.badgeTone ?? "neutral"} size="sm">
                  {item.badge}
                </SignalBadge>
              ) : null}
            </Panel>
          ))}
        </LauncherRows>
      )}
      {actionLabel ? (
        <span className="mt-auto flex">
          <Button
            asChild
            variant={emergency ? "destructive" : "prominent"}
            size="compact"
            className="min-h-12 rounded-full px-6 text-control font-bold shadow-none active:scale-100"
          >
            <span>{actionLabel}</span>
          </Button>
        </span>
      ) : null}
    </LauncherCard>
  );
}
