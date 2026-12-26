import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { GraceAttachedProps } from "./GraceAttached.tsx";

const remove = fn();

export const meta: ComponentMeta<GraceAttachedProps> = {
  args: { items: [{ id: "bill:2", name: "Riverside Electric.pdf", detail: "Page 2 of 3" }], onRemove: remove },
  examples: {
    Opening: { items: [], busy: true },
    Kept: { items: [], line: "That page may be about your health, so it stays on your tablet." },
    Picture: { items: [{ id: "roses:0", name: "Roses.jpg", picture: true }], line: "The picture goes to Grace’s cloud service just as it is, so please don’t attach one about your health." },
  },
  decorator: (story) => <div className="w-[560px] bg-gradient-frame-soft p-6">{story()}</div>,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      remove.mockClear();
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Take out Riverside Electric.pdf, Page 2 of 3" }));
      await expect(remove).toHaveBeenCalledWith("bill:2");
    },
  },
};
