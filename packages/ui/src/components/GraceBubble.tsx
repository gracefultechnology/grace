import { memo, type ComponentProps, type ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { bubbleTail } from "../lib/outline.ts";
import { cn } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";
import { Spinner } from "./Spinner.tsx";
import { ThinkingDots } from "./ThinkingDots.tsx";
import { VoiceBars } from "./VoiceBars.tsx";

export type GraceBubbleProps = Omit<ComponentProps<"div">, "children"> & {
  /** What Grace has said so far, in full ink. */
  children?: ReactNode;
  /** The rest of her reply, not yet spoken, in the same full ink as what she has said (design.md, Principles D3: no pale words). */
  rest?: string;
  /** What she is doing beside her words: voice bars while `speaking`, dots while `thinking`, a spinner while `working`. */
  activity?: "speaking" | "thinking" | "working";
  /** What the dots or spinner mean, for assistive technology. */
  activityLabel?: string;
  /** Why her words end early, such as "Paused" or "Interrupted", after a dash; give the words said without their last punctuation. */
  stopped?: string;
  /** `system`: the tablet says it, not Grace, as when the internet is gone; the bubble is grey. */
  tone?: "grace" | "system";
  /** The one next step her words ask for, under them in the bubble: a `GraceBubbleAction`. */
  action?: ReactNode;
  /** The message held something that looked private: a fixed notice replaces its words. */
  removed?: boolean;
  /** The notice that replaces a removed message. */
  removedLabel?: string;
};

/**
 * One of Grace's messages: her lilac bubble with a tail on the left (prototype `.gb` in `.chat-white`, `TAIL_L`).
 * While she speaks, her whole reply is in full ink, so she can read ahead (design.md, Principles D3, Dec 17).
 * `tone="system"` is grey: the tablet’s own words about her, such as that she needs the internet.
 * @model spec/app/conversation.md
 * @design packages/design-system/design.md#grace
 */
export const GraceBubble = memo(function GraceBubble({
  rest,
  activity,
  activityLabel,
  stopped,
  action,
  tone = "grace",
  removed = false,
  removedLabel = "I removed something that looked private.",
  className,
  children,
  ...props
}: GraceBubbleProps) {
  const words = !removed && (children != null || !!rest || !!stopped);
  return (
    <div className={cn("flex", className)} {...props}>
      <div className={cn("relative isolate ml-2 inline-flex max-w-[940px] items-start gap-3 rounded-window px-8 py-2.5 text-lead leading-8 font-medium [overflow-wrap:anywhere] text-grace-ink", tone === "system" ? "bg-bubble-system" : "bg-bubble")}>
        <svg aria-hidden width="34" height="26" viewBox="0 0 34 26" className={cn("absolute bottom-0 -left-2 -z-10", tone === "system" ? "fill-bubble-system" : "fill-bubble")}>
          <path d={bubbleTail} />
        </svg>
        {activity === "speaking" && <VoiceBars />}
        {activity === "thinking" && <ThinkingDots label={activityLabel} />}
        {activity === "working" && (
          <span className="flex h-8 w-[25px] flex-none items-center justify-center">
            <Spinner label={activityLabel ?? "Grace is working on it"} />
          </span>
        )}
        {removed && <RemovedNotice label={removedLabel} />}
        {words && (
          <span className="min-w-0 select-text">
            {children}
            {rest && <span data-rest=""> {rest}</span>}
            {stopped && (
              <>
                — <span className="ml-3.5 text-lead-ink italic">{stopped}</span>
              </>
            )}
            {action !== undefined && !removed && <span className="mt-3 mb-1.5 flex">{action}</span>}
          </span>
        )}
      </div>
    </div>
  );
});

export type GraceBubbleActionProps = Omit<ButtonProps, "variant" | "size">;

/** A step in Grace's bubble, such as Connect: a white pill with a word or two. One to a bubble. */
export function GraceBubbleAction({ className, ...props }: GraceBubbleActionProps) {
  return <Button variant="capsule" size="compact" className={cn("bg-card text-primary active:bg-accent", className)} {...props} />;
}

/** The fixed notice in place of a message that held something private: a shield and the notice, in muted ink. */
export function RemovedNotice({ label }: { label: string }) {
  return (
    <span className="inline-flex min-w-0 items-start gap-2.5 text-label-ink">
      <ShieldCheck size={22} strokeWidth={2.2} aria-hidden className="mt-[5px] flex-none" />
      <span className="select-text">{label}</span>
    </span>
  );
}
