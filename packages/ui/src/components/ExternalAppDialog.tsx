import type { ComponentProps, ReactNode } from "react";
import { ExternalLink, Mail, MapPin, MessageSquare, Phone, ShoppingBag } from "lucide-react";
import { Button } from "./Button.tsx";
import { BrowserDialog } from "./BrowserNoticeDialog.tsx";
import { PageText } from "./PageHeading.tsx";
import { Panel } from "./Panel.tsx";

export type ExternalAppKind = "call" | "email" | "message" | "map" | "store" | "other";

export type ExternalAppLabels = {
  title: (kind: ExternalAppKind, target: string) => string;
  cannotTitle: string;
  cannotMessage: string;
  continue: string;
  cancel: string;
  close: string;
};

export type ExternalAppDialogProps = Omit<ComponentProps<"div">, "title" | "children" | "ref"> & {
  kind: ExternalAppKind;
  /** What the link names: a phone number, an email address, a place or an app. */
  target: string;
  /** Some app on the tablet can open it; when not, only Close is offered. */
  canOpen: boolean;
  /** Called by Continue: the person's confirmation to open the other app. */
  onContinue?: () => void;
  /** Called by Cancel, Close and Escape: the person stays on the page. */
  onCancel: () => void;
  /** The question is showing. */
  open?: boolean;
  /** When false, renders inline without a full-screen portal scrim so enclosing browser navigation stays reachable. */
  modal?: boolean;
  /** Words to replace, for another language; the rest keep their defaults. */
  labels?: Partial<ExternalAppLabels>;
};

const questions: Record<ExternalAppKind, (target: string) => string> = {
  call: (target) => `Call ${target}?`,
  email: (target) => `Write an email to ${target}?`,
  message: (target) => `Send a text to ${target}?`,
  map: () => "Open Maps for this place?",
  store: () => "Open the Play Store?",
  other: () => "Open another app?",
};

const defaultLabels: ExternalAppLabels = {
  title: (kind, target) => questions[kind](target),
  cannotTitle: "This link can’t open on this tablet",
  cannotMessage: "Nothing was opened. You can stay on this page.",
  continue: "Continue",
  cancel: "Cancel",
  close: "Close",
};

const icons: Record<ExternalAppKind, ReactNode> = {
  call: <Phone size={28} strokeWidth={2} />,
  email: <Mail size={28} strokeWidth={2} />,
  message: <MessageSquare size={28} strokeWidth={2} />,
  map: <MapPin size={28} strokeWidth={2} />,
  store: <ShoppingBag size={28} strokeWidth={2} />,
  other: <ExternalLink size={28} strokeWidth={2} />,
};

const shown: ExternalAppKind[] = ["map", "store", "other"];

/**
 * Asks before a tapped phone, email, text, map or store link opens another app: Continue or Cancel. A link no
 * app can open is explained, with Close only.
 * @model spec/app/websiteRequests.md
 * @design packages/design-system/design.md#windows
 */
export function ExternalAppDialog({ kind, target, canOpen, onContinue, onCancel, open = true, modal = true, labels: words, className, ...props }: ExternalAppDialogProps) {
  const labels = { ...defaultLabels, ...words };
  if (!canOpen)
    return (
      <BrowserDialog
        open={open}
        modal={modal}
        title={labels.cannotTitle}
        tone="caution"
        icon={icons[kind]}
        onEscape={onCancel}
        className={className}
        actions={<Button variant="prominent" size="pill" onClick={onCancel}>{labels.close}</Button>}
        {...props}
      >
        <PageText className="mt-3.5">{labels.cannotMessage}</PageText>
      </BrowserDialog>
    );
  return (
    <BrowserDialog
      open={open}
      modal={modal}
      title={labels.title(kind, target)}
      icon={icons[kind]}
      onEscape={onCancel}
      className={className}
      actions={
        <>
          <Button variant="prominent" size="pill" onClick={onContinue}>{labels.continue}</Button>
          <Button variant="tinted" size="pill" onClick={onCancel}>{labels.cancel}</Button>
        </>
      }
      {...props}
    >
      {shown.includes(kind) && (
        <Panel className="mt-3.5 px-5 py-4">
          <p className="m-0 text-body-lg leading-[30px] font-bold break-words text-chrome">{target}</p>
        </Panel>
      )}
    </BrowserDialog>
  );
}
