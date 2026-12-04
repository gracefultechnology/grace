// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "Story: See what is waiting on me"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import { Banner, BellIcon, Button, Toast } from "@repo/ui";
import { Effect, Exit } from "effect";
import { CircleAlert, X } from "lucide-react";
import { type SusanAlertLine, type Notice, isBackOnline, waitingNotice } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { noteHasTheStep } from "../gen/app__shell.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { NetworkMark, NetworkStepWords } from "./NoInternet.tsx";
import { networkStepEvent } from "./noInternet.ts";
import { NoticeHost, Reply } from "./notices.vibe";
import { OverPage } from "./PageLayer.tsx";
import { type HomeReminders, shallowEqual, useAccounts, useRuntime, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

export type Reminders = HomeReminders;

const words = (notice: Notice) => (isBackOnline(notice) ? "Back online. Grace can talk again." : notice.subject);
const toastButton = "h-11 px-3.5 text-body font-bold text-frame-lilac bg-glass/14 active:bg-glass/24";
const emailSettings = { type: "chooseSettingsPage", page: "EmailCalendarSettings" } as const;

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

type ToastViewProps = {
  above: number;
  toast: Notice;
  canAct: boolean;
  canClose: boolean;
  onAct: () => void;
  onClose: () => void;
};

function ToastView({ above, toast, canAct, canClose, onAct, onClose }: ToastViewProps) {
  return (
    <OverPage className="absolute left-1/2 z-[25] -translate-x-1/2" style={{ bottom: above + 24 }}>
      <Toast key={toast.id} onUndo={toast.offer === "Undo" && canAct ? onAct : undefined}>
        {words(toast)}
        {canClose && (
          <Button variant="plain" size="compact" aria-label="Close" className={toastButton} onClick={onClose}>
            <X aria-hidden size={20} strokeWidth={2.4} />
          </Button>
        )}
      </Toast>
    </OverPage>
  );
}

export function Notices({ above }: { above: number }) {
  const { state, can, host } = useNotices();
  const toast = state?.shown.at(0);
  if (toast === undefined) return null;
  const canAct = can({ type: "act", id: toast.id }, "Person");
  const canClose = can({ type: "closeToast", id: toast.id }, "Person");
  return <ToastView above={above} toast={toast} canAct={canAct} canClose={canClose} onAct={host((h) => h.act(toast.id))} onClose={host((h) => h.close(toast.id))} />;
}

// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
function OfflineBanner() {
  const slice = useWorkspaceSelector(selectOffline, sameOffline);
  const { send } = useWorkspaceActions();
  if (!slice || slice.graceOpen) return null;
  return (
    <Banner icon={<NetworkMark connectivity={slice.connectivity} />} title={slice.connectivity === "WifiOnly" ? "Connected, but no internet" : "Not connected to the internet"} line="Grace, email and websites need it."
      actions={slice.noteOpen ? undefined : <Button variant="prominent" size="compact" disabled={!slice.canStep} onClick={() => void send(networkStepEvent(slice.connectivity))}><NetworkStepWords connectivity={slice.connectivity} /></Button>} />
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
