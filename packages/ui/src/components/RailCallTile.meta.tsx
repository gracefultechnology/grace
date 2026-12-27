import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { RailCallTileProps } from "./RailCallTile.tsx";

const onReturn = fn();

export const meta: ComponentMeta<RailCallTileProps> = {
  args: { name: "Susan", status: "On call", onClick: onReturn },
  decorator: (story) => <div className="bg-gradient-frame-soft p-8">{story()}</div>,
  play: {
    Default: tapCalls("Return to call with Susan", onReturn, { rest: true }),
  },
};
