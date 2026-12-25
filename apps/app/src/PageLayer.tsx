// spec/app/surface.md, "Story: Use the website under Grace's controls"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"; spec/app/surface.md, "The page fills the rect the interface measured for it"
import tokens from "@repo/design-system/tokens.json" with { type: "json" };
import { cn, settles } from "@repo/ui";
import { Effect } from "effect";
import { type ComponentProps, type ReactNode, memo, useMemo, useSyncExternalStore } from "react";
import { activeTab, tabUrl } from "../gen/app__browser.ts";
import type { PageLayer } from "../gen/app__surface.ts";
import type { Workspace } from "../gen/app__workspace.ts";
import { PageHost, Part } from "./page.vibe";
import { type Watch, WatchContext, useWatch } from "./pageWatch.ts";
import { androidHost } from "./surfacePlugin.ts";
import { type Runtime, usePageLayerSelector, useWorkspaceSelector } from "./useApp.ts";
import { websites } from "./webPage.vibe";

export function PageMeasurer({ runtime, children }: { runtime: Runtime; children: ReactNode }) {
  const watch = useMemo<Watch>(() => (element, part) => {
    runtime.runFork(Effect.flatMap(Effect.service(PageHost), (host) => host.watch(element, part)));
    return () => { runtime.runFork(Effect.flatMap(Effect.service(PageHost), (host) => host.unwatch(element))); };
  }, [runtime]);
  return <WatchContext value={watch}>{children}</WatchContext>;
}

const area = Part.Area();

export function PageArea({ className }: { className?: string }) {
  return <div ref={useWatch(area)} data-page-area="" aria-hidden className={className} />;
}

function createControlStore() {
  let drawn = false;
  let listener: (() => void) | undefined;
  return {
    part: Part.Control({
      show: (next: boolean) => {
        if (drawn === next) return;
        drawn = next;
        listener?.();
      },
    }),
    subscribe: (notify: () => void) => {
      listener = notify;
      return () => { if (listener === notify) listener = undefined; };
    },
    get: () => drawn,
  };
}

/** @model spec/app/surface.md */
export function OverPage({ className, ...props }: ComponentProps<"div">) {
  const store = useMemo(() => createControlStore(), []);
  const drawn = useSyncExternalStore(store.subscribe, store.get, store.get);
  const ref = useWatch(store.part);
  return <div ref={ref} inert={!drawn} className={cn(settles, "pointer-events-auto", !drawn && "invisible", className)} {...props} />;
}

const r = parseFloat(tokens.rounded.window);

const adopt = (element: HTMLDivElement | null) => { element?.append(websites); };

const selectHasAddress = (workspace: Workspace | undefined): boolean =>
  workspace !== undefined && tabUrl(activeTab(workspace.browser)) !== "";

const selectHole = (layer: PageLayer | undefined): string | undefined => {
  const page = androidHost && layer?.shown ? layer.page : undefined;
  if (!page || page.width <= 0 || page.height <= 0) return undefined;
  const radius = Math.min(r, page.width / 2, page.height / 2);
  return `M${page.x} ${page.y}H${page.x + page.width}V${page.y + page.height - radius}A${radius} ${radius} 0 0 1 ${page.x + page.width - radius} ${page.y + page.height}H${page.x + radius}A${radius} ${radius} 0 0 1 ${page.x} ${page.y + page.height - radius}Z`;
};

export const PageBackdrop = memo(function PageBackdrop({ className }: { className?: string }) {
  const hasAddress = useWorkspaceSelector(selectHasAddress);
  const rawHole = usePageLayerSelector(selectHole);
  const hole = hasAddress ? rawHole : undefined;
  return (
    <>
      <div aria-hidden className={className} style={hole ? { clipPath: `path(evenodd, "M0 0H100000V100000H0Z${hole}")` } : undefined} />
      <div ref={adopt} className="contents" />
    </>
  );
});
