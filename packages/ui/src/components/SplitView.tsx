import type { ComponentProps, ReactNode, Ref } from "react";
import { cn, focusRing } from "../lib/cn.ts";

export type SplitViewProps = ComponentProps<"div"> & {
  /** The side list, a `SideNav`: it scrolls independently of the page beside it. */
  nav: ReactNode;
  /** The window's header, an `AppHeader`: it floats over the top of the page column, not over the side list. */
  header?: ReactNode;
  /** The page column, the element that scrolls. */
  pageRef?: Ref<HTMLDivElement>;
};

/**
 * An app window split into a side list and the page it opens, as Email and Settings are.
 * @design packages/design-system/design.md#windows
 */
export function SplitView({ nav, header, pageRef, className, children, ...props }: SplitViewProps) {
  return (
    <div className={cn("relative grid h-full grid-cols-[var(--split-view-sidebar,270px)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-6 px-4 pt-4", className)} {...props}>
      {nav}
      <div
        ref={pageRef}
        className="-mr-6 min-h-0 overflow-y-auto pt-[84px] pr-6 pb-6 [body:has([data-notice])_&]:pb-[136px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {header != null && <div className="pointer-events-none absolute top-0 right-0 left-[calc(var(--split-view-sidebar,270px)+40px)]">{header}</div>}
    </div>
  );
}

export type SideNavProps = ComponentProps<"nav">;

/** The side list of a split app window: lighter glass floating inside the window, with a bright rim. */
export function SideNav({ className, children, ...props }: SideNavProps) {
  return (
    <nav
      className={cn(
        "flex h-[calc(100%-16px)] min-h-0 flex-col gap-1.5 overflow-y-auto rounded-window bg-sidebar p-3 shadow-elevation-sidebar",
        className,
      )}
      {...props}
    >
      {children}
    </nav>
  );
}

export type SideNavItemProps = ComponentProps<"button"> & {
  /** The item's icon, a Lucide icon at 26px. */
  icon?: ReactNode;
  /** A count after the label, such as unread email. */
  count?: ReactNode;
  /** The page shown beside the list: a raised white platter with an indigo label. */
  selected?: boolean;
  /** A red dot on its icon: something on this page needs her. Name it in `dotLabel`. */
  dot?: boolean;
  /** What the dot means, for assistive technology. */
  dotLabel?: string;
};

/** One place in a `SideNav`: an icon, a label, an optional count and an optional red dot. */
export function SideNavItem({ icon, count, selected = false, dot = false, dotLabel = "Needs you", type = "button", className, children, ...props }: SideNavItemProps) {
  return (
    <button
      type={type}
      aria-current={selected ? "page" : undefined}
      aria-description={dot ? dotLabel : undefined}
      className={cn(
        focusRing,
        "flex min-h-[72px] w-full shrink-0 items-center gap-3.5 rounded-row px-5 py-3 text-left font-sans text-body-lg leading-[26px] font-bold text-chrome [&_svg]:size-[26px] [&_svg]:shrink-0 [&_svg]:text-primary",
        selected && "bg-card text-primary shadow-raised",
        className,
      )}
      {...props}
    >
      {icon !== undefined && dot ? <span className="relative flex">{icon}<span aria-hidden className="absolute -top-1 -right-1.5 size-[11px] rounded-full bg-destructive ring-2 ring-background" /></span> : icon}
      <span className="min-w-0 flex-1">{children}</span>
      {count != null && <span className="text-control leading-none font-bold text-muted-foreground">{count}</span>}
    </button>
  );
}
