import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { RemoteMirrorFrameProps } from "./RemoteMirrorFrame.tsx";
import { StopSafeZonePill } from "./StopSafeZonePill.tsx";

const placePointer = fn();
const takeoverTap = fn();

export const meta: ComponentMeta<RemoteMirrorFrameProps> = {
  args: {
    mode: "CoPilotPointer",
    phase: "Live",
    viewportEpoch: 4,
    seniorName: "Arthur",
    sidebandSummary: "Browser · City Water utility portal",
    pointer: { x: 64, y: 42 },
    onPointerPlace: placePointer,
    onTakeoverTap: takeoverTap,
    footer: <StopSafeZonePill size="compact" />,
  },
  examples: {
    "View Only": { mode: "ViewOnly", pointer: undefined },
    "Active Takeover": { mode: "ActiveTakeover", pointer: undefined, sidebandSummary: "Calendar · Adding clinic visit" },
    "Protected Screen": { mode: "ActiveTakeover", protectedSurface: true, pointer: undefined },
    Countdown: { mode: "CoPilotPointer", phase: "Countdown", countdownSec: 8, pointer: undefined },
    Idle: { mode: "ViewOnly", phase: "Idle", pointer: undefined, footer: undefined },
  },
  decorator: (story) => <div className="max-w-[520px] bg-surface-subtle p-6">{story()}</div>,
  play: {
    Default: tapCalls("Place Co-Pilot pointer on Arthur's screen", placePointer, { rest: true }),
    "Active Takeover": tapCalls("Tap Arthur's screen in Active Takeover", takeoverTap, { rest: true }),
  },
};
