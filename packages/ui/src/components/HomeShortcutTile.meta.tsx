import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { tapCalls } from "./Button.meta.tsx";
import type { HomeShortcutItem, HomeShortcutTileProps } from "./HomeShortcutTile.tsx";

const openShortcut = fn();

const youtubeTile: HomeShortcutItem = {
  id: "youtube", title: "YouTube", subtitle: "Videos", url: "https://www.youtube.com/", origin: "https://www.youtube.com", kind: "DefaultShortcut",
};
const spotifyTile: HomeShortcutItem = {
  id: "spotify", title: "Spotify", subtitle: "Music", url: "https://open.spotify.com/", origin: "https://open.spotify.com", kind: "DefaultShortcut",
};
const instacartTile: HomeShortcutItem = {
  id: "instacart", title: "Instacart", subtitle: "Delivery", url: "https://www.instacart.com/", origin: "https://www.instacart.com", kind: "DefaultShortcut",
};
const wikipediaTile: HomeShortcutItem = {
  id: "wikipedia", title: "Wikipedia", subtitle: "Encyclopedia", url: "https://en.wikipedia.org/", origin: "https://en.wikipedia.org", kind: "DefaultShortcut",
};

export const defaultShortcutItems: readonly HomeShortcutItem[] = [
  youtubeTile,
  spotifyTile,
  instacartTile,
  { id: "uber", title: "Uber", subtitle: "Rides", url: "https://m.uber.com/", origin: "https://m.uber.com", kind: "DefaultShortcut" },
  { id: "taskrabbit", title: "TaskRabbit", subtitle: "Home Services", url: "https://www.taskrabbit.com/", origin: "https://www.taskrabbit.com", kind: "DefaultShortcut" },
  { id: "facebook", title: "Facebook", subtitle: "Social", url: "https://www.facebook.com/", origin: "https://www.facebook.com", kind: "DefaultShortcut" },
  { id: "instagram", title: "Instagram", subtitle: "Social", url: "https://www.instagram.com/", origin: "https://www.instagram.com", kind: "DefaultShortcut" },
  wikipediaTile,
];

export const meta: ComponentMeta<HomeShortcutTileProps> = {
  args: {
    shortcut: youtubeTile,
    onClick: openShortcut,
    className: "h-[245px] w-[227px]",
  },
  examples: {
    Spotify: { shortcut: spotifyTile, onClick: openShortcut, className: "h-[245px] w-[227px]" },
    Instacart: { shortcut: instacartTile, onClick: openShortcut, className: "h-[245px] w-[227px]" },
    Wikipedia: { shortcut: wikipediaTile, onClick: openShortcut, className: "h-[245px] w-[227px]" },
    Custom: {
      shortcut: { id: "allrecipes", title: "Allrecipes", subtitle: "Recipes", url: "https://www.allrecipes.com/", origin: "https://www.allrecipes.com", kind: "CustomShortcut" },
      onClick: openShortcut,
      className: "h-[245px] w-[227px]",
    },
    Compact: { shortcut: youtubeTile, compact: true, onClick: openShortcut, className: "h-[82px] w-[220px]" },
  },
  decorator: (story) => <div className="bg-gradient-frame-soft p-12">{story()}</div>,
  play: {
    Default: tapCalls("YouTube Videos", openShortcut, { rest: true }),
  },
};
