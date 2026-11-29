// spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/todayDigest.md, "Story: Monitor live tablet health and stuck-task alerts"
import { Alert, Button, Panel, SignalBadge, Switch } from "@repo/ui";
import {
  Activity,
  BatteryCharging,
  Clock,
  Pill,
  Sun,
  Utensils,
  Wifi,
} from "lucide-react";
import { canClearStuckTask, canSetSharingEnabled } from "../../gen/companion__todayDigest.ts";
import {
  resolvedSeniorLabel,
  type CompanionSnapshot,
  type CompanionTab,
  type RhythmKind,
  type StuckTaskKind,
  type TodayDigest,
} from "../companion.vibe";
import { formatMinuteOfDay } from "../companionTypes.ts";
import {
  shallowEqual,
  useActionFeedback,
  useCompanionSelector,
  useTodayDigestSelector,
} from "../useCompanion.ts";

const selectMedication = (snapshot: CompanionSnapshot) => snapshot.medication;
const selectTodayView = (today: TodayDigest) => ({
  seniorName: today.seniorName,
  health: today.health,
  sharingEnabled: today.sharingEnabled,
  entries: today.entries,
  canClearStuck: canClearStuckTask(today, "SeniorOwner"),
  canToggleSharing: canSetSharingEnabled(today, !today.sharingEnabled, "SeniorOwner"),
});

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

function doseStatusLabel(status: CompanionSnapshot["medication"]["doseStatus"]): string {
  switch (status) {
    case "DoseReminded":
      return "Due now";
    case "DoseSnoozed":
      return "Snoozed";
    case "DoseTaken":
      return "Taken";
    case "DoseMissedEscalated":
      return "Missed";
    case "DoseSkipped":
      return "Skipped";
    case "DosePending":
      return "Scheduled";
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
  const { error, run } = useActionFeedback();
  const medPending = med.doseStatus === "DoseReminded" || med.doseStatus === "DoseSnoozed";

  return (
    <section aria-label="Medications" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Medications</h2>
        <SignalBadge
          tone={med.doseStatus === "DoseTaken" ? "ok" : med.doseStatus === "DoseMissedEscalated" ? "destructive" : "signal"}
          size="sm"
        >
          {doseStatusLabel(med.doseStatus)}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <Panel variant="tinted" className="flex flex-wrap items-center justify-between gap-2 rounded-tile px-4 py-3">
        <div className="flex flex-col">
          <span className="text-control font-bold text-foreground">Lisinopril 10 mg</span>
          <span className="text-detail text-muted-foreground">
            {med.daysSupplyRemaining} days left · {med.refillsRemaining} refills left
          </span>
        </div>
        {med.caregiverMissedDoseAlerted ? (
          <SignalBadge tone="destructive" size="sm">
            Missed-dose alert sent
          </SignalBadge>
        ) : null}
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="prominent"
          size="md"
          disabled={!medPending}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.recordMedicationOutcome("taken"))}
        >
          Mark Taken
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!medPending || med.snoozeCount >= 2}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.recordMedicationOutcome("snooze"))}
        >
          Snooze
        </Button>
      </div>
    </section>
  );
}

export function TodayTab({ onOpenTab }: TodayTabProps) {
  const { seniorName, health, sharingEnabled, entries, canClearStuck, canToggleSharing } =
    useTodayDigestSelector(selectTodayView, shallowEqual);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);

  return (
    <div data-companion-tab="today" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <section aria-label="Tablet status" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">{seniorLabel}&rsquo;s Tablet</h2>
          <SignalBadge tone="signal" size="sm" dot>
            {health.wifi === "WifiConnected" ? "Online" : health.wifi === "WifiWeak" ? "Weak Wi-Fi" : "Offline"}
          </SignalBadge>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <BatteryCharging aria-hidden size={15} /> Battery
            </span>
            <span className="text-body font-bold text-foreground tabular-nums">{health.batteryPct}%</span>
          </Panel>
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <Wifi aria-hidden size={15} /> Network
            </span>
            <span className="text-control font-bold text-foreground">
              {health.wifi === "WifiConnected" ? "Strong" : health.wifi === "WifiWeak" ? "Weak" : "Offline"}
            </span>
          </Panel>
          <Panel variant="tinted" className="flex flex-col gap-1 rounded-tile px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-mark font-semibold text-muted-foreground">
              <Clock aria-hidden size={15} /> Seen
            </span>
            <span className="text-control font-bold text-foreground tabular-nums">{health.lastSeenMin}m ago</span>
          </Panel>
        </div>

        {health.stuckTask !== "NoStuckTask" ? (
          <Alert variant="warn" className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-control font-bold text-foreground">
                {stuckTaskText(health.stuckTask, seniorLabel)}
              </span>
              <SignalBadge tone="warn" size="sm">Needs help</SignalBadge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="prominent" size="md" className="min-h-11 rounded-full" onClick={() => onOpenTab("HelpScreenTab")}>
                Help on Screen
              </Button>
              <Button
                variant="outline"
                size="md"
                disabled={!canClearStuck}
                className="min-h-11 rounded-full"
                onClick={() => void run((shell) => shell.clearStuckTask())}
              >
                Dismiss
              </Button>
            </div>
          </Alert>
        ) : null}

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-tile bg-surface-subtle px-3.5 py-2">
          <span className="text-detail font-semibold text-foreground">Activity sharing</span>
          <Switch
            size="sm"
            aria-label="Activity sharing"
            checked={sharingEnabled}
            disabled={!canToggleSharing}
            onCheckedChange={(checked) => void run((shell) => shell.setSharingEnabled(checked))}
          />
        </label>
      </section>

      <section aria-label="Daily rhythm" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <h2 className="m-0 text-body font-bold text-foreground">Daily Rhythm</h2>

        {!sharingEnabled ? (
          <Alert variant="info">Activity timeline is hidden while {seniorLabel} paused sharing.</Alert>
        ) : entries.length === 0 ? (
          <Alert variant="info">No daily activity recorded for {seniorLabel} yet.</Alert>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {entries.map((entry) => (
              <li
                key={entry.seqNum}
                className="flex items-center justify-between gap-3 rounded-row border border-border bg-panel px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-tile bg-lavender-soft text-primary">
                    <RhythmIcon kind={entry.kind} />
                  </span>
                  <span className="text-control font-bold text-foreground">{rhythmLabel(entry.kind)}</span>
                </div>
                <span className="text-detail font-semibold text-muted-foreground tabular-nums">
                  {formatMinuteOfDay(entry.minuteOfDay)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MedicationAdherenceSection />
    </div>
  );
}
