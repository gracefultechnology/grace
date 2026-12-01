// spec/companion/todayDigest.md, "Story: Follow the senior's daily rhythm without clinical diagnoses"; spec/companion/todayDigest.md, "Story: Monitor live tablet health and stuck-task alerts"
import { Alert, Button, Panel, SignalBadge } from "@repo/ui";
import {
  Activity,
  BatteryCharging,
  Clock,
  Pill,
  Sun,
  Utensils,
  Wifi,
} from "lucide-react";
import { resolvedSeniorLabel, type CompanionTab } from "../../gen/companion.ts";
import type { RhythmKind, StuckTaskKind, TodayDigest } from "../../gen/companion__todayDigest.ts";
import { areaConnected, formatMinuteOfDay } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { shallowEqual, useSession, useTodayDigestSelector } from "../useCompanion.ts";

const selectTodayView = (today: TodayDigest) => ({
  seniorName: today.seniorName,
  tabletReported: today.tabletReported,
  health: today.health,
  sharingEnabled: today.sharingEnabled,
  entries: today.entries,
});

export interface TodayTabProps {
  readonly onOpenTab: (tab: CompanionTab) => void;
}

function rhythmLabel(kind: Exclude<RhythmKind, "DiagnosticScore">): string {
  switch (kind) {
    case "WakeUp":
      return "Woke up";
    case "PillsLogged":
      return "Medications checked in";
    case "MealLogged":
      return "Meal logged";
    case "ActivityNote":
      return "Daily activity";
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

export function TodayTab({ onOpenTab }: TodayTabProps) {
  const session = useSession();
  const { seniorName, tabletReported, health, sharingEnabled, entries } = useTodayDigestSelector(selectTodayView, shallowEqual);

  const seniorLabel = resolvedSeniorLabel(seniorName);

  if (!areaConnected(session, "today")) {
    return (
      <div data-companion-tab="today" className="flex flex-col gap-4">
        <NotConnected />
      </div>
    );
  }

  return (
    <div data-companion-tab="today" className="flex flex-col gap-4">
      <section aria-label="Tablet status" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">{seniorLabel}&rsquo;s Tablet</h2>
          {tabletReported ? (
            <SignalBadge tone="signal" size="sm" dot>
              {health.wifi === "WifiConnected" ? "Online" : health.wifi === "WifiWeak" ? "Weak Wi-Fi" : "Offline"}
            </SignalBadge>
          ) : null}
        </div>

        {tabletReported ? (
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
        ) : (
          <Alert variant="info">No report from this tablet yet.</Alert>
        )}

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
            </div>
          </Alert>
        ) : null}
      </section>

      <section aria-label="Daily rhythm" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
        <h2 className="m-0 text-body font-bold text-foreground">Daily Rhythm</h2>

        {!sharingEnabled ? (
          <Alert variant="info">Activity timeline is hidden while {seniorLabel} paused sharing.</Alert>
        ) : entries.length === 0 ? (
          <Alert variant="info">No daily activity recorded for {seniorLabel} yet.</Alert>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {entries.map((entry) => entry.kind === "DiagnosticScore" ? null : (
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
    </div>
  );
}
