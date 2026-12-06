import { cn } from "../lib/cn.ts";

const fading = "transition-opacity duration-slow ease-out-cubic will-change-[opacity] group-data-dragging/home:transition-none motion-reduce:transition-none";

export const turnsNear = { "data-turn": "near", className: fading } as const;

export const turnsFar = { "data-turn": "far", className: cn("opacity-0", fading) } as const;

export type Turning = { near: HTMLElement[]; far: HTMLElement[]; shown?: string; faded?: string; side?: "left" | "right" };

const turned = (card: Element, part: "near" | "far") => [...card.querySelectorAll<HTMLElement>(`[data-turn=${part}]`)];

export const turningOf = (card: Element): Turning => ({ near: turned(card, "near"), far: turned(card, "far") });

export function showTurn(turning: Turning, away: number, side: 1 | -1) {
  const shown = Math.max(0, 1 - away * 3).toFixed(3);
  const faded = away.toFixed(3);
  const toward = side > 0 ? "right" : "left";
  if (turning.shown !== shown) {
    turning.shown = shown;
    for (const part of turning.near) part.style.opacity = shown;
  }
  if (turning.faded !== faded || turning.side !== toward) {
    for (const part of turning.far) {
      if (turning.faded !== faded) part.style.opacity = faded;
      if (turning.side !== toward) part.dataset.side = toward;
    }
    turning.faded = faded;
    turning.side = toward;
  }
}
