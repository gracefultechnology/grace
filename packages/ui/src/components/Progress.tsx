import type { ComponentProps } from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "../lib/cn.ts";

export type ProgressProps = Omit<ComponentProps<typeof ProgressPrimitive.Root>, "children"> & {
  /** How much is done, from 0 to `max`; leave out while the amount is unknown. */
  value?: number | null;
  /** The value that means done. */
  max?: number;
};

/**
 * A bar for work whose length is known, the indigo fill of the prototype's `.vol .tr`. Name it with `aria-label`.
 * @design packages/design-system/design.md#selected
 */
export function Progress({ value, max = 100, className, ...props }: ProgressProps) {
  const validMax = Number.isFinite(max) && max > 0;
  const safeMax = validMax ? max : 100;
  const done = value == null || !Number.isFinite(value) ? null : validMax ? Math.min(Math.max(value, 0), max) : 0;
  return (
    <ProgressPrimitive.Root value={done} max={safeMax} className={cn("h-3.5 w-full overflow-hidden rounded-full bg-primary/12", className)} {...props}>
      <ProgressPrimitive.Indicator
        className={cn("size-full origin-left rounded-full bg-primary transition-transform duration-progress ease-css-default", done === null && "animate-pulse motion-reduce:animate-none")}
        style={done === null ? undefined : { transform: `translateX(${(done / safeMax - 1) * 100}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
