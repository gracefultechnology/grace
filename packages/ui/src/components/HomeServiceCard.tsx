import { cn, withKeys } from "../lib/cn.ts";
import { LauncherCard, LauncherRows, type LauncherCardProps } from "./LauncherCard.tsx";
import { Panel } from "./Panel.tsx";
import { SignalBadge, type SignalBadgeTone } from "./SignalBadge.tsx";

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
  /** Tone for the top-right status pill; defaults to `"lavender"`. */
  badgeTone?: SignalBadgeTone;
  /** Preview rows rendered inside white `Panel` surfaces below the card header. */
  rows?: readonly HomeServiceRow[];
  /** Optional unused label accepted for caller compatibility; Home cards open their app on tap. */
  actionLabel?: string;
};

/**
 * A Home drum launcher card for Grace's tablet surfaces (`Video calling`, `Reminders`,
 * `Music`, `Videos`, `Benefits`, `Rides`, `Delivery`, and `Services`). Built directly on
 * `LauncherCard` and `Panel` so Home pages share Grace's frosted-glass cards without inner Open buttons.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#glass
 */
export function HomeServiceCard({
  title,
  status,
  badge,
  badgeTone = "lavender",
  rows = [],
  actionLabel,
  compact = false,
  size = "medium",
  headClassName,
  titleClassName,
  className,
  ...props
}: HomeServiceCardProps) {
  void actionLabel;
  const maxRows = compact ? 1 : size === "large" ? 4 : 2;
  const visibleRows = rows.slice(0, maxRows);
  const badgeArt = badge ? (
    <SignalBadge
      aria-hidden
      tone={badgeTone}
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
      titleClassName={titleClassName}
      className={cn("min-h-11 min-w-11", className)}
      {...props}
    >
      {badge ? <span className="sr-only">{badge}</span> : null}
      {visibleRows.length > 0 && (
        <LauncherRows className="-mb-1 gap-y-2.5">
          {withKeys(visibleRows, (row) => row.id ?? row.label).map(({ item, key }) => (
            <Panel key={key} variant="white" className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body leading-7 font-bold text-foreground">{item.label}</span>
                {item.detail ? (
                  <span className="block truncate text-control leading-6 font-medium text-muted-foreground">{item.detail}</span>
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
    </LauncherCard>
  );
}
