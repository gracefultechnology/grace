// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "Story: See what is waiting on me"; spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import { BellIcon, cn, MailIcon, Notice, NoticeButton, WifiSignal } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Check, CircleAlert } from "lucide-react";
import { type ComponentProps, use, useState } from "react";
import { createPortal } from "react-dom";
import { type HerAsk, type Notice as Told, type SusanAlertLine, type Waiting, isBackOnline, onScreen, openAppointments } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { accountNeedAction, accountNeedWords } from "../gen/app__setup.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { sentBy } from "./actors.auth.vibe";
import { emailSettings, selectCanOpenEmailSettings, useAccountNeed, useAddEmail } from "./needs.ts";
import { useFamilyCalendar } from "./useFamilyCalendar.tsx";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import { NetworkMark } from "./NoInternet.tsx";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { NoticeHost, Reply } from "./notices.vibe";
import { OverPage } from "./PageLayer.tsx";
import { type HomeReminderNotice, NoticeLayerContext, shallowEqual, useAccounts, useCarePlatform, useCarePlatformActions, useKeyboardHeight, useRuntime, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

type StoryBinding = NonNullable<ComponentProps<typeof Notice>["closeBinding"]>;
export type Reminders = (subject: string) => HomeReminderNotice | undefined;

const place = "absolute left-[calc(50%+72px)] z-[28] -translate-x-1/2";
const wentWrong = (text: string) => /couldn|can['’]t|didn/i.test(text);
const alert = <CircleAlert aria-hidden size={30} strokeWidth={2.2} />;
const done = <Check aria-hidden size={30} strokeWidth={2.8} />;

const selectOffline = (workspace: Workspace | undefined) => workspace && {
  connectivity: workspace.device.connectivity,
  canStep: enabled(workspace, networkStepEvent(workspace.device.connectivity), "Person"),
};
type Offline = ReturnType<typeof selectOffline>;
const sameOffline = (a: Offline, b: Offline) => a === b || (a !== undefined && b !== undefined && shallowEqual(a, b));

function useNotices() {
  const runtime = useRuntime();
  const { state, can, send } = useMachine(runtime);
  const host = (useHost: (host: NoticeHost["Service"]) => Effect.Effect<void>) => () => void runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), useHost));
  return { state, can, host, send };
}

// spec/app/notices.md, "One notice shows at a time and the others wait their turn in order"
export function WindowNotice({ children, onUndo, undoBinding, onClose, closeBinding }: { children: string; onUndo?: () => void; undoBinding?: StoryBinding; onClose?: () => void; closeBinding?: StoryBinding }) {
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
      actions={onUndo && <NoticeButton {...undoBinding} onClick={onUndo}>Undo</NoticeButton>} onClose={close} closeBinding={closeBinding} />
  );
  const style = { bottom: keyboard + 24 };
  if (!layer) return <div data-notice="" className={place} style={style}>{notice}</div>;
  return createPortal(<OverPage data-notice="" data-window-notice="" className={place} style={style}>{notice}</OverPage>, layer);
}

function NoticeCard({ toast }: { toast: Told }) {
  const { can, host } = useNotices();
  const canAct = can({ type: "act", id: toast.id }, "Person");
  const canClose = can({ type: "closeToast", id: toast.id }, "Person");
  const onClose = canClose ? host((h) => h.close(toast.id)) : undefined;
  if (isBackOnline(toast)) return <Notice icon={<WifiSignal size={30} strength={3} />} title="Back online" line="Grace can talk again." onClose={onClose} />;
  const wrong = toast.told === "WentWrong" || wentWrong(toast.subject);
  return (
    <Notice icon={wrong ? alert : done} tone={wrong ? "error" : "ok"} title={toast.subject} onClose={onClose}
      actions={toast.offer === "Undo" && canAct ? <NoticeButton data-story='spec/app/notices.md, "Story: See one message at a time, in the order things happened"' data-quint="act" onClick={host((h) => h.act(toast.id))}>Undo</NoticeButton> : undefined} />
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

// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
function OfflineWaitingNotice({ onDismiss }: { onDismiss: () => void }) {
  const slice = useWorkspaceSelector(selectOffline, sameOffline);
  const { current, send } = useWorkspaceActions();
  if (!slice || slice.connectivity === "Online") return null;
  const title = slice.connectivity === "WifiOnly" ? "Connected, but no internet" : "No internet right now";
  const step = () => {
    onDismiss();
    if (enabled(current(), { type: "closeGrace" }, "Person")) void send({ type: "closeGrace" });
    void send(networkStepEvent(slice.connectivity));
  };
  return (
    <Notice
      icon={<NetworkMark connectivity={slice.connectivity} />}
      title={title}
      line="Grace and email need it."
      actions={
        <NoticeButton prominent disabled={!slice.canStep} onClick={step}>
          {networkStepWords(slice.connectivity)}
        </NoticeButton>
      }
      onClose={onDismiss}
    />
  );
}

// spec/app/setup.md, "Each state has one sentence and one action"
function AccountWaitingNotice({ onDismiss }: { onDismiss: () => void }) {
  const { need, open } = useAccountNeed();
  if (need === "NoAccountNeed") return null;
  const step = () => {
    onDismiss();
    open();
  };
  return (
    <Notice icon={alert} tone="error" title={accountNeedWords(need)}
      actions={<NoticeButton prominent data-story='spec/app/setup.md, "Story: Know when my Grace account needs me"' data-quint="accountNeedAction" onClick={step}>{accountNeedAction(need)}</NoticeButton>}
      onClose={onDismiss} />
  );
}

function SignInWaitingNotice({ name, onDismiss }: { name: string; onDismiss: () => void }) {
  const { accounts, can, send } = useAccounts();
  const canOpen = useWorkspaceSelector(selectCanOpenEmailSettings);
  const workspace = useWorkspaceActions();
  const account = accounts?.accounts.find((a) => name === (a.name || a.address) || name.startsWith(`${a.name || a.address}, `) || name.startsWith(`${a.name || a.address} and `));
  const several = account !== undefined && name !== (account.name || account.address);
  const signIn = account === undefined ? undefined : ({ type: "signInAgain", id: account.id } as const);
  const ready = signIn !== undefined && can(signIn) && canOpen;
  return (
    <Notice
      icon={alert}
      tone="error"
      title={`${name} ${several ? "need" : "needs"} you to sign in`}
      line="Until you do, new email and appointments won’t come in."
      actions={
        <NoticeButton
          prominent
          disabled={!ready}
          onClick={() => {
            if (signIn !== undefined) {
              void send(signIn).then((exit) => {
                if (Exit.isSuccess(exit)) {
                  onDismiss();
                  void workspace.send(emailSettings);
                }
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
function WaitingNoticeCard({ waiting, appointmentCount, reminders, family }: { waiting: Waiting; appointmentCount: number; reminders?: Reminders; family: ReturnType<typeof useFamilyCalendar> }) {
  const careActions = useCarePlatformActions();
  const { host, send } = useNotices();
  const addEmail = useAddEmail();
  const care = useCarePlatform();
  const helperName = primaryHelperNameOf(care.circle);

  switch (waiting.tag) {
    case "NoWaiting":
      return null;
    case "SusanAlertWaiting": {
      const text = susanAlertWords(waiting.line, helperName);
      if (text === "") return null;
      return <Notice icon={alert} tone="error" title={text} />;
    }
    case "OfflineWaiting":
      return <OfflineWaitingNotice onDismiss={host((h) => h.closeBanner("OfflineBanner"))} />;
    case "AccountWaiting":
      return <AccountWaitingNotice onDismiss={host((h) => h.closeBanner("AccountBanner"))} />;
    case "SignInWaiting":
      return <SignInWaitingNotice name={waiting.account} onDismiss={host((h) => h.closeBanner("SignInBanner"))} />;
    case "AddEmailWaiting": {
      const close = () => send({ type: "closeEmailSetup", elapsed: 0 }, sentBy("Person"));
      return (
        <Notice icon={<MailIcon size={30} strokeWidth={2} />} title="Add your email" line="Then your messages, appointments and photos show up here."
          closeBinding={{ "data-story": 'spec/app/notices.md, "Story: See what is waiting on me"', "data-quint": "closeEmailSetup" }}
          onClose={() => void close()}
          actions={<NoticeButton prominent disabled={!addEmail.canOpen}
            data-story='spec/app/accounts.md, "Story: Connect the email I already use"' data-quint="addAccount"
            onClick={() => void close().then((result) => { if (Exit.isSuccess(result)) addEmail.open(); })}>Add email</NoticeButton>} />
      );
    }
    case "AppointmentWaiting": {
      const told = reminders?.(waiting.appointment);
      const close = () => send({ type: "closeAppointment", subject: waiting.appointment }, sentBy("Person"));
      // spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
      if (waiting.appointment.startsWith("companion/")) {
        const shared = family.family.find((row) => row.key === waiting.appointment);
        if (!shared) return null;
        const when = new Date(shared.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
        return <Notice
          icon={<span className="flex text-alert"><BellIcon className="size-7.5" /></span>}
          title={appointmentCount > 1 ? `${appointmentCount} appointments coming up` : shared.title}
          line={appointmentCount > 1 ? `First: ${shared.title}` : [when, shared.place].filter(Boolean).join(" · ")}
          actions={<>
            <NoticeButton data-story='spec/app/notices.md, "Story: Hear about an appointment wherever I am"' data-quint="closeAppointment"
              onClick={() => void close().then((result) => { if (Exit.isSuccess(result)) family.open(shared.key); })}>See details</NoticeButton>
            <NoticeButton prominent data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
              data-quint="sheSawIt" onClick={() => void careActions.run((service) => service.acknowledgeFamilyAppointment(shared.householdId, shared.id))}>OK</NoticeButton>
          </>}
          closeBinding={{ "data-story": 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"', "data-quint": "closeAppointment" }}
          onClose={() => void close()}
        />;
      }
      const details = host((h) => h.reply(Reply.SeeDetails({ reminder: waiting.appointment })));
      return (
        <Notice
          icon={<span className="flex text-alert"><BellIcon className="size-7.5" /></span>}
          title={appointmentCount > 1 ? `${appointmentCount} appointments coming up` : told?.title ?? waiting.appointment}
          line={appointmentCount > 1 ? `First: ${told?.title ?? waiting.appointment}` : told?.line}
          actions={(told?.seeDetails ?? true) && (
            <NoticeButton prominent data-story='spec/app/calendarView.md, "Story: See a due reminder and open its event"'
              data-quint="openReminder" onClick={() => void close().then((result) => { if (Exit.isSuccess(result)) details(); })}>
              See details
            </NoticeButton>
          )}
          closeBinding={{ "data-story": 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"', "data-quint": "closeAppointment" }}
          onClose={() => void close()}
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
  const family = useFamilyCalendar();
  return <>{family.dialog}<NoticeQueue keyboard={keyboard} reminders={reminders} family={family} /></>;
}

function NoticeQueue({ keyboard, reminders, family }: { keyboard: number; reminders?: Reminders; family: ReturnType<typeof useFamilyCalendar> }) {
  const { state } = useNotices();
  if (state === undefined) return null;
  const shown = onScreen(state);
  if (shown.tag === "ToastShown") {
    return (
      <OverPage data-notice="" key={shown.notice.id} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>
        <NoticeCard toast={shown.notice} />
      </OverPage>
    );
  }
  if (shown.tag === "WaitingShown") {
    const waitingKey = shown.waiting.tag === "OfflineWaiting" ? `OfflineWaiting:${state.offlineCause}`
      : shown.waiting.tag === "AccountWaiting" ? `AccountWaiting:${shown.waiting.need}`
      : shown.waiting.tag === "SignInWaiting" ? `SignInWaiting:${shown.waiting.account}`
      : shown.waiting.tag === "AppointmentWaiting" ? `AppointmentWaiting:${shown.waiting.appointment}`
      : shown.waiting.tag;
    return (
      <OverPage data-notice="" key={waitingKey} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>
        <WaitingNoticeCard waiting={shown.waiting} appointmentCount={openAppointments(state).length} reminders={reminders} family={family} />
      </OverPage>
    );
  }
  return null;
}
