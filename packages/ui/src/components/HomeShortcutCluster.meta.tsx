import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeShortcutClusterProps } from "./HomeShortcutCluster.tsx";
import { defaultShortcutItems } from "./HomeShortcutTile.meta.tsx";

const openShortcut = fn();
const editShortcuts = fn();

export const meta: ComponentMeta<HomeShortcutClusterProps> = {
  args: {
    items: defaultShortcutItems.slice(0, 4),
    onOpenShortcut: openShortcut,
    onEdit: editShortcuts,
    className: "h-[560px] w-[470px]",
  },
  examples: {
    "Second Cluster": {
      items: defaultShortcutItems.slice(4, 8),
      onOpenShortcut: openShortcut,
      onEdit: editShortcuts,
      className: "h-[560px] w-[480px]",
    },
    "Three Quarters": {
      items: defaultShortcutItems.slice(4, 7),
      onOpenShortcut: openShortcut,
      onEdit: editShortcuts,
      className: "h-[560px] w-[480px]",
    },
    "Vertical Pair": {
      items: defaultShortcutItems.slice(0, 2),
      onOpenShortcut: openShortcut,
      onEdit: editShortcuts,
      className: "h-[560px] w-[470px]",
    },
    "Single Quarter": {
      items: defaultShortcutItems.slice(0, 1),
      onOpenShortcut: openShortcut,
      onEdit: editShortcuts,
      className: "h-[560px] w-[470px]",
    },
    Compact: {
      items: defaultShortcutItems.slice(0, 4),
      onOpenShortcut: openShortcut,
      onEdit: editShortcuts,
      compact: true,
      className: "h-[210px] w-[470px]",
    },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-12">{story()}</div>,
  play: {
    Default: tapCalls("YouTube Videos", openShortcut, { args: [defaultShortcutItems[0]], rest: true }),
  },
};
