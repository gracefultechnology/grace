import { expect, fn, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { RetryNoticeProps } from "./RetryNotice.tsx";
import { settingsPage } from "./WifiNetworkList.meta.tsx";

const retry = fn();

export const meta: ComponentMeta<RetryNoticeProps> = {
  args: { children: "Your choices aren’t saved yet. They’re still in use on this tablet.", onRetry: retry },
  examples: {
    "No retry": { children: "The screen brightness couldn’t be changed.", onRetry: undefined },
    "With custom class": { className: "mt-2.5" },
  },
  decorator: settingsPage,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      const alert = canvas.getByRole("alert");
      const button = canvas.getByRole("button", { name: "Try again" });
      await expect(alert.className).toContain("flex-wrap");
      await expect(alert.className).toContain("sm:flex-nowrap");
      await expect(button.className).toContain("w-full");
      await expect(button.className).toContain("shrink-0");
      await expect(button.className).toContain("sm:w-auto");
      await tapCalls("Try again", retry)({ canvasElement });
    },
    "With custom class": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const alert = within(canvasElement).getByRole("alert");
      await expect(alert.className).toContain("mt-2.5");
      await expect(alert.className).toContain("flex-wrap");
      await expect(alert.className).toContain("sm:flex-nowrap");
    },
  },
};
