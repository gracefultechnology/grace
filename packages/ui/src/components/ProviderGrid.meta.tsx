import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { ProviderGridProps } from "./ProviderGrid.tsx";
import { settingsPage } from "./WifiNetworkList.meta.tsx";

const choose = fn();
const askGrace = fn();
const graceAccount = fn();

export const meta: ComponentMeta<ProviderGridProps> = {
  args: { onChoose: choose, onAskGrace: askGrace },
  examples: {
    "Add an email": { bare: true },
    "Ask Grace refused": { onAskGrace: undefined },
    "Choose refused": { onChoose: undefined },
    "Only through Grace": { offered: [], onChoose: undefined, onGraceAccount: graceAccount },
    "Grace points at Outlook": { guide: { targetId: "outlook", kind: "instruction", title: "Tap Outlook", onClose: fn() } },
  },
  decorator: settingsPage,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      choose.mockClear();
      await userEvent.click(canvas.getByRole("button", { name: /Outlook/ }));
      await expect(choose).toHaveBeenCalledWith("outlook");
      await userEvent.click(canvas.getByRole("button", { name: "Ask Grace" }));
      await expect(askGrace).toHaveBeenCalled();
    },
    "Ask Grace refused": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByText("Not sure which?")).toBeTruthy();
      await expect(canvas.queryByRole("button", { name: "Ask Grace" })).toBeNull();
    },
    "Choose refused": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.getByText("Outlook")).toBeTruthy();
      await expect(canvas.queryAllByRole("button").map((button) => button.textContent)).toEqual(["Ask Grace"]);
    },
    "Only through Grace": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      graceAccount.mockClear();
      await expect(canvas.getAllByRole("button").map((button) => button.textContent)).toEqual([expect.stringContaining("Gmail"), "Ask Grace"]);
      await expect(canvas.getByText("Also Hotmail, Live, MSN and Microsoft 365 · Not ready yet")).toBeTruthy();
      await expect(canvas.getAllByText(/Not ready yet$/)).toHaveLength(5);
      await expect(canvas.getByText("If yours isn’t ready yet, you can still read it on its own website.")).toBeTruthy();
      await userEvent.click(canvas.getByRole("button", { name: /Gmail/ }));
      await expect(graceAccount).toHaveBeenCalled();
    },
    "Add an email": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await expect(canvas.queryByRole("button", { name: "Ask Grace" })).toBeNull();
      choose.mockClear();
      await userEvent.click(canvas.getByRole("button", { name: "Other email" }));
      await expect(choose).toHaveBeenCalledWith("other");
    },
  },
};
