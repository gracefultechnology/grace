import { useSyncExternalStore } from "react";
import type tokens from "@repo/design-system/tokens.json";

type Motion = (typeof tokens)["motion"];
type Pace = { duration: keyof Motion["duration"]; ease: keyof Motion["ease"] };

const reduced = "(prefers-reduced-motion: reduce)";

const subscribe = (change: () => void) => {
  const query = matchMedia(reduced);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

export const prefersStill = () => matchMedia(reduced).matches;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersStill, () => false);
}

export const settles = "group/settles";

function parseDuration(raw: string): number {
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return 0;
  return raw.endsWith("ms") ? value : raw.endsWith("s") ? value * 1000 : value;
}

export function play(element: Element, keyframes: Keyframe[], pace: Pace): Animation | undefined {
  if (prefersStill()) return undefined;
  const style = getComputedStyle(element);
  const duration = parseDuration(style.getPropertyValue(`--duration-${pace.duration}`).trim());
  const easing = style.getPropertyValue(`--ease-${pace.ease}`).trim() || "linear";
  return element.animate(keyframes, { duration, easing });
}
