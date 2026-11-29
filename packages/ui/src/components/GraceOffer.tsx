import type { ComponentProps } from "react";
import { ChevronRight, Sparkle } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { Button } from "./Button.tsx";

export type GraceOfferProps = Omit<ComponentProps<"div">, "children"> & {
  /** What Grace can do for the person here, in one line: "Grace offers to save them as you sign in". A row folds its step into the line: "Not sure how? Ask Grace to help." */
  message: string;
  /** The one step that starts it, on a strip: "Add one". */
  action?: string;
  /** Takes that step: the strip's button, or the whole row. */
  onAction?: () => void;
  /** `strip`: the step is a prominent button. `row`: the whole row is the step, quieter, beside a page's own next step. `line`: inside a card, the whole line is the step, with no tile or chevron. */
  layout?: "strip" | "row" | "line";
};

const tile = (
  <span aria-hidden className="flex size-11 flex-none items-center justify-center rounded-tile bg-lavender text-primary-foreground">
    <Sparkle size={24} strokeWidth={2} />
  </span>
);

/**
 * Grace teaching what she can do: her sparkle on a lavender tile and one line. On a `strip`, at most one prominent step;
 * as a `row`, the whole row is the step, so a page keeps a single prominent button; as a `line` inside a card, the whole
 * line is the step, with her sparkle and no tile. Lavender is Grace's own colour, as
 * on the Ask Grace orb; a problem that needs the person stays a plum `Banner`.
 * @design packages/design-system/design.md#grace-offers
 */
export function GraceOffer({ message, action, onAction, layout = "strip", className, ...props }: GraceOfferProps) {
  if (layout === "line") {
    return (
      <div className={cn("font-sans", className)} {...props}>
        <button
          type="button"
          onClick={onAction}
          disabled={!onAction}
          className={cn(focusRing, "flex w-full cursor-pointer items-center gap-3.5 rounded-row bg-lavender/20 px-5 py-[18px] text-left text-body-lg leading-7 font-medium text-primary active:bg-lavender/30 disabled:cursor-default")}
        >
          <Sparkle aria-hidden size={26} strokeWidth={2} className="flex-none text-lavender" />
          <span className="min-w-0 flex-1">{message}</span>
        </button>
      </div>
    );
  }
  if (layout === "row") {
    return (
      <div className={cn("font-sans", className)} {...props}>
        <button
          type="button"
          onClick={onAction}
          className={cn(focusRing, "flex min-h-19 w-full cursor-pointer items-center gap-4 rounded-row bg-lavender/12 py-3.5 pr-4 pl-5 text-left text-primary active:bg-lavender/20")}
        >
          {tile}
          <span className="min-w-0 flex-1 text-body-lg font-bold">{message}</span>
          <ChevronRight aria-hidden size={28} strokeWidth={2.4} />
        </button>
      </div>
    );
  }
  return (
    <div className={cn("flex items-center gap-3 rounded-row bg-lavender/20 py-2.5 pr-2.5 pl-3 font-sans text-primary", className)} {...props}>
      {tile}
      <span className="min-w-0 flex-1 text-control leading-[23px] font-bold">{message}</span>
      {action && (
        <Button variant="prominent" size="compact" onClick={onAction} className="shadow-none">
          {action}
        </Button>
      )}
    </div>
  );
}
