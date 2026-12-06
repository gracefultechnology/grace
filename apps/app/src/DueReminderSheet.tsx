// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
import { homePaused } from "@repo/shared";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, PageText, Panel, SignalBadge } from "@repo/ui";
import { AlarmClock, Bell, Check, Pill } from "lucide-react";
import { reminderCanSnooze, reminderCategoryLabel } from "./care/reminders.ts";
import { OverPage } from "./PageLayer.tsx";
import { useCarePlatform, useCarePlatformActions } from "./useApp.ts";

export function DueReminderSheet() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();

  const hazardActive = homePaused(snapshot.circle);
  const rideHereActive = snapshot.rides.rides.some((r) => r.phase === "CarHere");
  const inCall = snapshot.remote.phase === "Ringing" || snapshot.remote.phase === "Live";
  const due = snapshot.dueReminderId !== null
    ? snapshot.reminders.find((r) => r.id === snapshot.dueReminderId && r.outcome === "Reminded")
    : undefined;
  const open = !hazardActive && !rideHereActive && !inCall && due !== undefined;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) void run((care) => care.dismissDueReminderSheet()); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-5">
        <div className="flex items-center gap-3 text-primary">
          {due?.category === "Medicine" ? <Pill size={30} strokeWidth={2.2} aria-hidden /> : <Bell size={30} strokeWidth={2.2} aria-hidden />}
          <DialogTitle>{due?.title ?? "Reminder"}</DialogTitle>
        </div>

        {due ? (
          <Panel className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <SignalBadge tone="signal" size="sm">Due now</SignalBadge>
              <PageText tone="secondary">{reminderCategoryLabel(due.category)} · {due.timeLabel}</PageText>
            </div>
            {due.medIds.length > 0 ? (
              <PageText>
                {snapshot.medicines.meds
                  .filter((m) => due.medIds.includes(m.medId))
                  .map((m) => m.name)
                  .join(", ") || "Scheduled medicine"}
              </PageText>
            ) : null}
          </Panel>
        ) : null}

        <DialogActions className="flex-wrap">
          {due ? (
            <>
              <Button variant="prominent" size="pill" onClick={() => void run((care) => care.markReminderDone(due.id, "just now"))}>
                <Check size={22} aria-hidden />
                I did it
              </Button>
              {reminderCanSnooze(due) ? (
                <Button variant="tinted" size="pill" onClick={() => void run((care) => care.snoozeReminderLater(due.id, "in 15 min"))}>
                  <AlarmClock size={22} aria-hidden />
                  Later
                </Button>
              ) : null}
              <Button variant="tinted" size="pill" onClick={() => void run((care) => care.skipReminderToday(due.id))}>
                Not today
              </Button>
            </>
          ) : null}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
