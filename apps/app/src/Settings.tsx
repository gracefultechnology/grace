import { maxShortcuts, missingDefaults } from "./shortcuts.vibe";
// spec/app/shell.md, "Settings and rail popovers preserve the surface underneath"; spec/app/websiteRequests.md, "Story: Stay signed in to my websites"; spec/app/websiteRequests.md, "Website sign-ins last across tabs and Close browser until browsing data is cleared after one confirmation"; spec/app/accounts.md, "Story: Connect the email I already use"; spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"; spec/shared/careCircle.md, "Story: Set my calling photo"; spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"; spec/app/savedDetails.md, "Home and Grace greet her by her saved name and by nothing else"; spec/app/preferences.md, "Undo restores the last setting choice without changing the microphone"; spec/app/setup.md, "Story: Set up my tablet"
// spec/app/wake.md, "Settings and the sleep screen say when wake detection is unavailable"; spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"; spec/app/deviceEdition.md, "Story: Know what Grace can do on this tablet"; spec/app/localPii.md, "Story: Enable or disable local PII redaction and load or unload its model"
import { type ActorRole, carePlanName, personOf, roleOf, statusOf } from "@repo/shared";
import { Alert, Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, HomeShortcutBadge, Input, ListRow, PageHeading, PageText, Panel, RetryNotice, SettingsAbout, SettingsApp, type SettingsAppProps, SettingsBrightness, SettingsSwitchRow, SettingsTextSize, SettingsVoice, SignalBadge, Spinner, type SettingsPage as PageName, type WakeState } from "@repo/ui";
import { Effect } from "effect";
import { Check, CircleAlert, Download, KeyRound, RefreshCw, ShieldCheck, Trash, X } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { voiceDisclosure } from "../gen/app__conversation.ts";
import { piiRow, type PiiToggleRow } from "../gen/app__localPii.ts";
import type { PersonalFact } from "../gen/app__memory.ts";
import { brightnessChoice, type DisplayPreferences, type Pace, type TextSize } from "../gen/app__preferences.ts";
import { greetingName } from "../gen/app__savedDetails.ts";
import { canRunAgain, isSetUp, type Setup } from "../gen/app__setup.ts";
import type { SettingsPage } from "../gen/app__shell.ts";
import { allowsSilentInstall, showsOsUpdates } from "../gen/app__updates.ts";
import { wakeNotice } from "../gen/app__wake.ts";
import { enabled } from "../gen/app__workspace.ts";
import { useSettingsRowsNeedingYou } from "./needs.ts";
import { appointmentWeekday, type HostedAppointment, hostedAppointmentDisplay } from "./calendarDisplay.ts";
import { dayOf, relative, longDate, timeLabel } from "./calendar.vibe";
import { type CarePlatform, type CarePlatformSnapshot, primaryHelperNameOf } from "./carePlatform.vibe";
import { EmailAccounts } from "./EmailAccounts.tsx";
import { GoogleConnection, GraceAccountSettings } from "./GraceAccountSettings.tsx";
import { SpeechActions } from "./graceSpeech.vibe";
import { surfaceOwner } from "./managedReads.vibe";
import { WindowNotice } from "./Notices.tsx";
import { retryPreferences } from "./preferences.vibe";
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { Updates, type UpdateView } from "./updates.vibe";
import { homeEvents, shallowEqual, useAccounts, useCalendarKeys, useCarePlatform, useCarePlatformActions, useHomeShortcuts, useLeaveAfterLifetime, useLocalPii, useRuntime, useSavedDetails, useSetupSelector, useUpdates, useWakeStatus, useWebsiteRequests, useWorkspace, WithCalendars } from "./useApp.ts";
import { Wifi, WifiHelp } from "./Wifi.tsx";

// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"
function HomeShortcutsSettingsPage() {
  const { shortcuts, editShortcut, removeShortcut, restoreDefaultShortcuts } = useHomeShortcuts();
  const [editor, setEditor] = useState<{ id: string; name: string; label: string; removing: boolean }>();
  const [error, setError] = useState("");
  const missing = missingDefaults(shortcuts.items);
  const finish = (saved: boolean) => {
    if (saved) setEditor(undefined);
    setError(saved ? "" : "Couldn’t save your changes. Please try again.");
  };
  return (
    <section className="flex flex-col gap-4 pb-32" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut">
      <PageText tone="secondary">To add a website, open it in Internet and choose Add to Home. You have {shortcuts.items.length} of {maxShortcuts} shortcuts.</PageText>
      {shortcuts.items.map((item) => {
        const start = (removing: boolean) => {
          setError("");
          setEditor({ id: item.id, name: item.title, label: item.subtitle, removing });
        };
        return (
          <ListRow key={item.id} leading={<HomeShortcutBadge shortcut={item} size="sm" />} title={item.title}
            subtitle={item.subtitle ? [item.subtitle, item.domain].join(" · ") : item.domain}
            trailing={<div className="flex gap-2">
              <Button variant="tinted" size="pill" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut" aria-label={"Edit " + item.title} onClick={() => start(false)}>Edit</Button>
              <Button variant="tinted-warn" size="pill" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="removeShortcut" aria-label={"Remove " + item.title} onClick={() => start(true)}>Remove</Button>
            </div>} />
        );
      })}
      {missing.length > 0 && <div>
        <Button variant="tinted" size="pill" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="restoreDefaultShortcuts" disabled={shortcuts.items.length >= maxShortcuts}
          onClick={() => void restoreDefaultShortcuts().then(finish)}>Restore default shortcuts</Button>
      </div>}
      {error && !editor && <p role="alert">{error}</p>}
      {editor && <Dialog open onOpenChange={(open) => { if (!open) setEditor(undefined); }}>
        <DialogContent className="gap-4">
          <DialogTitle>{editor.removing ? "Remove " + editor.name + " from Home?" : "Edit shortcut"}</DialogTitle>
          {editor.removing ? <PageText>This only removes the shortcut. Your account and saved passwords stay the same.</PageText> : (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-body font-bold text-foreground">Name<Input aria-label="Name" value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.currentTarget.value })} /></label>
              <label className="flex flex-col gap-1.5 text-body font-bold text-foreground">Label<Input aria-label="Label" value={editor.label} onChange={(e) => setEditor({ ...editor, label: e.currentTarget.value })} /></label>
            </div>
          )}
          {error && <p role="alert" className="text-body font-semibold text-destructive">{error}</p>}
          <DialogActions>
            {editor.removing ? <Button size="pill" variant="tinted-warn" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="removeShortcut" onClick={() => void removeShortcut(editor.id).then(finish)}>Remove</Button>
              : <Button size="pill" variant="prominent" data-story='spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"' data-quint="editShortcut" disabled={!editor.name.trim()} onClick={() => void editShortcut(editor.id, editor.name, editor.label).then(finish)}>Save changes</Button>}
            <Button size="pill" variant="tinted" onClick={() => { setEditor(undefined); setError(""); }}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>}
    </section>
  );
}

const names: Record<SettingsPage, PageName> = {
  TextSizeSettings: "text-size",
  BrightnessSettings: "brightness",
  VoiceSettings: "voice",
  NetworkSettings: "wifi",
  NetworkHelpSettings: "wifi",
  EmailCalendarSettings: "email-calendar",
  AccountSettings: "account",
  ShortcutsSettings: "home-shortcuts",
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
  "home-shortcuts",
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
const inviteRoles: readonly { readonly value: ActorRole; readonly label: string }[] = [
  { value: "CaregiverEditor", label: "Family helper" },
  { value: "CareHelper", label: "Care helper" },
  { value: "FamilyMember", label: "Family member" },
];

function roleLabel(role: ActorRole): string {
  switch (role) {
    case "PrimaryCaregiver": return "Primary caregiver";
    case "CaregiverEditor": return "Family helper";
    case "CareHelper": return "Care helper";
    case "FamilyMember": return "Family member";
    case "ConciergeAgent": return "Grace concierge";
    case "SeniorOwner": return "You";
  }
}

function dollarsOf(cents: number): string {
  return String(Math.max(1, Math.round(cents / 100)));
}

function parseDollarsToCents(raw: string): number | undefined {
  const whole = /^\$?\s*([1-9]\d{0,2}(?:,\d{3}){1,2}|[1-9]\d{0,6})(?:\.0{0,2})?$/.exec(raw.trim())?.[1];
  return whole === undefined ? undefined : Number(whole.replaceAll(",", "")) * 100;
}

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

// spec/shared/careCircle.md, "Story: Invite and verify members of the senior's care circle"
function InviteCareCircleSection({ knownIds, invite }: { knownIds: readonly string[]; invite: CarePlatformSnapshot["pendingInvite"] }) {
  const { run } = useCarePlatformActions();
  const [inviteName, setInviteName] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [inviteRole, setInviteRole] = useState<ActorRole>("CaregiverEditor");
  return (
    <section aria-label="Invite to Care Circle" className="flex flex-col gap-3">
      <PageHeading level="section">Invite someone to help</PageHeading>
      {invite ? (
        <Panel role="status" className="flex flex-col gap-3">
          <PageText>Give this code to {invite.name}. They type it in the Grace Companion app on their phone.</PageText>
          <div className="select-text break-all text-title-sm leading-8 font-bold text-foreground">{invite.code}</div>
          <div>
            <Button variant="tinted" size="pill" onClick={() => void run((service) => service.dismissCircleInvite())}>Done</Button>
          </div>
        </Panel>
      ) : null}
      {refusal ? <Alert variant="caution">{refusal}</Alert> : null}
      <Panel className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="invite-member-name" className="text-body font-bold text-foreground">Name</label>
          <Input
            id="invite-member-name"
            placeholder="For example: Claire"
            value={inviteName}
            onChange={(event) => setInviteName(event.currentTarget.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Role for new helper">
          {inviteRoles.map((option) => {
            const selected = inviteRole === option.value;
            return (
              <Button
                key={option.value}
                role="radio"
                aria-checked={selected}
                variant="tinted"
                size="pill"
                className={selected ? "ring-2 ring-primary" : undefined}
                onClick={() => setInviteRole(option.value)}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
        <div>
          <Button
            variant="prominent"
            size="pill"
            data-story={'spec/shared/careCircle.md, "Story: Invite and verify members of the senior\'s care circle"'}
            data-quint="inviteMember"
            disabled={inviting || inviteName.trim() === ""}
            onClick={() => {
              const clean = inviteName.trim();
              const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "member";
              const memberId = knownIds.includes(slug) ? `${slug}-${knownIds.length + 1}` : slug;
              setInviting(true);
              void run((service) => service.inviteCircleMember(memberId, clean, inviteRole)).then(({ lastNotice }) => {
                setInviting(false);
                setRefusal(lastNotice);
                if (lastNotice === null) setInviteName("");
              });
            }}
          >
            Get an invite code
          </Button>
        </div>
      </Panel>
    </section>
  );
}

function SpendingLimitsSection({ helperName }: { helperName: string }) {
  const care = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [deliveryLimitDraft, setDeliveryLimitDraft] = useState<string | null>(null);
  const [servicesLimitDraft, setServicesLimitDraft] = useState<string | null>(null);
  const [askEveryTimeDraft, setAskEveryTimeDraft] = useState<boolean | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const deliveryDollars = deliveryLimitDraft ?? dollarsOf(care.deliveries.spendCapCents);
  const servicesDollars = servicesLimitDraft ?? dollarsOf(care.services.serviceCapCents);
  const deliveryCents = parseDollarsToCents(deliveryDollars);
  const servicesCents = parseDollarsToCents(servicesDollars);
  const askEveryTime = askEveryTimeDraft ?? (care.deliveries.askEveryTime && care.services.askEveryTime);
  return (
    <section aria-label="Spending limits" className="flex flex-col gap-3">
      <PageHeading level="section">Spending limits</PageHeading>
      {refusal ? <Alert variant="caution">{refusal}</Alert> : null}
      <Panel className="flex flex-col gap-4">
        <PageText>{`Rides: $${dollarsOf(care.rides.fareCapCents)}. Only ${helperName} can change this, in the Grace Companion app.`}</PageText>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="delivery-limit-input" className="text-body font-bold text-foreground">Delivery ($)</label>
            <Input
              id="delivery-limit-input"
              inputMode="numeric"
              value={deliveryDollars}
              onChange={(event) => setDeliveryLimitDraft(event.currentTarget.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="services-limit-input" className="text-body font-bold text-foreground">Home services ($)</label>
            <Input
              id="services-limit-input"
              inputMode="numeric"
              value={servicesDollars}
              onChange={(event) => setServicesLimitDraft(event.currentTarget.value)}
            />
          </div>
        </div>
        <SettingsSwitchRow
          title="Ask before every purchase"
          subtitle={`Check with ${helperName} before ordering deliveries or booking services.`}
          checked={askEveryTime}
          onCheckedChange={setAskEveryTimeDraft}
        />
        <div>
          <Button
            variant="prominent"
            size="pill"
            disabled={deliveryCents === undefined || servicesCents === undefined}
            onClick={() => {
              if (deliveryCents === undefined || servicesCents === undefined) return;
              void run((service) => service.updateSpendingLimits({ deliveryCents, servicesCents, askEveryTime })).then(({ lastNotice }) => {
                setRefusal(lastNotice);
                if (lastNotice !== null) return;
                setDeliveryLimitDraft(null);
                setServicesLimitDraft(null);
                setAskEveryTimeDraft(null);
              });
            }}
          >
            Save spending limits
          </Button>
        </div>
      </Panel>
    </section>
  );
}

function ActivityLogSection() {
  const care = useCarePlatform();
  const recentAuditEntries = [...care.auditLog.entries].reverse().slice(0, 10);
  return (
    <section aria-label="Activity log" className="flex flex-col gap-3">
      <PageHeading level="section">Activity log</PageHeading>
      {recentAuditEntries.length === 0 ? (
        <EmptyState title="No recent activity yet" />
      ) : (
        <div className="flex flex-col gap-2.5">
          {recentAuditEntries.map((entry) => (
            <ListRow
              key={entry.entrySeq}
              title={entry.actionCode.replace(/[._-]+/g, " ")}
              subtitle={`${entry.category} · #${entry.entrySeq}`}
              trailing={<SignalBadge tone={entry.resultKind === "AllowAudit" ? "ok" : "warn"} size="sm">{entry.resultKind === "AllowAudit" ? "Recorded" : "Blocked"}</SignalBadge>}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PeopleWhoHelpPage() {
  const care = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [confirmPermission, setConfirmPermission] = useState<{
    readonly id: string;
    readonly name: string;
    readonly permission: "view" | "control";
  } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<{ readonly id: string; readonly name: string } | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const changePerson = (change: (service: CarePlatform["Service"]) => Effect.Effect<CarePlatformSnapshot>) => void run(change).then(({ lastNotice }) => { setRefusal(lastNotice); });
  const { circle } = care;
  const remoteControlEnabled = care.remoteControlEnabled;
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
        {remoteControlEnabled
          ? "Choose who is in your Care Circle, whether they can see or control your screen, and your spending limits."
          : "Choose who is in your Care Circle and your spending limits."}
      </PageText>

      <Panel className="flex items-center justify-between gap-3">
        <div>
          <div className="text-body-lg font-bold text-foreground">Care plan</div>
          <div className="text-body text-muted-foreground">
            {carePlanName(circle.carePlan)}
          </div>
        </div>
        <SignalBadge tone="info" size="sm">
          {carePlanName(circle.carePlan)}
        </SignalBadge>
      </Panel>

      {refusal ? <Alert variant="caution">{refusal}</Alert> : null}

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
                  <div className="text-body text-muted-foreground">{roleLabel(role)}</div>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  {person.hasCompanion ? <SignalBadge tone="ok" size="sm">Connected</SignalBadge> : null}
                  {role !== "PrimaryCaregiver" ? (
                    <Button variant="tinted-warn" size="pill" onClick={() => setConfirmRevoke({ id, name: person.name })}>
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>

              {role !== "ConciergeAgent" && remoteControlEnabled ? (
                <div className="flex flex-col gap-3">
                  <SettingsSwitchRow
                    title="Can see my screen"
                    subtitle={`Let ${person.name} view your screen when you share it.`}
                    checked={person.canViewScreen}
                    data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"'
                    data-quint="setScreenView"
                    onCheckedChange={(on) => {
                      if (on) {
                        setConfirmPermission({ id, name: person.name, permission: "view" });
                      } else {
                        changePerson((service) => service.setCircleScreenView(id, false));
                      }
                    }}
                  />
                  <SettingsSwitchRow
                    title="Can control my screen"
                    subtitle={`Let ${person.name} tap or guide on your screen during a video call.`}
                    checked={person.canControlScreen}
                    data-story='spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"'
                    data-quint="setScreenControl"
                    onCheckedChange={(on) => {
                      if (on) {
                        setConfirmPermission({ id, name: person.name, permission: "control" });
                      } else {
                        changePerson((service) => service.setCircleScreenControl(id, false));
                      }
                    }}
                  />
                </div>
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
                subtitle={care.pendingInvite?.memberId === id ? roleLabel(role) : `${roleLabel(role)} · Remove and invite again to get a new code`}
                trailing={
                  <div className="flex items-center gap-2">
                    <SignalBadge tone="info" size="sm">Invited</SignalBadge>
                    <Button variant="tinted-warn" size="pill" onClick={() => setConfirmRevoke({ id, name: person.name })}>
                      Remove
                    </Button>
                  </div>
                }
              />
            ))}
          </div>
        </section>
      ) : null}

      <InviteCareCircleSection knownIds={circle.knownIds} invite={care.pendingInvite} />
      <SpendingLimitsSection helperName={helperName} />
      <ActivityLogSection />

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

      <Dialog open={confirmPermission !== null} onOpenChange={(open) => { if (!open) setConfirmPermission(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>
            {confirmPermission?.permission === "view"
              ? `Let ${confirmPermission.name} see your screen?`
              : `Let ${confirmPermission?.name} control your screen?`}
          </DialogTitle>
          <PageText tone="secondary">
            {confirmPermission?.permission === "view"
              ? `When you share your screen, ${confirmPermission.name} will be able to see it. Passwords, Documents, and these settings stay hidden, and you can tap Stop Sharing at any time.`
              : `During a video call, ${confirmPermission?.name} will be able to tap on your screen when you share it. Passwords, Documents, and these settings stay hidden, and you can tap Stop Sharing at any time.`}
          </PageText>
          <DialogActions>
            <Button
              variant="prominent"
              size="pill"
              onClick={() => {
                if (confirmPermission) {
                  const target = confirmPermission;
                  changePerson((service) => (target.permission === "view"
                    ? service.setCircleScreenView(target.id, true)
                    : service.setCircleScreenControl(target.id, true)));
                }
                setConfirmPermission(null);
              }}
            >
              Allow
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setConfirmPermission(null)}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmRevoke !== null} onOpenChange={(open) => { if (!open) setConfirmRevoke(null); }}>
        <DialogContent className="gap-4">
          <DialogTitle>Remove {confirmRevoke?.name ?? "this person"}?</DialogTitle>
          <PageText tone="secondary">
            {confirmRevoke ? `${confirmRevoke.name} will lose access to your Care Circle right away.` : ""}
          </PageText>
          <DialogActions>
            <Button
              variant="tinted-warn"
              size="pill"
              onClick={() => {
                if (confirmRevoke) {
                  changePerson((service) => service.revokeCircleMember(confirmRevoke.id));
                }
                setConfirmRevoke(null);
              }}
            >
              Remove
            </Button>
            <Button variant="tinted" size="pill" onClick={() => setConfirmRevoke(null)}>Cancel</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const localPiiBadge: Readonly<Record<PiiToggleRow, { readonly label: string; readonly tone: "ok" | "info" | "neutral" }>> = {
  PiiRowLoaded: { label: "Model loaded", tone: "ok" },
  PiiRowLoading: { label: "Loading model…", tone: "info" },
  PiiRowUnloading: { label: "Unloading model…", tone: "info" },
  PiiRowUnloaded: { label: "Model unloaded", tone: "neutral" },
  PiiRowUnavailable: { label: "Unavailable on this device", tone: "neutral" },
};

function RememberedSettingsPage({ preferences, preview }: { preferences: DisplayPreferences; preview: (settings: DisplayPreferences) => void }) {
  const runtime = useRuntime();
  const saved = useSavedDetails();
  const localPiiState = useLocalPii();
  const care = useCarePlatform();
  const { run } = useCarePlatformActions();
  const website = useWebsiteRequests();
  const { workspace, send } = useWorkspace();
  const piiShown = piiRow(localPiiState);
  const piiStatus = localPiiBadge[piiShown];
  const canHideDetails = piiShown !== "PiiRowUnavailable";
  const [nameInput, setNameInput] = useState("");
  const [confirmForgetAll, setConfirmForgetAll] = useState(false);
  const [confirmForgetFact, setConfirmForgetFact] = useState<PersonalFact | null>(null);
  const [forgottenFact, setForgottenFact] = useState<PersonalFact | null>(null);
  const leaveAfterLifetime = useLeaveAfterLifetime();

  const facts = saved.facts;
  const storedFacts = facts.filter((f) => f.status === "Stored");
  const proposedFacts = facts.filter((f) => f.proposed);
  const recentWebsites = workspace?.browser.recent ?? [];
  const clear = (confirmed: boolean) => {
    const event = { type: "answerClearBrowsingData", confirmed } as const;
    if (website.can(event)) void website.send(event);
  };

  const saveFactValue = (factKey: string, kind: PersonalFact["kind"], scope: string, value: string) => {
    void runtime.runPromise(
      Effect.flatMap(SavedDetailsService, (svc) =>
        Effect.flatMap(svc.get(), (current) => {
          const existing = current.facts.find((f) => f.factKey === factKey);
          const version = existing?.revision ?? 0;
          return Effect.flatMap(
            svc.propose({
              factKey,
              kind,
              scope,
              value,
              source: "FreshUserChoice",
              version,
            }),
            (proposed) =>
              proposed
                ? Effect.flatMap(svc.get(), (after) => {
                    const nextRev = after.facts.find((f) => f.factKey === factKey)?.revision ?? version + 1;
                    return svc.remember(factKey, nextRev);
                  })
                : Effect.succeed(false),
          );
        }),
      ),
    );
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
                {fact.status === "Stored" ? <div className="text-body text-muted-foreground">{`Saved now: ${fact.value}`}</div> : null}
              </div>
              <div className="flex gap-2.5">
                <Button data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="rememberDetail" data-tablet-only="true" variant="tinted" size="pill" onClick={() => void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.remember(fact.factKey, fact.revision)))}>
                  Keep
                </Button>
                <Button data-story='spec/app/savedDetails.md, "Story: See, change and delete what Grace remembers"' data-quint="declineDetail" variant="tinted" size="pill" onClick={() => void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.decline(fact.factKey, fact.revision)))}>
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
                subtitle={fact.scope ? `${fact.value} · ${fact.scope}` : fact.value}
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
          title="Recent websites"
          subtitle={recentWebsites.length === 0
            ? "No recent websites yet."
            : `${recentWebsites.length} recent ${recentWebsites.length === 1 ? "website" : "websites"}: ${recentWebsites.slice(0, 3).join(", ")}`}
          chevron={recentWebsites.length > 0}
          onClick={recentWebsites.length > 0 ? () => void send({ type: "visit", destination: "Browser" }) : undefined}
        />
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

      <section aria-label="Privacy on this tablet" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <PageHeading level="section">Privacy on this tablet</PageHeading>
          <SignalBadge tone={piiStatus.tone} size="sm">{piiStatus.label}</SignalBadge>
        </div>
        <SettingsSwitchRow
          title="Local PII redaction"
          subtitle={canHideDetails
            ? "Runs a small model on this tablet to hide names, emails, and addresses before asking Grace Cloud, then restores them in replies. Turn off to unload the model and free memory."
            : "This tablet can’t hide names, emails, and addresses, so Grace Cloud receives them as you say them."}
          checked={canHideDetails && preferences.localPiiRedaction}
          disabled={!canHideDetails}
          onCheckedChange={(localPiiRedaction) => preview({ ...preferences, localPiiRedaction })}
        />
        <PageText tone="secondary">
          Grace removes the passwords, card numbers, and codes it recognizes before asking Grace Cloud, even when this switch is off.
        </PageText>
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
                  const target = { ...confirmForgetFact };
                  setConfirmForgetFact(null);
                  setForgottenFact(target);
                  leaveAfterLifetime("Undo", () => setForgottenFact((shown) => shown === target ? null : shown));
                  void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.forget(target.factKey, target.revision)));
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
                void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.forgetAll()));
                if (care.savedDetails.facts.length > 0) void run((s) => s.forgetAllSavedDetails());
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
  if (view.meta.edition === "GraceOsTablet") return `Grace OS · ${version}`;
  if (view.meta.edition === "ManagedTablet") return `Grace tablet · ${version} · Managed tablet`;
  return `Grace tablet · ${version}`;
}

// spec/app/shell.md, "About this tablet says when updates were last checked only after the host checked"
function lastChecked(at: number | undefined, now: number): string {
  if (at === undefined) return "";
  const ago = dayOf(now) - dayOf(at);
  const day = ago === 0 ? "today" : ago === 1 ? "yesterday" : `on ${longDate(dayOf(at))}`;
  return `Last checked for updates ${day} at ${timeLabel(at)}.`;
}

// spec/app/updates.md, "Grace says up to date only after a check that finished"
function updateStatusSummary(view: UpdateView, now: number): string {
  const { status, busy } = view.machine;
  const target = view.meta.candidateVersionName;
  const checked = lastChecked(view.meta.lastCheckedAt, now);
  switch (status) {
    case "NotSetUp": return "Updates are not set up on this tablet.";
    case "NotChecked": return checked || "Grace has not checked for updates yet.";
    case "UpToDate": return `Everything is up to date. ${checked}`.trim();
    case "Checking": return "Checking for updates…";
    case "Available": return target ? `Update ${target} is available.` : "An update is available.";
    case "Downloading": return view.meta.downloadProgressPercent !== undefined ? `Downloading update (${view.meta.downloadProgressPercent}%)…` : "Downloading update…";
    case "ReadyToInstall": return busy ? "Update ready. It will wait until you finish what you're doing." : target ? `Update ${target} is ready to install.` : "Update is ready to install.";
    case "Installing": return "Installing update…";
    case "PermissionNeeded":
      return allowsSilentInstall(view.machine.authority, view.machine.installPermissionGranted)
        ? (busy ? "Update ready. It will wait until you finish what you're doing." : target ? `Update ${target} is ready to install.` : "Update is ready to install.")
        : "Allow Grace to install updates in Android settings.";
    case "Failed": return `${(view.meta.errorMessage ?? "Couldn't check for updates right now").replace(/\.$/, "")}. ${checked}`.trim();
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
  const installed = view.meta.osCurrentVersion ? `Grace OS ${view.meta.osCurrentVersion}. ` : "";
  switch (view.machine.osStatus) {
    case "OsNotSetUp": return `${installed}System updates are not set up on this tablet.`;
    case "OsNotChecked": return `${installed}Open the system updater to check.`;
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
  if (status === "NotSetUp") return null;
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
      <ListRow className="mt-6" title="Install update" subtitle={subtitle} data-story='spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"' data-quint="requestInstall"
        leading={<Download size={26} strokeWidth={2} aria-hidden />}
        onClick={() => run((service) => service.installUpdate())} />
    );
  }
  return (
    <ListRow className="mt-6" title="Check for updates" subtitle={authoritySubtitle(view)} data-story='spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"' data-quint="checkForUpdate"
      leading={<RefreshCw size={26} strokeWidth={2} aria-hidden />}
      onClick={() => run((service) => service.checkForUpdate())} />
  );
}

function SystemUpdateRow({ view }: { view: UpdateView }) {
  const runtime = useRuntime();
  if (!showsOsUpdates(view.machine.osImage)) return null;
  const { osStatus } = view.machine;
  const busy = osStatus === "OsChecking" || osStatus === "OsDownloading";
  return (
    <ListRow className="mt-4" title="System updates" subtitle={osUpdateSubtitle(view)} data-story='spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"' data-quint="checkOsUpdate"
      leading={busy ? <Spinner size="lg" aria-hidden /> : <ShieldCheck size={26} strokeWidth={2} aria-hidden />}
      onClick={busy || osStatus === "OsNotSetUp" ? undefined : () => { runtime.runFork(Effect.flatMap(Updates, (service) => service.checkOsUpdate())); }} />
  );
}

function AboutSettingsPage({ canRerunSetup }: { canRerunSetup: boolean }) {
  const runtime = useRuntime();
  const website = useWebsiteRequests();
  const updateView = useUpdates();
  const [now] = useState(() => Date.now());
  const clear = (confirmed: boolean) => {
    const event = { type: "answerClearBrowsingData", confirmed } as const;
    if (website.can(event)) void website.send(event);
  };
  return (
    <>
      <SettingsAbout device={deviceSummary(updateView)} status={updateStatusSummary(updateView, now)} />
      <UpdateControlRow view={updateView} />
      <SystemUpdateRow view={updateView} />
      {canRerunSetup && (
        <Button variant="tinted" size="pill" className="mt-4" onClick={() => void runtime.runPromise(Effect.flatMap(SetupOnboarding, (onboarding) => onboarding.runAgain()))}>
          Run set-up again
        </Button>
      )}
      <ListRow className="mt-6" title="Clear browsing data" leading={<Trash size={26} strokeWidth={2} aria-hidden />}
        onClick={() => { if (website.can({ type: "requestClearBrowsingData" })) void website.send({ type: "requestClearBrowsingData" }); }} />
      {website.requests?.clearing === "ClearFailed" && (
        <Alert variant="destructive" icon={<CircleAlert />} className="mt-4 flex items-center gap-4 text-body font-bold">
          <span className="flex-1">Your browsing data wasn’t cleared.</span>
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
  const waiting = wakeNotice(status.available, status.loading === true, status.busy === true);
  const wake: WakeState = waiting === "WakeNotOnThisTablet" ? "unavailable" : !preferences.wakeEnabled ? "off" :
    waiting === "WakeLoading" ? "loading" : waiting === "WakeMicrophoneBusy" ? "busy" : !status.permitted ? "noMicrophone" : status.saving ? "saving" : "on";
  const allowMicrophone = () => runtime.runFork(Effect.flatMap(SpeechActions, (speech) => speech.allowWakeMicrophone()));
  return <>
    <SettingsVoice data-story='spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"' data-quint="mayArmWake" speeds={speedOptions} speed={preferences.pace}
      onPlaySample={sampleAllowed ? () => void runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.sample(personName))) : undefined}
      onSpeedChange={(pace) => {
        if (pace === "Slower" || pace === "Normal" || pace === "Faster") preview({ ...preferences, pace });
      }}
      speaks={preferences.voiceOutput} onSpeaksChange={(voiceOutput) => preview({ ...preferences, voiceOutput })}
      wake={wake} onWakeChange={(wakeEnabled) => preview({ ...preferences, wakeEnabled })} onFixWake={allowMicrophone}
      renderReason={(words) => <span data-story='spec/app/wake.md, "Story: Call Grace from any app or while the screen sleeps"' data-quint="wakeNotice">{words}</span>} />
    <PageText className="mt-4">{voiceDisclosure}</PageText>
  </>;
}

/** @model spec/app/websiteRequests.md
 * @model spec/app/accounts.md
 * @model spec/app/updates.md */
export function Settings({ hostedAppointment, ...props }: Pick<ComponentProps<"div">, "inert" | "aria-hidden"> & { hostedAppointment?: HostedAppointment }) {
  const needing = useSettingsRowsNeedingYou();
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
    needsYou: [...(needing.account ? ["account" as const] : []), ...(needing.email ? ["email-calendar" as const] : []), ...(needing.remembered ? ["remembered" as const] : [])],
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
      {page === "AccountSettings" ? <GraceAccountSettings /> : page === "ShortcutsSettings" ? <HomeShortcutsSettingsPage /> : page === "TextSizeSettings" ? (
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
          {can(sleepDevice) && <Button data-story='spec/app/shell.md, "Story: Keep control through interruptions"' data-quint="sleep" variant="tinted" size="pill" className="mt-4" onClick={() => void send(sleepDevice)}>Show sleep screen</Button>}
        </>
      ) : page === "PeopleWhoHelpSettings" ? (
        <PeopleWhoHelpPage />
      ) : page === "RememberedSettings" ? (
        <RememberedSettingsPage preferences={preferences} preview={preview} />
      ) : page === "AboutSettings" ? (
        <AboutSettingsPage canRerunSetup={canRerunSetup} />
      ) : <EmptyState title="Nothing here yet." />}
    </SettingsApp>
  );
}
