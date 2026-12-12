import { expect, fn, userEvent, within } from "storybook/test";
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
    seniorName: "Arthur",
    sidebandSummary: "Browsing the City Water website",
    pointer: { x: 64, y: 42 },
    onPointerPlace: placePointer,
    onTakeoverTap: takeoverTap,
    footer: <StopSafeZonePill size="compact" />,
  },
  examples: {
    "View Only": { mode: "ViewOnly", pointer: undefined },
    "Active Takeover": { mode: "ActiveTakeover", pointer: undefined, sidebandSummary: "Adding a clinic visit to the calendar" },
    "Protected Screen": { mode: "ActiveTakeover", protectedSurface: true, pointer: undefined },
    Countdown: { mode: "CoPilotPointer", phase: "Countdown", countdownSec: 8, pointer: undefined },
    Idle: { mode: "ViewOnly", phase: "Idle", pointer: undefined, footer: undefined },
  },
  decorator: (story) => <div className="max-w-[520px] bg-surface-subtle p-6">{story()}</div>,
  play: {
    Default: tapCalls("Point at a spot on Arthur's screen", placePointer, { rest: true }),
    "Active Takeover": async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      takeoverTap.mockClear();
      const surface = within(canvasElement).getByRole("button", { name: "Tap Arthur's screen" });
      surface.focus();
      await userEvent.keyboard("{ArrowRight}{ArrowDown}{Enter}");
      await expect(takeoverTap).toHaveBeenCalledWith({ x: 55, y: 55 });
      await expect(canvasElement.querySelector("[data-takeover-ring]")).not.toBeNull();
      surface.blur();
    },
  },
};
