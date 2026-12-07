// spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/websiteRequests.md, "Story: Stay signed in to my websites"; spec/app/websiteRequests.md, "Website sign-ins last across tabs and Close browser until browsing data is cleared after one confirmation"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/app/savedDetails.md, "Home and Grace greet her by her saved name and by nothing else"; spec/app/preferences.md, "Undo restores the last setting choice without changing the microphone"; spec/app/setup.md, "Story: Set up my tablet"
// spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"; spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { Alert, Button, Dialog, DialogContent, DialogTitle, EmptyState, ListRow, PageHeading, PageText, RetryNotice, SettingsAbout, SettingsApp, type SettingsAppProps, SettingsBrightness, SettingsTextSize, SettingsVoice, Spinner, type SettingsPage as PageName, type WakeState } from "@repo/ui";
import { Effect } from "effect";
import { CircleAlert, Download, RefreshCw, ShieldCheck, Trash, X } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { voiceDisclosure } from "../gen/app__conversation.ts";
import { brightnessChoice, type DisplayPreferences, type Pace, type TextSize } from "../gen/app__preferences.ts";
import { greetingName } from "../gen/app__savedDetails.ts";
import { canRunAgain, isSetUp, type Setup } from "../gen/app__setup.ts";
import type { SettingsPage } from "../gen/app__shell.ts";
import { allowsSilentInstall, showsOsUpdates } from "../gen/app__updates.ts";
import { enabled } from "../gen/app__workspace.ts";
import { useSettingsNeedsYou } from "./needs.ts";
import { appointmentWeekday, type HostedAppointment, hostedAppointmentDisplay } from "./calendarDisplay.ts";
import { dayOf, relative } from "./calendar.vibe";
import { EmailAccounts } from "./EmailAccounts.tsx";
import { GoogleConnection, GraceAccountSettings } from "./GraceAccountSettings.tsx";
import { SpeechActions, type VoiceNotice } from "./graceSpeech.vibe";
import { surfaceOwner } from "./managedReads.vibe";
import { retryPreferences, sampleVoice } from "./preferences.vibe";
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { Updates, type UpdateView } from "./updates.vibe";
import { homeEvents, shallowEqual, useAccounts, useCalendarKeys, useRuntime, useSavedDetails, useSetupSelector, useUpdates, useWakeStatus, useWebsiteRequests, useWorkspace, WithCalendars } from "./useApp.ts";
import { VoiceNoticeDialog } from "./VoiceNoticeDialog.tsx";
import { Wifi, WifiHelp } from "./Wifi.tsx";

const names: Record<SettingsPage, PageName> = {
  TextSizeSettings: "text-size", BrightnessSettings: "brightness", VoiceSettings: "voice", NetworkSettings: "wifi", NetworkHelpSettings: "wifi", AccountSettings: "account", EmailCalendarSettings: "email-calendar", AboutSettings: "about",
};
const pages = [...new Set(Object.values(names))];
const pageEntries = (Object.entries(names) as [SettingsPage, PageName][]).filter(([page]) => page !== "NetworkHelpSettings");
const navTargets = new Map(pageEntries.map(([p, name]) => [`nav-${p}`, name]));

const textSizes: Readonly<Record<TextSize, string>> = { Smaller: "Smaller", StandardText: "Normal", Larger: "Larger", Largest: "Largest" };
const textSizeEntries = Object.entries(textSizes) as [TextSize, string][];
const textSizeOptions = Object.values(textSizes);
const paceOptions: readonly Pace[] = ["Slower", "Normal", "Faster"];
const sleepDevice = { type: "changeLifecycle", lifecycle: "SleepDevice" } as const;
const speedOptions = paceOptions.map((pace) => ({ value: pace, label: pace }));

const selectSettingsSetup = (setup: Setup | undefined) => ({
  owner: surfaceOwner(setup, window.location.hash),
  setUp: setup === undefined || isSetUp(setup.graceAccount),
  canRerunSetup: setup !== undefined && canRunAgain(setup),
});

function EmailCalendarSettingsPage({ frame, choose }: { frame: Omit<SettingsAppProps, "children">; choose: (name: PageName) => void }) {
  const { owner } = useSetupSelector(selectSettingsSetup, shallowEqual);
  const { askGrace } = useWorkspace();
  if (owner === "Ours") return <EmailAccounts {...frame} />;
  return (
    <SettingsApp {...frame}>
      {owner === "Undecided" ? <ListRow role="status" leading={<Spinner size="lg" aria-hidden />} title="Getting your email and calendar…" /> :
        <GoogleConnection onSetUp={() => choose("account")} onAskGrace={askGrace("connectEmail")} />}
    </SettingsApp>
  );
}

function TextSizePanel({ personName, owner, hostedAppointment, value, onChange }: { personName?: string; owner: ReturnType<typeof surfaceOwner>; hostedAppointment?: HostedAppointment; value: string; onChange: (value: string) => void }) {
  const { accounts } = useAccounts();
  const calKeys = useCalendarKeys();
  const [now] = useState(() => Date.now());
  const hour = new Date(now).getHours();
  const baseGreeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const greeting = personName ? `${baseGreeting}, ${personName}` : baseGreeting;
  const fallback = { eventWhen: "SAT 10 am", eventTitle: "Your appointment", graceMessage: "Your appointment is tomorrow at 10 am." };
  if (owner === "Ours" && accounts) {
    return (
      <WithCalendars keys={calKeys}>{(calendars) => {
        const first = homeEvents(accounts, calendars, now, undefined)[0];
        const preview = first ? {
          eventWhen: `${first.weekday} ${first.time}`,
          eventTitle: first.title,
          graceMessage: first.weekday === "TODAY" ? `${first.title} is today at ${first.time}.` : `${first.title} is coming up at ${first.time}.`,
        } : fallback;
        return <SettingsTextSize sizes={textSizeOptions} value={value} greeting={greeting} {...preview} onValueChange={onChange} />;
      }}</WithCalendars>
    );
  }
  const hostedPreview = hostedAppointment ? (() => {
    const { date, time } = hostedAppointmentDisplay(hostedAppointment);
    const today = dayOf(now);
    const day = dayOf(date.getTime());
    const dayText = relative(day, today);
    const dayLabel = day === today ? "TODAY" : appointmentWeekday(date);
    const title = hostedAppointment.title || "Your appointment";
    return {
      eventWhen: `${dayLabel} ${time}`,
      eventTitle: title,
      graceMessage: hostedAppointment.isAllDay ? `${title} is ${dayText.toLowerCase()}.` : `${title} is ${dayText.toLowerCase()} at ${time}.`,
    };
  })() : fallback;
  return <SettingsTextSize sizes={textSizeOptions} value={value} greeting={greeting} {...hostedPreview} onValueChange={onChange} />;
}

function deviceSummary(view: UpdateView): string {
  const version = view.meta.installedVersionName;
  if (view.machine.osImage) return `Grace OS · ${version}`;
  if (view.machine.authority === "ManagedDeviceOwner") return `Grace tablet · ${version} · Managed tablet`;
  return `Grace tablet · ${version}`;
}

function updateStatusSummary(view: UpdateView): string {
  const { status, busy } = view.machine;
  const target = view.meta.candidateVersionName;
  switch (status) {
    case "UpToDate": return "Everything is up to date.";
    case "Checking": return "Checking for updates…";
    case "Available": return target ? `Update ${target} is available.` : "An update is available.";
    case "Downloading": return view.meta.downloadProgressPercent !== undefined ? `Downloading update (${view.meta.downloadProgressPercent}%)…` : "Downloading update…";
    case "ReadyToInstall": return busy ? "Update ready. It will wait until you finish what you're doing." : target ? `Update ${target} is ready to install.` : "Update is ready to install.";
    case "Installing": return "Installing update…";
    case "PermissionNeeded":
      return allowsSilentInstall(view.machine.authority, view.machine.installPermissionGranted)
        ? (busy ? "Update ready. It will wait until you finish what you're doing." : target ? `Update ${target} is ready to install.` : "Update is ready to install.")
        : "Allow Grace to install updates in Android settings.";
    case "Failed": return view.meta.errorMessage ?? "Couldn't check for updates right now.";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function authoritySubtitle(view: UpdateView): string {
  if (view.machine.authority === "OsPrivileged") return "Updates install automatically on Grace OS.";
  if (view.machine.authority === "ManagedDeviceOwner") return "Managed tablet updates install automatically.";
  return view.machine.installPermissionGranted ? "Standalone app updates are allowed." : "Standalone app updates.";
}

function osUpdateSubtitle(view: UpdateView): string {
  switch (view.machine.osStatus) {
    case "OsUpToDate": return view.meta.osCurrentVersion ? `Grace OS ${view.meta.osCurrentVersion} is up to date.` : "Grace OS is up to date.";
    case "OsChecking": return "Checking for system updates…";
    case "OsUpdateAvailable": return view.meta.osTargetVersion ? `Grace OS ${view.meta.osTargetVersion} is available.` : "A system update is available.";
    case "OsDownloading": return "Downloading system update…";
    case "OsReadyToReboot": return "Restart your tablet to finish the system update.";
    case "OsUpdateFailed": return view.meta.osErrorMessage ?? "Couldn't check for system updates right now.";
    case "OsUpdateUnavailable": return "";
    default: {
      const _exhaustive: never = view.machine.osStatus;
      return _exhaustive;
    }
  }
}

function UpdateControlRow({ view }: { view: UpdateView }) {
  const runtime = useRuntime();
  const { status, busy, authority, installPermissionGranted } = view.machine;
  const run = (action: (service: Updates["Service"]) => Effect.Effect<void>) => {
    runtime.runFork(Effect.flatMap(Updates, action));
  };
  if (status === "Checking" || status === "Downloading" || status === "Installing") {
    const title = status === "Checking" ? "Looking for a newer version" : status === "Downloading" ? "Getting the update ready" : "Finishing installation";
    return <ListRow className="mt-6" role="status" leading={<Spinner size="lg" aria-hidden />} title={title} />;
  }
  if (status === "PermissionNeeded" && !allowsSilentInstall(authority, installPermissionGranted)) {
    return (
      <ListRow className="mt-6" title="Allow updates" subtitle="Open Android settings to allow Grace to install updates."
        leading={<ShieldCheck size={26} strokeWidth={2} aria-hidden />}
        onClick={() => run((service) => service.openInstallPermission())} />
    );
  }
  if (status === "ReadyToInstall" || status === "PermissionNeeded") {
    if (busy) {
      return (
        <ListRow className="mt-6" title="Update waiting" subtitle="Finish what you're doing before installing the update."
          leading={<Download size={26} strokeWidth={2} aria-hidden />} />
      );
    }
    const subtitle = allowsSilentInstall(authority, installPermissionGranted)
      ? "Tap to install Grace's update now."
      : "Android permission is required before installing.";
    return (
      <ListRow className="mt-6" title="Install update" subtitle={subtitle}
        leading={<Download size={26} strokeWidth={2} aria-hidden />}
        onClick={() => run((service) => service.installUpdate())} />
    );
  }
  return (
    <ListRow className="mt-6" title="Check for updates" subtitle={authoritySubtitle(view)}
      leading={<RefreshCw size={26} strokeWidth={2} aria-hidden />}
      onClick={() => run((service) => service.checkForUpdate())} />
  );
}

function SystemUpdateRow({ view }: { view: UpdateView }) {
  const runtime = useRuntime();
  if (!showsOsUpdates(view.machine.osImage)) return null;
  const busy = view.machine.osStatus === "OsChecking" || view.machine.osStatus === "OsDownloading";
  return (
    <ListRow className="mt-4" title="System updates" subtitle={osUpdateSubtitle(view)}
      leading={busy ? <Spinner size="lg" aria-hidden /> : <ShieldCheck size={26} strokeWidth={2} aria-hidden />}
      onClick={busy ? undefined : () => { runtime.runFork(Effect.flatMap(Updates, (service) => service.checkOsUpdate())); }} />
  );
}

function AboutSettingsPage({ canRerunSetup }: { canRerunSetup: boolean }) {
  const runtime = useRuntime();
  const website = useWebsiteRequests();
  const updateView = useUpdates();
  const saved = useSavedDetails();
  const [removing, setRemoving] = useState<{ readonly factKey: string; readonly version: number } | "all">();
  const stored = saved.facts.filter((fact) => fact.status === "Stored");
  const proposed = saved.facts.filter((fact) => fact.proposed);
  const clear = (confirmed: boolean) => {
    const event = { type: "answerClearBrowsingData", confirmed } as const;
    if (website.can(event)) void website.send(event);
  };
  return (
    <>
      <SettingsAbout device={deviceSummary(updateView)} status={updateStatusSummary(updateView)} />
      <UpdateControlRow view={updateView} />
      <SystemUpdateRow view={updateView} />
      {canRerunSetup && (
        <Button variant="tinted" size="pill" className="mt-4" onClick={() => void runtime.runPromise(Effect.flatMap(SetupOnboarding, (onboarding) => onboarding.runAgain()))}>
          Run set-up again
        </Button>
      )}
      <PageHeading level="section" className="mt-6 mb-2.5">Saved details</PageHeading>
      {proposed.length > 0 && (
        <div className="mb-3 flex flex-col gap-2.5">
          {proposed.map((fact) => (
            <ListRow
              key={`proposed-${fact.factKey}`}
              title={`Save ${fact.factKey === "name" ? "Name" : fact.factKey}?`}
              subtitle={fact.proposal}
              trailing={
                <div className="flex gap-2">
                  <Button variant="prominent" size="pill" className="h-13" onClick={() => void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.remember(fact.factKey, fact.revision)))}>
                    Remember
                  </Button>
                  <Button variant="tinted" size="pill" className="h-13" onClick={() => void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.decline(fact.factKey, fact.revision)))}>
                    Not now
                  </Button>
                </div>
              }
            />
          ))}
        </div>
      )}
      {stored.length === 0 ? (
        <EmptyState title="Nothing saved yet." className="py-2" />
      ) : (
        <div className="flex flex-col gap-2.5">
          {stored.map((fact) => (
            <ListRow
              key={fact.factKey}
              title={fact.factKey === "name" ? "Name" : fact.factKey}
              subtitle={fact.scope ? `${fact.value} · ${fact.scope}` : fact.value}
              trailing={
                <Button variant="tinted" size="pill" className="h-13" onClick={() => setRemoving({ factKey: fact.factKey, version: fact.revision })}>
                  Remove
                </Button>
              }
            />
          ))}
          <Button variant="tinted-warn" size="pill" className="mt-2 self-start" onClick={() => setRemoving("all")}>Clear all</Button>
        </div>
      )}
      <Dialog open={removing !== undefined} onOpenChange={(open) => { if (!open) setRemoving(undefined); }}>
        <DialogContent className="gap-0">
          <DialogTitle>{removing === "all" ? "Remove every saved detail?" : "Remove this saved detail?"}</DialogTitle>
          <p className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">Grace won’t offer it after that.</p>
          <div className="mt-6 flex flex-col gap-3">
            <Button variant="tinted-warn" size="pill" className="w-full" onClick={() => {
              const target = removing;
              setRemoving(undefined);
              if (target === "all") void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.forgetAll()));
              else if (target) void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.forget(target.factKey, target.version)));
            }}>Yes, remove it</Button>
            <Button variant="tinted" size="pill" className="w-full" onClick={() => setRemoving(undefined)}>Keep it</Button>
          </div>
        </DialogContent>
      </Dialog>
      <ListRow className="mt-6" title="Clear browsing data" leading={<Trash size={26} strokeWidth={2} aria-hidden />}
        onClick={() => { if (website.can({ type: "requestClearBrowsingData" })) void website.send({ type: "requestClearBrowsingData" }); }} />
      {website.requests?.clearing === "ClearFailed" && (
        <Alert variant="destructive" icon={<CircleAlert />} className="mt-4 flex items-center gap-4 text-body font-bold">
          <span className="flex-1">Your browsing data wasn't cleared.</span>
          <Button variant="plain" size="compact-icon" aria-label="Close" onClick={() => { if (website.can({ type: "dismissClearFailed" })) void website.send({ type: "dismissClearFailed" }); }}><X aria-hidden /></Button>
        </Alert>
      )}
      <Dialog open={website.requests?.clearing === "ConfirmingClear"} onOpenChange={(open) => { if (!open) clear(false); }}>
        <DialogContent className="gap-0">
          <DialogTitle>Clear browsing data?</DialogTitle>
          <p className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">You will be signed out of every website.</p>
          <div className="mt-6 flex flex-col gap-3">
            <Button variant="tinted-warn" size="pill" className="w-full" onClick={() => clear(true)}>Clear</Button>
            <Button variant="tinted" size="pill" className="w-full" onClick={() => clear(false)}>Cancel</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function VoiceSettings({ preferences, preview, personName, sampleAllowed }: {
  preferences: DisplayPreferences;
  preview: (settings: DisplayPreferences) => void;
  personName?: string;
  sampleAllowed: boolean;
}) {
  const runtime = useRuntime();
  const status = useWakeStatus();
  const [notice, setNotice] = useState<VoiceNotice>();
  const wake: WakeState = !status.available ? "unavailable" : !preferences.wakeEnabled ? "off" :
    !status.disclosed ? "needsSetup" : !status.permitted ? "noMicrophone" : "on";
  const setUp = (acknowledged?: VoiceNotice) => {
    if (acknowledged) setNotice(undefined);
    runtime.runFork(Effect.flatMap(SpeechActions, (speech) =>
      Effect.tap(speech.setUpWake(acknowledged), (pending) => Effect.sync(() => setNotice(pending)))));
  };
  return <>
    <SettingsVoice speeds={speedOptions} speed={preferences.pace}
      onPlaySample={sampleAllowed ? () => void runtime.runPromise(sampleVoice(personName)) : undefined}
      onSpeedChange={(pace) => {
        if (pace === "Slower" || pace === "Normal" || pace === "Faster") preview({ ...preferences, pace });
      }}
      speaks={preferences.voiceOutput} onSpeaksChange={(voiceOutput) => preview({ ...preferences, voiceOutput })}
      wake={wake} onWakeChange={(wakeEnabled) => preview({ ...preferences, wakeEnabled })} onFixWake={() => setUp()} />
    <PageText className="mt-4">{voiceDisclosure}</PageText>
    <VoiceNoticeDialog notice={notice} continueWith={setUp} cancel={() => setNotice(undefined)} />
  </>;
}

/** @model spec/app/websiteRequests.md
 * @model spec/app/accounts.md
 * @model spec/app/updates.md */
export function Settings({ hostedAppointment, ...props }: Pick<ComponentProps<"div">, "inert" | "aria-hidden"> & { hostedAppointment?: HostedAppointment }) {
  const needsYou = useSettingsNeedsYou();
  const { workspace, can, current, send, guide } = useWorkspace();
  const runtime = useRuntime();
  const { owner, setUp, canRerunSetup } = useSetupSelector(selectSettingsSetup, shallowEqual);
  const savedDetailsState = useSavedDetails();
  if (!workspace) return null;
  const page = workspace.device.settingsPage;
  const preferences = workspace.preferences.session;
  const personName = greetingName(savedDetailsState) || undefined;
  const canUndoSetting = can({ type: "undoPreferences" });
  const preview = (settings: DisplayPreferences) => {
    const event = { type: "changePreferences", settings } as const;
    if (can(event)) void send(event);
  };
  const choose = (name: PageName) => {
    const found = pageEntries.find(([, pageName]) => pageName === name);
    if (!found) return;
    const event = { type: "chooseSettingsPage", page: found[0] } as const;
    if (can(event)) void send(event);
  };

  const frame: Omit<SettingsAppProps, "children"> = {
    pages,
    page: names[page],
    labels: { account: setUp ? "Account" : "Set up Grace" },
    onPageChange: choose,
    needsYou: needsYou ? ["email-calendar"] : [],
    guide: guide((target) => navTargets.get(target)),
    onClose: () => { if (can({ type: "returnToApplication" })) void send({ type: "returnToApplication" }); },
    ...props,
  };
  if (page === "EmailCalendarSettings") {
    return <EmailCalendarSettingsPage frame={frame} choose={choose} />;
  }
  if (page === "NetworkSettings") return <Wifi frame={frame} />;
  if (page === "NetworkHelpSettings") return <WifiHelp frame={frame} onBack={() => { choose("wifi"); }} />;

  return (
    <SettingsApp {...frame}>
      {workspace.preferences.saving === "SaveFailed" && <RetryNotice onRetry={() => void runtime.runPromise(retryPreferences())}>Your settings weren’t saved.</RetryNotice>}
      {canUndoSetting && (page === "TextSizeSettings" || page === "BrightnessSettings" || page === "VoiceSettings") && (
        <div className="mb-4">
          <Button variant="tinted" size="pill" onClick={() => void send({ type: "undoPreferences" })}>Undo last change</Button>
        </div>
      )}
      {page === "AccountSettings" ? <GraceAccountSettings /> : page === "TextSizeSettings" ? (
        <TextSizePanel personName={personName} owner={owner} hostedAppointment={hostedAppointment} value={textSizes[preferences.textSize]}
          onChange={(value) => {
            const found = textSizeEntries.find((entry) => entry[1] === value);
            if (found) preview({ ...preferences, textSize: found[0] });
          }} />
      ) : page === "BrightnessSettings" ? (
        <SettingsBrightness brightness={preferences.brightness} onBrightnessChange={(value) => preview(brightnessChoice(preferences, value))}
          onBrightnessStep={(amount) => {
            const event = { type: "adjustPreferenceLevel", levelStep: { tag: "BrightnessBy", amount } } as const;
            if (enabled(current(), event, "Person")) void send(event);
          }}
          nightDim={preferences.nightDimming} nightDimHint="From 9 pm to 7 am, easier on the eyes"
          onNightDimChange={(nightDimming) => preview({ ...preferences, nightDimming })} />
      ) : page === "VoiceSettings" ? (
        <>
          <VoiceSettings preferences={preferences} preview={preview} personName={personName} sampleAllowed={can({ type: "samplePreferences" })} />
          {can(sleepDevice) && <Button variant="tinted" size="pill" className="mt-4" onClick={() => void send(sleepDevice)}>Show sleep screen</Button>}
        </>
      ) : page === "AboutSettings" ? (
        <AboutSettingsPage canRerunSetup={canRerunSetup} />
      ) : <EmptyState title="Nothing here yet." />}
    </SettingsApp>
  );
}
