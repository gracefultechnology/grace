import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { StopSafeZonePillProps } from "./StopSafeZonePill.tsx";

const onStop = fn();

export const meta: ComponentMeta<StopSafeZonePillProps> = {
  args: { kind: "stop-sharing", size: "tablet", onClick: onStop },
  examples: {
    Countdown: { kind: "stop-sharing", countdown: "8s", size: "tablet", onClick: onStop },
    "Emergency Cancel": { kind: "emergency-cancel", size: "tablet", onClick: onStop },
    Compact: { kind: "stop-sharing", size: "compact", onClick: onStop },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-8">{story()}</div>,
  play: {
    Default: tapCalls("Stop Sharing", onStop, { rest: true }),
    "Emergency Cancel": tapCalls("Cancel Emergency", onStop, { rest: true }),
  },
};
