import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { GraceOfferProps } from "./GraceOffer.tsx";

const add = fn();
const askGrace = fn();
const addToCalendar = fn();

export const passwordsOffer: GraceOfferProps = { message: "Grace offers to save them as you sign in", action: "Add one", onAction: add };

export const meta: ComponentMeta<GraceOfferProps> = {
  args: passwordsOffer,
  examples: {
    "Without a step": { message: "Grace offers to save them as you sign in" },
    "Line in a card": { layout: "line", message: "Ask Grace to add to your calendar.", onAction: addToCalendar },
    "Row beside a page's step": { layout: "row", message: "Not sure how? Ask Grace to help.", onAction: askGrace },
  },
  decorator: (story) => <div className="w-[453px] bg-gradient-frame-soft p-6">{story()}</div>,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Add one" }));
      await expect(add).toHaveBeenCalled();
    },
    "Line in a card": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Ask Grace to add to your calendar." }));
      await expect(addToCalendar).toHaveBeenCalled();
    },
    "Row beside a page's step": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Not sure how? Ask Grace to help." }));
      await expect(askGrace).toHaveBeenCalled();
    },
  },
};
