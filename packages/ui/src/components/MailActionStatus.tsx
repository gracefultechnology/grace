import type { ComponentProps } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";
import { appButton, mailActionStatusLabels, type MailActionStatusLabels, type MailSaveStatus } from "./mailActions.ts";
import { Spinner } from "./Spinner.tsx";

export type { MailActionStatusLabels, MailSaveStatus };

export type MailActionStatusProps = Omit<ComponentProps<"div">, "children"> & {
  /** What saving actually did. */
  status: MailSaveStatus;
  /** Tries again after a failure, by the Try again its words offer. */
  onRetry?: () => void;
  /** Its words, for another language. */
  labels?: Partial<MailActionStatusLabels>;
};

/**
 * What saving an attachment to Files actually did, in place of the prototype's always-successful toast
 * (`axToast('Saved to Files')`): working, done in green, or failed in red with Try again.
 * @model spec/app/files.md
 * @design packages/design-system/design.md#windows
 */
export function MailActionStatus({ status, onRetry, labels, className, ...props }: MailActionStatusProps) {
  const l = { ...mailActionStatusLabels, ...labels };
  const failed = status === "failed";
  const done = status === "saved";
  return (
    <div
      role={failed ? "alert" : "status"}
      className={cn("flex items-center gap-2.5 text-body leading-[26px] font-semibold", failed ? "text-destructive" : done ? "text-ok" : "text-muted-foreground", className)}
      {...props}
    >
      {failed ? <TriangleAlert size={22} strokeWidth={2.2} aria-hidden /> : done ? <Check size={22} strokeWidth={2.6} aria-hidden /> : <Spinner size="md" aria-hidden />}
      {l[status]}
      {failed && onRetry && (
        <Button variant="tinted" size="compact" className={cn(appButton, "ml-1.5 h-12 px-5")} onClick={onRetry}>
          {l.retry}
        </Button>
      )}
    </div>
  );
}
