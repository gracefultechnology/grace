import type { ComponentProps, ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";

export type NoticeProps = Omit<ComponentProps<"div">, "title" | "children"> & {
  /** The 30px mark in the tile at its start. */
  icon: ReactNode;
  /** The mark's colour: `ok` for something done, `error` for something that needs her or went wrong. */
  tone?: "plain" | "ok" | "error";
  /** What happened or what needs her, in bold. */
  title: ReactNode;
  /** One line under the title. */
  line?: ReactNode;
  /** At most two `NoticeButton`s; the first is the step it asks for. */
  actions?: ReactNode;
  /** The ✕ at its end. */
  onClose?: () => void;
  /** The ✕'s accessible name. */
  closeLabel?: string;
  closeBinding?: { "data-story": string; "data-quint": string };
  /** `screen` centers it beside the rail, 24px above the screen's bottom edge, over everything; `inline` leaves it in the flow. */
  placement?: "inline" | "screen";
};

const marks = { plain: "text-chrome", ok: "text-ok", error: "text-destructive" };

/**
 * The one notice: a white card at the bottom of the screen for what just happened or what needs her, always 24px above
 * the edge and over everything; nothing under it moves (prototype `.ntc`, `drawBanner()`).
 * @model spec/app/notices.md
 * @design packages/design-system/design.md#notices
 */
export function Notice({ icon, tone = "plain", title, line, actions, onClose, closeLabel = "Close", closeBinding, placement = "inline", className, ...props }: NoticeProps) {
  return (
    <div
      role="status"
      data-notice=""
      className={cn(
        "box-border flex min-h-[88px] w-max max-w-[min(1060px,calc(100vw-180px))] animate-rise items-center gap-4 rounded-card bg-card py-3.5 pr-4 pl-[18px] font-sans text-foreground shadow-menu motion-reduce:animate-none",
        !onClose && (actions ? "pr-[18px]" : "pr-7"),
        placement === "screen" && "absolute bottom-6 left-[calc(50%+72px)] z-[45] -translate-x-1/2",
        className,
      )}
      {...props}
    >
      <span aria-hidden className={cn("flex size-14 flex-none items-center justify-center rounded-tab bg-muted", marks[tone])}>{icon}</span>
      <span className="min-w-0">
        <b className="block text-title-sm leading-[30px] font-bold">{title}</b>
        {line != null && <span className="block text-body-lg leading-[26px] font-medium text-muted-foreground">{line}</span>}
      </span>
      {actions}
      {onClose && (
        <Button variant="plain" size="compact-icon" aria-label={closeLabel} {...closeBinding} onClick={onClose} className="size-14 flex-none">
          <X aria-hidden size={26} strokeWidth={2.2} />
        </Button>
      )}
    </div>
  );
}

export type NoticeButtonProps = Omit<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The notice's one next step, in indigo; without it a quieter tinted button, such as Undo. */
  prominent?: boolean;
};

/** A notice's button: 56px tall, with words only. */
export function NoticeButton({ prominent = false, className, ...props }: NoticeButtonProps) {
  return <Button variant={prominent ? "prominent" : "tinted"} size="compact" className={cn("h-14 flex-none px-6 text-body-lg font-bold", className)} {...props} />;
}
