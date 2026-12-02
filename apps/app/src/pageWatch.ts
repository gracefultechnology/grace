import { createContext, use, useCallback } from "react";
import type { Part } from "./page.vibe";

export type Watch = (element: HTMLElement, part: Part) => () => void;
export const WatchContext = createContext<Watch | null>(null);

export function useWatch(part: Part) {
  const watch = use(WatchContext);
  if (!watch) throw new Error("outside PageMeasurer");
  return useCallback((element: HTMLElement | null) => element ? watch(element, part) : undefined, [watch, part]);
}
