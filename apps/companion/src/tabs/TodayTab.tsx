// spec/companion/todayDigest.md, "Story: See Margaret's day: her reminders and appointments, and how each went"; spec/companion/todayDigest.md, "Story: See at a glance whether Margaret is OK"; spec/companion/todayDigest.md, "Story: See first what needs me, and what is happening now"
import { Alert } from "@repo/ui";
import { CalendarDays, Pill } from "lucide-react";
import { resolvedSeniorLabel } from "../../gen/companion.ts";
import type { OutcomeWord } from "../../gen/app__calendar.ts";
import {
  heroLine,
  needsShown,
  nothingNeedsYou,
  shownWord,
  showsBatteryLow,
  type NeedKind,
  type NowKind,
  type StuckTaskKind,
  type TodayDigest,
} from "../../gen/companion__todayDigest.ts";
import { areaConnected, formatMinuteOfDay } from "../companionTypes.ts";
import { NotConnected } from "../NotConnected.tsx";
import { useSession, useTodayDigestSelector } from "../useCompanion.ts";

const selectToday = (today: TodayDigest) => today;

function outcomeText(word: OutcomeWord, minuteOfDay: number): string {
  switch (word) {
    case "AtItsTime":
      return formatMinuteOfDay(minuteOfDay);
    case "DueNow":
    case "AskingNow":
      return "Asking now";
    case "AsksAgainAt":
      return "Asks again soon";
    case "DoneAt":
      return "Done";
    case "DoneSusanMarkedIt":
    case "DoneYouMarkedIt":
      return "Done · you marked it";
    case "SkippedToday":
      return "Skipped today";
    case "NotDoneYet":
    case "NotMarkedDone":
      return "Not marked done";
    case "NotKnownOffline":
      return "Not known · tablet offline";
  }
}

function stuckText(stuckTask: StuckTaskKind): string {
  switch (stuckTask) {
    case "StuckWebsitePrompt":
      return "Stuck on a website";
    case "StuckSignIn":
      return "Stuck on a sign-in page";
    case "StuckPaymentReview":
      return "Stuck on a payment page";
    case "NoStuckTask":
      return "";
  }
}

function needText(kind: NeedKind, label: string, today: TodayDigest): string {
  switch (kind) {
    case "HazardNeed":
      return `${label} reported a problem at home`;
    case "SheAskedNeed":
      return `${label} asked for help`;
    case "MissedCallNeed":
      return `You missed ${label}'s call`;
    case "MissedReminderNeed":
      return `${label} missed a reminder`;
    case "CoSignNeed":
      return "Needs your OK";
    case "StuckNeed":
      return stuckText(today.health.stuckTask);
  }
}

function nowText(kind: NowKind): string {
  switch (kind) {
    case "RideOnItsWay":
      return "A ride is on its way";
    case "DeliveryArriving":
      return "A delivery is arriving";
    case "VisitUnderway":
      return "A visit is going on";
    case "NothingNow":
      return "";
  }
}

function topLine(today: TodayDigest): string {
  switch (heroLine(today)) {
    case "HeroNotYetHeard":
      return "No report from her tablet yet";
    case "HeroOfflineSince":
      return `Offline since ${formatMinuteOfDay(today.health.lastSeenMin)} · nothing after that is known`;
    case "HeroOnCall":
      return "On a call";
    case "HeroTalkedToGrace":
      return `Talked to Grace at ${formatMinuteOfDay(today.health.lastGraceTalkMin)}`;
  }
}

export function TodayTab() {
  const session = useSession();
  const today = useTodayDigestSelector(selectToday);
  const label = resolvedSeniorLabel("", today.seniorName);

  if (!areaConnected(session, "today")) {
    return (
      <div data-companion-tab="today" className="flex flex-col gap-4">
        <NotConnected />
      </div>
    );
  }

  const needs = needsShown(today);

  return (
    <div data-companion-tab="today" className="flex flex-col gap-6">
      <section aria-label={label} className="flex flex-col gap-1">
        <h2 className="m-0 text-title-sm font-bold text-foreground">{label}</h2>
        <p className="m-0 text-detail text-muted-foreground">
          {topLine(today)}
          {showsBatteryLow(today) ? " · Battery low" : ""}
        </p>
      </section>

      <section aria-label="Needs you" className="flex flex-col gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Needs you</h2>
        {nothingNeedsYou(today) ? (
          <p className="m-0 text-detail text-muted-foreground">Nothing needs you</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {needs.map((need) => (
              <li
                key={`${need.kind}-${need.refId}-${need.seq}`}
                className="flex items-center justify-between gap-3 rounded-row border border-border bg-card px-4 py-3"
              >
                <span className="text-control font-bold text-foreground">{needText(need.kind, label, today)}</span>
                <span className="text-detail text-muted-foreground tabular-nums">{formatMinuteOfDay(need.sinceMin)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {today.now.nowKind !== "NothingNow" ? (
        <section aria-label="Now" className="rounded-card border border-border bg-card px-4 py-3">
          <span className="text-control font-bold text-foreground">{nowText(today.now.nowKind)}</span>
        </section>
      ) : null}

      <section aria-label="Today" className="flex flex-col gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Today</h2>
        {!today.sharingEnabled ? (
          <Alert variant="info">{label} paused sharing her day.</Alert>
        ) : today.entries.length === 0 ? (
          <p className="m-0 text-detail text-muted-foreground">Nothing on today</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {today.entries.map((entry) => (
              <li
                key={entry.seqNum}
                className="flex items-center justify-between gap-3 rounded-row border border-border bg-card px-4 py-3"
              >
                <span className="flex items-center gap-3 text-control font-bold text-foreground">
                  {entry.kind === "ReminderItem" ? (
                    <Pill aria-hidden size={18} strokeWidth={2.2} />
                  ) : (
                    <CalendarDays aria-hidden size={18} strokeWidth={2.2} />
                  )}
                  {entry.kind === "ReminderItem" ? "Reminder" : "Appointment"}
                </span>
                <span className="text-detail text-muted-foreground tabular-nums">
                  {entry.kind === "ReminderItem"
                    ? outcomeText(shownWord(today, entry), entry.minuteOfDay)
                    : formatMinuteOfDay(entry.minuteOfDay)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
