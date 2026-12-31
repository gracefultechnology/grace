// spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"; spec/companion/notifications.md, "Story: Tell Susan when a reminder isn't answered"
import { Alert, Button, Input, Label, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { useState } from "react";
import type { CompanionNotifications } from "../../gen/companion__notifications.ts";
import { familyAlertsReason, formatLockScreenCopy } from "../companionTypes.ts";
import {
  useActionFeedback,
  useCalendarMeta,
  useNotificationPrefs,
  useNotificationsSelector,
  useSeniorLabel,
  useUiMetaState,
} from "../useCompanion.ts";

const selectNotifications = (notifications: CompanionNotifications) => notifications;

export function NotificationsSection() {
  const notifications = useNotificationsSelector(selectNotifications);
  const watching = notifications.watches.filter((watch) => !watch.answered && !watch.fired).length;
  const seniorLabel = useSeniorLabel();
  const uiMeta = useUiMetaState();
  const prefs = useNotificationPrefs();
  const { familyAlerts } = useCalendarMeta();
  const { error, busy, run } = useActionFeedback();
  const [fromDraft, setFromDraft] = useState<string | undefined>(undefined);
  const [toDraft, setToDraft] = useState<string | undefined>(undefined);

  const quietFrom = fromDraft ?? prefs.quietFrom;
  const quietTo = toDraft ?? prefs.quietTo;

  return (
    <section
      aria-label="Notifications"
      data-story='spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"'
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Notifications</h2>
        {notifications.heldPushes.length > 0 ? (
          <SignalBadge tone="info" size="sm">
            {notifications.heldPushes.length} held for quiet hours
          </SignalBadge>
        ) : null}
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!prefs.pushTokenRegistered ? (
        <Alert variant="caution">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>This phone isn&rsquo;t getting alerts.</span>
            <Button
              variant="outline"
              size="sm"
              loading={busy}
              disabled={busy}
              className="min-h-11 rounded-full"
              data-story={'spec/companion/index.md, "Story: Join Margaret\'s circle"'}
              onClick={() => void run((shell) => shell.turnOnNotifications())}
            >
              Turn on notifications
            </Button>
          </div>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-2">
        <SettingsSwitchRow
          title="Quiet hours"
          subtitle="Hold Needs you alerts until quiet hours end. Problems at home, her asks, and missed calls always come through."
          checked={prefs.quietOn}
          onCheckedChange={(checked) => void run((shell) => shell.setQuietHours(checked))}
        />
        <div className="grid grid-cols-1 gap-3 rounded-tile bg-surface-subtle p-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="quiet-hours-from">Quiet hours from</Label>
            <Input
              id="quiet-hours-from"
              type="time"
              value={quietFrom}
              onChange={(event) => setFromDraft(event.currentTarget.value)}
              className="h-12 px-4 text-detail"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="quiet-hours-to">Quiet hours to</Label>
            <Input
              id="quiet-hours-to"
              type="time"
              value={quietTo}
              onChange={(event) => setToDraft(event.currentTarget.value)}
              className="h-12 px-4 text-detail"
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              variant="outline"
              size="sm"
              loading={busy}
              disabled={busy}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.setQuietHoursWindow(quietFrom, quietTo))}
            >
              Save quiet hours
            </Button>
          </div>
        </div>
        <SettingsSwitchRow
          title="Missed reminders"
          subtitle={(familyAlerts === "AlertsTurnedOff" ? undefined : familyAlertsReason(familyAlerts)) ?? "Tell you when she hasn't answered a watched reminder"}
          checked={notifications.missedRemindersOn}
          onCheckedChange={(checked) => void run((shell) => shell.setMissedReminders(checked))}
        />
        <SettingsSwitchRow
          title="Ride and delivery updates"
          subtitle="Send push alerts in addition to Home's Now card"
          checked={notifications.rideUpdatesOn}
          onCheckedChange={(checked) => void run((shell) => shell.setRideUpdates(checked))}
        />
      </div>

      {watching > 0 ? (
        <p className="m-0 text-detail text-muted-foreground">
          Watching {watching} reminder{watching === 1 ? "" : "s"}.
        </p>
      ) : null}

      {notifications.queuedPushes.length > 0 ? (
        <div
          className="flex flex-col gap-1.5"
          data-lock-screen-preview="true"
          data-story='spec/companion/notifications.md, "Story: Get a push only when something needs me, and never her private details"'
          data-quint="payloadFor"
        >
          <span className="text-detail font-bold text-foreground">Lock-screen preview</span>
          {notifications.queuedPushes.map((push) => (
            <div
              key={push.eventId}
              data-push-id={push.eventId}
              className="rounded-tile bg-surface-subtle px-3.5 py-2 text-detail font-semibold text-foreground"
            >
              {formatLockScreenCopy(push.category, push.atMin, seniorLabel)}
            </div>
          ))}
        </div>
      ) : null}

      {notifications.deviceUnlocked && uiMeta.unlockedAlertDetail ? (
        <Alert variant="info">{uiMeta.unlockedAlertDetail}</Alert>
      ) : null}
    </section>
  );
}
