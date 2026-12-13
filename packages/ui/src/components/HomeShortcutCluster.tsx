// spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
import type { ComponentProps } from "react";
import { Pencil } from "lucide-react";
import { cn, focusRing, withKeys } from "../lib/cn.ts";
import { HomeShortcutTile, type HomeShortcutItem } from "./HomeShortcutTile.tsx";

export type HomeShortcutClusterProps = Omit<ComponentProps<"div">, "children"> & {
  items: readonly HomeShortcutItem[];
  onOpenShortcut?: (shortcut: HomeShortcutItem) => void;
  onEdit?: () => void;
  headerLabel?: string;
  editLabel?: string;
  compact?: boolean;
};

type ClusterGeometry = "EmptyCluster" | "SingleQuarter" | "VerticalPair" | "ThreeQuarters" | "FullTwoByTwo";
type ClusterFillDirection = "RowMajor" | "VerticalColumn";

function geometryOf(count: number): ClusterGeometry {
  if (count <= 0) return "EmptyCluster";
  if (count === 1) return "SingleQuarter";
  if (count === 2) return "VerticalPair";
  if (count === 3) return "ThreeQuarters";
  return "FullTwoByTwo";
}

function directionOf(count: number): ClusterFillDirection {
  return count === 2 ? "VerticalColumn" : "RowMajor";
}

/**
 * @model spec/app/shortcuts.md
 * @design packages/design-system/design.md#glass
 */
export function HomeShortcutCluster({
  items,
  onOpenShortcut,
  onEdit,
  headerLabel = "Shortcuts",
  editLabel = "Edit",
  compact = false,
  className,
  ...props
}: HomeShortcutClusterProps) {
  const visible = items.slice(0, 4);
  const count = visible.length;
  const geometry = geometryOf(count);
  const direction = directionOf(count);
  return (
    <div
      role="group"
      aria-label={headerLabel}
      data-story='spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"' data-quint="lawAllEightSitesOpenOnlyAtThePersonsRequest"
      data-shortcut-cluster=""
      data-count={count}
      data-cluster-geometry={geometry}
      data-fill-direction={direction}
      className={cn(
        "flex size-full flex-col",
        compact ? "gap-2" : "gap-3",
        className,
      )}
      {...props}
    >
      <div className={cn("flex shrink-0 items-center justify-between px-1", compact ? "h-9" : "h-11")}>
        <span
          className={cn(
            "font-bold tracking-[-0.015em] text-foreground",
            compact ? "text-body leading-6" : "text-lead leading-7",
          )}
        >
          {headerLabel}
        </span>
        <button
          type="button"
          onClick={onEdit}
          disabled={!onEdit}
          aria-label="Edit shortcuts"
          data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut"
          className={cn(
            focusRing,
            "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-glass/72 font-semibold text-primary shadow-capsule backdrop-blur-capsule backdrop-saturate-160 transition-transform duration-press ease-spring hover:bg-card active:scale-[.97] disabled:cursor-default disabled:opacity-55 motion-reduce:transition-none",
            compact ? "min-h-9 px-3 text-caption leading-5" : "min-h-11 px-4 text-control leading-6",
          )}
        >
          <Pencil aria-hidden size={compact ? 15 : 17} strokeWidth={2.2} />
          <span>{editLabel}</span>
        </button>
      </div>
      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-2 grid-rows-2",
          count === 2 ? "grid-flow-col" : "grid-flow-row",
          compact ? "gap-2" : "gap-3.5",
        )}
      >
        {withKeys(visible, (item) => item.id).map(({ item, key }) => (
          <HomeShortcutTile
            key={key}
            data-story='spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"' data-quint="openShortcut"
            shortcut={item}
            compact={compact}
            onClick={() => onOpenShortcut?.(item)}
          />
        ))}
      </div>
    </div>
  );
}
