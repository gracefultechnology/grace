import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { CompanionTabBarProps } from "./CompanionTabBar.tsx";

const selectTab = fn();

export const meta: ComponentMeta<CompanionTabBarProps> = {
  args: {
    activeTab: "HomeTab",
    onSelectTab: selectTab,
  },
  examples: {
    "Calendar Active": { activeTab: "CalendarTab" },
    "People Active": { activeTab: "PeopleTab" },
    "With Badges": { activeTab: "HomeTab", badges: { HomeTab: 2, PeopleTab: 1 } },
  },
  decorator: (story) => <div className="max-w-[430px] bg-surface-subtle p-4">{story()}</div>,
  play: {
    Default: tapCalls("People", selectTab, { args: ["PeopleTab"], rest: true }),
  },
};
