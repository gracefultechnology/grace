// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "Story: See what is waiting on me"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import { BellIcon, cn, Notice, NoticeButton, WifiSignal } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Check, CircleAlert } from "lucide-react";
import { use, useState } from "react";
import { createPortal } from "react-dom";
import { type HerAsk, type Notice as Told, type SusanAlertLine, isBackOnline, waitingNotice } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { noteHasTheStep } from "../gen/app__shell.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import { NetworkMark } from "./NoInternet.tsx";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { NoticeHost, Reply } from "./notices.vibe";
import { OverPage } from "./PageLayer.tsx";
import { type HomeReminderNotice, NoticeLayerContext, shallowEqual, useAccounts, useCarePlatform, useCarePlatformActions, useKeyboardHeight, useRuntime, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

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
  const host = (useHost: (host: NoticeHost["Service"]) => Effect.Effect<void>) => () => void runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), useHost));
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

// spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"
function susanAlertWords(line: SusanAlertLine, helperName: string): string {
  switch (line) {
    case "NoSusanAlert": return "";
    case "LeaveNowTellingSusan": return `If you smell gas or smoke, leave the house now. I’m letting ${helperName} know.`;
    case "UseYourPhoneTellingSusan": return `I can’t call for help from this tablet. Please use your phone now. I’m letting ${helperName} know.`;
    case "SusanHasYourMessage": return `${helperName} has your message.`;
    case "CouldNotReachSusan": return `I couldn’t reach ${helperName}. Please call from a phone.`;
    case "NoInternetCallSusan": return `I can’t reach ${helperName} without the internet. Please call from a phone.`;
  }
}

function OfflineWaitingNotice({ onDismiss }: { onDismiss: () => void }) {
  const slice = useWorkspaceSelector(selectOffline, sameOffline);
  const { send } = useWorkspaceActions();
  if (!slice || slice.graceOpen) return null;
  const title = slice.connectivity === "WifiOnly" ? "Connected, but no internet" : "Not connected to the internet";
  return (
    <Notice
      icon={<NetworkMark connectivity={slice.connectivity} />}
      title={title}
      actions={slice.noteOpen ? undefined : (
        <NoticeButton disabled={!slice.canStep} onClick={() => void send(networkStepEvent(slice.connectivity))}>
          {networkStepWords(slice.connectivity)}
        </NoticeButton>
      )}
      onClose={onDismiss}
    />
  );
}

function SignInWaitingNotice({ name, onDismiss }: { name: string; onDismiss: () => void }) {
  const { accounts, can, send } = useAccounts();
  const canOpen = useWorkspaceSelector(selectCanOpenEmailSettings);
  const workspace = useWorkspaceActions();
  const account = accounts?.accounts.find((a) => (a.name || a.address) === name);
  const signIn = account === undefined ? undefined : ({ type: "signInAgain", id: account.id } as const);
  const ready = signIn !== undefined && can(signIn) && canOpen;
  return (
    <Notice
      icon={alert}
      tone="error"
      title={`${name} needs you to sign in`}
      actions={
        <NoticeButton
          disabled={!ready}
          onClick={() => {
            if (signIn !== undefined) {
              void send(signIn).then((exit) => {
                if (Exit.isSuccess(exit)) void workspace.send(emailSettings);
              });
            }
          }}
        >
          Sign in
        </NoticeButton>
      }
      onClose={onDismiss}
    />
  );
}

function AskWaitingNotice({ ask }: { ask: HerAsk }) {
  const { host } = useNotices();
  const care = useCarePlatform();
  const careActions = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const helperName = primaryHelperNameOf(care.circle);
  const settle = host((h) => h.settleAsk(ask.id));

  if (ask.kind === "MissedCall") {
    if (!care.remote.videoCallingEnabled) return null;
    return (
      <Notice
        icon={<BellIcon className="size-7.5" />}
        title={ask.subject}
        actions={
          <NoticeButton
            onClick={() => {
              const target = care.remote.missedFrom || "primary";
              void careActions.run((service) => service.placeCall(target));
              void send({ type: "visit", destination: "VideoCalling" });
              settle();
            }}
          >
            Call back
          </NoticeButton>
        }
        onClose={settle}
      />
    );
  }

  if (ask.kind === "OnlySheCanAnswer" && ask.app === "DeliveryApp") {
    const unobserved = care.deliveries.orders.find((o) => o.phase === "Unobserved");
    const answer = (choice: "AllCame" | "SomeMissing" | "NoneCame") => () => {
      if (unobserved) {
        void careActions.run((service) => service.answerGroceryDidItCome(unobserved.id, choice));
      }
      settle();
    };
    return (
      <Notice
        icon={<BellIcon className="size-7.5" />}
        title={ask.subject}
        actions={
          <>
            <NoticeButton onClick={answer("AllCame")}>Yes</NoticeButton>
            <NoticeButton onClick={answer("SomeMissing")}>Some are missing</NoticeButton>
            <NoticeButton onClick={answer("NoneCame")}>No</NoticeButton>
          </>
        }
        onClose={settle}
      />
    );
  }

  if (ask.kind === "FamilyChange") {
    return (
      <Notice
        icon={<BellIcon className="size-7.5" />}
        title={ask.subject}
        actions={
          <>
            <NoticeButton onClick={settle}>OK</NoticeButton>
            <NoticeButton
              onClick={() => {
                if (ask.app === "RemindersApp") void send({ type: "visit", destination: "Reminders" });
                settle();
              }}
            >
              Take it off
            </NoticeButton>
          </>
        }
        onClose={settle}
      />
    );
  }

  return (
    <Notice
      icon={<BellIcon className="size-7.5" />}
      title={ask.subject}
      actions={
        care.remote.videoCallingEnabled ? (
          <NoticeButton
            onClick={() => {
              void send({ type: "visit", destination: "VideoCalling" });
              settle();
            }}
          >
            Video call {helperName}
          </NoticeButton>
        ) : (
          <NoticeButton onClick={settle}>OK</NoticeButton>
        )
      }
      onClose={settle}
    />
  );
}

// spec/app/notices.md, "Story: See what is waiting on me"
function WaitingNoticeCard({ reminders }: { reminders?: Reminders }) {
  const { state, host } = useNotices();
  const care = useCarePlatform();
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  if (state === undefined) return null;
  const waiting = waitingNotice(state);
  const helperName = primaryHelperNameOf(care.circle);

  switch (waiting.tag) {
    case "NoWaiting":
      return null;
    case "SusanAlertWaiting": {
      const text = susanAlertWords(waiting.line, helperName);
      if (text === "") return null;
      return <Notice icon={alert} tone="error" title={text} />;
    }
    case "OfflineWaiting": {
      const key = `offline:${state.online}`;
      if (dismissedKey === key) return null;
      return <OfflineWaitingNotice onDismiss={() => setDismissedKey(key)} />;
    }
    case "SignInWaiting": {
      const key = `signin:${waiting.account}`;
      if (dismissedKey === key) return null;
      return <SignInWaitingNotice name={waiting.account} onDismiss={() => setDismissedKey(key)} />;
    }
    case "AppointmentWaiting": {
      const told = reminders?.(waiting.appointment);
      const title = told ? (told.line ? `${told.title} · ${told.line}` : told.title) : waiting.appointment;
      const dismiss = host((h) => h.reply(Reply.Dismiss({ reminder: waiting.appointment })));
      return (
        <Notice
          icon={<BellIcon className="size-7.5" />}
          title={title}
          actions={
            <>
              {(told?.seeDetails ?? true) && (
                <NoticeButton onClick={host((h) => h.reply(Reply.SeeDetails({ reminder: waiting.appointment })))}>
                  See details
                </NoticeButton>
              )}
              <NoticeButton disabled={!(told?.dismiss ?? true)} onClick={dismiss}>
                Later
              </NoticeButton>
            </>
          }
          onClose={(told?.dismiss ?? true) ? dismiss : undefined}
        />
      );
    }
    case "AskWaiting":
      return <AskWaitingNotice ask={waiting.ask} />;
    default: {
      const _exhaustive: never = waiting;
      return _exhaustive;
    }
  }
}

export function Notices({ keyboard, reminders }: { keyboard: number; reminders?: Reminders }) {
  const { state } = useNotices();
  if (state === undefined) return null;
  const toast = state.shown.at(0);
  if (toast !== undefined) {
    return (
      <OverPage key={toast.id} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>
        <NoticeCard toast={toast} />
      </OverPage>
    );
  }
  const waiting = waitingNotice(state);
  if (waiting.tag === "NoWaiting") return null;
  return (
    <OverPage key={waiting.tag} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>
      <WaitingNoticeCard reminders={reminders} />
    </OverPage>
  );
}
