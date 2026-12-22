// spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"
import {
  Alert,
  Button,
  Input,
  Label,
  SegmentedControl,
  SignalBadge,
  withKeys,
  type SegmentedOption,
} from "@repo/ui";
import { Exit } from "effect";
import { Cloud } from "lucide-react";
import { useState } from "react";
import {
  canConnectExternalSync,
  canSyncExternalItem,
  type CalendarRole,
  type ExternalProvider,
  type ExternalVisibility,
  type SharedCalendar,
  type SyncDirection,
} from "../../gen/companion__sharedCalendar.ts";
import { EDITOR_ROLES, roleIn } from "../companionTypes.ts";
import { selectWhole, useActionFeedback, useCalendarSelector, useSession } from "../useCompanion.ts";

const SYNC_DIRECTION_OPTIONS: SegmentedOption[] = [
  { value: "BothWays", label: "Both ways" },
  { value: "IntoDayOnly", label: "Into day only" },
  { value: "OutToProviderOnly", label: "Out only" },
];

const VISIBILITY_OPTIONS: SegmentedOption[] = [
  { value: "CaregiverPersonal", label: "Private" },
  { value: "SharedWithSenior", label: "Shared" },
];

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
  calendar: calendarProp,
  author: authorProp,
}: {
  readonly calendar?: SharedCalendar;
  readonly author?: CalendarRole | undefined;
} = {}) {
  const session = useSession();
  const calendarFromStore = useCalendarSelector(selectWhole);
  const calendar = calendarProp ?? calendarFromStore;
  const author: CalendarRole | undefined = authorProp ?? roleIn(session, "calendar", EDITOR_ROLES);
  const { error, busy, run } = useActionFeedback();
  const [direction, setDirection] = useState<SyncDirection>("BothWays");
  const [extId, setExtId] = useState("");
  const [visibility, setVisibility] = useState<ExternalVisibility>("CaregiverPersonal");

  return (
    <section
      aria-label="External calendar sync"
      data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"'
      className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Calendar Sync</h2>
        <SignalBadge tone={calendar.syncConnected ? "ok" : "neutral"} size="sm" icon={<Cloud size={14} />}>
          {calendar.syncConnected ? providerLabel(calendar.syncProvider) : "Not connected"}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {!calendar.syncConnected && author !== undefined && canConnectExternalSync(calendar, "GoogleCal", direction, author) ? (
        <div className="flex flex-col gap-3">
          <SegmentedControl
            aria-label="Sync direction"
            size="sm"
            value={direction}
            onValueChange={(next) => {
              if (next === "BothWays" || next === "IntoDayOnly" || next === "OutToProviderOnly") {
                setDirection(next);
              }
            }}
            options={SYNC_DIRECTION_OPTIONS}
          />
          <div className="flex flex-wrap gap-2">
            {(["GoogleCal", "AppleIcloud", "OutlookM365", "IcsFeed"] as const).map((provider) => (
              <Button
                key={provider}
                variant="outline"
                size="sm"
                disabled={busy}
                data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"'
                data-quint="connectExternalSync"
                className="min-h-11 rounded-full"
                onClick={() => void run((shell) => shell.connectExternalCalendar(provider, direction))}
              >
                Connect {providerLabel(provider)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {calendar.syncConnected && author !== undefined ? (
        <div className="flex flex-col gap-2.5 rounded-tile border border-border bg-surface-subtle p-3.5">
          <div className="flex flex-col gap-1">
            <Label htmlFor="ext-sync-item-id">Calendar item ID</Label>
            <Input
              id="ext-sync-item-id"
              placeholder="dentist-tue"
              value={extId}
              onChange={(event) => setExtId(event.currentTarget.value)}
              className="h-12 text-detail"
            />
          </div>
          <SegmentedControl
            aria-label="Synced item visibility"
            size="sm"
            value={visibility}
            onValueChange={(next) => {
              if (next === "CaregiverPersonal" || next === "SharedWithSenior") setVisibility(next);
            }}
            options={VISIBILITY_OPTIONS}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !canSyncExternalItem(calendar, extId.trim(), visibility, author)}
            data-story='spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"'
            data-quint="syncExternalItem"
            className="min-h-11 self-start rounded-full"
            onClick={() => {
              void run((shell) => shell.syncExternalCalendarItem(extId, visibility)).then((exit) => {
                if (Exit.isSuccess(exit)) setExtId("");
              });
            }}
          >
            Sync item
          </Button>
        </div>
      ) : null}

      {calendar.externalItems.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {withKeys(calendar.externalItems, (ext) => `${ext.extId}-${ext.visibility}`).map(({ item: ext, key }) => (
            <div
              key={key}
              className="flex items-center justify-between rounded-tile bg-surface-subtle px-3.5 py-2 text-detail"
            >
              <span className="font-semibold text-foreground">
                {ext.importedToShared ? `Shared: ${ext.extId}` : "Personal caregiver event"}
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
