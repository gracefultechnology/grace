import type { ComponentProps } from "react";
import { cn, focusRing } from "../lib/cn.ts";
import { GraceOrb, type GraceOrbProps } from "./GraceOrb.tsx";

export type AskGraceButtonProps = ComponentProps<"button"> & {
  /** The words under the orb. */
  label?: string;
  /** Grace is open: the button sits on the raised white platter. */
  selected?: boolean;
  /** The orb's glow: `welcome` pulses at start-up, `rest` while Grace is closed, `off` while she is open. */
  glow?: GraceOrbProps["glow"];
  /** The tablet is offline, so Grace cannot talk: the orb greys and stops moving, and a tap explains instead of opening her. */
  offline?: boolean;
  /** The button's name while `offline`. */
  offlineLabel?: string;
};

/**
 * The rail's Ask Grace button: her orb with its label, which opens Grace; offline, a grey, still orb.
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#selected
 * @design packages/design-system/design.md#offline
 */
export function AskGraceButton({ label = "Ask Grace", selected = false, glow = "rest", offline = false, offlineLabel = "Ask Grace. Grace is offline: she needs the internet to talk.", type = "button", className, ...props }: AskGraceButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      aria-label={offline ? offlineLabel : undefined}
      className={cn(
        focusRing,
        "flex w-[116px] cursor-pointer flex-col items-center gap-2 rounded-row pt-3 pb-2.5 text-body leading-6 font-bold text-chrome transition-colors duration-press ease-css-default",
        selected && "bg-card text-primary shadow-raised",
        className,
      )}
      {...props}
    >
      <GraceOrb glow={offline ? "off" : glow} animated={!offline} className={cn(offline && "opacity-55 grayscale")} />
      {label}
    </button>
  );
}
