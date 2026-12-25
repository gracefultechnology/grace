import type { ReactNode } from "react";
import { Forward } from "lucide-react";
import { cn } from "../lib/cn.ts";
import { AppWindow, type AppWindowProps } from "./AppWindow.tsx";
import { Button } from "./Button.tsx";
import { headerPill, pendingMark, type MailActionStatusLabels, type MailSaveStatus } from "./mailActions.ts";
import { MailActionStatus } from "./MailActionStatus.tsx";
import { mailIcons } from "./mailIcons.ts";
import type { MailReadStatus } from "./MailMessageView.tsx";
import { MailNotice } from "./MailNotice.tsx";
import { PageText } from "./PageHeading.tsx";
import { SizeButtons, type SizeControl, SizeFrame } from "./SizeFrame.tsx";
import { Skeleton } from "./Skeleton.tsx";

const pill = { size: 22, strokeWidth: 2.2, "aria-hidden": true } as const;
const sheet = "mx-auto w-full max-w-[880px] rounded-sm bg-card shadow-paper";

export type PdfViewerProps = Omit<AppWindowProps, "icon" | "nav" | "actions" | "children"> & {
  /** The file's name: "Visit form.pdf". */
  title: string;
  /** The page shown, as the app renders it; not needed while it loads or after it failed. */
  children?: ReactNode;
  /** What stands above the page, as wide as it: what the paper is about and what she can do with it. */
  intro?: ReactNode;
  /** How large the page is shown, with Bigger and Smaller above it; without it the page only fits the window. */
  sized?: SizeControl;
  /** Where the page is in the file: "Page 1 of 2". */
  pageLabel?: string;
  /** It has Save to Documents, its one action; a file opened from Documents has none. */
  savable?: boolean;
  /** Saves it to Documents. */
  onSave?: () => void;
  /** The Save button's words. */
  saveLabel?: string;
  /** Shares the document. */
  onShare?: () => void;
  /** Deletes the document from Files. */
  onDelete?: () => void;
  /** The Share button's words. */
  shareLabel?: string;
  /** The Delete button's words. */
  deleteLabel?: string;
  /** `loading` a blank page; `failed` (unreadable, unsupported or corrupt content) says so with Try again. Save waits for the page. */
  status?: MailReadStatus;
  /** Opens it again after it failed. */
  onRetry?: () => void;
  /** What a failure says: "This PDF can’t be shown on this tablet.". */
  errorLabel?: ReactNode;
  /** The Try again button's words. */
  retryLabel?: string;
  /** For assistive technology while the page loads. */
  loadingLabel?: string;
  /** What saving it to Documents actually did. */
  saveStatus?: MailSaveStatus;
  /** Tries the failed save again. */
  onRetryAction?: () => void;
  /** The status words, for another language. */
  statusLabels?: Partial<MailActionStatusLabels>;
};

/**
 * A PDF open to read, from an email or from Documents: its page on a tinted desk, with Save to Documents from an email
 * (prototype `mailView()` and `filesView()`, pdf, `.a-pdf`).
 * @model spec/app/email.md
 * @design packages/design-system/design.md#windows
 * @design packages/design-system/design.md#screens
 */
export function PdfViewer({
  children,
  intro,
  sized,
  pageLabel,
  savable = false,
  onSave,
  saveLabel = "Save to Documents",
  onShare,
  onDelete,
  shareLabel = "Share",
  deleteLabel = "Delete",
  status = "ready",
  onRetry,
  errorLabel = "This attachment couldn’t be shown. Try again.",
  retryLabel = "Try again",
  loadingLabel = "Opening the file",
  saveStatus,
  onRetryAction,
  statusLabels,
  ...props
}: PdfViewerProps) {
  const held = status !== "ready";
  return (
    <AppWindow
      actions={
        (savable || onShare || onDelete) && (
          <>
            {savable && (
              <Button variant="plain" size="compact" className="text-grace-ink" aria-busy={saveStatus === "saving" || undefined} disabled={held || saveStatus === "saving"} onClick={onSave}>
                {pendingMark(saveStatus === "saving", <mailIcons.down {...pill} />)}
                {saveLabel}
              </Button>
            )}
            {onShare && (
              <Button variant="plain" size="compact" className={headerPill} disabled={held} onClick={onShare}>
                <Forward {...pill} />
                {shareLabel}
              </Button>
            )}
            {onDelete && (
              <Button variant="plain" size="compact" className={headerPill} disabled={held} onClick={onDelete}>
                <mailIcons.trash {...pill} />
                {deleteLabel}
              </Button>
            )}
          </>
        )
      }
      {...props}
    >
      <div className="-mx-6 -mt-6 box-border min-h-full bg-panel p-7">
        {status === "failed" ? (
          <MailNotice actionLabel={onRetry ? retryLabel : undefined} onAction={onRetry} className="mx-auto w-[620px]">
            {errorLabel}
          </MailNotice>
        ) : status === "loading" ? (
          <Skeleton role="status" aria-hidden={false} aria-label={loadingLabel} className="mx-auto h-[352px] w-full max-w-[880px] rounded-sm bg-card shadow-paper" />
        ) : (
          <>
            {intro != null && <div className="mx-auto mb-5 w-full max-w-[880px]">{intro}</div>}
            {sized && <SizeButtons {...sized} className="mb-5 justify-center" />}
            {sized ? <SizeFrame {...sized} className={cn(sheet, "font-sans")}>{children}</SizeFrame> : <div className={cn(sheet, "overflow-hidden font-sans")}>{children}</div>}
            {pageLabel && <PageText tone="secondary" className="mt-3.5 text-center">{pageLabel}</PageText>}
            {saveStatus && <MailActionStatus status={saveStatus} onRetry={onRetryAction} labels={statusLabels} className="mx-auto mt-3.5 w-max" />}
          </>
        )}
      </div>
    </AppWindow>
  );
}
