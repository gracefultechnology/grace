import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { CompanionTabBarProps } from "./CompanionTabBar.tsx";

const selectTab = fn();

export const meta: ComponentMeta<CompanionTabBarProps> = {
  args: {
    activeTab: "TodayTab",
    onSelectTab: selectTab,
    badges: { ServicesTab: 2, HelpScreenTab: 1 },
  },
  examples: {
    "Services Active": { activeTab: "ServicesTab", badges: { ServicesTab: 3, VaultCircleTab: 1 } },
    "Vault Active": { activeTab: "VaultCircleTab", badges: { TodayTab: 120 } },
    "No Badges": { activeTab: "CalendarTab", badges: {} },
  },
  decorator: (story) => <div className="max-w-[430px] bg-surface-subtle p-4">{story()}</div>,
  play: {
    Default: tapCalls("Services 2 alerts", selectTab, { args: ["ServicesTab"], rest: true }),
  },
};
