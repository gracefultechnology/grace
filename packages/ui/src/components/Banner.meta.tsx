import { CalendarDays } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { BannerButton, type BannerProps } from "./Banner.tsx";
import { WifiSlash } from "./Rail.tsx";

const dismiss = fn();

export const connectCalendar: BannerProps = {
  tone: "dark",
  icon: <CalendarDays aria-hidden size={26} strokeWidth={2} />,
  title: "Connect your email to keep your calendar up to date",
  line: "Appointments from your email show up here automatically.",
  actions: <BannerButton>Connect email</BannerButton>,
  onDismiss: dismiss,
};

export const meta: ComponentMeta<BannerProps> = {
  args: connectCalendar,
  examples: { System: { tone: "system", icon: <WifiSlash size={28} />, title: "No internet right now", line: "You can still read your emails.", actions: <BannerButton>Connect</BannerButton> } },
  decorator: (story) => <div className="w-[682px] bg-gradient-frame-soft p-6">{story()}</div>,
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      await userEvent.click(within(canvasElement).getByRole("button", { name: "Not now" }));
      await expect(dismiss).toHaveBeenCalled();
      (document.activeElement as HTMLElement | null)?.blur();
    },
  },
};
