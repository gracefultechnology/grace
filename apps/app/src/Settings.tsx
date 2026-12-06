// spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/websiteRequests.md, "Story: Stay signed in to my websites"; spec/app/websiteRequests.md, "Website sign-ins last across tabs and Close browser until browsing data is cleared after one confirmation"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/shared/careCircle.md, "Story: Choose who can call me and see my screen"; spec/shared/careCircle.md, "Story: Set my calling photo"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/app/savedDetails.md, "Home and Grace greet her by her saved name and by nothing else"; spec/app/preferences.md, "Undo restores the last setting choice without changing the microphone"; spec/app/setup.md, "Story: Set up my tablet"
// spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"; spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { type Access, accessRank, personOf, roleOf, statusOf } from "@repo/shared";
import { Alert, Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, Input, ListRow, PageHeading, PageText, Panel, RetryNotice, SettingsAbout, SettingsApp, type SettingsAppProps, SettingsBrightness, SettingsSwitchRow, SettingsTextSize, SettingsVoice, SignalBadge, Spinner, type SettingsPage as PageName, type WakeState } from "@repo/ui";
import { Effect } from "effect";
import { Check, CircleAlert, Download, KeyRound, RefreshCw, ShieldCheck, Trash, X } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { voiceDisclosure } from "../gen/app__conversation.ts";
import type { PersonalFact } from "../gen/app__memory.ts";
import { brightnessChoice, type DisplayPreferences, type Pace, type TextSize } from "../gen/app__preferences.ts";
import { greetingName } from "../gen/app__savedDetails.ts";
import { canRunAgain, isSetUp, type Setup } from "../gen/app__setup.ts";
import type { SettingsPage } from "../gen/app__shell.ts";
import { allowsSilentInstall, showsOsUpdates } from "../gen/app__updates.ts";
import { enabled } from "../gen/app__workspace.ts";
import { appointmentWeekday, type HostedAppointment, hostedAppointmentDisplay } from "./calendarDisplay.ts";
import { dayOf, relative } from "./calendar.vibe";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import { EmailAccounts } from "./EmailAccounts.tsx";
import { GoogleConnection, GraceAccountSettings } from "./GraceAccountSettings.tsx";
import { SpeechActions, type VoiceNotice } from "./graceSpeech.vibe";
import { surfaceOwner } from "./managedReads.vibe";
import { WindowNotice } from "./Notices.tsx";
import { retryPreferences, sampleVoice } from "./preferences.vibe";
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { Updates, type UpdateView } from "./updates.vibe";
import { homeEvents, shallowEqual, useAccounts, useCalendarKeys, useCarePlatform, useCarePlatformActions, useRuntime, useSavedDetails, useSetupSelector, useUpdates, useWakeStatus, useWebsiteRequests, useWorkspace, WithCalendars } from "./useApp.ts";
import { VoiceNoticeDialog } from "./VoiceNoticeDialog.tsx";
import { Wifi, WifiHelp } from "./Wifi.tsx";

const names: Record<SettingsPage, PageName> = {
  TextSizeSettings: "text-size",
  BrightnessSettings: "brightness",
  VoiceSettings: "voice",
  NetworkSettings: "wifi",
  NetworkHelpSettings: "wifi",
  EmailCalendarSettings: "email-calendar",
  AccountSettings: "account",
  PeopleWhoHelpSettings: "people-who-help",
  RememberedSettings: "remembered",
  AboutSettings: "about",
};
const pages: PageName[] = [
  "text-size",
  "brightness",
  "voice",
  "wifi",
  "email-calendar",
  "account",
  "people-who-help",
  "remembered",
  "about",
];
const unbuilt: readonly SettingsPage[] = ["NetworkHelpSettings"];
const pageEntries = (Object.entries(names) as [SettingsPage, PageName][]).filter(([page]) => !unbuilt.includes(page));
const navTargets = new Map(pageEntries.map(([p, name]) => [`nav-${p}`, name]));

const textSizes: Readonly<Record<TextSize, string>> = { Smaller: "Smaller", StandardText: "Normal", Larger: "Larger", Largest: "Largest" };
const textSizeEntries = Object.entries(textSizes) as [TextSize, string][];
const textSizeOptions = Object.values(textSizes);
const paceOptions: readonly Pace[] = ["Slower", "Normal", "Faster"];
const sleepDevice = { type: "changeLifecycle", lifecycle: "SleepDevice" } as const;
const speedOptions = paceOptions.map((pace) => ({ value: pace, label: pace }));
const accessChoices: readonly { readonly value: Access; readonly label: string }[] = [
  { value: "CallOnly", label: "Video calls only" },
  { value: "SeeScreen", label: "Can see my screen" },
  { value: "HelpOnScreen", label: "Can help on my screen" },
];

const knownFactLabels: Readonly<Record<string, string>> = {
  name: "Your name",
  phone: "Phone number",
  email: "Email address",
  address: "Home address",
  birthday: "Birthday",
  dob: "Birthday",
  doctor: "Doctor",
  pharmacy: "Pharmacy",
};

function factKeyLabel(factKey: string, kind: PersonalFact["kind"]): string {
  const lower = factKey.trim().toLowerCase();
  const known = knownFactLabels[lower];
  if (known) return known;
  if (kind === "Name") return "Your name";
  if (kind === "Phone") return "Phone number";
  if (kind === "ContactEmail") return "Email address";
  if (kind === "Address") return "Home address";
  const words = factKey
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : "Saved detail";
}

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

function PeopleWhoHelpPage() {
  const care = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [confirmAccessFor, setConfirmAccessFor] = useState<{ readonly id: string; readonly name: string; readonly target: Access } | null>(null);
  const { circle } = care;
  const helperName = primaryHelperNameOf(circle);
  const activeMembers = circle.knownIds
    .filter((id) => id !== "senior" && statusOf(circle, id) === "ActiveMember")
    .map((id) => ({
      id,
      role: roleOf(circle, id),
      person: personOf(circle, id),
    }))
    .filter((entry) => entry.person.name !== "");
  const invitedMembers = circle.knownIds
    .filter((id) => id !== "senior" && statusOf(circle, id) === "InvitedMember")
    .map((id) => ({
      id,
      role: roleOf(circle, id),
      person: personOf(circle, id),
    }))
    .filter((entry) => entry.person.name !== "");

  return (
    <div className="flex flex-col gap-5 pb-6">
      <PageText tone="secondary">
        Choose who can call you and whether they can see or help on your screen during a video call.
      </PageText>

      {activeMembers.length === 0 && invitedMembers.length === 0 ? (
        <EmptyState title="No one added yet" />
      ) : null}

      {activeMembers.length > 0 ? (
        <div className="flex flex-col gap-4">
          {activeMembers.map(({ id, role, person }) => (
            <Panel key={id} className="flex flex-col gap-4">
              <div className="flex items-center gap-3.5">
                <Avatar name={person.name} size={52} />
                <div>
                  <div className="text-body-lg font-bold text-foreground">{person.name}</div>
                  <div className="text-body text-muted-foreground">
                    {role === "PrimaryCaregiver" ? "Primary caregiver" : role === "CaregiverEditor" ? "Family helper" : "Family member"}
                  </div>
                </div>
                {person.hasCompanion ? <SignalBadge tone="ok" size="sm" className="ml-auto">Connected</SignalBadge> : null}
              </div>

              <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={`Screen access for ${person.name}`}>
                {accessChoices.map((choice) => {
                  const selected = person.access === choice.value;
                  return (
                    <Button
                      key={choice.value}
                      role="radio"
                      aria-checked={selected}
                      variant="tinted"
                      size="pill"
                      className={selected ? "ring-2 ring-primary" : undefined}
                      onClick={() => {
                        if (selected) return;
                        if (accessRank(choice.value) > accessRank(person.access)) {
                          setConfirmAccessFor({ id, name: person.name, target: choice.value });
                        } else {
                          void run((service) => service.setCircleAccess(id, choice.value));
                        }
                      }}
                    >
                      {choice.label}
                    </Button>
                  );
                })}
              </div>

              {role === "CaregiverEditor" ? (
                <SettingsSwitchRow
                  title={`Let ${person.name} help with Benefits`}
                  subtitle="Only turns on if you choose it."
                  checked={person.benefitsAccess}
                  onCheckedChange={(on) => void run((service) => service.setCircleBenefitsAccess(id, on))}
                />
              ) : null}
            </Panel>
          ))}
        </div>
      ) : null}

      {invitedMembers.length > 0 ? (
        <section aria-label="Pending invitations" className="flex flex-col gap-3">
          <PageHeading level="section">Waiting to join</PageHeading>
          <div className="flex flex-col gap-2.5">
            {invitedMembers.map(({ id, role, person }) => (
              <ListRow
                key={id}
                leading={<Avatar name={person.name} size={48} />}
                title={person.name}
                subtitle={role === "PrimaryCaregiver" ? "Primary caregiver" : role === "CaregiverEditor" ? "Family helper" : "Family member"}
                trailing={<SignalBadge tone="info" size="sm">Invited</SignalBadge>}
              />
            ))}
          </div>
        </section>
      ) : null}

      {circle.proposedSeniorPhoto !== "" ? (
        <Panel className="flex flex-col gap-3">
          <PageHeading level="section">New calling photo suggested</PageHeading>
          <PageText tone="secondary">{helperName} offered a calling photo for your tablet.</PageText>
          <div className="flex flex-wrap gap-3">
            <Button variant="prominent" size="pill" onClick={() => void run((service) => service.answerSeniorPhoto(true))}>
              <Check size={20} aria-hidden />
              Use this photo
            </Button>
            <Button variant="tinted" size="pill" onClick={() => void run((service) => service.answerSeniorPhoto(false))}>
              Not now
            </Button>
          </div>
        </Panel>
      ) : null}

      <Dialog open={confirmAccessFor !== null} onOpenChange={(open) => { if (!open) setConfirmAccessFor(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>
            {confirmAccessFor?.target === "SeeScreen"
              ? `Let ${confirmAccessFor.name} see your screen?`
              : `Let ${confirmAccessFor?.name} help on your screen?`}
          </DialogTitle>
          <PageText tone="secondary">
            {confirmAccessFor?.target === "SeeScreen"
              ? `During a video call, ${confirmAccessFor.name} will be able to see your screen when you share it. Passwords, Documents, Benefits, and these settings stay hidden, and you can tap Stop Sharing at any time.`
              : `During a video call, ${confirmAccessFor?.name} will be able to tap on your screen when you share it. Passwords, Documents, Benefits, and these settings stay hidden, and you can tap Stop Sharing at any time.`}
          </PageText>
          <DialogActions>
            <Button
              variant="prominent"
              size="pill"
              onClick={() => {
                if (confirmAccessFor) {
                  void run((service) => service.setCircleAccess(confirmAccessFor.id, confirmAccessFor.target));
                }
                setConfirmAccessFor(null);
              }}
            >
              Allow
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setConfirmAccessFor(null)}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RememberedSettingsPage() {
  const care = useCarePlatform();
  const { run } = useCarePlatformActions();
  const website = useWebsiteRequests();
  const { send } = useWorkspace();
  const [nameInput, setNameInput] = useState("");
  const [confirmForgetAll, setConfirmForgetAll] = useState(false);
  const [confirmForgetFact, setConfirmForgetFact] = useState<PersonalFact | null>(null);
  const [forgottenFact, setForgottenFact] = useState<PersonalFact | null>(null);

  const facts = care.savedDetails.facts;
  const storedFacts = facts.filter((f) => f.status === "Stored");
  const proposedFacts = facts.filter((f) => f.proposed);
  const clear = (confirmed: boolean) => {
    const event = { type: "answerClearBrowsingData", confirmed } as const;
    if (website.can(event)) void website.send(event);
  };

  const saveFactValue = (factKey: string, kind: PersonalFact["kind"], scope: string, value: string) => {
    const existing = facts.find((f) => f.factKey === factKey);
    const version = existing?.revision ?? 0;
    void run((s) => s.proposeSavedDetail({
      factKey,
      kind,
      scope,
      value,
      source: "FreshUserChoice",
      version,
    })).then((updated) => {
      const nextRev = updated.savedDetails.facts.find((f) => f.factKey === factKey)?.revision ?? version + 1;
      return run((s) => s.rememberSavedDetail(factKey, nextRev));
    });
  };

  return (
    <div className="flex flex-col gap-6 pb-6">
      <PageText tone="secondary">
        Grace only remembers details you say yes to. You can delete any detail at any time.
      </PageText>

      {proposedFacts.length > 0 ? (
        <section aria-label="Waiting for your OK" className="flex flex-col gap-3">
          <PageHeading level="section">Waiting for your OK</PageHeading>
          {proposedFacts.map((fact) => (
            <Panel key={fact.factKey} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-body-lg font-bold text-foreground">{factKeyLabel(fact.factKey, fact.kind)}</div>
                <div className="text-body text-muted-foreground">{fact.proposal}</div>
              </div>
              <div className="flex gap-2.5">
                <Button variant="tinted" size="pill" onClick={() => void run((s) => s.rememberSavedDetail(fact.factKey, fact.revision))}>
                  Keep
                </Button>
                <Button variant="tinted" size="pill" onClick={() => void run((s) => s.declineSavedDetail(fact.factKey, fact.revision))}>
                  Not now
                </Button>
              </div>
            </Panel>
          ))}
        </section>
      ) : null}

      <section aria-label="Saved details" className="flex flex-col gap-3">
        <PageHeading level="section">Saved details</PageHeading>
        {storedFacts.length === 0 ? (
          <EmptyState title="Nothing remembered yet" />
        ) : (
          <div className="flex flex-col gap-2.5">
            {storedFacts.map((fact) => (
              <ListRow
                key={fact.factKey}
                title={factKeyLabel(fact.factKey, fact.kind)}
                subtitle={fact.value}
                trailing={
                  <Button variant="tinted-warn" size="pill" onClick={() => setConfirmForgetFact(fact)}>
                    Forget this
                  </Button>
                }
              />
            ))}
          </div>
        )}

        <Panel className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
            <label htmlFor="remember-name-input" className="text-body font-bold text-foreground">
              What should Grace call you?
            </label>
            <Input
              id="remember-name-input"
              placeholder="Your preferred name"
              value={nameInput}
              onChange={(event) => setNameInput(event.currentTarget.value)}
            />
          </div>
          <Button
            variant="prominent"
            size="pill"
            disabled={nameInput.trim() === ""}
            onClick={() => {
              const value = nameInput.trim();
              saveFactValue("name", "Name", "", value);
              setNameInput("");
            }}
          >
            Save name
          </Button>
        </Panel>

        {storedFacts.length > 0 || proposedFacts.length > 0 ? (
          <div>
            <Button variant="tinted-warn" size="pill" onClick={() => setConfirmForgetAll(true)}>
              <Trash size={20} aria-hidden />
              Forget everything
            </Button>
          </div>
        ) : null}
      </section>

      <section aria-label="Websites" className="flex flex-col gap-3">
        <PageHeading level="section">Websites</PageHeading>
        <ListRow
          title="Sign out of all websites"
          leading={<Trash size={24} strokeWidth={2} aria-hidden />}
          onClick={() => { if (website.can({ type: "requestClearBrowsingData" })) void website.send({ type: "requestClearBrowsingData" }); }}
        />
        <PageText tone="secondary">
          Clears saved website sign-ins and browser permissions. Your passwords stay in Passwords.
        </PageText>
        {website.requests?.clearing === "ClearFailed" ? (
          <Alert variant="destructive" icon={<CircleAlert />} className="flex items-center gap-4 text-body font-bold">
            <span className="flex-1">Your browsing data wasn’t cleared.</span>
            <Button variant="plain" size="compact-icon" aria-label="Close" onClick={() => { if (website.can({ type: "dismissClearFailed" })) void website.send({ type: "dismissClearFailed" }); }}>
              <X aria-hidden />
            </Button>
          </Alert>
        ) : null}
      </section>

      <ListRow
        leading={<KeyRound size={24} strokeWidth={2} className="text-primary" aria-hidden />}
        title="Passwords"
        subtitle="Passwords are kept separately, on this tablet."
        chevron
        onClick={() => void send({ type: "visit", destination: "Passwords" })}
      />

      <Dialog open={confirmForgetFact !== null} onOpenChange={(open) => { if (!open) setConfirmForgetFact(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Forget {confirmForgetFact ? factKeyLabel(confirmForgetFact.factKey, confirmForgetFact.kind) : "this detail"}?</DialogTitle>
          <PageText tone="secondary">
            Grace will no longer remember {confirmForgetFact ? `“${confirmForgetFact.value}”` : "this detail"}.
          </PageText>
          <DialogActions>
            <Button
              variant="tinted-warn"
              size="pill"
              onClick={() => {
                if (confirmForgetFact) {
                  const target = confirmForgetFact;
                  setConfirmForgetFact(null);
                  setForgottenFact(target);
                  void run((s) => s.forgetSavedDetail(target.factKey, target.revision));
                }
              }}
            >
              Forget this
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setConfirmForgetFact(null)}>Keep</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmForgetAll} onOpenChange={setConfirmForgetAll}>
        <DialogContent className="gap-4">
          <DialogTitle>Forget everything?</DialogTitle>
          <PageText tone="secondary">
            Grace will delete every saved detail and will also forget your name on the Home screen.
          </PageText>
          <DialogActions>
            <Button
              variant="tinted-warn"
              size="pill"
              onClick={() => {
                setConfirmForgetAll(false);
                setForgottenFact(null);
                void run((s) => s.forgetAllSavedDetails());
              }}
            >
              Forget everything
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setConfirmForgetAll(false)}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <ClearBrowsingDialog open={website.requests?.clearing === "ConfirmingClear"} title="Sign out of all websites?" onAnswer={clear} />

      {forgottenFact ? (
        <WindowNotice
          key={`${forgottenFact.factKey}-${forgottenFact.revision}`}
          onUndo={() => {
            const toRestore = forgottenFact;
            setForgottenFact(null);
            saveFactValue(toRestore.factKey, toRestore.kind, toRestore.scope, toRestore.value);
          }}
          onClose={() => setForgottenFact(null)}
        >
          {`Forgot ${factKeyLabel(forgottenFact.factKey, forgottenFact.kind)}`}
        </WindowNotice>
      ) : null}
    </div>
  );
}

function ClearBrowsingDialog({ open, title, onAnswer }: { open: boolean; title: string; onAnswer: (confirmed: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onAnswer(false); }}>
      <DialogContent className="gap-0">
        <DialogTitle>{title}</DialogTitle>
        <p className="m-0 mt-2 text-body-lg leading-[30px] text-muted-foreground">
          You will be signed out of every website. Your passwords stay in Passwords.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Button variant="tinted-warn" size="pill" className="w-full" onClick={() => onAnswer(true)}>Sign out of all websites</Button>
          <Button variant="tinted" size="pill" className="w-full" onClick={() => onAnswer(false)}>Cancel</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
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
  const { workspace, can, current, send, guide } = useWorkspace();
  const care = useCarePlatform();
  const runtime = useRuntime();
  const { owner, setUp, canRerunSetup } = useSetupSelector(selectSettingsSetup, shallowEqual);
  const savedDetailsState = useSavedDetails();
  if (!workspace) return null;
  const page = workspace.device.settingsPage;
  const preferences = workspace.preferences.session;
  const savedNameFact = care.savedDetails.facts.find((f) => f.factKey === "name" && f.status === "Stored");
  const personName = greetingName(savedDetailsState) || savedNameFact?.value || undefined;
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
      ) : page === "PeopleWhoHelpSettings" ? (
        <PeopleWhoHelpPage />
      ) : page === "RememberedSettings" ? (
        <RememberedSettingsPage />
      ) : page === "AboutSettings" ? (
        <AboutSettingsPage canRerunSetup={canRerunSetup} />
      ) : <EmptyState title="Nothing here yet." />}
    </SettingsApp>
  );
}
