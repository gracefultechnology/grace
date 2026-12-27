// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"; spec/companion/sharedCalendar.md, "Story: Sync my calendars while keeping my personal events private"
import { Option, Schema } from "effect";

const Event = Schema.Struct({
  id: Schema.NonEmptyString,
  kind: Schema.Literals(["Appointment", "FamilyVisit", "OtherEvent"]),
  title: Schema.NonEmptyString,
  place: Schema.String,
  date: Schema.String.check(
    Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
    Schema.makeFilter((day: string) => new Date(`${day}T00:00:00Z`).toJSON() === `${day}T00:00:00.000Z`),
  ),
  time: Schema.String.check(Schema.isPattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/)),
  author: Schema.String,
  graceTells: Schema.Boolean,
  way: Schema.String,
  visibility: Schema.optionalKey(Schema.Literal("SharedWithSenior")),
  direction: Schema.optionalKey(Schema.Literals(["IntoDayOnly", "BothWays"])),
});
const Calendar = Schema.Struct({
  area: Schema.Literal("calendar"),
  householdId: Schema.NonEmptyString,
  revision: Schema.Int,
  data: Schema.Struct({
    events: Schema.optionalKey(Schema.Array(Schema.Unknown)),
    seen: Schema.optionalKey(Schema.Array(Schema.Struct({ id: Schema.NonEmptyString, atMin: Schema.Int }))),
  }),
});

export type CompanionCalendarEvent = typeof Event.Type & { readonly householdId: string; readonly seenAtMin?: number };

export function companionSchedule(raw: unknown, householdId: string) {
  const parsed = Schema.decodeUnknownOption(Calendar)(raw);
  if (Option.isNone(parsed) || parsed.value.householdId !== householdId || parsed.value.revision < 0) return undefined;
  const events = new Map<string, CompanionCalendarEvent>();
  for (const entry of parsed.value.data.events ?? []) {
    const event = Schema.decodeUnknownOption(Event)(entry);
    if (Option.isSome(event)) {
      const seen = parsed.value.data.seen?.find((item) => item.id === event.value.id);
      events.set(event.value.id, { ...event.value, householdId, ...(seen ? { seenAtMin: seen.atMin } : {}) });
    }
  }
  return { revision: parsed.value.revision, events: [...events.values()] };
}
