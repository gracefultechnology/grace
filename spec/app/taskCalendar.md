# The calendar entry a booked visit adds

When a [commitment](./commitment.md) to book a visit ends confirmed by its provider after her own tap, and its outcome is saved, the visit goes into her calendar at once, with the notice "Added to your calendar · Undo" ([Notices](./notices.md)); she is not asked a second time. Undo deletes that one occurrence through the [calendar view](./calendarView.md)'s ordinary deletion. This library is that entry: whether a commitment adds one, and the entry it adds. It reads the booked terms of the commitment, never the facts the visit was read from, and names no kind library. The calendar's store adds the entry as a saved appointment through the calendar view's own publishing, so every rule of the calendar holds of it; nothing here writes to the calendar. The entry stays on this tablet: it is not sent to an email account's calendar or to the family.

## Story: My booked visit goes on my calendar

> As Margaret, when a visit I booked is confirmed, I want it on my calendar right away at exactly the time I booked, with a way to undo it, and only once the booking is confirmed and saved, so that my calendar never shows a visit that may not have happened and I am never asked twice.

### Only a booking confirmed by its provider and saved adds a calendar entry

A commitment adds an entry only when it books a visit for a whole subject (owner, website, account and reference), its terms are a whole booking, its outcome is positive (scheduled, accepted or completed) and that outcome is saved exactly as observed. An outcome still unknown or pending, a failed or returned booking, an outcome not yet saved and a paid bill add nothing.

Discovered by the proof: without a whole subject the entry would have no owner or occurrence, and the calendar would refuse it.

```quint
import task as T from "./task"
import commitment as CM from "./commitment"
import calendar as C from "./calendar"
import calendarView as CV from "./calendarView"
pure def recordAllowed(booked: CM::Commitment): bool =
  T::validKey(booked.key) and T::recordsInCalendar(booked.key.kind) and T::validTerms(booked.key.kind, booked.proposal) and
  CM::positiveOutcome(booked.result) and not(CM::outcomeNeedsSave(booked))
pure def lawUnsavedOrUncertainOutcomeRecordsNothing(booked: CM::Commitment): bool =
  (booked.result == CM::Unknown or booked.result == CM::Pending or CM::outcomeNeedsSave(booked) or
    not(T::recordsInCalendar(booked.key.kind))) implies not(recordAllowed(booked))
pure val bookedVisit: CM::Commitment = {
  ...CM::initial, key: CM::bookingKey, proposal: CM::bookingTerms, stage: CM::Resolved, result: CM::Scheduled,
  revision: 3, evidence: "confirmation-email", attempt: 1, dispatched: true, reference: "confirmation",
  durable: { result: CM::Scheduled, evidence: "confirmation-email", reference: "confirmation" }
}
pure val bookedValues = Set(bookedVisit,
  { ...bookedVisit, result: CM::Accepted, durable: { ...bookedVisit.durable, result: CM::Accepted } },
  { ...bookedVisit, durable: { result: CM::Unknown, evidence: "portal", reference: "" } },
  { ...bookedVisit, stage: CM::Checking, result: CM::Pending, reference: "",
    durable: { result: CM::Pending, evidence: "confirmation-email", reference: "" } },
  { ...bookedVisit, stage: CM::Checking, result: CM::Unknown, reference: "",
    durable: { result: CM::Unknown, evidence: "confirmation-email", reference: "" } },
  { ...bookedVisit, result: CM::Returned, reference: "", durable: { result: CM::Returned, evidence: "confirmation-email", reference: "" } },
  { ...bookedVisit, key: CM::exampleKey, proposal: CM::exampleTerms },
  { ...bookedVisit, proposal: T::NoTerms })
```

### The added entry is an appointment at exactly the booked time

The entry is an appointment of the person who booked, in the calendar it is added to, with the visit's reference as its occurrence and the provider's confirmation as its source. It is titled with the booked service, placed at the booked venue, starts at the booked start, an instant as the calendar counts it in milliseconds, and ends the booked number of minutes later, in that calendar's time zone. It happens once and reminds her an hour before. Given a calendar and a time zone, it is an entry the calendar accepts.

```quint
pure val minuteLength = 60000
pure val reminderLead = 3600000
pure val noSlot: T::Slot = { start: 0, minutes: 0, venue: "" }
pure def bookedService(booked: CM::Commitment): str =
  val terms = booked.proposal
  match terms {
    | NoTerms => ""
    | PayTerms(x) => ""
    | BookTerms(x) => x.book.service
    | WalkthroughTerms(x) => ""
  }
pure def bookedSlot(booked: CM::Commitment): T::Slot =
  val terms = booked.proposal
  match terms {
    | NoTerms => noSlot
    | PayTerms(x) => noSlot
    | BookTerms(x) => x.book.slot
    | WalkthroughTerms(x) => noSlot
  }
pure def appointmentFor(booked: CM::Commitment, calendarId: str, timezone: str): CV::EntrySeed = {
  identity: { ...C::noIdentity, owner: booked.key.owner, calendarId: calendarId, occurrenceId: booked.key.ref,
    sourceRef: booked.reference, kind: C::Appointment },
  details: { ...C::noDetails, title: bookedService(booked), location: bookedSlot(booked).venue,
    startAt: bookedSlot(booked).start, endAt: bookedSlot(booked).start + bookedSlot(booked).minutes * minuteLength,
    timezone: timezone, recurrence: C::Once, reminderEnabled: true, leadTime: reminderLead }
}
pure def lawRecordCarriesTheBookedTime(booked: CM::Commitment, calendarId: str, timezone: str): bool =
  val entry = appointmentFor(booked, calendarId, timezone)
  recordAllowed(booked) implies
    entry.identity.kind == C::Appointment and entry.identity.owner == booked.key.owner and
    entry.identity.occurrenceId == booked.key.ref and entry.identity.sourceRef == booked.reference and
    entry.details.startAt == bookedSlot(booked).start and
    entry.details.endAt == bookedSlot(booked).start + bookedSlot(booked).minutes * minuteLength and
    entry.details.title == bookedService(booked) and entry.details.timezone == timezone and
    ((calendarId != "" and timezone != "") implies (C::validIdentity(entry.identity) and C::validDetails(entry.details)))
```

### The visit goes into the tablet's own calendar once, and one she takes back never returns

The tablet's own calendar has one owner, the tablet, and its own time zone, so there the entry takes both from the calendar. It is added only while the visit isn't over and that calendar has never held it: a visit already there, changed there, deleted there or taken back with Undo is not added again, after a restart as well. While an appointment is being edited or a deletion is being stored the calendar takes nothing in, so the visit waits and is added when that ends.

Her tap on Undo takes back that one visit at the revision she was shown. If the calendar cannot take it back at that moment, Grace says so and the visit stays.

```quint
pure def visitIn(booked: CM::Commitment, tabletCalendar: CV::CalendarView): CV::EntrySeed =
  val entry = appointmentFor(booked, tabletCalendar.calendarId, tabletCalendar.timezone)
  { ...entry, identity: { ...entry.identity, owner: tabletCalendar.owner } }
pure def visitAdds(booked: CM::Commitment, tabletCalendar: CV::CalendarView, at: int): bool =
  recordAllowed(booked) and tabletCalendar.owner != "" and tabletCalendar.timezone != "" and
  tabletCalendar.calendarId == CV::tabletCalendarId and
  bookedSlot(booked).start + bookedSlot(booked).minutes * minuteLength > at and
  not(tabletCalendar.cancelledIds.contains(booked.key.ref)) and
  tabletCalendar.entries.every(c => c.identity.occurrenceId != booked.key.ref)
pure def savedVisit(entry: CV::EntrySeed): C::Calendar =
  C::save(C::approveSave(C::create(C::initial, entry.identity, entry.details, C::CalendarUser), 1, C::CalendarUser), 1, true, C::CalendarStore)
pure def visitTakenBack(tabletCalendar: CV::CalendarView, id: str): CV::ConfirmedDeletion = {
  id: id, scope: CV::ThisOccurrence,
  review: { id: id, scope: CV::ThisOccurrence, committedRevision: CV::entryAt(tabletCalendar, id).revision,
    calendarGeneration: tabletCalendar.generation }
}
pure val emptyTablet: CV::CalendarView =
  CV::bindCalendar(CV::initial, CV::tabletCalendarId, CV::tabletCalendarId, "America/New_York", CV::ViewStore)
pure val visitOnTablet: C::Calendar = savedVisit(visitIn(bookedVisit, emptyTablet))
pure val tabletCalendarValues: Set[CV::CalendarView] = Set(CV::initial, emptyTablet,
  { ...emptyTablet, entries: List(visitOnTablet) },
  { ...emptyTablet, entries: List({ ...visitOnTablet, phase: C::Deleted }) },
  { ...emptyTablet, cancelledIds: Set(bookedVisit.key.ref) })
pure val atValues = Set(0, 100000000000000)
pure def lawAnAddedVisitFitsTheTabletCalendar(booked: CM::Commitment, tabletCalendar: CV::CalendarView, at: int): bool =
  val entry = visitIn(booked, tabletCalendar)
  visitAdds(booked, tabletCalendar, at) implies
    (entry.identity.owner == tabletCalendar.owner and entry.identity.calendarId == tabletCalendar.calendarId and
      entry.details.endAt > at and C::validIdentity(entry.identity) and C::validDetails(entry.details))
pure def lawAVisitTheCalendarHasHeldIsNotAddedAgain(booked: CM::Commitment, tabletCalendar: CV::CalendarView, at: int): bool =
  tabletCalendar.entries.some(c => c.identity.occurrenceId == booked.key.ref) implies not(visitAdds(booked, tabletCalendar, at))
pure def lawUndoTakesBackOnlyTheVisitShown(tabletCalendar: CV::CalendarView, id: str): bool =
  val request = visitTakenBack(tabletCalendar, id)
  CV::canConfirmDeletion(tabletCalendar, request, CV::ViewConsent) implies
    (request.id == id and request.scope == CV::ThisOccurrence and
      CV::entryAt(tabletCalendar, id).phase == C::Saved and CV::entryAt(tabletCalendar, id).identity.kind == C::Appointment)
```
