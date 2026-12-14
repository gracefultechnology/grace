import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeShortcutClusterProps } from "./HomeShortcutCluster.tsx";
import { libraryShortcut, videoShortcut } from "./HomeShortcutTile.meta.tsx";

const open = fn();
const edit = fn();

export const meta: ComponentMeta<HomeShortcutClusterProps> = {
  args: { items: [videoShortcut, libraryShortcut], onOpenShortcut: open, onEdit: edit },
  examples: {
    Single: { items: [libraryShortcut] },
    Compact: { compact: true },
  },
  decorator: (story) => <div className="h-[360px] w-[470px] bg-gradient-frame-soft p-5">{story()}</div>,
  play: {
    Default: tapCalls("Library", open, { args: [libraryShortcut], rest: true }),
    Single: tapCalls("Edit shortcuts", edit, { rest: true }),
  },
};
