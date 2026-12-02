import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { WifiHelpPageProps } from "./WifiHelpPage.tsx";
import { settingsPage } from "./WifiNetworkList.meta.tsx";

const check = fn();
const choose = fn();

export const meta: ComponentMeta<WifiHelpPageProps> = {
  args: { name: "Home Network", onCheck: check, onChooseAnother: choose },
  decorator: settingsPage,
  play: {
    Default: tapCalls("Check again", check, { rest: true }),
    "Check Still": tapCalls("Choose another network", choose, { rest: true }),
  },
};
