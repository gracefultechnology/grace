// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "Story: See what is waiting on me"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import { Banner, BellIcon, Button, cn, Notice, NoticeButton, WifiSignal } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Check, CircleAlert } from "lucide-react";
import { use, useState } from "react";
import { createPortal } from "react-dom";
import { type Notice as Told, type SusanAlertLine, isBackOnline, waitingNotice } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { noteHasTheStep } from "../gen/app__shell.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { NetworkMark } from "./NoInternet.tsx";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { NoticeHost, Reply } from "./notices.vibe";
import { OverPage } from "./PageLayer.tsx";
import { type HomeReminderNotice, NoticeLayerContext, shallowEqual, useAccounts, useKeyboardHeight, useRuntime, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

export type Reminders = (subject: string) => HomeReminderNotice | undefined;

const place = "absolute left-[calc(50%+72px)] z-[28] -translate-x-1/2";
const words = (notice: Told) => (isBackOnline(notice) ? "Back online. Grace can talk again." : notice.subject);
const emailSettings = { type: "chooseSettingsPage", page: "EmailCalendarSettings" } as const;
const wentWrong = (text: string) => /couldn|can['’]t|didn/i.test(text);
const alert = <CircleAlert aria-hidden size={30} strokeWidth={2.2} />;
const done = <Check aria-hidden size={30} strokeWidth={2.8} />;

const selectOffline = (workspace: Workspace | undefined) => workspace && {
  connectivity: workspace.device.connectivity,
  canStep: enabled(workspace, networkStepEvent(workspace.device.connectivity), "Person"),
  noteOpen: noteHasTheStep(workspace.device),
  graceOpen: workspace.assistant.presentation !== "Closed",
};
type Offline = ReturnType<typeof selectOffline>;
const sameOffline = (a: Offline, b: Offline) => a === b || (a !== undefined && b !== undefined && shallowEqual(a, b));
const selectCanOpenEmailSettings = (workspace: Workspace | undefined) => workspace !== undefined && enabled(workspace, emailSettings, "Person");

function useNotices() {
  const runtime = useRuntime();
  const { state, can } = useMachine(runtime);
  const host = (use: (host: NoticeHost["Service"]) => Effect.Effect<void>) => () => void runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
  return { state, can, host };
}

// spec/app/notices.md, "One notice shows at a time and the others wait their turn in order"
export function WindowNotice({ children, onUndo, onClose }: { children: string; onUndo?: () => void; onClose?: () => void }) {
  const layer = use(NoticeLayerContext);
  const keyboard = useKeyboardHeight();
  const { state } = useNotices();
  const [closedFor, setClosedFor] = useState<string>();
  if (state?.blocked || closedFor === children) return null;
  const close = () => {
    setClosedFor(children);
    onClose?.();
  };
  const notice = (
    <Notice icon={wentWrong(children) ? alert : done} tone={wentWrong(children) ? "error" : "ok"} title={children}
      actions={onUndo && <NoticeButton onClick={onUndo}>Undo</NoticeButton>} onClose={close} />
  );
  const style = { bottom: keyboard + 24 };
  if (!layer) return <div className={place} style={style}>{notice}</div>;
  return createPortal(<OverPage data-window-notice="" className={place} style={style}>{notice}</OverPage>, layer);
}

function NoticeCard({ toast }: { toast: Told }) {
  const { can, host } = useNotices();
  const canAct = can({ type: "act", id: toast.id }, "Person");
  const canClose = can({ type: "closeToast", id: toast.id }, "Person");
  const onClose = canClose ? host((h) => h.close(toast.id)) : undefined;
  if (isBackOnline(toast)) return <Notice icon={<WifiSignal size={30} strength={3} />} title={words(toast)} onClose={onClose} />;
  const wrong = toast.told === "WentWrong" || wentWrong(toast.subject);
  return (
    <Notice icon={wrong ? alert : done} tone={wrong ? "error" : "ok"} title={words(toast)} onClose={onClose}
      actions={toast.offer === "Undo" && canAct ? <NoticeButton onClick={host((h) => h.act(toast.id))}>Undo</NoticeButton> : undefined} />
  );
}

export function Notices({ keyboard }: { keyboard: number }) {
  const { state } = useNotices();
  const toast = state?.shown.at(0);
  if (toast === undefined) return null;
  return (
    <OverPage key={toast.id} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>
      <NoticeCard toast={toast} />
    </OverPage>
  );
}

// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
function OfflineBanner() {
  const slice = useWorkspaceSelector(selectOffline, sameOffline);
  const { send } = useWorkspaceActions();
  if (!slice || slice.graceOpen) return null;
  return (
    <Banner tone="system" icon={<NetworkMark connectivity={slice.connectivity} />} title={slice.connectivity === "WifiOnly" ? "Connected, but no internet" : "Not connected to the internet"} line="Grace, email and websites need it."
      actions={slice.noteOpen ? undefined : <Button variant="prominent" size="compact" disabled={!slice.canStep} onClick={() => void send(networkStepEvent(slice.connectivity))}>{networkStepWords(slice.connectivity)}</Button>} />
  );
}

function SignInBanner({ name }: { name: string }) {
  const { accounts, can, send } = useAccounts();
  const canOpen = useWorkspaceSelector(selectCanOpenEmailSettings);
  const workspace = useWorkspaceActions();
  const account = accounts?.accounts.find((a) => (a.name || a.address) === name);
  const signIn = account === undefined ? undefined : ({ type: "signInAgain", id: account.id } as const);
  const ready = signIn !== undefined && can(signIn) && canOpen;
  return (
    <Banner icon={<CircleAlert aria-hidden size={30} strokeWidth={2.2} className="text-warn" />} title={`${name} needs you to sign in`} line="Until you do, new email and appointments won’t come in."
      actions={<Button variant="prominent" size="compact" disabled={!ready}
        onClick={() => { if (signIn !== undefined) void send(signIn).then((exit) => { if (Exit.isSuccess(exit)) void workspace.send(emailSettings); }); }}>Sign in</Button>} />
  );
}

// spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"
const susanAlertWords: Record<SusanAlertLine, string> = {
  NoSusanAlert: "",
  LeaveNowTellingSusan: "If you smell gas or smoke, leave the house now. I'm letting Susan know.",
  UseYourPhoneTellingSusan: "I can't call for help from this tablet. Please use your phone now. I'm letting Susan know.",
  SusanHasYourMessage: "Susan has your message.",
  CouldNotReachSusan: "I couldn't reach Susan. Please call her from a phone.",
  NoInternetCallSusan: "I can't reach Susan without the internet. Please call her from a phone.",
};

export function NoticeBanner({ reminders }: { reminders?: Reminders }) {
  const { state, host } = useNotices();
  if (state === undefined) return null;
  const waiting = waitingNotice(state);
  switch (waiting.tag) {
    case "NoWaiting":
    case "AskWaiting":
      return null;
    case "SusanAlertWaiting":
      return <Banner icon={<CircleAlert aria-hidden size={30} strokeWidth={2.2} className="text-warn" />} title={susanAlertWords[waiting.line]} />;
    case "OfflineWaiting":
      return <OfflineBanner />;
    case "SignInWaiting":
      return <SignInBanner name={waiting.account} />;
    case "AppointmentWaiting": {
      const told = reminders?.(waiting.appointment);
      return (
        <Banner icon={<span className="flex text-alert"><BellIcon className="size-7.5" /></span>} title={told?.title ?? waiting.appointment} line={told?.line}
          actions={<>
            {(told?.seeDetails ?? true) && <Button variant="prominent" size="compact" onClick={host((h) => h.reply(Reply.SeeDetails({ reminder: waiting.appointment })))}>See details</Button>}
            <Button variant="plain" size="compact" disabled={!(told?.dismiss ?? true)} onClick={host((h) => h.reply(Reply.Dismiss({ reminder: waiting.appointment })))}>Later</Button>
          </>} />
      );
    }
    default: {
      const _exhaustive: never = waiting;
      return _exhaustive;
    }
  }
}
