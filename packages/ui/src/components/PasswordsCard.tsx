// spec/app/shell.md, "Story: Reach everyday tasks from Home"
// spec/app/shell.md, "Passwords says None saved yet with Grace's offer, then only that they are kept on this tablet"
import { Plus } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { GraceOffer, type GraceOfferProps } from "./GraceOffer.tsx";
import { LauncherCard, type LauncherCardProps } from "./LauncherCard.tsx";

export type PasswordsCardProps = Omit<LauncherCardProps, "title" | "children" | "art"> & {
  /** The app's name. */
  title?: string;
  /** While none are saved: Grace's offer to save them as the person signs in. */
  offer?: Pick<GraceOfferProps, "message" | "action" | "onAction">;
  /** Adds a password by hand: a round + at the card's foot. */
  onAdd?: () => void;
  /** The + button's accessible name. */
  addLabel?: string;
  compact?: boolean;
};

/**
 * @model spec/app/shell.md
 * @design packages/design-system/design.md#empty-states
 * @design packages/design-system/design.md#grace-offers
 */
export function PasswordsCard({ title = "Passwords", offer, onAdd, addLabel = "Add a password", compact = false, size = "large", className, ...props }: PasswordsCardProps) {
  return (
    <div role="group" aria-label={title} className={cn("relative", className)}>
      <LauncherCard
        data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"'
        data-quint="openSurface"
        title={title}
        size={size}
        compact={compact}
        className="size-full"
        {...props}
      >
        <span className={cn("grid min-h-0 flex-1 place-items-center", (offer || onAdd) && "pb-24")}>
          <svg aria-hidden viewBox="0 0 230 250" className="max-h-full w-1/2 max-w-[200px] text-primary">
            <path d="M60 112V78a55 55 0 0 1 110 0v34" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" />
            <rect x="22" y="104" width="186" height="140" rx="34" fill="currentColor" />
            <rect x="22" y="104" width="186" height="70" rx="34" className="fill-lavender/35" />
            <circle cx="115" cy="162" r="17" className="fill-primary-foreground" />
            <rect x="108" y="170" width="14" height="36" rx="7" className="fill-primary-foreground" />
          </svg>
        </span>
      </LauncherCard>
      {(offer || onAdd) && (
        <div className="pointer-events-none absolute inset-x-[22px] bottom-[22px] flex items-center gap-3 pl-1 [&_button]:pointer-events-auto">
          {offer ? (
            <GraceOffer {...offer} className="flex-1 -ml-1" />
          ) : (
            <Button variant="glass" size="compact-icon" aria-label={addLabel} onClick={onAdd}>
              <Plus aria-hidden size={24} strokeWidth={2.4} />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
