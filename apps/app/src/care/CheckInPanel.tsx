// spec/platform/wellnessAndEnrichment.md, "Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out"
import { Button, Panel, SignalBadge } from "@repo/ui";
import { Sparkles } from "lucide-react";
import type { CarePlatformSnapshot } from "../carePlatform.vibe";
import { type RunCareAction, shallowEqual, useCarePlatformSelector } from "../useApp.ts";

const MORNING_MOODS = ["Feeling Well", "A Little Tired", "Need Check-In"] as const;
const selectCheckIn = ({ wellness, morningMood }: CarePlatformSnapshot) => ({ wellness, morningMood });

export function CheckInPanel({ run }: { run: RunCareAction }) {
  const { wellness, morningMood } = useCarePlatformSelector(selectCheckIn, shallowEqual);
  const checkInAnswered = wellness.checkInStatus === "CheckInCompleted" && morningMood !== null;
  const canOfferCheckIn =
    !wellness.quietHoursActive &&
    !wellness.proactiveOptOut &&
    wellness.checkInStatus !== "CheckInPrompted" &&
    wellness.checkInStatus !== "CheckInSnoozed" &&
    wellness.checkInsToday < wellness.dailyCheckInCap;
  const canCompleteMorningCheckIn =
    wellness.checkInStatus === "CheckInPrompted" ||
    ((wellness.checkInStatus === "CheckInIdle" || wellness.checkInStatus === "CheckInCompleted") && canOfferCheckIn);
  const canSnoozeMorningCheckIn =
    wellness.checkInStatus === "CheckInPrompted" ||
    (wellness.checkInStatus === "CheckInIdle" && canOfferCheckIn);

  return (
    <Panel variant="white" className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-lead font-bold text-foreground">Morning Check-In</div>
        {(morningMood || wellness.checkInStatus === "CheckInSnoozed") && (
          <SignalBadge tone={wellness.checkInStatus === "CheckInCompleted" ? "ok" : "info"}>{morningMood ?? "Snoozed"}</SignalBadge>
        )}
      </div>
      <div className="text-control text-muted-foreground">No one else is told.</div>
      {!checkInAnswered && (
        <div className="flex flex-wrap gap-3">
          {MORNING_MOODS.map((mood) => (
            <Button key={mood} variant={morningMood === mood ? "prominent" : "capsule"} size="compact"
              disabled={!canCompleteMorningCheckIn}
              onClick={() => void run((care) => care.completeMorningCheckIn(mood))}>
              <Sparkles size={20} aria-hidden />{mood}
            </Button>
          ))}
          <Button variant="outline" size="compact" disabled={!canSnoozeMorningCheckIn} onClick={() => void run((care) => care.snoozeMorningCheckIn())}>
            Snooze Check-In
          </Button>
        </div>
      )}
    </Panel>
  );
}
