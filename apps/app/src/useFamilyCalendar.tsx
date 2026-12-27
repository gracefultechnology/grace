import { BrowserDialog, BrowserDialogText, Button } from "@repo/ui";
import { useMemo, useState } from "react";
import { dayOf, timeLabel } from "./calendar.vibe";
import { formatLongDate } from "./calendarDisplay.ts";
import { useCarePlatform } from "./useApp.ts";

// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
export function useFamilyCalendar() {
  const { companionEvents } = useCarePlatform();
  const [opened, setOpened] = useState("");
  const family = useMemo(() => companionEvents.map((row) => ({
    ...row, key: `companion/${row.householdId}/${row.id}`, at: new Date(`${row.date}T${row.time}:00`).getTime(),
  })).sort((a, b) => a.at - b.at), [companionEvents]);
  const event = family.find((row) => row.key === opened);
  const close = () => setOpened("");
  const dialog = event && <BrowserDialog title={event.title} onEscape={close}
    actions={
      <Button
        variant="prominent"
        size="pill"
        data-story='spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"'
        data-quint="createSharedEvent"
        onClick={close}
      >
        Close
      </Button>
    }>
    <BrowserDialogText>{formatLongDate(dayOf(event.at))} · {timeLabel(event.at)}</BrowserDialogText>
    {event.place && <BrowserDialogText>{event.place}</BrowserDialogText>}
    <BrowserDialogText>Shared by {event.author || "your family"} in Companion</BrowserDialogText>
  </BrowserDialog>;
  return { family, open: setOpened, dialog };
}
