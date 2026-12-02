import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";

export type RailPopoverProps = Omit<ComponentProps<"div">, "title"> & {
  /** The 30px icon before the title: `<Volume2 size={30} strokeWidth={2} />`. */
  icon: ReactNode;
  /** What the popover controls: "Volume", "Wi-Fi". */
  title: string;
  /** Its state beside the title: "60%", "Muted", "Connected". */
  value?: string;
  /** The ✕ in the header. */
  onClose?: () => void;
  /** The ✕'s accessible name. */
  closeLabel?: string;
  /** One line explaining what it affects, under the controls. */
  note?: ReactNode;
  /** The buttons at the bottom. */
  actions?: ReactNode;
  /** Distance in pixels from the top of the screen: 30px above the rail button it belongs to. */
  top?: number;
  /** Where the arrow points, in pixels from the popover's top: the middle of its rail button. */
  arrowTop?: number;
  /** Distance in pixels from the bottom of the screen, in place of `top`, for a rail button near the bottom. */
  bottom?: number;
  /** Where the arrow points, in pixels from the popover's bottom, with `bottom`: past its rounded corner, so the arrow meets a straight edge. */
  arrowBottom?: number;
};

/**
 * A popover opening to the right of a rail button, for Volume or Wi-Fi: a header with the state and ✕, then the
 * controls (children), a note and buttons. Wi-Fi shows the network state.
 * @model spec/app/preferences.md
 * @design packages/design-system/design.md#glass
 */
export function RailPopover({ icon, title, value, onClose, closeLabel = "Close", note, actions, top, arrowTop = 58, bottom, arrowBottom = 58, className, style, onKeyDown, children, ...props }: RailPopoverProps) {
  return (
    <div
      role="dialog"
      aria-label={title}
      className={cn("absolute left-[156px] z-[15] box-border w-[560px] rounded-menu bg-glass p-6 font-sans text-foreground shadow-menu", className)}
      style={{ top: bottom === undefined ? top : undefined, bottom, "--arrow": bottom === undefined ? `${arrowTop}px` : `calc(100% - ${arrowBottom}px)`, ...style } as CSSProperties}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented && event.key === "Escape" && onClose) {
          event.preventDefault();
          onClose();
        }
      }}
      {...props}
    >
      <span aria-hidden className="absolute top-(--arrow) -left-2.5 size-5 -translate-y-1/2 rotate-45 bg-glass shadow-arrow" />
      <div className="relative flex items-center gap-3 text-title-sm leading-8 font-bold text-chrome">
        <span aria-hidden className="flex">{icon}</span>
        {title}
        {value && <span className="ml-3 text-body-lg leading-7 font-semibold text-muted-foreground">{value}</span>}
        <span className="flex-1" />
        <Button variant="capsule" size="compact-icon" aria-label={closeLabel} onClick={onClose} className="-my-2 -mr-1.5 size-13 text-chrome transition-none active:scale-96 active:bg-glass/62">
          <X size={22} strokeWidth={2} aria-hidden />
        </Button>
      </div>
      {children}
      {note ? <div className={cn("text-body leading-[26px] font-medium text-muted-foreground", children ? "mt-4" : "mt-3")}>{note}</div> : null}
      {actions ? <div className="mt-[18px] flex flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}
