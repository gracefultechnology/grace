// spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/todayDigest.md, "Story: Monitor live tablet health and stuck-task alerts"; spec/companion/notifications.md, "Story: Route four alert tiers with zero marketing spam and zero PHI on push relays"
import { Alert, Button, Panel, SignalBadge, Switch } from "@repo/ui";
import {
  Activity,
  BatteryCharging,
  Bell,
  Clock,
  Lock,
  Pill,
  ShieldCheck,
  Sun,
  Unlock,
  Utensils,
  Wifi,
} from "lucide-react";
import {
  resolvedSeniorLabel,
  type CompanionSnapshot,
  type CompanionTab,
  type RhythmKind,
  type StuckTaskKind,
} from "../companion.vibe";
import { formatMinuteOfDay } from "../companionTypes.ts";
import {
  useCompanionAction,
  useCompanionSelector,
  useNotifications,
  useTodayDigest,
} from "../useCompanion.ts";

const selectMedication = (snapshot: CompanionSnapshot) => snapshot.medication;

export interface TodayTabProps {
  readonly onOpenTab: (tab: CompanionTab) => void;
}

function rhythmLabel(kind: RhythmKind): string {
  switch (kind) {
    case "WakeUp":
      return "Woke up";
    case "PillsLogged":
      return "Medications checked in";
    case "MealLogged":
      return "Meal logged";
    case "ActivityNote":
      return "Daily activity";
    case "DiagnosticScore":
      return "Wellness check";
  }
}

function stuckTaskText(stuckTask: StuckTaskKind, seniorLabel: string): string {
  switch (stuckTask) {
    case "StuckWebsitePrompt":
      return `${seniorLabel} paused on a website prompt`;
    case "StuckSignIn":
      return `${seniorLabel} paused on a sign-in screen`;
    case "StuckPaymentReview":
      return `${seniorLabel} paused on a payment review`;
    case "NoStuckTask":
      return "No active prompts";
  }
}

function RhythmIcon({ kind }: { readonly kind: RhythmKind }) {
  switch (kind) {
    case "WakeUp":
      return <Sun aria-hidden size={18} strokeWidth={2.2} />;
    case "PillsLogged":
      return <Pill aria-hidden size={18} strokeWidth={2.2} />;
    case "MealLogged":
      return <Utensils aria-hidden size={18} strokeWidth={2.2} />;
    default:
      return <Activity aria-hidden size={18} strokeWidth={2.2} />;
  }
}

function MedicationAdherenceSection() {
  const med = useCompanionSelector(selectMedication);
  const runAction = useCompanionAction();
  const medPending = med.doseStatus === "DoseReminded" || med.doseStatus === "DoseSnoozed";

  return (
    <section aria-label="Medication adherence" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Medication Adherence</h2>
        <SignalBadge
          tone={med.doseStatus === "DoseTaken" ? "ok" : med.doseStatus === "DoseMissedEscalated" ? "destructive" : "signal"}
          size="sm"
        >
          {med.doseStatus}
        </SignalBadge>
      </div>

      <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
        <div className="flex flex-col">
          <span className="text-control font-bold text-foreground">Lisinopril 10 MG · RxCUI {med.rxCui}</span>
          <span className="text-detail text-muted-foreground">
            {med.daysSupplyRemaining} days left · {med.refillsRemaining} refills remaining
          </span>
        </div>
        {med.caregiverMissedDoseAlerted ? (
          <SignalBadge tone="destructive" size="sm">
            Missed-Dose Alert Sent
          </SignalBadge>
        ) : null}
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="prominent"
          size="md"
          disabled={!medPending}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.recordMedicationOutcome("taken"))}
        >
          Mark Taken
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!medPending || med.snoozeCount >= 2}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.recordMedicationOutcome("snooze"))}
        >
          Snooze
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!medPending}
          className="min-h-11 rounded-full border-destructive/35 text-destructive"
          onClick={() => void runAction((shell) => shell.recordMedicationOutcome("missed"))}
        >
          Trigger Missed-Dose Alert
        </Button>
      </div>
    </section>
  );
}

function LockScreenPreviewSection() {
  const { state: notifications, can: canNotify } = useNotifications();
  const runAction = useCompanionAction();
  const latestPush = notifications.queuedPushes[notifications.queuedPushes.length - 1];
  const canToggleQuiet = canNotify({ type: "setQuietHours", quiet: !notifications.quietHoursActive }, "CompanionUser");
  const canToggleUnlock = canNotify({ type: "setDeviceUnlocked", unlocked: !notifications.deviceUnlocked }, "DeviceLockHost");
  const canFetchDetail = canNotify({ type: "fetchUnlockedDetail" }, "CompanionUser");
  const canSendLogistics = canNotify(
    {
      type: "sendAlertPush",
      eventId: "ev-logistics",
      tier: "LogisticsUpdate",
      source: "ConciergeUpdate",
      phiSnippet: "Concierge order update stored in enclave",
    },
    "EnclaveNotifier",
  );
  const canSendCare = canNotify(
    {
      type: "sendAlertPush",
      eventId: "ev-care",
      tier: "ClinicalAlert",
      source: "HealthNotice",
      phiSnippet: "Care check-in stored in enclave",
    },
    "EnclaveNotifier",
  );

  return (
    <section aria-label="Zero-PHI push lock-screen preview" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Lock-Screen Push Preview</h2>
        <SignalBadge tone="info" size="sm" icon={<Bell size={14} />}>
          Zero PHI Relay
        </SignalBadge>
      </div>

      {latestPush ? (
        <div
          data-lock-screen-preview
          className="flex flex-col gap-2 rounded-tile border border-espresso/25 bg-surface-subtle p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-control font-bold text-foreground">Grace Companion</span>
            <SignalBadge tone={latestPush.criticalFlag ? "destructive" : "info"} size="sm">
              {latestPush.channel}
            </SignalBadge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-detail font-medium text-foreground">
            <span>Event: {latestPush.eventId}</span>
            <span>Category: {latestPush.category}</span>
          </div>
          <span className="text-mark font-semibold text-muted-foreground">
            {notifications.deviceUnlocked
              ? `Unlocked · Enclave details fetched (${notifications.unlockedDetailCount})`
              : "Locked · Open app to read enclave detail"}
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-tile bg-surface-subtle px-3 py-2">
          <span className="text-detail font-semibold text-foreground">Quiet hours</span>
          <Switch
            size="sm"
            aria-label="Quiet hours"
            checked={notifications.quietHoursActive}
            disabled={!canToggleQuiet}
            onCheckedChange={(checked) => void runAction((shell) => shell.setQuietHours(checked))}
          />
        </label>
        <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-tile bg-surface-subtle px-3 py-2">
          <span className="flex items-center gap-1.5 text-detail font-semibold text-foreground">
            {notifications.deviceUnlocked ? <Unlock aria-hidden size={15} /> : <Lock aria-hidden size={15} />}
            Unlocked
          </span>
          <Switch
            size="sm"
            aria-label="Device unlocked"
            checked={notifications.deviceUnlocked}
            disabled={!canToggleUnlock}
            onCheckedChange={(checked) => void runAction((shell) => shell.setDeviceUnlocked(checked))}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="md"
          disabled={!canSendCare}
          className="min-h-11 rounded-full"
          onClick={() =>
            void runAction((shell) =>
              shell.sendZeroPhiPush("ClinicalAlert", "HealthNotice", "ev-care", "Care update held in enclave"),
            )
          }
        >
          Send Care Push
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canSendLogistics}
          className="min-h-11 rounded-full"
          onClick={() =>
            void runAction((shell) =>
              shell.sendZeroPhiPush("LogisticsUpdate", "ConciergeUpdate", "ev-ride", "Ride update held in enclave"),
            )
          }
        >
          Send Logistics Push
        </Button>
        <Button
          variant="prominent"
          size="md"
          disabled={!canFetchDetail}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.fetchUnlockedAlertDetail())}
        >
          Fetch Enclave Detail
        </Button>
      </div>
    </section>
  );
}

export function TodayTab({ onOpenTab }: TodayTabProps) {
  const { state: today, can: canToday } = useTodayDigest();
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const canLogMeal = canToday({ type: "recordRhythm", kind: "MealLogged", level: "SummaryOnly", minuteOfDay: 780 }, "TabletHost");
  const canLogActivity = canToday({ type: "recordRhythm", kind: "ActivityNote", level: "SummaryOnly", minuteOfDay: 900 }, "TabletHost");
  const canClearStuck = canToday({ type: "clearStuckTask" }, "SeniorOwner");
  const canToggleSharing = canToday({ type: "setSharingEnabled", allowSharing: !today.sharingEnabled }, "SeniorOwner");

  return (
    <div data-companion-tab="today" className="flex flex-col gap-4">
      <section aria-label="Live tablet status" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">{seniorLabel}&rsquo;s Tablet</h2>
          <SignalBadge tone="signal" size="sm" dot>
            {today.health.wifi === "WifiConnected" ? "Online" : today.health.wifi === "WifiWeak" ? "Weak Wi-Fi" : "Offline"}
          </SignalBadge>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <BatteryCharging aria-hidden size={15} /> Battery
            </span>
            <span className="text-body font-bold text-foreground tabular-nums">{today.health.batteryPct}%</span>
          </Panel>
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <Wifi aria-hidden size={15} /> Network
            </span>
            <span className="text-control font-bold text-foreground">
              {today.health.wifi === "WifiConnected" ? "Strong" : today.health.wifi === "WifiWeak" ? "Weak" : "Offline"}
            </span>
          </Panel>
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <Clock aria-hidden size={15} /> Seen
            </span>
            <span className="text-control font-bold text-foreground tabular-nums">{today.health.lastSeenMin}m ago</span>
          </Panel>
        </div>

        {today.health.stuckTask !== "NoStuckTask" ? (
          <Alert variant="warn" className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-control font-bold text-foreground">
                {stuckTaskText(today.health.stuckTask, seniorLabel)}
              </span>
              <SignalBadge tone="warn" size="sm">Stuck Alert</SignalBadge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="prominent" size="md" className="min-h-11 rounded-full" onClick={() => onOpenTab("HelpScreenTab")}>
                Offer Remote Help
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={!canClearStuck}
                className="min-h-11 rounded-full"
                onClick={() => void runAction((shell) => shell.clearStuckTask())}
              >
                Mark Resolved
              </Button>
            </div>
          </Alert>
        ) : null}

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-tile bg-surface-subtle px-3.5 py-2">
          <span className="text-detail font-semibold text-foreground">Activity sharing</span>
          <Switch
            size="sm"
            aria-label="Activity sharing"
            checked={today.sharingEnabled}
            disabled={!canToggleSharing}
            onCheckedChange={(checked) => void runAction((shell) => shell.setSharingEnabled(checked))}
          />
        </label>
      </section>

      <section aria-label="Grace daily digest" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">Daily Rhythm</h2>
          <SignalBadge tone="ok" size="sm" icon={<ShieldCheck size={14} />}>
            General Wellness
          </SignalBadge>
        </div>

        {!today.sharingEnabled ? (
          <Alert variant="info">Activity timeline hidden while {seniorLabel} paused sharing.</Alert>
        ) : today.entries.length === 0 ? (
          <Alert variant="info">No wellness entries recorded for {seniorLabel} yet.</Alert>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {today.entries.map((entry) => (
              <li
                key={entry.seqNum}
                className="flex items-center justify-between gap-3 rounded-row border border-border bg-panel px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-tile bg-lavender-soft text-primary">
                    <RhythmIcon kind={entry.kind} />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-control font-bold text-foreground">{rhythmLabel(entry.kind)}</span>
                    <span className="text-mark font-medium text-muted-foreground">{entry.level}</span>
                  </div>
                </div>
                <span className="text-detail font-semibold text-muted-foreground tabular-nums">
                  {formatMinuteOfDay(entry.minuteOfDay)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="md"
            disabled={!canLogMeal}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.recordWellnessEntry("MealLogged", "SummaryOnly", 780))}
          >
            Log Meal
          </Button>
          <Button
            variant="outline"
            size="md"
            disabled={!canLogActivity}
            className="min-h-11 rounded-full"
            onClick={() => void runAction((shell) => shell.recordWellnessEntry("ActivityNote", "SummaryOnly", 900))}
          >
            Log Walk
          </Button>
        </div>
      </section>

      <MedicationAdherenceSection />
      <LockScreenPreviewSection />
    </div>
  );
}
