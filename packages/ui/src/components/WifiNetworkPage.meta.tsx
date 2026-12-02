import { expect, fn, screen, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { WifiNetworkPageProps } from "./WifiNetworkPage.tsx";
import { settingsPage } from "./WifiNetworkList.meta.tsx";

const ask = fn();
const forget = fn();
const keep = fn();

export const meta: ComponentMeta<WifiNetworkPageProps> = {
  args: { name: "Home Network", signal: 3, locked: true, onAskForget: ask, onForget: forget, onKeep: keep },
  examples: {
    "Asked to forget": { forgetAsked: true },
  },
  decorator: settingsPage,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Forget this network" }));
      await expect(ask).toHaveBeenCalled();
    },
    "Asked to forget": async () => {
      keep.mockClear();
      await userEvent.click(await screen.findByRole("button", { name: "Keep it" }));
      await expect(keep).toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Forget network" }));
      await expect(forget).toHaveBeenCalled();
    },
  },
};
