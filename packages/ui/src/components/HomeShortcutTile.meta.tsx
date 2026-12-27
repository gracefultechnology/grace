import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeShortcutItem, HomeShortcutTileProps } from "./HomeShortcutTile.tsx";

export const videoShortcut: HomeShortcutItem = { id: "youtube", title: "YouTube", url: "https://www.youtube.com/" };
export const libraryShortcut: HomeShortcutItem = { id: "library", title: "Library", url: "https://library.example.org/" };
const open = fn();

export const meta: ComponentMeta<HomeShortcutTileProps> = {
  args: { shortcut: videoShortcut, onClick: open },
  examples: {
    Custom: { shortcut: libraryShortcut },
    Compact: { compact: true },
  },
  decorator: (story) => <div className="h-52 w-64 bg-gradient-frame-soft p-5">{story()}</div>,
  play: { Default: tapCalls("YouTube", open, { rest: true }) },
};
