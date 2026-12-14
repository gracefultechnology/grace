import type { ComponentProps } from "react";
import { BookOpen, Camera, Car, Globe, Music, Play, ShoppingBasket, Users, Wrench } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { defaultShortcutMediaFor } from "../lib/shortcutMedia.ts";

export type HomeShortcutKind = "DefaultShortcut" | "CustomShortcut";

export type HomeShortcutItem = {
  /** Stable identifier for the shortcut (e.g. `"youtube"`). */
  id: string;
  /** Primary display title shown in bold on the quarter tile. */
  title: string;
  /** Optional 1-line category or supporting label under the title. */
  subtitle?: string;
  /** Destination URL opened in Grace's browser when tapped. */
  url: string;
  /** Canonical origin used for deduplication and password matching. */
  origin?: string;
  /** Whether this shortcut is a default everyday web app or user-added. */
  kind?: HomeShortcutKind;
  /** Optional captured screenshot preview data URL (overrides bundled default preview when non-empty). */
  previewDataUrl?: string;
  /** Optional captured site favicon data URL (overrides bundled default favicon when non-empty). */
  faviconDataUrl?: string;
};

export type HomeShortcutBadgeProps = {
  /** The shortcut whose recognizable icon badge should be rendered. */
  shortcut: Pick<HomeShortcutItem, "id" | "url" | "origin" | "faviconDataUrl">;
  /** Badge sizing: `"sm"` for Settings rows, `"md"` for compact Home tiles, `"lg"` for full quarter tiles. */
  size?: "sm" | "md" | "lg";
  /** Optional additional class names for the badge container. */
  className?: string;
};

export type HomeShortcutTileProps = Omit<ComponentProps<"button">, "title"> & {
  /** The shortcut metadata displayed on this quarter tile. */
  shortcut: HomeShortcutItem;
  /** Compact presentation when Grace's bottom dock reduces Home's height. */
  compact?: boolean;
};

type ShortcutVisual = {
  badgeClass: string;
  renderIcon: (size: number) => React.JSX.Element;
};

function shortcutVisual(shortcut: Pick<HomeShortcutItem, "id" | "url" | "origin">): ShortcutVisual {
  const key = `${shortcut.id} ${shortcut.origin ?? ""} ${shortcut.url}`.toLowerCase();
  if (key.includes("youtube")) {
    return {
      badgeClass: "bg-destructive-soft text-destructive",
      renderIcon: (size) => <Play aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("spotify")) {
    return {
      badgeClass: "bg-ok-soft text-ok",
      renderIcon: (size) => <Music aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("instacart")) {
    return {
      badgeClass: "bg-warn-soft text-warn",
      renderIcon: (size) => <ShoppingBasket aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("uber")) {
    return {
      badgeClass: "bg-secondary text-foreground",
      renderIcon: (size) => <Car aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("taskrabbit")) {
    return {
      badgeClass: "bg-ok-soft text-ok",
      renderIcon: (size) => <Wrench aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("facebook")) {
    return {
      badgeClass: "bg-info-soft text-info",
      renderIcon: (size) => <Users aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("instagram")) {
    return {
      badgeClass: "bg-lavender-soft text-primary",
      renderIcon: (size) => <Camera aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  if (key.includes("wikipedia")) {
    return {
      badgeClass: "bg-secondary text-foreground",
      renderIcon: (size) => <BookOpen aria-hidden size={size} strokeWidth={2.2} />,
    };
  }
  return {
    badgeClass: "bg-accent text-primary",
    renderIcon: (size) => <Globe aria-hidden size={size} strokeWidth={2.2} />,
  };
}

function hostLabelOf(url: string): string {
  const parsed = URL.parse(url);
  return parsed?.hostname.replace(/^www\./u, "") ?? url;
}

const badgeSizing: Record<NonNullable<HomeShortcutBadgeProps["size"]>, { box: string; icon: number; img: string }> = {
  sm: { box: "size-11", icon: 22, img: "size-7" },
  md: { box: "size-10", icon: 20, img: "size-6" },
  lg: { box: "size-14", icon: 28, img: "size-8" },
};

/**
 * Recognizable favicon/icon badge shared between Home quarter tiles and Settings → Home shortcuts
 * so each everyday web app keeps the same visual identity everywhere (`spec/app/shortcuts.md`).
 * @model spec/app/shortcuts.md
 * @design packages/design-system/design.md#glass
 */
export function HomeShortcutBadge({ shortcut, size = "lg", className }: HomeShortcutBadgeProps) {
  const visual = shortcutVisual(shortcut);
  const dims = badgeSizing[size];
  const bundled = defaultShortcutMediaFor(shortcut);
  const faviconSrc = shortcut.faviconDataUrl || bundled?.favicon;
  if (faviconSrc) {
    return (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-tile bg-card ring-1 ring-border/70",
          dims.box,
          className,
        )}
      >
        <img src={faviconSrc} alt="" draggable={false} className={cn("object-contain", dims.img)} />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-tile",
        dims.box,
        visual.badgeClass,
        className,
      )}
    >
      {visual.renderIcon(dims.icon)}
    </span>
  );
}

function FallbackWebPreview({ shortcut }: { shortcut: HomeShortcutItem }) {
  const host = hostLabelOf(shortcut.url);
  return (
    <span aria-hidden className="flex size-full flex-col bg-panel p-2.5">
      <span className="flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 ring-1 ring-border/60">
        <span className="size-1.5 shrink-0 rounded-full bg-border" />
        <span className="truncate text-mark leading-4 font-semibold text-muted-foreground">{host}</span>
      </span>
      <span className="mt-2.5 flex flex-1 flex-col gap-1.5 px-1">
        <span className="h-2.5 w-3/4 rounded-full bg-border/70" />
        <span className="h-2 w-full rounded-full bg-border/45" />
        <span className="h-2 w-2/3 rounded-full bg-border/45" />
      </span>
    </span>
  );
}

/**
 * One quarter-tile web app shortcut on Home (`spec/app/shortcuts.md`): a single tappable
 * rounded card displaying a real website screenshot preview, bold name + 1-line subtitle,
 * and the site's favicon badge in the bottom-right corner — never a bare delete icon on Home.
 * @model spec/app/shortcuts.md
 * @design packages/design-system/design.md#glass
 */
export function HomeShortcutTile({
  shortcut,
  compact = false,
  type = "button",
  className,
  ...props
}: HomeShortcutTileProps) {
  const bundled = defaultShortcutMediaFor(shortcut);
  const previewSrc = shortcut.previewDataUrl || bundled?.preview;
  const faviconSrc = shortcut.faviconDataUrl || bundled?.favicon;
  const visual = shortcutVisual(shortcut);

  if (compact) {
    return (
      <button
        type={type}
        data-shortcut-tile={shortcut.id}
        className={cn(
          focusRing,
          "relative flex size-full min-h-14 cursor-pointer items-center gap-2.5 overflow-hidden rounded-card bg-card px-2.5 py-2 text-left font-sans text-foreground shadow-launcher transition-transform duration-press ease-spring active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100",
          className,
        )}
        {...props}
      >
        <span
          data-shortcut-preview=""
          aria-hidden
          className="h-10 w-14 shrink-0 overflow-hidden rounded-tile border border-border/60 bg-panel"
        >
          {previewSrc ? (
            <img src={previewSrc} alt="" draggable={false} className="size-full object-cover object-top" />
          ) : (
            <FallbackWebPreview shortcut={shortcut} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body leading-5 font-bold text-foreground">
            {shortcut.title}
          </span>
          {shortcut.subtitle ? (
            <span className="block truncate text-caption leading-4 font-medium text-muted-foreground">
              {shortcut.subtitle}
            </span>
          ) : null}
        </span>
        <span
          data-shortcut-favicon=""
          aria-hidden
          className={cn(
            "flex size-7 shrink-0 items-center justify-center self-end overflow-hidden rounded-lg ring-1 ring-border/70",
            faviconSrc ? "bg-card" : visual.badgeClass,
          )}
        >
          {faviconSrc ? (
            <img src={faviconSrc} alt="" draggable={false} className="size-5 object-contain" />
          ) : (
            visual.renderIcon(16)
          )}
        </span>
      </button>
    );
  }

  return (
    <button
      type={type}
      data-shortcut-tile={shortcut.id}
      className={cn(
        focusRing,
        "relative flex size-full min-h-16 cursor-pointer flex-col overflow-hidden rounded-card bg-card text-left font-sans text-foreground shadow-float transition-transform duration-press ease-spring active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100",
        className,
      )}
      {...props}
    >
      <span
        data-shortcut-preview=""
        aria-hidden
        className="relative min-h-0 w-full flex-1 overflow-hidden border-b border-border/60 bg-panel"
      >
        {previewSrc ? (
          <img src={previewSrc} alt="" draggable={false} className="size-full object-cover object-top" />
        ) : (
          <FallbackWebPreview shortcut={shortcut} />
        )}
      </span>
      <span className="flex shrink-0 items-end justify-between gap-2 bg-card px-3.5 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-control leading-5 font-bold text-foreground">
            {shortcut.title}
          </span>
          {shortcut.subtitle ? (
            <span className="mt-0.5 block truncate text-detail leading-4 font-medium text-muted-foreground">
              {shortcut.subtitle}
            </span>
          ) : null}
        </span>
        <span
          data-shortcut-favicon=""
          aria-hidden
          className={cn(
            "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md shadow-badge ring-1 ring-border/70",
            faviconSrc ? "bg-card" : visual.badgeClass,
          )}
        >
          {faviconSrc ? (
            <img src={faviconSrc} alt="" draggable={false} className="size-6 object-contain" />
          ) : (
            visual.renderIcon(18)
          )}
        </span>
      </span>
    </button>
  );
}
