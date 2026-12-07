// spec/app/notices.md, "Story: See one message at a time, in the order things happened"; spec/app/notices.md, "Story: See what needs me, wherever I am"; spec/app/notices.md, "One notice says what needs her, a reminder first, and leaves after 10 seconds"; spec/app/notices.md, "The notice that shows is the one that ranks first"; spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"
import { cn, BellIcon, MailIcon, Notice, NoticeButton, WifiSignal } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Check, CircleAlert } from "lucide-react";
import { use, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { type Banner, type Notice as Told, isBackOnline, onScreen, openReminders } from "../gen/app__notices.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import type { Setup } from "../gen/app__setup.ts";
import { enabled, type Workspace } from "../gen/app__workspace.ts";
import { surfaceOwner } from "./managedReads.vibe";
import { NetworkMark } from "./NoInternet.tsx";
import { networkStepEvent, networkStepWords } from "./noInternet.ts";
import { emailSettings, selectCanOpenEmailSettings, useAddEmail } from "./needs.ts";
import { NoticeHost, Reply } from "./notices.vibe";
import { OverPage } from "./PageLayer.tsx";
import { type HomeReminderNotice, NoticeLayerContext, reminderNotice, shallowEqual, useAccounts, useCalendarActions, useCalendarKeys, useKeyboardHeight, useMinute, useRuntime, useSetupSelector, useWorkspaceActions, useWorkspaceSelector, WithCalendars } from "./useApp.ts";

type ReminderNotice = HomeReminderNotice;

const place = "absolute left-[calc(50%+72px)] z-[28] -translate-x-1/2";
const visitCalendar = { type: "visit", destination: "Calendar" } as const;
const wentWrong = (text: string) => /couldn|can['’]t|didn/i.test(text);
const alert = <CircleAlert aria-hidden size={30} strokeWidth={2.2} />;
const done = <Check aria-hidden size={30} strokeWidth={2.8} />;

const selectOffline = (workspace: Workspace | undefined) => workspace && {
  connectivity: workspace.device.connectivity,
  canStep: enabled(workspace, networkStepEvent(workspace.device.connectivity), "Person"),
};
type Offline = ReturnType<typeof selectOffline>;
const sameOffline = (a: Offline, b: Offline) => a === b || (a !== undefined && b !== undefined && shallowEqual(a, b));
const selectReminderVisit = (workspace: Workspace | undefined) =>
  workspace !== undefined && (workspace.device.surface === "Calendar" || enabled(workspace, visitCalendar, "Person"));
const selectOurs = (setup: Setup | undefined) => surfaceOwner(setup, window.location.hash) === "Ours";

function useNotices() {
  const runtime = useRuntime();
  const { state, can } = useMachine(runtime);
  const host = (use: (host: NoticeHost["Service"]) => Effect.Effect<void>) => () => void runtime.runPromise(Effect.flatMap(Effect.service(NoticeHost), use));
  return { state, can, host };
}

// spec/app/notices.md, "One toast shows at a time and the others wait their turn in order"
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
  return createPortal(<OverPage data-notice="" data-window-notice="" className={place} style={style}>{notice}</OverPage>, layer);
}

function Toast({ toast }: { toast: Told }) {
  const { can, host } = useNotices();
  const onClose = can({ type: "closeToast", id: toast.id }, "Person") ? host((h) => h.close(toast.id)) : undefined;
  if (isBackOnline(toast)) return <Notice icon={<WifiSignal size={30} strength={3} />} title="Back online" line="Grace can talk again." onClose={onClose} />;
  const wrong = wentWrong(toast.subject);
  return (
    <Notice icon={wrong ? alert : done} tone={wrong ? "error" : "ok"} title={toast.subject} onClose={onClose}
      actions={toast.offer === "Undo" && can({ type: "act", id: toast.id }, "Person") && <NoticeButton onClick={host((h) => h.act(toast.id))}>Undo</NoticeButton>} />
  );
}

// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
function OfflineNotice({ onClose }: { onClose: () => void }) {
  const slice = useWorkspaceSelector(selectOffline, sameOffline);
  const { current, send } = useWorkspaceActions();
  if (!slice || slice.connectivity === "Online") return null;
  const step = () => {
    onClose();
    if (enabled(current(), { type: "closeGrace" }, "Person")) void send({ type: "closeGrace" });
    void send(networkStepEvent(slice.connectivity));
  };
  return (
    <Notice icon={<NetworkMark connectivity={slice.connectivity} />} title={slice.connectivity === "WifiOnly" ? "Connected, but no internet" : "No internet right now"} line="Grace and email need it." onClose={onClose}
      actions={<NoticeButton prominent disabled={!slice.canStep} onClick={step}>{networkStepWords(slice.connectivity)}</NoticeButton>} />
  );
}

function SignInNotice({ name, onClose }: { name: string; onClose: () => void }) {
  const { accounts, can, send } = useAccounts();
  const canOpen = useWorkspaceSelector(selectCanOpenEmailSettings);
  const workspace = useWorkspaceActions();
  const account = accounts?.accounts.find((a) => name === (a.name || a.address) || name.startsWith(`${a.name || a.address}, `) || name.startsWith(`${a.name || a.address} and `));
  const several = account !== undefined && name !== (account.name || account.address);
  const signIn = account === undefined ? undefined : ({ type: "signInAgain", id: account.id } as const);
  const ready = signIn !== undefined && can(signIn) && canOpen;
  return (
    <Notice icon={alert} tone="error" title={`${name} ${several ? "need" : "needs"} you to sign in`} line="Until you do, new email and appointments won’t come in." onClose={onClose}
      actions={<NoticeButton prominent disabled={!ready}
        onClick={() => { if (signIn !== undefined) void send(signIn).then((exit) => { if (Exit.isSuccess(exit)) { onClose(); void workspace.send(emailSettings); } }); }}>Sign in</NoticeButton>} />
  );
}

function AddEmailNotice({ onClose }: { onClose: () => void }) {
  const add = useAddEmail();
  return (
    <Notice icon={<MailIcon size={30} strokeWidth={2} />} title="Add your email" line="Then your messages, appointments and photos show up here." onClose={onClose}
      actions={<NoticeButton prominent disabled={!add.canOpen} onClick={() => { onClose(); add.open(); }}>Add email</NoticeButton>} />
  );
}


// spec/app/notices.md, "A reminder leaves when the calendar says it is no longer due, and comes back when it is due again"
function ReminderView({ subject, count, told, onClose }: { subject: string; count: number; told?: ReminderNotice; onClose: () => void }) {
  const { host } = useNotices();
  return (
    <Notice icon={<span className="flex text-alert"><BellIcon className="size-7.5" /></span>} title={count > 1 ? `${count} appointments coming up` : told?.title ?? subject}
      line={count > 1 ? `First: ${told?.title ?? subject}` : told?.line} onClose={onClose}
      actions={(told?.seeDetails ?? true) && <NoticeButton prominent onClick={() => { host((h) => h.reply(Reply.SeeDetails({ reminder: subject })))(); onClose(); }}>See details</NoticeButton>} />
  );
}

function ReminderNoticeView({ subject, count, onClose }: { subject: string; count: number; onClose: () => void }) {
  const { accounts } = useAccounts();
  const keys = useCalendarKeys();
  const ours = useSetupSelector(selectOurs);
  const visiting = useWorkspaceSelector(selectReminderVisit);
  const calendarActions = useCalendarActions();
  const now = useMinute();
  if (!accounts || !ours) return <ReminderView subject={subject} count={count} onClose={onClose} />;
  return (
    <WithCalendars keys={keys}>
      {(calendars) => <ReminderView subject={subject} count={count} told={reminderNotice(accounts, calendars, now.getTime(), calendarActions, visiting)(subject)} onClose={onClose} />}
    </WithCalendars>
  );
}

function bannerNotice({ kind, subject }: Banner, reminders: number, onClose: () => void): ReactNode {
  switch (kind) {
    case "NoBanner": return null;
    case "ReminderBanner": return <ReminderNoticeView subject={subject} count={reminders} onClose={onClose} />;
    case "OfflineBanner": return <OfflineNotice onClose={onClose} />;
    case "SignInBanner": return <SignInNotice name={subject} onClose={onClose} />;
    case "AddEmailBanner": return <AddEmailNotice onClose={onClose} />;
  }
}

export function Notices({ keyboard }: { keyboard: number }) {
  const { state, host } = useNotices();
  if (state === undefined) return null;
  const shown = onScreen(state);
  const notice = shown.tag === "ToastShown" ? <Toast key={shown.notice.id} toast={shown.notice} />
    : shown.tag === "BannerShown" ? bannerNotice(shown.banner, openReminders(state).length, host((h) => h.closeBanner(shown.banner.kind))) : null;
  const key = shown.tag === "ToastShown" ? shown.notice.id : shown.tag === "BannerShown" ? `${shown.banner.kind}:${shown.banner.subject}` : "";
  return notice && <OverPage data-notice="" key={key} className={cn(place, "group-has-[[data-window-notice]]/notices:hidden")} style={{ bottom: keyboard + 24 }}>{notice}</OverPage>;
}
