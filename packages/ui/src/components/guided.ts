import { createElement, type ReactNode } from "react";
import { GuideAnchor, type Guide, type GuideAnchorProps } from "./GuideAnchor.tsx";

export function guided<Target extends string>(
  guide: Guide<Target> | undefined,
  targetId: Target,
  target: ReactNode,
  anchor?: Pick<GuideAnchorProps, "radius" | "placement" | "className">,
) {
  if (guide?.targetId !== targetId) return target;
  const { targetId: _targetId, ...pointing } = guide;
  return createElement(GuideAnchor, { ...anchor, ...pointing, children: target });
}
