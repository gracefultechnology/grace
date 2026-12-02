import { useCallback, type ComponentProps, type UIEvent } from "react";
import { ArrowDown } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { watch } from "../lib/observe.ts";
import { Button } from "./Button.tsx";

function latestTop(list: HTMLElement, compact?: boolean) {
  const end = list.scrollHeight - list.clientHeight;
  const isCompact = compact ?? Boolean(list.closest("[data-size=compact]"));
  if (!isCompact) return end;
  const last = list.lastElementChild;
  if (!(last instanceof HTMLElement)) return end;
  const style = getComputedStyle(list);
  const above = parseFloat(style.paddingTop) || 0;
  const view = list.clientHeight - above - (parseFloat(style.paddingBottom) || 0);
  if (last.hasAttribute("data-answers")) {
    const prev = last.previousElementSibling;
    if (!(prev instanceof HTMLElement) || prev.getAttribute("role") !== "group") return end;
    const blockHeight = last.offsetTop + last.offsetHeight - prev.offsetTop;
    const top = prev.offsetTop - above - Math.max(0, (view - blockHeight) / 2);
    return Math.min(end, Math.max(0, top));
  }
  let top = last.offsetTop - above - Math.max(0, (view - last.offsetHeight) / 2);
  const rest = last.querySelector("[data-rest]")?.getClientRects()[0];
  if (rest) {
    const shown = rest.top - list.getBoundingClientRect().top + list.scrollTop + 32;
    if (shown > top + above + view) top = shown - above - view;
  }
  return Math.min(end, Math.max(0, top));
}

export type GraceMessagesProps = ComponentProps<"div"> & {
  /** Keeps the newest message in view as it arrives; false while Margaret reads earlier messages. */
  following?: boolean;
  /** Called when Margaret scrolls away from the newest message (false) or back to it (true). */
  onFollowingChange?: (following: boolean) => void;
  /** A message has arrived below what Margaret is reading: offers the Newest message pill while she is not following. */
  hasNewer?: boolean;
  /** Called by the Newest message pill; only this moves her to the newest message. */
  onJumpToLatest?: () => void;
  /** The words of the Newest message pill. */
  latestLabel?: string;
  /** Compact window: centres a latest message that fits in the clear gap between the header and the answer row, or keeps its unspoken words in that gap (prototype `focusMsg()`), instead of pinning to the bottom. */
  compact?: boolean;
};

/**
 * Grace's conversation, top to bottom: `GraceBubble`s, `UserBubble`s, `GraceActionLine`s and `AnswerChips`. It scrolls
 * under the header and the answer row (prototype `.msgs`); its props go to the scrolling log.
 * @model spec/app/conversation.md
 * @design packages/design-system/design.md#grace
 */
export function GraceMessages({
  following = true,
  onFollowingChange,
  hasNewer = false,
  onJumpToLatest,
  latestLabel = "Newest message",
  compact,
  onScroll,
  className,
  ...props
}: GraceMessagesProps) {
  const ref = useCallback(
    (list: HTMLDivElement | null) =>
      list && following
        ? watch(list, () => {
            list.scrollTop = latestTop(list, compact);
          })
        : undefined,
    [following, compact],
  );
  const scrolled = (event: UIEvent<HTMLDivElement>) => {
    const list = event.currentTarget;
    const end = list.scrollHeight - list.clientHeight;
    const atLatest = list.scrollTop >= end - 4 || list.scrollTop >= latestTop(list, compact) - 4;
    if (atLatest !== following) onFollowingChange?.(atLatest);
    onScroll?.(event);
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={ref}
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        onScroll={scrolled}
        className={cn(
          focusRing,
          "focus-visible:-outline-offset-3",
          "relative flex min-h-0 flex-1 flex-col justify-start gap-4 overflow-y-auto px-4 pt-[88px] pb-24 scroll-pt-[88px] scroll-pb-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "group-data-[size]/grace:px-8",
          "group-data-[size=expanded]/grace:pt-[104px] group-data-[size=expanded]/grace:scroll-pt-[104px] group-data-[size=expanded]/grace:pb-[max(calc(var(--spacing)*28),calc(var(--grace-dock-height,0px)_+_var(--spacing)*8))]",
          "group-data-[size=compact]/grace:pt-[108px] group-data-[size=compact]/grace:scroll-pt-[108px] group-data-[size=compact]/grace:pb-[max(calc(var(--spacing)*30),calc(var(--grace-dock-height,0px)_+_var(--spacing)*8))]",
          className,
        )}
        {...props}
      />
      {hasNewer && !following && (
        <Button variant="capsule" size="pill" onClick={onJumpToLatest} className="absolute bottom-20 left-1/2 z-[2] group-data-[size]/grace:bottom-24 -translate-x-1/2 animate-rise motion-reduce:animate-none">
          <ArrowDown size={22} strokeWidth={2.2} aria-hidden />
          {latestLabel}
        </Button>
      )}
    </div>
  );
}
