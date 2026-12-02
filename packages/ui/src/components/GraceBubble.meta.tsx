import { Wifi } from "lucide-react";
import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import { GraceBubbleAction, type GraceBubbleProps } from "./GraceBubble.tsx";

const connect = fn();

export const meta: ComponentMeta<GraceBubbleProps> = {
  args: { activity: "speaking", children: "Hi Margaret.", rest: "What can I help with?" },
  examples: {
    Said: { activity: undefined, children: "Your bill is $84.20, due tomorrow, Thursday. Does that look right to you?", rest: undefined },
    Thinking: { activity: "thinking", children: undefined, rest: undefined },
    Working: { activity: "working", children: "Carrying on.", rest: undefined },
    "Working mid-sentence": { activity: "working", children: "Opening", rest: "Chase for you." },
    Paused: { activity: undefined, children: "Hi Margaret", rest: undefined, stopped: "Paused" },
    Interrupted: { activity: undefined, children: "Your statement balance is", rest: undefined, stopped: "Interrupted" },
    "With a step": {
      tone: "system",
      activity: undefined,
      children: "Grace needs the internet to talk. Connect to Wi-Fi and she’ll be right back.",
      rest: undefined,
      action: <GraceBubbleAction onClick={connect}><Wifi aria-hidden size={22} strokeWidth={2.2} />Connect</GraceBubbleAction>,
    },
    Removed: { activity: undefined, children: undefined, rest: undefined, removed: true },
  },
  play: { "With a step": tapCalls("Connect", connect, { rest: true }) },
  decorator: (story) => <div className="group/grace w-[1130px] bg-background p-6">{story()}</div>,
};
