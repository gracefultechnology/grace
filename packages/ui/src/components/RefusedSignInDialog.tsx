import type { ComponentProps } from "react";
import { ExternalLink, LogIn } from "lucide-react";
import { BrowserActionDialog } from "../lib/BrowserActionDialog.tsx";

export type RefusedSignInLabels = {
  title: (provider: string) => string;
  why: (provider: string, site: string) => string;
  continue: string;
  cancel: string;
};

export type RefusedSignInDialogProps = Omit<ComponentProps<"div">, "title" | "children" | "ref"> & {
  /** Who the website's sign-in button signs in with: "Google", "Facebook". */
  provider: string;
  /** The website the person is signing in to. */
  site: string;
  /** Called by "Continue in the tablet’s browser". */
  onContinue: () => void;
  /** Called by Cancel and Escape: the person stays on the website. */
  onCancel: () => void;
  /** The explanation is showing; it waits on its own tab. */
  open?: boolean;
  /** When false, renders inline without a full-screen portal scrim so enclosing browser navigation stays reachable. */
  modal?: boolean;
  /** Words to replace, for another language; the rest keep their defaults. */
  labels?: Partial<RefusedSignInLabels>;
};

const defaultLabels: RefusedSignInLabels = {
  title: (provider) => `Sign in with ${provider} won’t work inside Grace`,
  why: (provider, site) => `${provider} only lets you sign in to ${site} from the tablet’s browser.`,
  continue: "Continue in the tablet’s browser",
  cancel: "Cancel",
};

/**
 * Explains a "Sign in with Google" (or Facebook) that refuses to run inside Grace, with the choice to continue
 * in the tablet's browser or stay on the website.
 * @model spec/app/websiteRequests.md
 * @design packages/design-system/design.md#windows
 */
export function RefusedSignInDialog({ provider, site, onContinue, onCancel, open = true, modal = true, labels: words, className, ...props }: RefusedSignInDialogProps) {
  const labels = { ...defaultLabels, ...words };
  return (
    <BrowserActionDialog
      open={open}
      modal={modal}
      title={labels.title(provider)}
      icon={<LogIn size={28} strokeWidth={2} />}
      body={labels.why(provider, site)}
      primaryIcon={<ExternalLink size={22} strokeWidth={2.2} aria-hidden />}
      primaryLabel={labels.continue}
      cancelLabel={labels.cancel}
      onPrimary={onContinue}
      onCancel={onCancel}
      className={className}
      {...props}
    />
  );
}
