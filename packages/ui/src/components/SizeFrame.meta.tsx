import { expect, fireEvent, fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { SizeFrameProps } from "./SizeFrame.tsx";

const pinched = fn();

export const meta: ComponentMeta<SizeFrameProps> = {
  args: {
    size: 100,
    smallest: 100,
    largest: 200,
    onPinch: pinched,
    className: "h-[320px] w-[600px] rounded-sm bg-card shadow-paper",
    children: <div data-testid="sized-page" className="h-[300px] bg-pdf" />,
  },
  examples: { Larger: { size: 150 }, "Fills its frame": { size: 200, fill: true, children: <div className="size-full bg-pdf" /> } },
  decorator: (story) => <div className="bg-panel p-6">{story()}</div>,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      pinched.mockClear();
      const page = canvasElement.querySelector('[data-testid="sized-page"]');
      if (!page) throw new Error("The page is missing");
      const fingers = (gap: number) => [0, gap].map((clientX, identifier) => new Touch({ identifier, target: page, clientX, clientY: 0 }));
      await fireEvent.touchStart(page, { touches: fingers(100) });
      await fireEvent.touchMove(page, { touches: fingers(150) });
      await fireEvent.touchEnd(page, { touches: [] });
      await expect(pinched).toHaveBeenLastCalledWith(150);
      await fireEvent.touchStart(page, { touches: fingers(100) });
      await fireEvent.touchMove(page, { touches: fingers(900) });
      await fireEvent.touchEnd(page, { touches: [] });
      await expect(pinched).toHaveBeenLastCalledWith(200);
    },
  },
};
