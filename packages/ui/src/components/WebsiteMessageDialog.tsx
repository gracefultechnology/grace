import { useId, useState, type ComponentProps } from "react";
import { LogOut, MessageSquareText } from "lucide-react";
import { Button } from "./Button.tsx";
import { BrowserDialog } from "./BrowserNoticeDialog.tsx";
import { PageText } from "./PageHeading.tsx";
import { Panel } from "./Panel.tsx";
import { TextField } from "./TextField.tsx";

export type WebsiteMessageKind = "alert" | "confirm" | "prompt" | "beforeunload";

export type WebsiteMessageLabels = {
  says: (site: string) => string;
  leaveTitle: string;
  fromWebsite: string;
  answer: string;
  ok: string;
  cancel: string;
  stay: string;
  leave: string;
};

export type WebsiteMessageDialogProps = Omit<ComponentProps<"div">, "title" | "children" | "ref"> & {
  kind: WebsiteMessageKind;
  /** The website, as the address shows it. */
  site: string;
  /** What the website wrote; shown as the website's, never as Grace's. */
  message: string;
  /** A prompt's starting text, as the website gave it. */
  defaultText?: string;
  /** Called once with the person's answer: OK or Leave is `true`, Cancel, Stay or Escape `false`, and a prompt's text with OK. */
  onAnswer: (accept: boolean, text?: string) => void;
  /** The message is showing. */
  open?: boolean;
  /** When false, renders inline without a full-screen portal scrim so enclosing browser navigation stays reachable. */
  modal?: boolean;
  /** Words to replace, for another language; the rest keep their defaults. */
  labels?: Partial<WebsiteMessageLabels>;
};

const defaultLabels: WebsiteMessageLabels = {
  says: (site) => `${site} says`,
  leaveTitle: "Leave this page?",
  fromWebsite: "This message is from the website, not from Grace.",
  answer: "Your answer",
  ok: "OK",
  cancel: "Cancel",
  stay: "Stay on this page",
  leave: "Leave",
};

/**
 * A website's own message over its paused page: its words quoted on a panel, apart from Grace's voice, and
 * answered once with OK, Cancel, typed text, or Stay / Leave. Escape is Cancel (OK for an alert, its only answer).
 * @model spec/app/websiteRequests.md
 * @design packages/design-system/design.md#windows
 */
export function WebsiteMessageDialog({ kind, site, message, defaultText = "", onAnswer, open = true, modal = true, labels: words, className, ...props }: WebsiteMessageDialogProps) {
  const labels = { ...defaultLabels, ...words };
  const [text, setText] = useState(defaultText);
  const [prev, setPrev] = useState({ open, kind, site, message, defaultText });
  if (open !== prev.open || kind !== prev.kind || site !== prev.site || message !== prev.message || defaultText !== prev.defaultText) {
    setPrev({ open, kind, site, message, defaultText });
    if (open) setText(defaultText);
  }
  const quoteId = useId();
  const leaving = kind === "beforeunload";
  const answer = (accept: boolean) => onAnswer(accept, kind === "prompt" && accept ? text : undefined);
  return (
    <BrowserDialog
      open={open}
      modal={modal}
      title={leaving ? labels.leaveTitle : labels.says(site)}
      icon={leaving ? <LogOut size={28} strokeWidth={2} /> : <MessageSquareText size={28} strokeWidth={2} />}
      onEscape={() => answer(kind === "alert")}
      className={className}
      actions={
        leaving ? (
          <>
            <Button variant="prominent" size="pill" onClick={() => answer(false)}>{labels.stay}</Button>
            <Button variant="tinted" size="pill" onClick={() => answer(true)}>{labels.leave}</Button>
          </>
        ) : (
          <>
            <Button variant="prominent" size="pill" onClick={() => answer(true)}>{labels.ok}</Button>
            {kind !== "alert" && <Button variant="tinted" size="pill" onClick={() => answer(false)}>{labels.cancel}</Button>}
          </>
        )
      }
      {...props}
    >
      <Panel id={quoteId} className="mt-3.5 px-5 py-4">
        <blockquote className="m-0 text-body-lg leading-[30px] break-words whitespace-pre-line text-foreground before:content-['“'] after:content-['”']">
          {message}
        </blockquote>
      </Panel>
      <PageText tone="secondary" className="mt-3.5">{labels.fromWebsite}</PageText>
      {kind === "prompt" && (
        <TextField
          label={labels.answer}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) answer(true);
          }}
          aria-describedby={quoteId}
          className="mt-3.5"
        />
      )}
    </BrowserDialog>
  );
}
