import type { ComponentProps } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { usePortalContainer } from "../lib/portalContext.ts";
import { Button } from "./Button.tsx";

export type DialogProps = ComponentProps<typeof DialogPrimitive.Root>;
export type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** The accessible name of a ✕ close button; without it there is none, as on the prototype's dialogs, and a `DialogClose` in the content dismisses it. */
  closeLabel?: string;
  /** Where the dialog's portal mounts; defaults to the enclosing `PortalContainerProvider` or `document.body`. */
  container?: HTMLElement | null;
};
export type DialogTitleProps = ComponentProps<typeof DialogPrimitive.Title>;
export type DialogActionsProps = ComponentProps<"div">;

/** A modal task: holds a `DialogTrigger` and a `DialogContent`. */
export function Dialog(props: DialogProps) {
  return <DialogPrimitive.Root {...props} />;
}

/** Opens the dialog; pass `asChild` to use a `Button`. */
export const DialogTrigger = DialogPrimitive.Trigger;

/** Closes the dialog; pass `asChild` to use a `Button`. */
export const DialogClose = DialogPrimitive.Close;

/**
 * The white panel over a dimmed screen (prototype `.a-dlg` over `.a-scrim`: 560px of content and 32px padding). Needs a `DialogTitle`; Escape dismisses it.
 * @design packages/design-system/design.md#windows
 */
export function DialogContent({ closeLabel, container, className, children, ...props }: DialogContentProps) {
  const contextContainer = usePortalContainer();
  const portalContainer = container ?? contextContainer;
  return (
    <DialogPrimitive.Portal container={portalContainer ?? undefined}>
      <div className="relative z-[55] isolate">
        <DialogPrimitive.Overlay className="fixed inset-0 bg-scrim/32" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={cn("fixed top-1/2 left-1/2 z-10 box-border flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[624px] -translate-1/2 flex-col gap-2 overflow-y-auto rounded-screen bg-card p-8 text-foreground shadow-dialog outline-none", className)}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          {...props}
        >
          {children}
          {closeLabel && (
            <DialogPrimitive.Close asChild>
              <Button variant="plain" size="compact-icon" aria-label={closeLabel} className="absolute top-5 right-5">
                <X aria-hidden size={24} strokeWidth={1.75} />
              </Button>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  );
}

/** The dialog's heading and accessible name (prototype `.a-h`). */
export function DialogTitle({ className, ...props }: DialogTitleProps) {
  return <DialogPrimitive.Title className={cn("pr-14 text-title-lg leading-[38px] font-bold text-chrome", className)} {...props} />;
}

/** The dialog's buttons, a column of full-width capsules 24px under its words (prototype `.a-dlg .a-btns`, `.a-dlg .a-btn`). */
export function DialogActions({ className, ...props }: DialogActionsProps) {
  return <div className={cn("mt-6 flex flex-col gap-3 [&>*]:w-full [&>*]:justify-center", className)} {...props} />;
}
