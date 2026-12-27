// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, PageText, Panel, SignalBadge } from "@repo/ui";
import type { Effect } from "effect";
import { AlarmClock, Bell, Check, ExternalLink } from "lucide-react";
import { useState } from "react";
import { opensFrom } from "../gen/app__intents.ts";
import { useMachine } from "../gen/app__notices.react.ts";
import { useLaterThings } from "./useLaterThings.ts";
import type { CarePlatform, CarePlatformSnapshot } from "./carePlatform.vibe";
import { reminderOnSheet } from "./care/dueSheet.ts";
import { reminderCanSnooze, reminderSubject } from "./care/reminders.ts";
import { OverPage } from "./PageLayer.tsx";
import { useCarePlatform, useCarePlatformActions, useRuntime } from "./useApp.ts";

export function DueReminderSheet() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const [failed, setFailed] = useState<{ subject: string; notice: string } | null>(null);

  const { state } = useMachine(useRuntime());
  const due = state && reminderOnSheet(snapshot, state);
  const open = due !== undefined;
  const later = useLaterThings();
  const kept = due && later.state && opensFrom(later.state, due.id) ? later.state.things.find((thing) => thing.reminder === due.id) : undefined;

  // spec/app/calendar.md, "An answer or change made while the household can't be reached waits on the tablet and counts once"
  const answer = (action: (care: CarePlatform["Service"]) => Effect.Effect<CarePlatformSnapshot>) => {
    if (!due) return;
    const subject = reminderSubject(due);
    void run(action).then(({ lastNotice }) => { setFailed(lastNotice ? { subject, notice: lastNotice } : null); });
  };
  const notice = due && failed?.subject === reminderSubject(due) ? failed.notice : undefined;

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
        {notice ? <Alert variant="caution">{notice}. Please tap it again.</Alert> : null}
        {kept && later.failed ? <Alert variant="caution">{later.failed}</Alert> : null}

        <DialogActions className="flex-wrap">
          {due ? (
            <>
              <Button variant="prominent" size="pill" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="markDone" onClick={() => answer((care) => care.markReminderDone(due.id, "just now"))}>
                <Check size={22} aria-hidden />
                I did it
              </Button>
              {kept ? (
                <Button variant="tinted" size="pill" data-story='spec/app/intents.md, "Story: Come back to something I asked for"' data-quint="openThing" onClick={() => later.open(kept.id)}>
                  <ExternalLink size={22} aria-hidden />
                  Open {URL.parse(kept.site)?.host || kept.site}
                </Button>
              ) : null}
              {reminderCanSnooze(due) ? (
                <Button variant="tinted" size="pill" data-story='spec/app/calendar.md, "Story: See a reminder and choose what to do"' data-quint="snooze" onClick={() => answer((care) => care.snoozeReminderLater(due.id, "in 15 min"))}>
                  <AlarmClock size={22} aria-hidden />
                  Later
                </Button>
              ) : null}
              <Button variant="tinted" size="pill" data-story='spec/app/calendar.md, "Story: Be reminded at the time and say I did it"' data-quint="skipReminder" onClick={() => answer((care) => care.skipReminderToday(due.id))}>
                Not today
              </Button>
            </>
          ) : null}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
