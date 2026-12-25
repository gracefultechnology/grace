import type { ReactNode } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Button } from "./Button.tsx";
import type { WifiCurrent, WifiNetwork, WifiNetworkListProps } from "./WifiNetworkList.tsx";

export const current: WifiCurrent = { name: "Home Network", signal: 3, locked: true, state: "connected" };
export const nearby: WifiNetwork[] = [
  { name: "Riverside Library Guest", signal: 2 },
  { name: "Sunrise Community Center", signal: 2, locked: true },
  { name: "NETGEAR-4F2", signal: 2, locked: true },
  { name: "Smith family", signal: 2, locked: true },
  { name: "Xfinity WiFi", signal: 1 },
  ...["DIRECT-printer", "Apartment 2B", "Garcia home", "TP-Link_7A31", "Apartment 3C", "Linksys-guest", "Ring Setup", "ATT-2849", "Verizon_X9K4", "CenturyLink5512"].map((name) => ({ name, signal: 1, locked: true })),
];

export const settingsPage = (story: () => ReactNode) => <div className="w-[852px] bg-background p-6 font-sans">{story()}</div>;

const select = fn();
const more = fn();
const retry = fn();
const getHelp = fn();
const open = fn();
const turnOn = fn();

export const meta: ComponentMeta<WifiNetworkListProps> = {
  args: { current, networks: nearby, onSelect: select, onExpandedChange: more, onTurnOn: turnOn, onRetry: retry, onOpenCurrent: open },
  examples: {
    Expanded: { expanded: true },
    Connecting: { current: { name: "NETGEAR-4F2", signal: 2, state: "connecting" }, networks: nearby.filter((n) => n.name !== "NETGEAR-4F2") },
    Offline: { current: undefined },
    "Join failed": { current: { name: "NETGEAR-4F2", signal: 2, state: "failed" }, networks: nearby.filter((n) => n.name !== "NETGEAR-4F2") },
    "Join failed, still connected": { current: { name: "NETGEAR-4F2", signal: 2, state: "failed" }, networks: [{ name: "Home Network", signal: 3, locked: true, connected: true }, ...nearby.filter((n) => n.name !== "NETGEAR-4F2")] },
    "No internet": { current: { name: "Home Network", signal: 3, state: "noInternet" }, onGetHelp: getHelp },
    "Sign-in needed": { current: { name: "Riverside Library Guest", signal: 2, state: "signInNeeded" }, networks: nearby.slice(1) },
    "Nothing nearby": { status: "none", current: undefined, networks: [], action: <Button variant="prominent" size="pill">Look again</Button> },
  },
  decorator: settingsPage,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByRole("button", { name: "NETGEAR-4F2" }));
      await expect(select).toHaveBeenCalledWith("NETGEAR-4F2");
      await userEvent.click(canvas.getByRole("button", { name: "Show 11 more networks" }));
      await expect(more).toHaveBeenCalledWith(true);
      await userEvent.click(canvas.getByRole("button", { name: /Home Network/ }));
      await expect(open).toHaveBeenCalled();
    },
    Offline: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByText("Choose your network below")).toBeTruthy();
      await expect(canvas.queryByRole("button", { name: "Connect" })).toBeNull();
    },
    "Sign-in needed": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByText("This network needs a sign-in page that this tablet can’t open. You can choose another network.")).toBeTruthy();
      await expect(canvas.queryByRole("button", { name: /Sign in/ })).toBeNull();
    },
    "No internet": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Get help" }));
      await expect(getHelp).toHaveBeenCalled();
    },
    "Join failed": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Try again" }));
      await expect(retry).toHaveBeenCalled();
    },
    "Status Off": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.queryByRole("button", { name: "NETGEAR-4F2" })).toBeNull();
      await userEvent.click(canvas.getByRole("button", { name: "Turn on" }));
      await expect(turnOn).toHaveBeenCalled();
    },
  },
};
