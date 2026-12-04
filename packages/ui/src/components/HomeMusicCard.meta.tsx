import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { HomeMusicCardProps } from "./HomeMusicCard.tsx";

const onOpen = fn();
const onTogglePlay = fn();

export const musicCard: HomeMusicCardProps = {
  title: "Music",
  status: "Classic FM",
  detail: "Playing · Beethoven Piano Concerto No. 5",
  playing: true,
  onClick: onOpen,
  onTogglePlay,
};

export const meta: ComponentMeta<HomeMusicCardProps> = {
  args: { ...musicCard, className: "h-[270px] w-[470px]" },
  examples: {
    Paused: { ...musicCard, playing: false, detail: "Tap Play to listen", className: "h-[270px] w-[470px]" },
    Offline: { ...musicCard, playing: false, toggleDisabled: true, status: "Needs the internet", detail: undefined, className: "h-[270px] w-[470px]" },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-12">{story()}</div>,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByRole("button", { name: "Pause" }));
      await expect(onTogglePlay).toHaveBeenCalled();
    },
  },
};
