// spec/app/index.md, "Story: Manage my saved passwords privately"
// spec/app/setup.md, "Story: Reach my household through my own account"
// spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"
// spec/app/shell.md, "Offline, Ask Grace opens a note instead of Grace"
// spec/app/shell.md, "Story: Reach everyday tasks from Home"; spec/app/mailboxes.md, "Story: See all my email in one place"; spec/app/calendars.md, "Home and the sleep screen show the next saved appointments"; spec/app/workspace.md, "Home, native controls and Close have explicit interruption semantics"; spec/app/deviceKeys.md, "Story: Step back inside Grace before leaving"
import { AppWindow, AskGraceButton, Avatar, besideRail, Button, CaptionStrip, type CaptionStripProps, cn, Dialog, DialogContent, DialogTitle, GraceCursor, HomeScreen, type HomeScreenProps, ListRow, type MailPhoto, PortalContainerProvider, Rail, RailButton, RailCallTile, RailPopover, SleepScreen, Slider, Spinner, StopSafeZonePill, TextScale, WifiSignal, WifiSlash, WorkingLabel } from "@repo/ui";
import { Effect } from "effect";
import { CalendarDays, Check, House, Lock, Mail, Settings as Gear, Volume2, VolumeX } from "lucide-react";
import { lazy, type ReactNode, Suspense, use, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { type Assistance, keyboardCaptionVisible } from "../gen/app__assistant.ts";
import { activeTab, tabUrl } from "../gen/app__browser.ts";
import type { Turn } from "../gen/app__conversation.ts";
import { type BackAction, type CallOrSheet, declineChoice, deviceBack } from "../gen/app__deviceKeys.ts";
import { muteChoice, textScalePercent, volumeChoice } from "../gen/app__preferences.ts";
import { greetingName as savedGreetingName } from "../gen/app__savedDetails.ts";
import { canResume, managedReadAccountId, mayReadManaged, type Setup } from "../gen/app__setup.ts";
import type { Connectivity, RailPopover as Popover, Surface } from "../gen/app__shell.ts";
import { sleepHint } from "../gen/app__wake.ts";
import { type Event as WebsiteEvent, type WebsiteRequests, presented } from "../gen/app__websiteRequests.ts";
import { canChangeLifecycle, enabled, privateSurfaceActive, type Event as WorkspaceEvent, type Workspace } from "../gen/app__workspace.ts";
import { Browser } from "./Browser.tsx";
import { Calendar } from "./Calendar.tsx";
import { useFamilyCalendar } from "./useFamilyCalendar.tsx";
import { appointmentWeekday, hostedAppointmentDate, hostedAppointmentDisplay } from "./calendarDisplay.ts";
import { dayOf, horizon, relative, timeLabel } from "./calendar.vibe";
import { remindersOn } from "./care/reminders.ts";
import { builtInStationStreams } from "./care/stations.ts";
import { type CarePlatformSnapshot, isRemoteStopPillVisible, primaryHelperNameOf } from "./carePlatform.vibe";
import { DueReminderSheet } from "./DueReminderSheet.tsx";
import { Email } from "./Email.tsx";
import { Files } from "./Files.tsx";
import { Grace } from "./Grace.tsx";
import { ActiveHazardSheet } from "./HazardSheet.tsx";
import {
  activeCallNameOf,
  buildDeliveryCard,
  buildDocumentsCard,
  buildMusicCard,
  buildRemindersCard,
  buildRidesCard,
  buildServicesCard,
  buildVideoCallingCard,
  buildVideosCard,
  greetingNameOf,
} from "./homeCards.ts";
import { ManagedRead } from "./ManagedRead.tsx";
import { type HomeCards, ManagedReads, surfaceOwner } from "./managedReads.vibe";
import { NetworkMark } from "./NoInternet.tsx";
import { networkReading, networkStepEvent, networkStepWords } from "./noInternet.ts";
import { showJoinedNetwork, showNetworkList } from "./wifiStore.ts";
import { useAddEmail, useSettingsNeedsYou } from "./needs.ts";
import { Notices } from "./Notices.tsx";
import { OverPage, PageBackdrop, PageMeasurer } from "./PageLayer.tsx";
import { PasswordsApp } from "./PasswordsApp.tsx";
import { RideHereSheet } from "./RideHereSheet.tsx";
import { Settings } from "./Settings.tsx";
import { SetupOverlay } from "./SetupOverlay.tsx";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { signalBars } from "./wifi.vibe";
import { wifiPlugin } from "./surfacePlugin.ts";
import { IncomingCallOverlay, VideoCalling } from "./VideoCalling.tsx";
import { homeTrack } from "./shortcuts.vibe";
import { clampShellHomePage, homePhotosHint, homePhotosStatus, homeSection, homeSlideMillis, homeStep, internetStatusShown, passwordsCard, type HomePage, type SavedPasswords } from "../gen/app__shell.ts";
import {
  NoticeLayerContext,
  RuntimeContext,
  type Runtime,
  canAskGrace,
  currentPageLayer,
  homeCalendar,
  homeEvents,
  homeMail,
  leaveFullscreenPage,
  managedHomeCalendar,
  useSavedDetails,
  useSavedPasswords,
  useHomeShortcuts,
  managedHomeMail,
  isRuntimePrimed,
  nextAppointment,
  primeRuntime,
  reminderNotice,
  sameArray,
  shallowEqual,
  useAccountIds,
  useAccounts,
  useCalendar,
  useCalendarActions,
  useCalendarKeys,
  useCarePlatform,
  useCarePlatformActions,
  useCarePlatformSelector,
  useFilesHome,
  useKeyboardHeight,
  useMailContent,
  useManagedHomeCardsSnapshot,
  useMinute,
  useRuntime,
  useUpdated,
  useSetupSelector,
  useToday,
  useWakeStatus,
  useWorkspaceActions,
  useWorkspaceSelector,
  carePlatformActionsFor,
  websiteRequestActionsFor,
  WithCalendars,
  WithMailboxes,
  workspaceActionsFor,
  useGraceHand,
} from "./useApp.ts";
import type { GraceHand } from "./walkthrough.vibe";
import { site } from "./origin.ts";

const LazyReminders = lazy(() => import("./Reminders.tsx").then((module) => ({ default: module.Reminders })));
const LazyMusic = lazy(() => import("./Music.tsx").then((module) => ({ default: module.Music })));
const LazyVideos = lazy(() => import("./Videos.tsx").then((module) => ({ default: module.Videos })));
const LazyRides = lazy(() => import("./Rides.tsx").then((module) => ({ default: module.Rides })));
const LazyDelivery = lazy(() => import("./Delivery.tsx").then((module) => ({ default: module.Delivery })));
const LazyServices = lazy(() => import("./Services.tsx").then((module) => ({ default: module.Services })));

// spec/app/deviceKeys.md, "Each Back action is one event its guard allows"
const websiteBackEvents: Record<"CancelClearData" | "DismissWebsiteRequest", (r: WebsiteRequests) => WebsiteEvent> = {
  CancelClearData: () => ({ type: "answerClearBrowsingData", confirmed: false }),
  DismissWebsiteRequest: (r) => ({ type: "answer", id: presented(r).id, choice: declineChoice(presented(r).ask) }),
};

const backEvents: Record<Exclude<BackAction, "Unconsumed" | keyof typeof websiteBackEvents>, WorkspaceEvent> = {
  DismissPopover: { type: "dismissPopover" },
  DismissAddress: { type: "changePage", browserInput: { tag: "DismissAddress" } },
  DismissKeyboard: { type: "interact", input: { tag: "DismissKeyboard" } },
  CollapseGrace: { type: "interact", input: { tag: "Resize", expanded: false } },
  PageBack: { type: "changePage", browserInput: { tag: "Back" } },
  GoHome: { type: "visit", destination: "Home" },
  ShowMainCards: { type: "chooseHomePage", page: "MainCards" },
};

const lifted = "absolute top-1.5 right-1.5";
const railClock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const railDate = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const sleepDate = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

const managedNext = (cards: HomeCards | undefined, now: Date) => {
  const next = cards?.events?.[0];
  if (!next) return undefined;
  const at = hostedAppointmentDate(next).getTime();
  return `${relative(dayOf(at), dayOf(now.getTime()))}: ${next.title || "Untitled appointment"}, ${next.isAllDay ? "All day" : timeLabel(at)}`;
};

const under = (covered: boolean) => (covered ? { inert: true, "aria-hidden": true } as const : {});
const tile = { size: 28, strokeWidth: 1.9 };
const wifiWords: Record<Connectivity, string> = {
  Offline: "Not connected", Scanning: "Looking for networks", NoNetworks: "No networks found", Connecting: "Connecting",
  Online: "Connected", CaptivePortal: "Needs sign-in", WrongPassword: "Wrong password", ConnectionFailed: "Couldn't connect", WifiOnly: "No internet",
};

const visitHome: WorkspaceEvent = { type: "visit", destination: "Home" };
const visitCalendar: WorkspaceEvent = { type: "visit", destination: "Calendar" };
const visitEmail: WorkspaceEvent = { type: "visit", destination: "Email" };
const visitBrowser: WorkspaceEvent = { type: "visit", destination: "Browser" };
const visitVideoCalling: WorkspaceEvent = { type: "visit", destination: "VideoCalling" };
const visitReminders: WorkspaceEvent = { type: "visit", destination: "Reminders" };
const visitPhotos: WorkspaceEvent = { type: "visit", destination: "Photos" };
const visitDocuments: WorkspaceEvent = { type: "visit", destination: "Documents" };
const visitMusic: WorkspaceEvent = { type: "visit", destination: "Music" };
const visitVideos: WorkspaceEvent = { type: "visit", destination: "Videos" };
const visitRides: WorkspaceEvent = { type: "visit", destination: "Rides" };
const visitDelivery: WorkspaceEvent = { type: "visit", destination: "Delivery" };
const visitServices: WorkspaceEvent = { type: "visit", destination: "Services" };
const visitPasswords: WorkspaceEvent = { type: "visit", destination: "Passwords" };
const visitSettings: WorkspaceEvent = { type: "visit", destination: "DeviceSettings" };
const openGraceEvent: WorkspaceEvent = { type: "openGrace" };
const toggleAskEvent: WorkspaceEvent = { type: "togglePopover", popover: "AskPopover" };
const toggleWifiEvent: WorkspaceEvent = { type: "togglePopover", popover: "WifiPopover" };
const toggleVolumeEvent: WorkspaceEvent = { type: "togglePopover", popover: "VolumePopover" };
const closeGraceEvent: WorkspaceEvent = { type: "closeGrace" };
const dismissPopoverEvent: WorkspaceEvent = { type: "dismissPopover" };
const networkSettingsEvent: WorkspaceEvent = { type: "chooseSettingsPage", page: "NetworkSettings" };
const showChatEvent: WorkspaceEvent = { type: "interact", input: { tag: "ShowChat" } };
const wakeDeviceEvent: WorkspaceEvent = { type: "changeLifecycle", lifecycle: "WakeDevice" };

type BatteryManager = EventTarget & { readonly level: number };
type BatteryNavigator = Navigator & { readonly getBattery?: () => Promise<BatteryManager> };

let batteryLevel: number | undefined;
const batteryListeners = new Set<() => void>();
let batterySession: object | undefined;
let detachBattery: (() => void) | undefined;

function subscribeBattery(listener: () => void) {
  batteryListeners.add(listener);
  if (!batterySession) {
    const session = {};
    batterySession = session;
    const getBattery = (navigator as BatteryNavigator).getBattery;
    if (typeof getBattery === "function") {
      void getBattery.call(navigator).then((manager) => {
        if (batterySession !== session) return;
        const update = () => {
          const next = Math.round(manager.level * 100);
          if (next === batteryLevel) return;
          batteryLevel = next;
          for (const notify of batteryListeners) notify();
        };
        update();
        manager.addEventListener("levelchange", update);
        detachBattery = () => manager.removeEventListener("levelchange", update);
      }, () => undefined);
    }
  }
  return () => {
    batteryListeners.delete(listener);
    if (batteryListeners.size === 0) {
      batterySession = undefined;
      detachBattery?.();
      detachBattery = undefined;
      batteryLevel = undefined;
    }
  };
}

const getBatteryLevel = () => batteryLevel;

function useBattery() {
  return useSyncExternalStore(subscribeBattery, getBatteryLevel);
}

function captionActivity(turn: Turn, activity: Assistance): CaptionStripProps["activity"] {
  if (turn === "Listening") return "listening";
  if (turn === "Speaking") return "speaking";
  if (turn === "Thinking") return "thinking";
  if (activity === "DoingWork" || activity === "WebsiteWait" || activity === "Rechecking") return "working";
  return undefined;
}

function clockParts(now: Date) {
  let hour = "";
  let minute = "";
  let dayPeriod: string | undefined;
  for (const part of railClock.formatToParts(now)) {
    if (part.type === "hour") hour = part.value;
    else if (part.type === "minute") minute = part.value;
    else if (part.type === "dayPeriod") dayPeriod = part.value;
  }
  return { time: `${hour}:${minute}`, period: dayPeriod };
}

type HomeCardIdentity = { readonly accountId: string; readonly grant: string } | undefined;
const selectHomeCardIdentity = (setup: Setup | undefined): HomeCardIdentity =>
  setup !== undefined && managedReadAccountId(setup.graceAccount) !== "" && setup.googleLink.tag === "GoogleLinkConnected"
    ? { accountId: managedReadAccountId(setup.graceAccount), grant: setup.googleLink.grant }
    : undefined;
const sameHomeCardIdentity = (a: HomeCardIdentity, b: HomeCardIdentity) =>
  a === b || (a !== undefined && b !== undefined && a.accountId === b.accountId && a.grant === b.grant);

type ManagedReadable = { readonly mail: boolean; readonly calendar: boolean } | undefined;
const selectManagedReadable = (setup: Setup | undefined): ManagedReadable =>
  setup?.googleLink.tag === "GoogleLinkReady" || setup?.googleLink.tag === "GoogleLinkConnected"
    ? { mail: mayReadManaged(setup.graceAccount, setup.googleLink, "ManagedEmail"), calendar: mayReadManaged(setup.graceAccount, setup.googleLink, "ManagedCalendar") }
    : undefined;
const sameManagedReadable = (a: ManagedReadable, b: ManagedReadable) =>
  a === b || (a !== undefined && b !== undefined && a.mail === b.mail && a.calendar === b.calendar);

function useHomeCards(): HomeCards | undefined {
  const identity = useSetupSelector(selectHomeCardIdentity, sameHomeCardIdentity);
  const snapshot = useManagedHomeCardsSnapshot();
  if (!identity || !snapshot) return undefined;
  return snapshot.accountId === identity.accountId && snapshot.grant === identity.grant ? snapshot : undefined;
}

const selectOwner = (setup: Setup | undefined) => surfaceOwner(setup, window.location.hash);

const selectTextScale = (workspace: Workspace | undefined) =>
  workspace ? textScalePercent(workspace.preferences.session) : 100;

function TextScaleBridge({ children }: { children: ReactNode }) {
  const percent = useWorkspaceSelector(selectTextScale);
  return <TextScale percent={percent}>{children}</TextScale>;
}

const selectPreferencesSession = (workspace: Workspace | undefined) => workspace?.preferences.session;

const selectRailSlice = (workspace: Workspace | undefined) => {
  if (!workspace) return undefined;
  const { device, assistant, preferences } = workspace;
  const privateSurface = privateSurfaceActive(workspace);
  const websiteKeyboard = !privateSurface && assistant.presentation !== "Closed" && assistant.keyboard === "WebsiteKeyboard";
  const covered = !privateSurface && !websiteKeyboard && assistant.presentation === "Expanded";
  return {
    surface: device.surface,
    online: device.connectivity === "Online",
    connectivity: device.connectivity,
    muted: preferences.session.muted,
    railPopover: device.railPopover,
    privateSurface,
    websiteKeyboard,
    covered,
    graceOpen: assistant.presentation !== "Closed",
    canHome: enabled(workspace, visitHome, "Person"),
    canSettings: enabled(workspace, visitSettings, "Person"),
    canWifi: enabled(workspace, toggleWifiEvent, "Person"),
    canVolume: enabled(workspace, toggleVolumeEvent, "Person"),
    canOpenGrace: enabled(workspace, openGraceEvent, "Person"),
  };
};

const sameOptionalSlice = <T extends Record<string, unknown>>(a: T | undefined, b: T | undefined) =>
  a === b || (a !== undefined && b !== undefined && shallowEqual(a, b));

function popoverLayout(anchor: number) {
  const top = anchor > 0 ? Math.max(20, anchor - 58) : 20;
  return { top, arrowTop: anchor > 0 ? Math.max(58, anchor - top) : 58 };
}

const selectCanMuteToggle = (w: Workspace | undefined) =>
  w !== undefined && enabled(w, { type: "changePreferences", settings: muteChoice(w.preferences.session, !w.preferences.session.muted) }, "Person");

const selectCanVisitHome = (w: Workspace | undefined) =>
  w !== undefined && enabled(w, visitHome, "Person");

const selectRailCallLive = (snapshot: CarePlatformSnapshot) =>
  snapshot.remote.videoCallingEnabled && snapshot.remote.phase === "Live" ? activeCallNameOf(snapshot) : null;

function VolumePopover({ anchor }: { anchor: number }) {
  const volume = useWorkspaceSelector(selectPreferencesSession);
  const canMuteToggle = useWorkspaceSelector(selectCanMuteToggle);
  const { current, send } = useWorkspaceActions();
  if (!volume) return null;
  const layout = popoverLayout(anchor);
  return (
    <RailPopover className="left-3" {...layout} title="Volume"
      value={volume.muted ? "Muted" : `${volume.volume}%`} onClose={() => { if (enabled(current(), dismissPopoverEvent, "Person")) void send(dismissPopoverEvent); }}
      note={volume.muted ? "Grace will show her words on screen while you’re muted." : "Grace’s voice, videos and sounds all use this volume."}
      actions={<Button variant={volume.muted ? "prominent" : "tinted"} size="pill" disabled={!canMuteToggle} onClick={() => {
        const now = current();
        const event: WorkspaceEvent = { type: "changePreferences", settings: muteChoice(now.preferences.session, !now.preferences.session.muted) };
        if (enabled(now, event, "Person")) void send(event);
      }}>{volume.muted ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}{volume.muted ? "Unmute" : "Mute"}</Button>}>
      <Slider className="mt-5 gap-4" label="Volume" decreaseLabel="Quieter" increaseLabel="Louder" step={10} value={volume.volume}
        onStep={(amount) => {
          const event: WorkspaceEvent = { type: "adjustPreferenceLevel", levelStep: { tag: "VolumeBy", amount } };
          if (enabled(current(), event, "Person")) void send(event);
        }}
        onValueChange={(level) => {
          const now = current();
          const event: WorkspaceEvent = { type: "changePreferences", settings: volumeChoice(now.preferences.session, level) };
          if (enabled(now, event, "Person")) void send(event);
        }} />
    </RailPopover>
  );
}

const selectWifiPopoverSlice = (workspace: Workspace | undefined) => workspace && {
  connectivity: workspace.device.connectivity,
  canNetworkSettings: enabled(workspace, networkSettingsEvent, "Person"),
  canStep: enabled(workspace, networkStepEvent(workspace.device.connectivity), "Person"),
};

// spec/app/shell.md, "Wi-Fi with no internet offers Get help, every other lost connection offers Connect"
function WifiPopover({ anchor, wifiSsid, strength }: { anchor: number; wifiSsid: string | null; strength: string | undefined }) {
  const slice = useWorkspaceSelector(selectWifiPopoverSlice, sameOptionalSlice);
  const { current, send } = useWorkspaceActions();
  if (!slice) return null;
  const online = slice.connectivity === "Online";
  const layout = popoverLayout(anchor);
  const leaveFor = (page: WorkspaceEvent, after?: () => void) => {
    if (enabled(current(), closeGraceEvent, "Person")) void send(closeGraceEvent);
    void send(page).then(after);
  };
  const another = () => leaveFor(networkSettingsEvent, showNetworkList);
  const step = <Button variant="prominent" size="pill" disabled={!slice.canStep} onClick={() => leaveFor(networkStepEvent(slice.connectivity))}>{networkStepWords(slice.connectivity)}</Button>;
  return (
    <RailPopover className="left-3" {...layout} title="Wi-Fi" onClose={() => { if (enabled(current(), dismissPopoverEvent, "Person")) void send(dismissPopoverEvent); }}
      actions={online ? <Button variant="tinted" size="pill" disabled={!slice.canNetworkSettings} onClick={another}>Choose another network</Button>
        : slice.connectivity === "WifiOnly" ? <>{step}<Button variant="tinted" size="pill" disabled={!slice.canNetworkSettings} onClick={another}>Choose another network</Button></> : step}>
      {online && <ListRow className="mt-[18px] bg-muted" leading={<Check size={30} strokeWidth={2.6} aria-hidden className="shrink-0 text-ok" />} title={wifiSsid ?? "Internet connection"}
        subtitle={strength ? `Connected · ${strength} signal` : "Connected"} chevron={wifiSsid !== null} onClick={wifiSsid === null ? undefined : () => leaveFor(networkSettingsEvent, showJoinedNetwork)} />}
      {slice.connectivity === "WifiOnly" && <ListRow className="mt-[18px] bg-muted" leading={<NetworkMark connectivity={slice.connectivity} />} title={wifiSsid ?? "Your Wi-Fi"} subtitle="Connected, but no internet" />}
      {!online && slice.connectivity !== "WifiOnly" && <p className="mt-3 text-body leading-[26px] font-semibold text-muted-foreground">{wifiWords[slice.connectivity]}</p>}
    </RailPopover>
  );
}

// spec/app/shell.md, "Offline, Ask Grace opens a note instead of Grace"
function AskPopover({ anchor }: { anchor: number }) {
  const slice = useWorkspaceSelector(selectWifiPopoverSlice, sameOptionalSlice);
  const { current, send } = useWorkspaceActions();
  if (!slice) return null;
  const layout = popoverLayout(anchor);
  return (
    <RailPopover
      className="left-3"
      {...layout}
      title="Grace needs the internet"
      onClose={() => { if (enabled(current(), dismissPopoverEvent, "Person")) void send(dismissPopoverEvent); }}
      note="Connect to Wi-Fi so you can talk or type with Grace."
      actions={
        <Button
          variant="prominent"
          size="pill"
          disabled={!slice.canStep}
          onClick={() => void send(networkStepEvent(slice.connectivity))}
        >
          {networkStepWords(slice.connectivity)}
        </Button>
      }
    />
  );
}

const railSignal = networkReading((plugin) => plugin.getWifiState().then((state) => (state.connected && typeof state.rssi === "number" ? signalBars(state.rssi) : undefined)));

const strengthWords = ["no", "weak", "good", "strong"];
const strengthName = [undefined, "Weak", "Good", "Strong"];

function railWifi(connectivity: Connectivity, bars: number | undefined): { icon: ReactNode; label: string } {
  switch (connectivity) {
    case "Online": return { icon: <WifiSignal size={28} strength={bars ?? 3} />, label: bars === undefined ? "Wi-Fi, connected" : `Wi-Fi, connected, ${strengthWords[bars]} signal` };
    case "Connecting": return { icon: <WifiSignal size={28} strength={0} joining />, label: "Wi-Fi, connecting" };
    case "WifiOnly": return { icon: <WifiSignal size={28} strength={bars ?? 3} noInternet />, label: "Wi-Fi, connected, but no internet" };
    case "CaptivePortal": return { icon: <WifiSlash />, label: "Wi-Fi, sign-in needed" };
    case "Offline": case "Scanning": case "NoNetworks": case "WrongPassword": case "ConnectionFailed": return { icon: <WifiSlash />, label: "Wi-Fi, not connected" };
  }
}

// spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"
function RailSection({ onGoHome }: { onGoHome: () => void }) {
  const slice = useWorkspaceSelector(selectRailSlice, sameOptionalSlice);
  const liveCallName = useCarePlatformSelector(selectRailCallLive);
  const needsYou = useSettingsNeedsYou();
  const now = useMinute();
  const battery = useBattery();
  const bars = useSyncExternalStore(railSignal.subscribe, railSignal.get, railSignal.get);
  const { current, send } = useWorkspaceActions();
  const [anchor, setAnchor] = useState(0);
  const [wifiSsid, setWifiSsid] = useState<string | null>(null);
  const bindPopoverEscape = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (enabled(current(), dismissPopoverEvent, "Person")) {
        event.preventDefault();
        void send(dismissPopoverEvent);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); };
  }, [current, send]);
  if (!slice) return null;
  const { time, period } = clockParts(now);
  const popoverOpen = slice.railPopover !== "NoPopover";
  const wifi = railWifi(slice.connectivity, bars);
  const toggle = (popover: Popover, canToggle: boolean) => ({
    selected: slice.railPopover === popover,
    disabled: !canToggle,
    onClick: (event: { currentTarget: HTMLElement }) => {
      const { top, height } = event.currentTarget.getBoundingClientRect();
      setAnchor(top + height / 2);
      if (popover === "WifiPopover" && wifiPlugin) {
        void wifiPlugin.getConnectivity().then((status) => setWifiSsid(status.ssid ?? null), () => setWifiSsid(null));
      }
      void send({ type: "togglePopover", popover });
    },
  });
  return (
    <>
      <Rail aria-label="Rail" className={slice.surface === "DeviceSettings" ? "max-sm:hidden" : undefined} battery={battery} time={time} period={period}
        date={railDate.format(now)}
        status={<RailButton icon={wifi.icon} label="Wi-Fi" aria-label={wifi.label} data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="togglePopover" {...toggle("WifiPopover", slice.canWifi)} />}
        callTile={liveCallName && slice.surface !== "VideoCalling" ? (
          <RailCallTile name={liveCallName} onClick={() => void send(visitVideoCalling)} />
        ) : undefined}
        footer={<RailButton icon={<Gear {...tile} />} label="Settings" dot={needsYou} aria-description={needsYou ? "Needs you" : undefined} selected={!popoverOpen && !slice.covered && slice.surface === "DeviceSettings"} disabled={!slice.canSettings} data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="openNative" onClick={() => void send(visitSettings)} />}
        ask={slice.privateSurface ? undefined : <AskGraceButton selected={slice.online ? (!slice.websiteKeyboard && slice.graceOpen) : slice.railPopover === "AskPopover"} offline={!slice.online} glow={slice.graceOpen || !slice.online ? "off" : "rest"}
          data-story='spec/app/assistant.md, "Story: Keep control of one task across windows and pauses"'
          data-quint="open"
          onClick={(event) => {
            if (!slice.online) {
              const { top, height } = event.currentTarget.getBoundingClientRect();
              setAnchor(top + height / 2);
              if (enabled(current(), toggleAskEvent, "Person")) void send(toggleAskEvent);
              return;
            }
            if (enabled(current(), dismissPopoverEvent, "Person")) void send(dismissPopoverEvent);
            if (slice.canOpenGrace) void send(openGraceEvent);
            else if (enabled(current(), showChatEvent, "Person")) void send(showChatEvent);
          }} />}>
        <RailButton icon={<House {...tile} />} label="Home" selected={!popoverOpen && !slice.covered && slice.surface === "Home"} disabled={!slice.canHome} data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="openSurface" onClick={onGoHome} />
        <RailButton icon={slice.muted ? <VolumeX {...tile} /> : <Volume2 {...tile} />} label="Volume" data-story='spec/app/shell.md, "Story: Reach everyday tasks from Home"' data-quint="togglePopover" {...toggle("VolumePopover", slice.canVolume)} />
      </Rail>
      {popoverOpen && (
        <OverPage className={cn(besideRail, "inset-y-0 right-0 z-[20] bg-grace-ink/28")} onPointerDown={(event) => {
          if (event.target === event.currentTarget && enabled(current(), dismissPopoverEvent, "Person")) void send(dismissPopoverEvent);
        }}>
          <div ref={bindPopoverEscape} hidden />
          {slice.railPopover === "VolumePopover" ? <VolumePopover anchor={anchor} /> :
            slice.railPopover === "AskPopover" ? <AskPopover anchor={anchor} /> :
            <WifiPopover anchor={anchor} wifiSsid={wifiSsid} strength={bars ? strengthName[bars] : undefined} />}
        </OverPage>
      )}
    </>
  );
}

const selectCaptionSlice = (workspace: Workspace | undefined) => {
  if (!workspace) return undefined;
  const { assistant } = workspace;
  const last = assistant.conversation.messages.at(-1);
  const guideEvent: WorkspaceEvent = { type: "interact", input: { tag: "ShowGuidance", revision: assistant.guidance.revision } };
  const answers = assistant.conversation.answers.filter((text) =>
    enabled(workspace, { type: "interact", input: { tag: "ChooseAnswer", token: assistant.conversation.generation, text } }, "Person"));
  return {
    turn: assistant.conversation.turn,
    activity: assistant.activity,
    generation: assistant.conversation.generation,
    guidanceRevision: assistant.guidance.revision,
    lastAuthor: last?.author,
    lastText: last?.text ?? "",
    answers,
    canShowChat: enabled(workspace, showChatEvent, "Person"),
    canShowGuide: enabled(workspace, guideEvent, "Person"),
  };
};

type CaptionSlice = NonNullable<ReturnType<typeof selectCaptionSlice>>;
const sameCaptionSlice = (a: CaptionSlice | undefined, b: CaptionSlice | undefined) =>
  a === b || (
    a !== undefined && b !== undefined &&
    a.turn === b.turn &&
    a.activity === b.activity &&
    a.generation === b.generation &&
    a.guidanceRevision === b.guidanceRevision &&
    a.lastAuthor === b.lastAuthor &&
    a.lastText === b.lastText &&
    a.canShowChat === b.canShowChat &&
    a.canShowGuide === b.canShowGuide &&
    sameArray(a.answers, b.answers)
  );

function CaptionSection({ keyboard }: { keyboard: number }) {
  const slice = useWorkspaceSelector(selectCaptionSlice, sameCaptionSlice);
  const { send, say } = useWorkspaceActions();
  if (!slice) return null;
  const showGuideEvent: WorkspaceEvent = { type: "interact", input: { tag: "ShowGuidance", revision: slice.guidanceRevision } };
  return (
    <OverPage className={cn(besideRail, "z-[4]")} style={{ bottom: 6 + keyboard }}>
      <CaptionStrip
        who={slice.turn === "Listening" || slice.lastAuthor === "HumanMessage" ? "you" : "grace"}
        text={slice.lastText}
        activity={captionActivity(slice.turn, slice.activity)}
        answers={slice.answers.length > 0 ? slice.answers : undefined}
        onAnswer={(text) => void say({ tag: "ChooseAnswer", token: slice.generation, text })}
        onShowChat={() => { if (slice.canShowChat) void send(showChatEvent); }}
        showGuide={slice.canShowGuide}
        onShowGuide={() => { if (slice.canShowGuide) void send(showGuideEvent); }}
      />
    </OverPage>
  );
}

const selectHomeSlice = (workspace: Workspace | undefined) => {
  if (!workspace) return undefined;
  const activePage = activeTab(workspace.browser);
  const publicUrl = activePage && !activePage.privateField ? tabUrl(activePage) : "";
  return {
    online: workspace.device.connectivity === "Online",
    connectivity: workspace.device.connectivity,
    publicUrl,
    homePage: workspace.device.homePage,
    canCalendar: enabled(workspace, visitCalendar, "Person"),
    canEmail: enabled(workspace, visitEmail, "Person"),
    canBrowser: enabled(workspace, visitBrowser, "Person"),
    canVideoCalling: enabled(workspace, visitVideoCalling, "Person"),
    canReminders: enabled(workspace, visitReminders, "Person"),
    canPhotos: enabled(workspace, visitPhotos, "Person"),
    canDocuments: enabled(workspace, visitDocuments, "Person"),
    canMusic: enabled(workspace, visitMusic, "Person"),
    canVideos: enabled(workspace, visitVideos, "Person"),
    canRides: enabled(workspace, visitRides, "Person"),
    canDelivery: enabled(workspace, visitDelivery, "Person"),
    canServices: enabled(workspace, visitServices, "Person"),
    canPasswords: enabled(workspace, visitPasswords, "Person"),
    canAskGrace: canAskGrace(workspace),
  };
};

// spec/app/shell.md, "Passwords says None saved yet with Grace's offer, then only that they are kept on this tablet"
function passwordsProps(saved: SavedPasswords, open: { disabled: boolean; onClick: () => void }): NonNullable<HomeScreenProps["passwords"]> {
  const view = passwordsCard(saved);
  switch (view) {
    case "PlainPasswords": return open;
    case "OfferToSave": return { ...open, status: "None saved yet", offer: { message: "Grace can save them when you sign in." } };
    case "KeptOnTablet": return { ...open, status: "Kept on this tablet" };
    default: {
      const _exhaustive: never = view;
      return _exhaustive;
    }
  }
}

const selectResumeSetup = (setup: Setup | undefined) => setup !== undefined && canResume(setup);

const emptyPhotos: MailPhoto[] = [];

// spec/app/mailboxes.md, "The Home Email card says No email added yet, who needs to sign in, Last updated only while it can’t update, or how many are new"
function withAddEmail<T extends { notConnected?: boolean; disabled?: boolean; onClick?: () => void }>(card: T, add: ReturnType<typeof useAddEmail> | undefined): T {
  return card.notConnected && add?.canOpen ? { ...card, disabled: false, onClick: add.open } : card;
}

type HomeSlice = NonNullable<ReturnType<typeof selectHomeSlice>>;
type MailboxList = Parameters<Parameters<typeof WithMailboxes>[0]["children"]>[0];
type CalendarList = Parameters<Parameters<typeof WithCalendars>[0]["children"]>[0];

type HomeVisitProps = {
  readonly calendar: { readonly disabled: boolean; readonly onClick: () => void };
  readonly email: { readonly disabled: boolean; readonly onClick: () => void };
  readonly browser: { readonly disabled: boolean; readonly onClick: () => void };
  readonly videoCalling: { readonly disabled: boolean; readonly onClick: () => void };
  readonly reminders: { readonly disabled: boolean; readonly onClick: () => void };
  readonly photos: { readonly disabled: boolean; readonly onClick: () => void };
  readonly documents: { readonly disabled: boolean; readonly onClick: () => void };
  readonly music: { readonly disabled: boolean; readonly onClick: () => void };
  readonly videos: { readonly disabled: boolean; readonly onClick: () => void };
  readonly rides: { readonly disabled: boolean; readonly onClick: () => void };
  readonly delivery: { readonly disabled: boolean; readonly onClick: () => void };
  readonly services: { readonly disabled: boolean; readonly onClick: () => void };
  readonly passwords: { readonly disabled: boolean; readonly onClick: () => void };
};

function HomeScreenConnected({
  runtime,
  slice,
  owner,
  cards,
  accounts,
  boxes,
  calendars,
  calendarActions,
  read,
  updated,
  now,
  bottom,
  docked,
  keyboard,
  covered,
  greetingName,
  visitProps,
  addEmail,
  internet,
  videoCalling,
  reminders,
  photosCard,
  music,
  videos,
  documents,
  rides,
  delivery,
  services,
  passwords,
  readable,
  onAskGrace,
  onPageChange,
}: {
  runtime: Runtime;
  slice: HomeSlice;
  owner: ReturnType<typeof selectOwner>;
  cards: HomeCards | undefined;
  accounts: ReturnType<typeof useAccounts>["accounts"];
  boxes: MailboxList;
  calendars: CalendarList;
  calendarActions: ReturnType<typeof useCalendarActions>;
  read: ReturnType<typeof useMailContent>;
  updated: ReturnType<typeof useUpdated>;
  now: Date;
  bottom: number;
  docked: boolean;
  keyboard: number;
  covered: boolean;
  greetingName?: string;
  visitProps: HomeVisitProps;
  addEmail: ReturnType<typeof useAddEmail>;
  internet: HomeScreenProps["internet"];
  videoCalling: HomeScreenProps["videoCalling"];
  reminders: HomeScreenProps["reminders"];
  photosCard: HomeScreenProps["photos"];
  music: HomeScreenProps["music"];
  videos: HomeScreenProps["videos"];
  documents: HomeScreenProps["documents"];
  rides: HomeScreenProps["rides"];
  delivery: HomeScreenProps["delivery"];
  services: HomeScreenProps["services"];
  passwords: HomeScreenProps["passwords"];
  readable: ManagedReadable;
  onAskGrace: (() => void) | undefined;
  onPageChange: (page: HomePage) => boolean;
}) {
  // spec/app/shortcuts.md, "Story: Open everyday web apps from quarter tiles on Home"
  // spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
  const { shortcuts, openShortcut, setHomePage } = useHomeShortcuts();
  const { send: navigate } = useWorkspaceActions();
  const hasPasswords = passwords !== undefined;
  const hasVideo = videoCalling !== undefined;
  const panels = useMemo(() => homeTrack(shortcuts.items, hasPasswords, hasVideo), [shortcuts.items, hasPasswords, hasVideo]);
  const ours = owner === "Ours";
  const nowMs = now.getTime();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const weekday = appointmentWeekday(now);
  const day = now.getDate();

  const { family, open: showFamily, dialog } = useFamilyCalendar();
  const calendarProps = useMemo<HomeScreenProps["calendar"]>(() => {
    const shared = family.filter((e) => e.at >= nowMs && e.at < nowMs + horizon).map((e) => ({
      id: e.key, at: e.at, title: e.title, detail: e.place || e.author || "Companion",
      weekday: appointmentWeekday(new Date(e.at)), time: timeLabel(e.at),
      onClick: slice.canCalendar ? () => showFamily(e.key) : undefined,
    }));
    const actions = slice.canCalendar ? calendarActions : undefined;
    const local = !ours && accounts ? [...shared, ...homeEvents(accounts, calendars.filter((v) => v.key === 0), nowMs, actions)] : shared;
    return {
    weekday,
    day,
    ...(ours && accounts
      ? homeCalendar(accounts, calendars, slice.online, nowMs, updated, actions, shared)
      : {
          ...owner === "Hosted" ? managedHomeCalendar(cards?.events?.map((event) => hostedAppointmentDate(event).getTime()), readable?.calendar, nowMs, local.map((e) => e.at)) : {},
          events: [...local, ...(cards?.events ?? []).slice(0, 3).map((event, index) => {
            const { date, time } = hostedAppointmentDisplay(event);
            return {
              id: `google/${event.externalId}`,
              at: date.getTime(),
              title: event.title || "Untitled appointment",
              detail: event.location || undefined,
              weekday: appointmentWeekday(date),
              time,
              next: index === 0,
              onClick: !cards || !slice.canCalendar ? undefined : () => void runtime.runPromise(Effect.flatMap(ManagedReads, (managed) =>
                managed.send({ kind: "homeOccurrence", row: { accountId: cards.accountId, grant: cards.grant, id: event.externalId, version: event.etag ?? null } }))),
            };
          })].sort((a, b) => a.at - b.at).slice(0, 3).map(({ at: _at, ...event }) => event),
        }),
    ...visitProps.calendar,
    onAskGrace,
    };
  }, [family, showFamily, weekday, day, ours, owner, accounts, calendars, slice.online, nowMs, updated, slice.canCalendar, calendarActions, cards, readable, runtime, visitProps.calendar, onAskGrace]);

  const emailProps = useMemo<HomeScreenProps["email"]>(() => withAddEmail({
    ...(ours && accounts
      ? homeMail(accounts, boxes, read, slice.online, nowMs, updated)
      : owner === "Hosted" ? managedHomeMail(cards, readable?.mail) : { messages: [] }),
    ...visitProps.email,
  }, ours ? addEmail : undefined), [ours, accounts, boxes, read, slice.online, nowMs, updated, owner, cards, readable, visitProps.email, addEmail]);

  return (
    <>
    <HomeScreen className="inset-0"
      bottomInset={Math.max(0, bottom - 6)}
      layout={docked ? (keyboard > 0 ? "greeting" : "compact") : "full"} {...under(covered)} greeting={greeting} name={greetingName} line="Here’s your day"
      calendar={calendarProps}
      email={emailProps}
      internet={internet}
      videoCalling={videoCalling}
      reminders={reminders}
      photos={photosCard}
      music={music}
      videos={videos}
      documents={documents}
      rides={rides}
      delivery={delivery}
      services={services}
      passwords={passwords}
      panels={panels}
      pager={{ step: homeStep }}
      slideMillis={homeSlideMillis}
      onOpenShortcut={(item) => void openShortcut(item.id)}
      onEditShortcuts={() => void navigate(visitSettings).then(() => navigate({ type: "chooseSettingsPage", page: "ShortcutsSettings" }))}
      page={clampShellHomePage(slice.homePage, shortcuts.items, hasPasswords, hasVideo)}
      onPageChange={(page) => {
        if (!onPageChange(page)) return false;
        void setHomePage(homeSection(page, shortcuts.items.length));
        return true;
      }} />
    {dialog}
    </>
  );
}

// spec/app/surface.md, "A Grace control is drawn over the page only after the host routes its rect to Grace"; spec/app/shell.md, "Home cards open their named surface without activating a microphone or controller"; spec/app/shell.md, "Photos says No photos yet, and how photos arrive, while it holds none"; spec/app/shell.md, "Offline, Internet has no status and still opens the browser"; spec/app/calendars.md, "Home’s calendar card says who needs to sign in, Last updated only while it can’t update, and otherwise what is planned"; spec/app/mailboxes.md, "The Home Email card says No email added yet, who needs to sign in, Last updated only while it can’t update, or how many are new"; spec/app/savedDetails.md, "Home and Grace greet her by her saved name and by nothing else"; spec/app/setup.md, "Story: Set up my tablet"
function HomeSurface({ top, bottom, docked, keyboard, covered }: { top: number; bottom: number; docked: boolean; keyboard: number; covered: boolean }) {
  const runtime = useRuntime();
  const slice = useWorkspaceSelector(selectHomeSlice, sameOptionalSlice);
  const { current, send, help } = useWorkspaceActions();
  const care = useCarePlatform();
  const careActions = useCarePlatformActions();
  const addEmail = useAddEmail();
  const owner = useSetupSelector(selectOwner);
  const canResumeSetup = useSetupSelector(selectResumeSetup);
  const savedDetailsState = useSavedDetails();
  const cards = useHomeCards();
  const readable = useSetupSelector(selectManagedReadable, sameManagedReadable);
  const files = useFilesHome();
  const saved = useSavedPasswords();
  const { accounts } = useAccounts();
  const accountIds = useAccountIds();
  const calKeys = useCalendarKeys();
  const calendarActions = useCalendarActions();
  const read = useMailContent();
  const updated = useUpdated();
  const now = useMinute();
  const onPageChange = useCallback((page: HomePage) => {
    const event: WorkspaceEvent = { type: "chooseHomePage", page };
    const allowed = enabled(current(), event, "Person");
    if (allowed) void send(event);
    return allowed;
  }, [current, send]);
  const openSurface = useCallback((destination: Surface) => () => void send({ type: "visit", destination }), [send]);
  const toggleHomeMusic = useCallback(() => {
    void careActions.run((service) => {
      const m = care.music;
      if (m.playback === "Playing") return service.pauseMusic();
      if (m.playback === "Paused" || m.playback === "PausedForCall" || m.playback === "PausedForVideo") return service.resumeMusic();
      const firstId = m.station || (m.stations[0]?.id ?? "");
      return service.playMusic(firstId);
    });
  }, [careActions, care.music]);

  const canCalendar = slice?.canCalendar ?? false;
  const canEmail = slice?.canEmail ?? false;
  const canBrowser = slice?.canBrowser ?? false;
  const canVideoCalling = slice?.canVideoCalling ?? false;
  const canReminders = slice?.canReminders ?? false;
  const canPhotos = slice?.canPhotos ?? false;
  const canDocuments = slice?.canDocuments ?? false;
  const canMusic = slice?.canMusic ?? false;
  const canVideos = slice?.canVideos ?? false;
  const canRides = slice?.canRides ?? false;
  const canDelivery = slice?.canDelivery ?? false;
  const canServices = slice?.canServices ?? false;
  const canPasswords = slice?.canPasswords ?? false;
  const visitProps = useMemo<HomeVisitProps>(() => ({
    calendar: { disabled: !canCalendar, onClick: openSurface("Calendar") },
    email: { disabled: !canEmail, onClick: openSurface("Email") },
    browser: { disabled: !canBrowser, onClick: openSurface("Browser") },
    videoCalling: { disabled: !canVideoCalling, onClick: openSurface("VideoCalling") },
    reminders: { disabled: !canReminders, onClick: openSurface("Reminders") },
    photos: { disabled: !canPhotos, onClick: openSurface("Photos") },
    documents: { disabled: !canDocuments, onClick: openSurface("Documents") },
    music: { disabled: !canMusic, onClick: openSurface("Music") },
    videos: { disabled: !canVideos, onClick: openSurface("Videos") },
    rides: { disabled: !canRides, onClick: openSurface("Rides") },
    delivery: { disabled: !canDelivery, onClick: openSurface("Delivery") },
    services: { disabled: !canServices, onClick: openSurface("Services") },
    passwords: { disabled: !canPasswords, onClick: openSurface("Passwords") },
  }), [canCalendar, canEmail, canBrowser, canVideoCalling, canReminders, canPhotos, canDocuments, canMusic, canVideos, canRides, canDelivery, canServices, canPasswords, openSurface]);

  const connectivity = slice?.connectivity ?? "Offline";
  const online = slice?.online ?? false;
  const publicUrl = slice?.publicUrl ?? "";
  const internetProps = useMemo<HomeScreenProps["internet"]>(() => ({
    ...visitProps.browser,
    "aria-label": "Internet",
    status: !internetStatusShown(connectivity) ? undefined : publicUrl !== "" ? `${site(publicUrl)} was open` : "Open a website",
  }), [visitProps.browser, connectivity, publicUrl]);

  const photos = files?.photos ?? emptyPhotos;
  const hasFiles = files !== undefined;
  // spec/app/files.md, "Story: See my newest photo and papers on Home"
  const photosCardProps = useMemo<HomeScreenProps["photos"]>(() => ({
    title: "Photos",
    photos,
    status: hasFiles && homePhotosStatus(photos.length) === "NoPhotosYet" ? "No photos yet" : undefined,
    hint: hasFiles && homePhotosHint(photos.length) ? "Photos your family sends will appear here." : undefined,
    ...visitProps.photos,
  }), [photos, hasFiles, visitProps.photos]);

  const videoCallingProps = useMemo(
    () => (care.remote.videoCallingEnabled ? buildVideoCallingCard(care, online, visitProps.videoCalling) : undefined),
    [care, online, visitProps.videoCalling],
  );
  const remindersProps = useMemo(() => buildRemindersCard(care, visitProps.reminders, dayOf(now.getTime())), [care, visitProps.reminders, now]);
  const musicProps = useMemo(() => buildMusicCard(care, online, visitProps.music, toggleHomeMusic), [care, online, visitProps.music, toggleHomeMusic]);
  const videosProps = useMemo(() => buildVideosCard(care, online, visitProps.videos), [care, online, visitProps.videos]);
  const documentsProps = useMemo(() => buildDocumentsCard(files, visitProps.documents), [files, visitProps.documents]);
  const ridesProps = useMemo(() => buildRidesCard(care, online, visitProps.rides), [care, online, visitProps.rides]);
  const deliveryProps = useMemo(() => buildDeliveryCard(care, online, visitProps.delivery), [care, online, visitProps.delivery]);
  const servicesProps = useMemo(() => buildServicesCard(care, online, visitProps.services), [care, online, visitProps.services]);
  const homeGreetingName = savedGreetingName(savedDetailsState) || greetingNameOf(care) || undefined;

  const passwordsCardProps = useMemo(
    () => passwordsProps(saved, visitProps.passwords),
    [saved, visitProps.passwords],
  );

  if (!slice) return null;
  return (
    <OverPage className={cn(lifted, "left-1.5")} style={{ top, bottom: 6, contain: "layout style" }}>
      {canResumeSetup && (
        <div className="absolute top-6 right-8 z-10">
          <Button variant="prominent" size="pill" onClick={() => void runtime.runPromise(Effect.flatMap(SetupOnboarding, (onboarding) => onboarding.resume()))}>Carry on setting up</Button>
        </div>
      )}
      <WithMailboxes ids={accountIds}>{(boxes) => (
        <WithCalendars keys={calKeys}>{(calendars) => (
          <HomeScreenConnected
            runtime={runtime}
            slice={slice}
            owner={owner}
            cards={cards}
            accounts={accounts}
            boxes={boxes}
            calendars={calendars}
            calendarActions={calendarActions}
            read={read}
            updated={updated}
            now={now}
            bottom={bottom}
            docked={docked}
            keyboard={keyboard}
            covered={covered}
            greetingName={homeGreetingName}
            visitProps={visitProps}
            addEmail={addEmail}
            internet={internetProps}
            videoCalling={videoCallingProps}
            reminders={remindersProps}
            photosCard={photosCardProps}
            music={musicProps}
            videos={videosProps}
            documents={documentsProps}
            rides={ridesProps}
            delivery={deliveryProps}
            services={servicesProps}
            passwords={passwordsCardProps}
            readable={readable}
            onAskGrace={slice.canAskGrace ? () => void help("addToCalendar") : undefined}
            onPageChange={onPageChange}
          />
        )}</WithCalendars>
      )}</WithMailboxes>
    </OverPage>
  );
}

function CalendarSurface({ covered, tabletOnly }: { covered: boolean; tabletOnly?: boolean }) {
  const now = useMinute();
  return <Calendar now={now.getTime()} tabletOnly={tabletOnly} {...under(covered)} />;
}

function SettingsSurface({ covered }: { covered: boolean }) {
  const owner = useSetupSelector(selectOwner);
  const cards = useHomeCards();
  return <Settings {...under(covered)} hostedAppointment={owner === "Hosted" ? cards?.events?.[0] : undefined} />;
}

function ManagedSurface({ surface, covered }: { surface: "Email" | "Calendar"; covered: boolean }) {
  const owner = useSetupSelector(selectOwner);
  const today = useToday();
  const canHome = useWorkspaceSelector(selectCanVisitHome);
  const { send } = useWorkspaceActions();
  const tablet = useCalendar(0);
  if (surface === "Calendar" && tablet?.state.selectedId) return <CalendarSurface covered={covered} tabletOnly />;
  const loading = <ListRow role="status" className="m-6" leading={<Spinner size="lg" aria-hidden />} title={`Getting your ${surface === "Email" ? "email" : "calendar"}…`} />;
  return (
    <AppWindow {...under(covered)} title={surface} icon={surface === "Email" ? <Mail size={26} /> : <CalendarDays size={26} />} closeLabel={`Close ${surface}`} onClose={canHome ? () => void send(visitHome) : undefined}>
      {owner === "Hosted" ? <ManagedRead view={surface} today={today} /> : loading}
    </AppWindow>
  );
}

function PasswordsSurface({ covered }: { covered: boolean }) {
  const canHome = useWorkspaceSelector(selectCanVisitHome);
  const { send } = useWorkspaceActions();
  return (
    <AppWindow {...under(covered)} title="Passwords" icon={<Lock size={26} aria-hidden />} closeLabel="Close Passwords" onClose={canHome ? () => void send(visitHome) : undefined}>
      <PasswordsApp />
    </AppWindow>
  );
}

// spec/app/handoffs.md, "Story: Close an app without losing what I was doing"
function useCloseToHome() {
  const { current, send } = useWorkspaceActions();
  return useCallback(() => {
    if (enabled(current(), visitHome, "Person")) void send(visitHome);
  }, [current, send]);
}

function FilesSurface({ mode, covered }: { mode: "photos" | "documents"; covered: boolean }) {
  const onClose = useCloseToHome();
  return <Files mode={mode} {...under(covered)} onClose={onClose} />;
}

function RoutedSurface({ surface, covered }: { surface: Exclude<Surface, "Home" | "Browser" | "Calendar" | "Email" | "DeviceSettings" | "Passwords" | "Photos" | "Documents">; covered: boolean }) {
  const onClose = useCloseToHome();
  const videoCallingEnabled = useCarePlatformSelector(selectVideoCallingEnabled);
  const cover = under(covered);
  switch (surface) {
    case "VideoCalling": return videoCallingEnabled ? <VideoCalling {...cover} onClose={onClose} /> : null;
    case "Reminders": return <LazyReminders {...cover} onClose={onClose} />;
    case "Music": return <LazyMusic {...cover} onClose={onClose} />;
    case "Videos": return <LazyVideos {...cover} onClose={onClose} />;
    case "Rides": return <LazyRides {...cover} onClose={onClose} />;
    case "Delivery": return <LazyDelivery {...cover} onClose={onClose} />;
    case "Services": return <LazyServices {...cover} onClose={onClose} />;
  }
}

const selectVideoCallingEnabled = (snapshot: CarePlatformSnapshot) => snapshot.remote.videoCallingEnabled;
const selectRemoteControlEnabled = (snapshot: CarePlatformSnapshot) => snapshot.remoteControlEnabled;

const selectRemoteStopSlice = (snapshot: CarePlatformSnapshot) => ({
  remoteControlEnabled: snapshot.remoteControlEnabled,
  phase: snapshot.remote.sharePhase,
  countdownRemainingSec: snapshot.remote.countdownLeft,
});

function RemoteStopSafeZone({ top }: { top: number }) {
  const slice = useCarePlatformSelector(selectRemoteStopSlice, shallowEqual);
  const { run } = useCarePlatformActions();
  if (!slice.remoteControlEnabled || !isRemoteStopPillVisible(slice.phase)) return null;
  return (
    <OverPage className="fixed left-1/2 z-50 -translate-x-1/2" style={{ top }}>
      <StopSafeZonePill
        kind="stop-sharing"
        countdown={slice.phase === "ShareCountdown" ? `${slice.countdownRemainingSec}s` : undefined}
        data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"'
        data-quint="seniorKillSwitch"
        onClick={() => void run((care) => care.killRemoteSession("StopSafeZonePill"))}
      />
    </OverPage>
  );
}

const selectRemotePointerSlice = (snapshot: CarePlatformSnapshot) => ({
  remoteControlEnabled: snapshot.remoteControlEnabled,
  pointer: snapshot.remotePointer,
  whoName: snapshot.remotePointer
    ? (snapshot.circle.people[snapshot.remotePointer.who]?.name || snapshot.remotePointer.who)
    : "",
});

function RemotePointerOverlay() {
  const slice = useCarePlatformSelector(selectRemotePointerSlice, shallowEqual);
  if (!slice.remoteControlEnabled || slice.pointer === null) return null;
  return (
    <div
      role="status"
      aria-label={`${slice.whoName} is pointing here`}
      data-remote-pointer={slice.pointer.who}
      data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
      data-quint="sendScreenMsg"
      className="pointer-events-none fixed z-[48] -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${slice.pointer.x}%`, top: `${slice.pointer.y}%` }}
    >
      <div className="flex items-center gap-2 rounded-full border-2 border-primary bg-card/95 px-3 py-1.5 text-caption font-bold text-foreground shadow-tile">
        <span className="size-3 rounded-full bg-primary" aria-hidden />
        <span>{slice.whoName}</span>
      </div>
    </div>
  );
}

const selectPendingPairing = (snapshot: CarePlatformSnapshot) => snapshot.pendingPairing;

function CompanionJoinOverlay() {
  const pending = useCarePlatformSelector(selectPendingPairing);
  const { run } = useCarePlatformActions();
  const open = pending !== null;
  const label = pending?.name ?? "Your family";
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && pending !== null) void run((care) => care.answerCompanionJoin(pending.memberId, false)); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Avatar name={label} size={88} />
          <DialogTitle>{label} wants to join</DialogTitle>
          <p className="m-0 text-body text-foreground">
            {label} wants to join your Grace care circle from their phone.
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="prominent"
            size="pill"
            onClick={() => { if (pending !== null) void run((care) => care.answerCompanionJoin(pending.memberId, true)); }}
          >
            Yes
          </Button>
          <Button
            variant="tinted"
            size="pill"
            onClick={() => { if (pending !== null) void run((care) => care.answerCompanionJoin(pending.memberId, false)); }}
          >
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const selectRemoteApprovalSlice = (snapshot: CarePlatformSnapshot) => ({
  remoteControlEnabled: snapshot.remoteControlEnabled,
  phase: snapshot.remote.sharePhase,
  requester: snapshot.remote.shareAskedBy,
  helperName: primaryHelperNameOf(snapshot.circle),
  requesterName: snapshot.remote.shareAskedBy !== ""
    ? (snapshot.circle.people[snapshot.remote.shareAskedBy]?.name || snapshot.remote.shareAskedBy)
    : "",
});

function RemoteApprovalOverlay() {
  const slice = useCarePlatformSelector(selectRemoteApprovalSlice, shallowEqual);
  const { run } = useCarePlatformActions();
  const open = slice.remoteControlEnabled && slice.phase === "ShareAsked";
  const requesterLabel = slice.requesterName !== "" ? slice.requesterName : slice.helperName;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) void run((care) => care.declineRemoteHelp()); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-4" data-tablet-only="true">
        <div className="flex flex-col items-center gap-3 text-center">
          <Avatar name={requesterLabel} size={88} />
          <DialogTitle>Remote Help Request</DialogTitle>
          <p className="m-0 text-body text-foreground">
            {requesterLabel} wants to see your screen.
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="prominent"
            size="pill"
            data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
            data-quint="startSharing"
            onClick={() => void run((care) => care.approveRemoteHelp())}
          >
            Approve Sharing
          </Button>
          <Button
            variant="tinted"
            size="pill"
            data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
            data-quint="refuseShare"
            onClick={() => void run((care) => care.declineRemoteHelp())}
          >
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const rawRadioStreamOrigin: unknown = import.meta.env.VITE_RADIO_STREAM_ORIGIN;
const radioStreamOrigin = typeof rawRadioStreamOrigin === "string" ? rawRadioStreamOrigin.trim().replace(/\/+$/, "") : "";

// spec/app/music.md, "Story: Listen to the radio"
function MusicAudioHost() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { music, stationUrls } = snapshot;
  const streamUrl = music.station !== "" ? stationUrls[music.station] : undefined;
  const activeUrl = radioStreamOrigin && streamUrl !== undefined && streamUrl === builtInStationStreams[music.station]
    ? `${radioStreamOrigin}/${encodeURIComponent(music.station)}.mp3`
    : streamUrl;
  const shouldPlay = (music.playback === "Loading" || music.playback === "Playing") && activeUrl !== undefined;
  const bindAudio = useCallback((el: HTMLAudioElement | null) => {
    if (!el) return;
    if (shouldPlay) {
      const p = el.play();
      if (p !== undefined) void p.catch(() => undefined);
    } else {
      el.pause();
    }
  }, [shouldPlay]);

  if (!activeUrl) return null;
  return (
    <audio
      key={music.station}
      ref={bindAudio}
      data-station-id={music.station}
      src={activeUrl}
      preload="none"
      aria-label="Radio audio"
      onPlaying={() => void run((care) => care.reportMusicPlaying())}
      onError={() => void run((care) => care.reportMusicStreamFailed())}
    />
  );
}

function NoticesWithReminders({ keyboard }: { keyboard: number }) {
  const owner = useSetupSelector(selectOwner);
  const { accounts } = useAccounts();
  const calKeys = useCalendarKeys();
  const calendarActions = useCalendarActions();
  const canCalendar = useWorkspaceSelector((w) => w !== undefined && enabled(w, visitCalendar, "Person"));
  const now = useMinute();
  if (!accounts) return <Notices keyboard={keyboard} />;
  return (
    <WithCalendars keys={owner === "Ours" ? calKeys : [0]}>{(calendars) => (
      <Notices
        keyboard={keyboard}
        reminders={reminderNotice(accounts, calendars, now.getTime(), calendarActions, canCalendar)}
      />
    )}</WithCalendars>
  );
}
const surfaceFallback = (
  <div role="status" className="flex h-full w-full items-center justify-center rounded-window bg-card">
    <Spinner size="lg" label="Opening" />
  </div>
);

function ActiveSurface({ surface, top, bottom, docked, keyboard, covered, sleeping }: { surface: Surface; top: number; bottom: number; docked: boolean; keyboard: number; covered: boolean; sleeping: boolean }) {
  const owner = useSetupSelector(selectOwner);
  if (sleeping && surface !== "Browser") return null;
  const ours = owner === "Ours";
  const boxStyle = { top, bottom, contain: "layout style" } as const;
  if (surface === "Home") {
    return <HomeSurface top={top} bottom={bottom} docked={docked} keyboard={keyboard} covered={covered} />;
  }
  return (
    <>
      {surface === "Browser" && <div className={cn(lifted, besideRail, "pointer-events-none z-[1]")} style={boxStyle}><Browser {...under(covered)} /></div>}
      {surface === "Calendar" && ours && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><CalendarSurface covered={covered} /></OverPage>}
      {surface === "Email" && ours && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><Email {...under(covered)} /></OverPage>}
      {surface === "DeviceSettings" && <OverPage className={cn(lifted, besideRail, "z-[2] max-sm:left-1.5")} style={boxStyle}><SettingsSurface covered={covered} /></OverPage>}
      {surface === "Passwords" && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><PasswordsSurface covered={covered} /></OverPage>}
      {surface === "Photos" && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><FilesSurface mode="photos" covered={covered} /></OverPage>}
      {surface === "Documents" && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><FilesSurface mode="documents" covered={covered} /></OverPage>}
      {(surface === "VideoCalling" || surface === "Reminders" || surface === "Music" || surface === "Videos" || surface === "Rides" || surface === "Delivery" || surface === "Services") && (
        <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}>
          <Suspense fallback={surfaceFallback}>
            <RoutedSurface surface={surface} covered={covered} />
          </Suspense>
        </OverPage>
      )}
      {!ours && (surface === "Email" || surface === "Calendar") && <OverPage className={cn(lifted, besideRail, "z-[2]")} style={boxStyle}><ManagedSurface surface={surface} covered={covered} /></OverPage>}
    </>
  );
}

const selectWakeEnabled = (workspace: Workspace | undefined) => workspace?.preferences.session.wakeEnabled ?? false;

function SleepOverlay() {
  const now = useMinute();
  const owner = useSetupSelector(selectOwner);
  const cards = useHomeCards();
  const { accounts } = useAccounts();
  const calKeys = useCalendarKeys();
  const care = useCarePlatform();
  const wakeEnabled = useWorkspaceSelector(selectWakeEnabled);
  const wakeStatus = useWakeStatus();
  const { current, send } = useWorkspaceActions();
  const ours = owner === "Ours";
  const { time } = clockParts(now);
  const wakeHint = sleepHint(wakeEnabled, wakeStatus.armed);
  const wake = useCallback(() => {
    if (canChangeLifecycle(current(), "WakeDevice", "Host")) void send(wakeDeviceEvent, "Host");
  }, [current, send]);
  const renderSleep = (next: string | undefined) => (
    <SleepScreen role="button" tabIndex={0} aria-label="Wake Grace" aria-description={wakeHint}
      time={time}
      date={sleepDate.format(now)}
      next={next}
      hint={wakeHint} onClick={wake} onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); wake(); }
      }} />
  );
  const { family } = useFamilyCalendar();
  const at = now.getTime();
  const today = dayOf(at);
  const due = remindersOn(care.reminders, today, today).find((r) => r.outcome === "Reminded" || r.outcome === "Snoozed" || r.outcome === "Missed");
  if (due) return renderSleep(`${due.title} · not done yet`);
  const shared = family.find((event) => event.at >= at && event.at < at + horizon);
  const google = !ours && cards?.events?.[0];
  const hosted = google ? { at: hostedAppointmentDate(google).getTime(), text: managedNext(cards, now) } : undefined;
  const external = shared && (!hosted || shared.at < hosted.at)
    ? { at: shared.at, text: `${relative(dayOf(shared.at), today)}: ${shared.title}, ${timeLabel(shared.at)}` } : hosted;
  if (!accounts) return renderSleep(external?.text);
  return <WithCalendars keys={ours ? calKeys : [0]}>{(calendars) =>
    renderSleep(nextAppointment(accounts, calendars, at, external))}</WithCalendars>;
}

const selectScreenSlice = (workspace: Workspace | undefined) => {
  if (!workspace) return undefined;
  const privateSurface = privateSurfaceActive(workspace);
  const { assistant } = workspace;
  const websiteKeyboard = !privateSurface && assistant.presentation !== "Closed" && assistant.keyboard === "WebsiteKeyboard";
  const showCaption = websiteKeyboard && (keyboardCaptionVisible(assistant) || assistant.conversation.answers.length > 0);
  return {
    surface: workspace.device.surface,
    sleeping: workspace.device.readiness === "Sleeping",
    privateSurface,
    websiteKeyboard,
    showCaption,
    benchmarkObservable: !privateSurface && !workspace.browser.tabs.some((tab) => tab.privateField),
    covered: !privateSurface && !websiteKeyboard && assistant.presentation === "Expanded",
    docked: !privateSurface && !websiteKeyboard && assistant.presentation === "Compact",
  };
};

const selectRemoteApprovalOpen = (snapshot: CarePlatformSnapshot) =>
  snapshot.remoteControlEnabled && snapshot.remote.sharePhase === "ShareAsked";

// spec/app/deviceKeys.md, "Back closes the nearest open thing first and leaves only from a resting Home"; spec/app/deviceKeys.md, "After launcher Home only Grace's own window is left for Back"; spec/app/assistant.md, "Story: Keep control of one task across windows and pauses"
function Screen() {
  const runtime = useRuntime();
  const slice = useWorkspaceSelector(selectScreenSlice, sameOptionalSlice);
  const videoCallingEnabled = useCarePlatformSelector(selectVideoCallingEnabled);
  const remoteControlEnabled = useCarePlatformSelector(selectRemoteControlEnabled);
  const remoteApprovalOpen = useCarePlatformSelector(selectRemoteApprovalOpen);
  const top = 6;
  const keyboard = useKeyboardHeight();
  const [graceHeight, setGraceHeight] = useState(260);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [noticeLayer, setNoticeLayer] = useState<HTMLDivElement | null>(null);
  const [portalActive, setPortalActive] = useState(false);
  const portalContainerRef = useRef<HTMLDivElement | null>(null);
  const bindPortal = useCallback((element: HTMLDivElement | null) => {
    portalContainerRef.current = element;
    setPortalContainer(element);
    if (!element) { setPortalActive(false); return; }
    const sync = () => setPortalActive(element.childElementCount > 0);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(element, { childList: true });
    return () => { observer.disconnect(); };
  }, []);
  const goHome = useCallback(() => {
    const actions = workspaceActionsFor(runtime);
    if (enabled(actions.current(), visitHome, "Person")) void actions.send(visitHome);
  }, [runtime]);
  const bindKeys = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const actions = workspaceActionsFor(runtime);
    const website = websiteRequestActionsFor(runtime);
    const care = carePlatformActionsFor(runtime);
    const back = (event: Event) => {
      const currentCare = care.current();
      const now = actions.current();
      const callPhase = currentCare.remote.phase;
      if (callPhase === "Ringing") {
        event.preventDefault();
        return;
      }
      if (currentCare.remote.sharePhase === "ShareAsked") {
        event.preventDefault();
        void care.run((service) => service.declineRemoteHelp());
        return;
      }
      const modals = portalContainerRef.current?.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [role="menu"]');
      const modal = modals?.item(modals.length - 1);
      if (modal) {
        event.preventDefault();
        modal.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        return;
      }
      if (now.device.readiness !== "Ready") return;
      const requests = website.current();
      const layer = currentPageLayer(runtime);
      const held: CallOrSheet = callPhase === "Live" && now.device.surface === "VideoCalling"
        ? "CallOnItsScreen"
        : "NoCallOrSheet";
      const outcome = deviceBack(now.device, now.assistant, now.browser, requests, layer, held);
      if (outcome.tag === "BackDoesNothing") {
        event.preventDefault();
        return;
      }
      if (outcome.tag === "BackLeavesTheCallScreen") {
        event.preventDefault();
        if (enabled(now, visitHome, "Person")) void actions.send(visitHome);
        return;
      }
      if (outcome.tag === "LeaveFullscreen") {
        event.preventDefault();
        void leaveFullscreenPage(runtime);
        return;
      }
      if (outcome.tag !== "TakeBackAction") return;
      const action = outcome.back;
      if (action === "CancelClearData" || action === "DismissWebsiteRequest") {
        event.preventDefault();
        void website.send(websiteBackEvents[action](requests));
        return;
      }
      if (action === "DismissPopover" || action === "DismissAddress" || action === "DismissKeyboard" || action === "CollapseGrace") {
        event.preventDefault();
        if (action === "DismissAddress" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        void actions.send(backEvents[action]);
        return;
      }
      if (action === "Unconsumed") return;
      event.preventDefault();
      void actions.send(backEvents[action]);
    };
    window.addEventListener("hardware-back", back);
    window.addEventListener("launcher-home", goHome);
    return () => {
      window.removeEventListener("hardware-back", back);
      window.removeEventListener("launcher-home", goHome);
    };
  }, [runtime, goHome]);

  if (!slice) return null;
  const bottom = keyboard + (slice.docked ? 6 + graceHeight + 6 : slice.showCaption ? 6 + 80 + 6 : 6);

  return (
    <TextScaleBridge>
      <div
        ref={bindKeys}
        data-benchmark-observable={slice.benchmarkObservable}
        className="fixed inset-0 overflow-clip font-sans text-foreground select-none"
        onPointerDownCapture={(event) => {
          if (!event.isTrusted || !remoteControlEnabled) return;
          const actions = carePlatformActionsFor(runtime);
          const remote = actions.current().remote;
          if (remote.sharePhase === "Sharing" && remote.controller !== "senior") {
            void actions.run((service) => service.seniorTouched());
          }
        }}
      >
        <NoticeLayerContext value={noticeLayer}><PortalContainerProvider container={portalContainer}>
          <div className="contents" {...under(slice.sleeping || remoteApprovalOpen)}>
            <PageBackdrop className="absolute inset-0 bg-gradient-frame-soft" />
            <RailSection onGoHome={goHome} />
            <ActiveSurface surface={slice.surface} top={top} bottom={bottom} docked={slice.docked} keyboard={keyboard} covered={slice.covered} sleeping={slice.sleeping} />
            {!slice.privateSurface && !slice.sleeping && <div ref={setNoticeLayer} className="group/notices contents"><NoticesWithReminders keyboard={keyboard} /></div>}
            {slice.showCaption && <CaptionSection keyboard={keyboard} />}
            {!slice.privateSurface && !slice.websiteKeyboard && !slice.sleeping && <Grace top={top} onHeightChange={setGraceHeight} />}
            {!slice.privateSurface && !slice.sleeping && <SetupOverlay />}
            {!slice.privateSurface && !slice.sleeping && <GraceHandLayer />}
          </div>
          {portalActive && <OverPage aria-hidden className="fixed inset-0 z-[29] pointer-events-none" />}
          <div ref={bindPortal} className="relative z-30 isolate" />
          <div className="contents" {...under(remoteApprovalOpen)}>
            {slice.sleeping && <SleepOverlay />}
          </div>
          {videoCallingEnabled ? <IncomingCallOverlay /> : null}
          <ActiveHazardSheet />
          <RideHereSheet />
          <DueReminderSheet />
          <CompanionJoinOverlay />
          {remoteControlEnabled ? <RemoteApprovalOverlay /> : null}
          {remoteControlEnabled ? <RemotePointerOverlay /> : null}
          {remoteControlEnabled ? <RemoteStopSafeZone top={16} /> : null}
          <MusicAudioHost />
        </PortalContainerProvider></NoticeLayerContext>
      </div>
    </TextScaleBridge>
  );
}

type HandPosition = {
  readonly x: number;
  readonly y: number;
  readonly top: boolean;
  readonly field?: { readonly left: number; readonly bottom: number };
};

function handTarget(target: GraceHand["target"]): Element | undefined {
  const named = (role: string, name: string) => [...document.querySelectorAll(role === "button" ? "button, [role=button]" : "input")]
    .find((element) => (element.getAttribute("aria-label") ?? element.textContent ?? "").trim() === name && element.getClientRects().length > 0);
  switch (target) {
    case "collapse": return named("button", "Collapse");
    case "internet": return named("button", "Internet");
    case "address": return named("input", "Address");
    case "go": return named("button", "Go");
  }
}

function sameHandPosition(a: HandPosition | undefined, b: HandPosition | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.top === b.top &&
    a.field?.left === b.field?.left && a.field?.bottom === b.field?.bottom;
}

function measureHandPosition(target: GraceHand["target"]): HandPosition | undefined {
  const box = handTarget(target)?.getBoundingClientRect();
  if (!box) return undefined;
  const fieldBox = target === "address" ? handTarget("address")?.getBoundingClientRect() : undefined;
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    top: target === "collapse",
    ...(fieldBox ? { field: { left: fieldBox.left, bottom: fieldBox.bottom } } : {}),
  };
}

function createHandPositionStore(target: GraceHand["target"] | undefined) {
  let snapshot: HandPosition | undefined = target ? measureHandPosition(target) : undefined;
  const subscribe = (notify: () => void) => {
    if (!target) return () => {};
    const check = () => {
      const next = measureHandPosition(target);
      if (sameHandPosition(snapshot, next)) return;
      snapshot = next;
      notify();
    };
    const mutations = new MutationObserver(check);
    mutations.observe(document.body, { childList: true, subtree: true, attributes: true });
    const resize = new ResizeObserver(check);
    resize.observe(document.body);
    window.addEventListener("resize", check);
    document.addEventListener("transitionend", check);
    check();
    return () => {
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", check);
      document.removeEventListener("transitionend", check);
    };
  };
  return { subscribe, get: () => snapshot };
}

function GraceHandLayer() {
  const hand = useGraceHand();
  const target = hand?.target;
  const store = useMemo(() => createHandPositionStore(target), [target]);
  const at = useSyncExternalStore(store.subscribe, store.get, store.get);
  if (!hand || !at) return null;
  return (
    <>
      {hand.typed !== undefined && at.field && (
        <WorkingLabel text="Grace is typing" placement="below" className="absolute z-6" style={{ left: at.field.left + 24, top: at.field.bottom + 12 }} />
      )}
      <GraceCursor aria-label="Grace is working" x={at.x} y={at.y} pressed={hand.pressed} top={at.top} flip={at.x > window.innerWidth - 240} />
    </>
  );
}

const loadingScreen = (
  <div role="status" className="fixed inset-0 flex items-center justify-center bg-background font-sans text-foreground">
    <Spinner size="lg" label="Starting Grace" />
  </div>
);

const priming = new WeakMap<Runtime, Promise<void>>();

function PrimedScreen({ runtime }: { runtime: Runtime }) {
  if (!isRuntimePrimed(runtime)) {
    let pending = priming.get(runtime);
    if (!pending) {
      pending = primeRuntime(runtime);
      priming.set(runtime, pending);
    }
    use(pending);
  }
  return <Screen />;
}

export function App({ runtime }: { runtime: Runtime }) {
  return (
    <RuntimeContext value={runtime}>
      <PageMeasurer runtime={runtime}>
        <Suspense fallback={loadingScreen}>
          <PrimedScreen runtime={runtime} />
        </Suspense>
      </PageMeasurer>
    </RuntimeContext>
  );
}
