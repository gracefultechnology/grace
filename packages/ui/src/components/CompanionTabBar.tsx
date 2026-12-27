import type { ComponentProps } from "react";
import { Calendar, Sun, Users, type LucideIcon } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";

export type CompanionTabId = "HomeTab" | "CalendarTab" | "PeopleTab";

export type CompanionTabItem = {
  /** Stable tab identifier matching the companion navigation model. */
  readonly id: CompanionTabId;
  /** Visible navigation label for the tab. */
  readonly label: string;
  /** Distinct route slug paired with this tab. */
  readonly route: string;
};

const companionTabs: readonly CompanionTabItem[] = [
  { id: "HomeTab", label: "Home", route: "home" },
  { id: "CalendarTab", label: "Calendar", route: "calendar" },
  { id: "PeopleTab", label: "People", route: "people" },
];

const tabIcons: Record<CompanionTabId, LucideIcon> = {
  HomeTab: Sun,
  CalendarTab: Calendar,
  PeopleTab: Users,
};

export type CompanionTabBarProps = Omit<ComponentProps<"nav">, "children"> & {
  /** Currently selected primary destination tab. */
  activeTab: CompanionTabId;
  /** Called when the caregiver selects one of the three primary tabs. */
  onSelectTab: (tab: CompanionTabId) => void;
  /** Optional unread/needs-you badge counts keyed by tab id. */
  badges?: Partial<Record<CompanionTabId, number>>;
  /** Accessible landmark name for the navigation bar. */
  navLabel?: string;
};

/**
 * Accessible three-tab mobile bottom navigation bar for the Grace Caregiver Companion app
 * (`Home`, `Calendar`, `People`) with optional pending count badges and `>= 56px` touch targets.
 * @design packages/design-system/design.md#selected
 */
export function CompanionTabBar({
  activeTab,
  onSelectTab,
  badges,
  navLabel = "Companion navigation",
  className,
  ...props
}: CompanionTabBarProps) {
  return (
    <nav
      aria-label={navLabel}
      className={cn(
        "box-border grid w-full grid-cols-3 gap-1 rounded-window border border-border bg-card/95 px-1.5 pt-1.5 pb-[max(0.5rem,var(--safe-bottom))] font-sans shadow-tab backdrop-blur-nav",
        className,
      )}
      {...props}
    >
      {companionTabs.map((tab) => {
        const Icon = tabIcons[tab.id];
        const selected = activeTab === tab.id;
        const count = badges?.[tab.id] ?? 0;
        return (
          <button
            key={tab.id}
            type="button"
            data-route={tab.route}
            aria-current={selected ? "page" : undefined}
            aria-description={count > 0 ? `${count} waiting` : undefined}
            onClick={() => onSelectTab(tab.id)}
            className={cn(
              focusRing,
              "relative flex min-h-14 min-w-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-tab px-1 py-2 text-center transition-colors duration-press ease-css-default",
              selected
                ? "bg-lavender-soft font-bold text-primary shadow-sm"
                : "font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
            )}
          >
            <span className="relative inline-flex items-center justify-center">
              <Icon aria-hidden size={22} strokeWidth={selected ? 2.4 : 2} />
              {count > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-1.5 -right-3 inline-flex min-w-5 items-center justify-center rounded-full bg-signal px-1 text-mark leading-5 font-bold text-signal-foreground shadow-badge"
                >
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </span>
            <span className="max-w-full text-detail leading-5 text-balance wrap-break-word">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
