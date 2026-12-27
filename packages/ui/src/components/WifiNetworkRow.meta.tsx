import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { WifiNetworkRowProps } from "./WifiNetworkRow.tsx";
import { settingsPage } from "./WifiNetworkList.meta.tsx";

const retry = fn();
const getHelp = fn();

export const meta: ComponentMeta<WifiNetworkRowProps> = {
  args: { name: "Sunrise Community Center", signal: 2, locked: true, onClick: () => {}, onRetry: retry },
  examples: {
    Open: { name: "Riverside Library Guest", locked: false },
    Weak: { name: "Xfinity WiFi", signal: 1, locked: false },
  },
  states: {
    Connected: { name: "Home Network", signal: 3, state: "connected" },
    Connecting: { name: "NETGEAR-4F2", state: "connecting", onClick: undefined },
    Failed: { name: "Home Network", state: "failed", onRetry: retry, onClick: undefined },
    "No internet": { name: "Home Network", state: "noInternet", onGetHelp: getHelp, onClick: undefined },
    "Sign-in needed": { name: "Riverside Library Guest", state: "signInNeeded", onClick: undefined },
  },
  decorator: settingsPage,
  play: {
    Failed: tapCalls("Try again", retry),
    "No internet": tapCalls("Get help", getHelp),
  },
};
