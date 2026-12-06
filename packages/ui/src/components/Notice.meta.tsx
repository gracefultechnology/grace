import { Check, CircleAlert } from "lucide-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { cn } from "../lib/cn.ts";
import { NoticeButton, type NoticeProps } from "./Notice.tsx";
import { WifiSlash } from "./Rail.tsx";
import { besideRail, TabletScreen } from "./TabletScreen.tsx";
import { WifiSignal } from "./WifiSignal.tsx";

const close = fn();
const step = fn();

export const compactGrace = { height: 260, standIn: <div aria-hidden className={cn(besideRail, "bottom-1.5 z-[3] hidden h-[260px] rounded-window bg-background shadow-window group-has-[.above-grace]/tablet:block")} /> };

const done = <Check aria-hidden size={30} strokeWidth={2.8} />;
const offline: NoticeProps = { icon: <WifiSlash size={30} />, title: "No internet right now", line: "Grace and email need it.", actions: <NoticeButton prominent onClick={step}>Connect</NoticeButton>, onClose: close, placement: "screen" };

export const meta: ComponentMeta<NoticeProps> = {
  args: offline,
  examples: {
    "Back online": { icon: <WifiSignal size={30} strength={3} />, title: "Back online", line: "Grace can talk again.", actions: undefined },
    Done: { icon: done, tone: "ok", title: "Saved to your calendar", line: undefined, actions: undefined },
    Undo: { icon: done, tone: "ok", title: "Moved to Trash", line: undefined, actions: <NoticeButton onClick={step}>Undo</NoticeButton> },
    Error: { icon: <CircleAlert aria-hidden size={30} strokeWidth={2.2} />, tone: "error", title: "Gmail needs you to sign in", line: "Until you do, new email and appointments won’t come in.", actions: <NoticeButton prominent onClick={step}>Sign in</NoticeButton> },
    "Over Grace": { className: "above-grace" },
    Inline: { placement: "inline" },
  },
  decorator: (story) => (
    <TabletScreen className="group/tablet">
      {story()}
      {compactGrace.standIn}
    </TabletScreen>
  ),
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByRole("button", { name: "Connect" }));
      await expect(step).toHaveBeenCalled();
      const button = canvas.getByRole("button", { name: "Close" });
      await userEvent.click(button);
      await expect(close).toHaveBeenCalled();
      button.blur();
    },
  },
};
