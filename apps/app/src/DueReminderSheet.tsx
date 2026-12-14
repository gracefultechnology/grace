// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
import { homePaused } from "@repo/shared";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, PageText, Panel, SignalBadge } from "@repo/ui";
import { AlarmClock, Bell, Check } from "lucide-react";
import { useMachine } from "../gen/app__notices.react.ts";
import { sheetShows } from "../gen/app__notices.ts";
import { reminderCanSnooze, reminderSubject } from "./care/reminders.ts";
import { OverPage } from "./PageLayer.tsx";
import { useCarePlatform, useCarePlatformActions, useRuntime } from "./useApp.ts";

export function DueReminderSheet() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();

  const { state } = useMachine(useRuntime());
  const sheet = state && sheetShows(state);
  const hazardActive = homePaused(snapshot.circle);
  const rideHereActive = snapshot.rides.rides.some((r) => r.phase === "CarHere");
  const inCall = snapshot.remote.phase === "Ringing" || snapshot.remote.phase === "Live";
  const due = snapshot.dueReminderId !== null
    ? snapshot.reminders.find((r) => r.id === snapshot.dueReminderId && r.outcome === "Reminded")
    : undefined;
  const open = !hazardActive && !rideHereActive && !inCall && due !== undefined && sheet?.tag === "ReminderSheet" && sheet.reminder === reminderSubject(due);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) void run((care) => care.dismissDueReminderSheet()); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-5">
        <div className="flex items-center gap-3 text-primary">
          <Bell size={30} strokeWidth={2.2} aria-hidden />
          <DialogTitle>{due?.title ?? "Reminder"}</DialogTitle>
        </div>

        {due ? (
          <Panel className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <SignalBadge tone="signal" size="sm">Due now</SignalBadge>
              <PageText tone="secondary">{due.timeLabel}</PageText>
            </div>
          </Panel>
        ) : null}

        <DialogActions className="flex-wrap">
          {due ? (
            <>
              <Button variant="prominent" size="pill" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="markDone" onClick={() => void run((care) => care.markReminderDone(due.id, "just now"))}>
                <Check size={22} aria-hidden />
                I did it
              </Button>
              {reminderCanSnooze(due) ? (
                <Button variant="tinted" size="pill" data-story='spec/app/calendar.md, "Story: See a reminder and choose what to do"' data-quint="snooze" onClick={() => void run((care) => care.snoozeReminderLater(due.id, "in 15 min"))}>
                  <AlarmClock size={22} aria-hidden />
                  Later
                </Button>
              ) : null}
              <Button variant="tinted" size="pill" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="skipReminder" onClick={() => void run((care) => care.skipReminderToday(due.id))}>
                Not today
              </Button>
            </>
          ) : null}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
