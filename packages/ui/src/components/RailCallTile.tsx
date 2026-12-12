import type { ComponentProps } from "react";
import { Video } from "lucide-react";
import { cn, focusRing } from "../lib/cn.ts";
import { Avatar } from "./Avatar.tsx";

export type RailCallTileProps = Omit<ComponentProps<"button">, "children"> & {
  /** The person on the call, such as `"Susan"`. */
  name: string;
  /** Optional photo URL for the caller's face. */
  photoSrc?: string;
  /** Short status word under the name, defaulting to `"On call"`. */
  status?: string;
};

/**
 * Compact live call tile shown in the left `Rail` while a video call continues and another app is open
 * (`spec/shared/calling.md`, `showsRailTile`). Tapping returns straight to Video calling.
 * @model spec/shared/calling.md
 * @design packages/design-system/design.md#glass
 */
export function RailCallTile({
  name,
  photoSrc,
  status = "On call",
  type = "button",
  className,
  ...props
}: RailCallTileProps) {
  return (
    <button
      type={type}
      className={cn(
        focusRing,
        "flex w-[116px] cursor-pointer flex-col items-center gap-1.5 rounded-xl bg-ok-soft px-2 py-2.5 text-center font-sans text-foreground shadow-raised transition-colors duration-press ease-css-default active:scale-96 motion-reduce:transition-none motion-reduce:active:scale-100",
        className,
      )}
      {...props}
    >
      <span className="sr-only">Return to call with </span>
      <span aria-hidden className="relative flex items-center justify-center">
        <Avatar name={name} src={photoSrc} size={44} />
        <span aria-hidden className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-ok text-primary-foreground ring-2 ring-card">
          <Video size={10} strokeWidth={2.4} />
        </span>
      </span>
      <span className="max-w-full truncate text-label leading-5 font-bold text-chrome">{name}</span>
      <span aria-hidden className="text-control leading-5 font-semibold text-ok">{status}</span>
    </button>
  );
}
