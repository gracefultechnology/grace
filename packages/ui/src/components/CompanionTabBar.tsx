import type { ComponentProps } from "react";
import { Calendar, MonitorSmartphone, ShieldCheck, ShoppingBag, Sun, type LucideIcon } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";

export type CompanionTabId = "TodayTab" | "CalendarTab" | "ServicesTab" | "HelpScreenTab" | "VaultCircleTab";

export type CompanionTabItem = {
  /** Stable tab identifier matching the companion navigation model. */
  readonly id: CompanionTabId;
  /** Visible navigation label for the tab. */
  readonly label: string;
  /** Distinct route slug paired with this tab. */
  readonly route: string;
};

export type CompanionTabBadges = Partial<Record<CompanionTabId, number>>;

export const companionTabs: readonly CompanionTabItem[] = [
  { id: "TodayTab", label: "Today", route: "today" },
  { id: "CalendarTab", label: "Calendar", route: "calendar" },
  { id: "ServicesTab", label: "Services", route: "services" },
  { id: "HelpScreenTab", label: "Help & Screen", route: "help-screen" },
  { id: "VaultCircleTab", label: "Vault & Circle", route: "vault-circle" },
];

const tabIcons: Record<CompanionTabId, LucideIcon> = {
  TodayTab: Sun,
  CalendarTab: Calendar,
  ServicesTab: ShoppingBag,
  HelpScreenTab: MonitorSmartphone,
  VaultCircleTab: ShieldCheck,
};

export type CompanionTabBarProps = Omit<ComponentProps<"nav">, "children"> & {
  /** Currently selected primary destination tab. */
  activeTab: CompanionTabId;
  /** Called when the caregiver selects one of the five primary tabs. */
  onSelectTab: (tab: CompanionTabId) => void;
  /** Optional unread or pending item counts displayed in chartreuse pills for tabs with count > 0. */
  badges?: CompanionTabBadges;
  /** Accessible landmark name for the navigation bar. */
  navLabel?: string;
};

/**
 * Accessible five-tab mobile bottom navigation bar for the Grace Caregiver Companion app
 * (`Today`, `Calendar`, `Services`, `Help & Screen`, `Vault & Circle`) with chartreuse `signal`
 * badge counts and `>= 44px` touch targets.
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
        "box-border grid w-full grid-cols-5 gap-1 rounded-window border border-border bg-card/95 p-1.5 font-sans shadow-tab backdrop-blur-nav",
        className,
      )}
      {...props}
    >
      {companionTabs.map((tab) => {
        const Icon = tabIcons[tab.id];
        const selected = activeTab === tab.id;
        const count = badges?.[tab.id] ?? 0;
        const badgeText = count > 99 ? "99+" : String(count);
        return (
          <button
            key={tab.id}
            type="button"
            data-route={tab.route}
            aria-current={selected ? "page" : undefined}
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
              {count > 0 ? (
                <span
                  aria-hidden
                  className="absolute -top-2 -right-3.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-signal px-1.5 text-mark leading-none font-bold text-signal-foreground tabular-nums"
                >
                  {badgeText}
                </span>
              ) : null}
            </span>
            <span className="max-w-full text-mark leading-4 text-balance wrap-break-word">{tab.label}</span>
            {count > 0 ? (
              <span className="sr-only">
                {" "}
                {count > 99 ? "more than 99 alerts" : count === 1 ? "1 alert" : `${count} alerts`}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
