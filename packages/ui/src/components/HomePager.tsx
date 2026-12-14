// spec/app/shell.md, "Story: Reach everyday tasks from Home"
import type { ComponentProps } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { Button } from "./Button.tsx";

export type HomePagerProps = Omit<ComponentProps<"div">, "children"> & {
  /** The page in view, from 0. */
  page: number;
  /** How many pages Home has. */
  count?: number;
  /** Asks for another page: a dot or an arrow was tapped. */
  onPageChange?: (page: number) => void;
  step?: (page: number, forward: boolean, columns: number) => number;
  /** The accessible name of the arrow to the next page. */
  nextLabel?: string;
  /** The accessible name of the arrow to the previous page. */
  backLabel?: string;
  /** The accessible name of a dot, before its number: "Page". */
  pageLabel?: string;
  /** Optional descriptive names per page (e.g. "Calendar, Email and Internet"), announced as "Page X of Y: ...". */
  pageLabels?: readonly string[];
  /** Above Grace's compact window, only the arrows appear, centered vertically. */
  compact?: boolean;
  /** The round arrows at the edges; left out when the cards are hidden. */
  arrows?: boolean;
};

/**
 * Home's page controls: a dot per page under the cards, the current one a long indigo dash, and a round glass arrow at
 * each edge that has a page beyond it. Drawn over Home's whole area.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#buttons
 */
export function HomePager({ page, count = 2, onPageChange, step, nextLabel = "More apps", backLabel = "Previous page", pageLabel = "Page", pageLabels, compact = false, arrows = true, className, ...props }: HomePagerProps) {
  const arrow = cn("pointer-events-auto absolute size-[76px] p-0 text-chrome transition-none active:scale-96 motion-reduce:active:scale-100", compact ? "top-1/2 -translate-y-1/2" : "top-[402px]");
  return (
    <div className={cn("pointer-events-none absolute inset-0 z-[300]", className)} {...props}>
      {arrows && page > 0 && (
        <Button data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="chooseHomePage" variant="capsule" aria-label={backLabel} onClick={() => onPageChange?.(step?.(page, false, count + 1) ?? page - 1)} className={cn(arrow, "left-[156px]")}>
          <ChevronLeft aria-hidden size={34} strokeWidth={2.6} />
        </Button>
      )}
      {arrows && page < count - 1 && (
        <Button data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="chooseHomePage" variant="capsule" aria-label={nextLabel} onClick={() => onPageChange?.(step?.(page, true, count + 1) ?? page + 1)} className={cn(arrow, "right-[18px]")}>
          <ChevronRight aria-hidden size={34} strokeWidth={2.6} />
        </Button>
      )}
      {!compact && (
        <div className="absolute bottom-[18px] left-[182px] flex w-[1042px] items-center justify-center gap-1.5">
          {Array.from({ length: count }, (_, i) => {
            const description = pageLabels?.[i]?.trim();
            const dotLabel = description ? `${pageLabel} ${i + 1} of ${count}: ${description}` : `${pageLabel} ${i + 1}`;
            return (
              <button
                key={i}
                type="button"
                data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"'
                data-quint="chooseHomePage"
                aria-label={dotLabel}
                aria-current={i === page || undefined}
                onClick={() => onPageChange?.(i)}
                className={cn(
                  focusRing,
                  "pointer-events-auto relative flex size-11 cursor-pointer items-center justify-center rounded-full",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-4 rounded-full bg-pager transition-opacity duration-slow ease-css-default motion-reduce:transition-none",
                    i === page && "opacity-0",
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    "absolute h-4 w-11 rounded-full bg-primary transition-[transform,opacity] duration-slow ease-settle motion-reduce:transition-none",
                    i === page ? "scale-x-100 opacity-100" : "scale-x-[.36] opacity-0",
                  )}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
