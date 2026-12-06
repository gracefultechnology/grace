// spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"
import { Alert, Button, SignalBadge, withKeys } from "@repo/ui";
import { Cloud } from "lucide-react";
import {
  canConnectExternalSync,
  type CalendarRole,
  type ExternalProvider,
  type SharedCalendar,
} from "../../gen/companion__sharedCalendar.ts";
import { shallowEqual, useActionFeedback, useCalendarSelector } from "../useCompanion.ts";

const selectExternalSync = (calendar: SharedCalendar) => ({
  syncConnected: calendar.syncConnected,
  syncProvider: calendar.syncProvider,
  externalItems: calendar.externalItems,
});

function providerLabel(provider: ExternalProvider): string {
  switch (provider) {
    case "GoogleCal":
      return "Google Calendar";
    case "AppleIcloud":
      return "Apple iCloud";
    case "OutlookM365":
      return "Outlook";
    case "IcsFeed":
      return "Calendar Feed";
  }
}

export function ExternalSyncSection({
  calendar,
  author,
}: {
  readonly calendar: SharedCalendar;
  readonly author: CalendarRole | undefined;
}) {
  const { syncConnected, syncProvider, externalItems } = useCalendarSelector(selectExternalSync, shallowEqual);
  const { error, busy, run } = useActionFeedback();

  return (
    <section aria-label="External calendar sync" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Calendar Sync</h2>
        <SignalBadge tone={syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {syncConnected ? providerLabel(syncProvider) : "Not connected"}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!syncConnected && author !== undefined && canConnectExternalSync(calendar, "GoogleCal", "BothWays", author) ? (
        <div className="flex flex-wrap gap-2">
          {(["GoogleCal", "AppleIcloud", "OutlookM365", "IcsFeed"] as const).map((provider) => (
            <Button
              key={provider}
              variant="outline"
              size="sm"
              disabled={busy}
              className="min-h-11 rounded-full"
              onClick={() => void run((shell) => shell.connectExternalCalendar(provider, "BothWays"))}
            >
              Connect {providerLabel(provider)}
            </Button>
          ))}
        </div>
      ) : null}

      {externalItems.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {withKeys(externalItems, (ext) => `${ext.extId}-${ext.visibility}`).map(({ item: ext, key }) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">
                {ext.importedToShared ? "Shared calendar event" : "Personal caregiver event"}
              </span>
              <SignalBadge tone={ext.importedToShared ? "ok" : "lavender"} size="sm">
                {ext.importedToShared ? "Shared" : "Private Only"}
              </SignalBadge>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
