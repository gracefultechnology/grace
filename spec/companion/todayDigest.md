# Companion Home: is she OK, what needs me, what is happening now, and today

Home is the Companion's first tab. Its top is her photo and name with one line under it: on a call, offline since when, or when she last talked to Grace, with "Battery low" added when her tablet's battery is under 20%. Below it, **Needs you** lists only what waits on this caregiver: a problem at home, her asking for help, a call of hers that went unanswered, a reminder she missed, a co-sign and her being stuck on a task. One **Now** card shows what is under way: a ride on its way, a delivery arriving or a visit going on. The **Today** strip shows her reminders and appointments of the day, each reminder with how it went in the [calendar's Companion words](../app/calendar.md). Every item obeys her care plan (On her own, With her OK or Without waiting) and her sharing switch, and nothing here is a health score. Home tells only what was observed: while her tablet is offline, the top says so with her photo dimmed, the calm "Nothing needs you" line never shows, and nothing after the tablet's last contact is claimed.

## Story: See Margaret's day: her reminders and appointments, and how each went

> As Susan opening Home, I want today's reminders and appointments, each
> reminder with how it went as her tablet recorded it, in the same words the
> calendar uses, and never a guess or a health score.

### Only her reminders and appointments enter Today, each within the care plan's detail, and a health score never does

The tablet reports each reminder and appointment of the day with its level of detail and its minute of the day, while sharing is on and the level is one the care plan allows. Home takes them from the household's enclave on each refresh: the reminders due on the tablet's own day and the appointments shared for it, each once, at the summary level every care plan allows, and only after her sharing switch has been read. The enclave learns the tablet's time zone whenever the tablet reads its reminders, even when there are none; until it has, the day on this phone's own clock stands in. A reminder starts with no outcome; an appointment never has one. A health or diagnostic score is refused when it arrives, so Home stays within wellness reminders and care coordination and never shows a clinical score. A device that has heard nothing from the household starts with no name, the most private care plan, a tablet that has not reported, nothing waiting and nothing under way.

```quint
import calendar as CAL from "../app/calendar"
import careCircle as CC from "../shared/careCircle"

type DigestActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | CareHelper | TabletHost | CloudRelay
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type VisibilityLevel = SummaryOnly | DetailedTimeline | FullCareOversight
type TodayKind = ReminderItem | AppointmentItem | DiagnosticScore
type StuckTaskKind = NoStuckTask | StuckWebsitePrompt | StuckSignIn | StuckPaymentReview
type NeedKind = HazardNeed | SheAskedNeed | MissedCallNeed | MissedReminderNeed | CoSignNeed | StuckNeed
type NowKind = NothingNow | RideOnItsWay | DeliveryArriving | VisitUnderway
type HeroLine = HeroNotYetHeard | HeroOnCall | HeroOfflineSince | HeroTalkedToGrace

type TabletHealth = {
  batteryPct: int,
  lastSeenMin: int,
  stuckTask: StuckTaskKind,
  stuckSinceMin: int,
  online: bool,
  onCall: bool,
  lastGraceTalkMin: int
}

type DigestEntry = {
  seqNum: int,
  kind: TodayKind,
  level: VisibilityLevel,
  minuteOfDay: int,
  outcome: CAL::ReminderOutcome
}

type NeedsYouItem = {
  kind: NeedKind,
  refId: str,
  seq: int,
  sinceMin: int,
  helperOnCall: str
}

type NowCard = { nowKind: NowKind, nowRef: str, nowSince: int }

type TodayDigest = {
  seniorName: str,
  careMode: CarePlanMode,
  sharingEnabled: bool,
  entries: List[DigestEntry],
  nextSeq: int,
  tabletReported: bool,
  health: TabletHealth,
  needs: List[NeedsYouItem],
  now: NowCard
}

pure val nothingNow: NowCard = { nowKind: NothingNow, nowRef: "", nowSince: 0 }

pure val initial: TodayDigest = {
  seniorName: "",
  careMode: Independent,
  sharingEnabled: true,
  entries: List(),
  nextSeq: 1,
  tabletReported: false,
  health: { batteryPct: 0, lastSeenMin: 0, stuckTask: NoStuckTask, stuckSinceMin: 0, online: false, onCall: false, lastGraceTalkMin: 0 },
  needs: List(),
  now: nothingNow
}

pure def modeRank(mode: CarePlanMode): int =
  match mode {
    | Independent => 1
    | Collaborative => 2
    | ManagedMemorySupport => 3
  }

pure def levelRank(level: VisibilityLevel): int =
  match level {
    | SummaryOnly => 1
    | DetailedTimeline => 2
    | FullCareOversight => 3
  }

pure def canRecordToday(d: TodayDigest, kind: TodayKind, level: VisibilityLevel, minuteOfDay: int, by: DigestActor): bool =
  by == TabletHost and d.sharingEnabled and kind != DiagnosticScore and
  levelRank(level) <= modeRank(d.careMode) and minuteOfDay >= 0 and minuteOfDay < 1440

pure def recordToday(d: TodayDigest, kind: TodayKind, level: VisibilityLevel, minuteOfDay: int, by: DigestActor): TodayDigest =
  { ...d,
    entries: d.entries.append({ seqNum: d.nextSeq, kind: kind, level: level, minuteOfDay: minuteOfDay, outcome: CAL::noOutcome }),
    nextSeq: d.nextSeq + 1 }

pure def alwaysAppointmentsHaveNoOutcome(d: TodayDigest): bool =
  d.entries.every(e => e.kind == AppointmentItem implies e.outcome == CAL::noOutcome)

pure def alwaysNoDiagnosticScoresShown(d: TodayDigest): bool =
  d.entries.every(e => e.kind != DiagnosticScore)

pure def lawDiagnosticScoreAlwaysRefused(d: TodayDigest, level: VisibilityLevel, minuteOfDay: int): bool =
  not(canRecordToday(d, DiagnosticScore, level, minuteOfDay, TabletHost))
```

### Her display name is dynamic and, once known, never blanked

Updating her profile changes the name used across Home while rejecting empty names, so a name once known is never blanked.

```quint
pure def canRenameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and nextName != "" and nextName != d.seniorName

pure def renameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): TodayDigest =
  { ...d, seniorName: nextName }

pure def stepDisplayNameNeverBlanked(before: TodayDigest, after: TodayDigest): bool =
  before.seniorName != "" implies after.seniorName != ""
```

### A reminder's outcome comes only from the tablet, and Home says it in the calendar's Companion words

Reminders are plain generic reminders (no hardcoded medication categories). Only the tablet records how a reminder went, for a reminder it reported: asking, asks again, done, skipped or missed, and whether it was done by her or marked done/skipped/snoozed by a permitted companion (`PrimaryCaregiver`, `CaregiverEditor`, or `CareHelper`) through the shared calendar. Home shows the calendar's Companion word for it, so the phone and the tablet never word an outcome differently and two different outcomes never read the same on Home, and a late Done after Missed is recorded like any other outcome. Mark done on Home records that reminder done for that day in the same reminders her tablet reads, so the tablet shows it too, and Home changes as soon as that answer arrives, without waiting for another refresh. Home adds a time to Done, or to asks again, only when it knows that time on her tablet's clock, never the reminder's own time or the time where this phone is.

```quint
pure def isMissedReminder(e: DigestEntry): bool = e.kind == ReminderItem and e.outcome.state == CAL::Missed

pure def keepMissedReminderRows(needs: List[NeedsYouItem], entries: List[DigestEntry]): List[NeedsYouItem] =
  needs.select(n => n.kind != MissedReminderNeed or entries.some(e => e.seqNum == n.seq and isMissedReminder(e)))

pure def outcomeOf(went: CAL::OutcomeState, caregiverMarked: bool): CAL::ReminderOutcome =
  { ...CAL::noOutcome, state: went,
    who: if (went != CAL::Done and went != CAL::Skipped) CAL::NoOne else if (caregiverMarked) CAL::Caregiver else CAL::ThePerson }

pure def canRecordOutcome(d: TodayDigest, seq: int, went: CAL::OutcomeState, caregiverMarked: bool, by: DigestActor): bool =
  by == TabletHost and went != CAL::Upcoming and
  d.entries.some(e => e.seqNum == seq and e.kind == ReminderItem and e.outcome != outcomeOf(went, caregiverMarked))

pure def recordOutcome(d: TodayDigest, seq: int, went: CAL::OutcomeState, caregiverMarked: bool, by: DigestActor): TodayDigest = {
  val updated = d.entries.listMap(e => if (e.seqNum == seq and e.kind == ReminderItem) { ...e, outcome: outcomeOf(went, caregiverMarked) } else e)
  { ...d, entries: updated, needs: keepMissedReminderRows(d.needs, updated) }
}

pure def alwaysOutcomesAreRecorded(d: TodayDigest): bool =
  d.entries.every(e => e.kind == ReminderItem implies (e.outcome.state == CAL::Upcoming iff e.outcome == CAL::noOutcome))

pure def lawEachOutcomeHasDistinctWords(left: CAL::OutcomeState, leftMarked: bool, right: CAL::OutcomeState, rightMarked: bool): bool =
  (CAL::companionWord(outcomeOf(left, leftMarked), true) == CAL::companionWord(outcomeOf(right, rightMarked), true)) iff
    (left == right and (left == CAL::Done implies leftMarked == rightMarked))
```

### An entry that no longer stands on her tablet leaves Home with its missed row

When a reminder or an appointment was removed, moved to another time or day, or is asked again from the start, its entry leaves Home and so does a missed-reminder row about it; every entry of an earlier day leaves once the tablet's day turns, also while Home cannot read the enclave: each refresh first lets an earlier day go, by the tablet's time zone and the time since the last good read. Every entry leaves when this caregiver no longer sees her calendar. Nothing else on Home changes. Home never puts a reminder's title, note or recorded outcome in a push or a log; the push for a reminder she has not answered follows [notifications](notifications.md) and names no title.

```quint
pure def entryStands(e: DigestEntry, kind: TodayKind, minuteOfDay: int, went: CAL::OutcomeState): bool =
  e.kind == kind and e.minuteOfDay == minuteOfDay and (went == CAL::Upcoming implies e.outcome == CAL::noOutcome)

pure def canEntryLeft(d: TodayDigest, seq: int, by: DigestActor): bool =
  by == TabletHost and d.entries.some(e => e.seqNum == seq)

pure def entryLeft(d: TodayDigest, seq: int, by: DigestActor): TodayDigest = {
  val kept = d.entries.select(e => e.seqNum != seq)
  { ...d, entries: kept, needs: keepMissedReminderRows(d.needs, kept) }
}

pure def lawAnEntryThatLeftIsGone(d: TodayDigest, seq: int): bool =
  entryLeft(d, seq, TabletHost).entries.every(e => e.seqNum != seq)
```

### Home says nothing is on today only after her day was read

Today says "Nothing on today" only when her sharing switch, her reminders and her appointments were all read on the latest refresh and none is for today. Before the first read it says it is checking, and after a refresh that failed it says it couldn't check, above what was last read for today if anything was. A caregiver without Calendar access is told they can't see her calendar, never that nothing is on.

```quint
type DayRead = DayNotReadYet | DayWasRead | DayNotRead
type TodayLine = TodayPaused | TodayNoAccess | TodayEntries | TodayEntriesAsLastRead | TodayNothingOn | TodayNotChecked | TodayChecking

pure def todayLine(d: TodayDigest, mayRead: bool, dayRead: DayRead): TodayLine =
  if (not(d.sharingEnabled)) TodayPaused
  else if (not(mayRead)) TodayNoAccess
  else if (d.entries.length() > 0 and dayRead == DayNotRead) TodayEntriesAsLastRead
  else if (d.entries.length() > 0) TodayEntries
  else if (dayRead == DayWasRead) TodayNothingOn
  else if (dayRead == DayNotRead) TodayNotChecked
  else TodayChecking

pure def lawNothingOnOnlyAfterHerDayWasRead(d: TodayDigest, mayRead: bool, dayRead: DayRead): bool =
  todayLine(d, mayRead, dayRead) == TodayNothingOn implies
    (d.sharingEnabled and mayRead and dayRead == DayWasRead and d.entries.length() == 0)
```

### While the tablet is offline, a reminder not finished at or after its last contact says it is not known

Home shows each reminder's word as recorded while the tablet is online. Once the household relay reports the tablet offline, every reminder at or after its last contact that was not done, skipped or missed says "Not known · tablet offline", so no Asking or Missed appears for a time nobody could see.

```quint
pure def tabletOffline(d: TodayDigest): bool = d.tabletReported and not(d.health.online)

pure def reachableFor(d: TodayDigest, e: DigestEntry): bool =
  not(tabletOffline(d) and e.minuteOfDay >= d.health.lastSeenMin)

pure def shownWord(d: TodayDigest, e: DigestEntry): CAL::OutcomeWord =
  CAL::companionWord(e.outcome, reachableFor(d, e))

pure def lawOfflineOutcomesAfterLastContactAreUnknown(d: TodayDigest, e: DigestEntry): bool =
  (tabletOffline(d) and e.minuteOfDay >= d.health.lastSeenMin and not(CAL::finished(e.outcome))) implies
    shownWord(d, e) == CAL::NotKnownOffline

pure def lawOnlineOutcomesAreAsRecorded(d: TodayDigest, e: DigestEntry): bool =
  not(tabletOffline(d)) implies shownWord(d, e) == CAL::companionWord(e.outcome, true)
```

## Story: See at a glance whether Margaret is OK

> As Susan, I want the top of Home to tell me in one line whether Margaret is on a
> call, since when her tablet has been offline, or when she last talked to
> Grace, and to warn me when her battery is low, without tiles of numbers.

### Tablet reports stay bounded, only the relay reports it offline, and stuck details respect her sharing

Each report from the tablet marks it online and updates its battery percentage (`0` to `100`), a monotonic last-contact time, whether she is on a call, when she last talked to Grace (never after the last contact) and any task she is stuck on with since when. Only the household relay, which stops hearing from the tablet, reports it offline; the tablet never reports itself. While she has paused sharing, what she is stuck on is withheld. Until the tablet's first report nothing is known about it. She or the tablet clears a stuck task once resolved.

```quint
pure def canUpdateTabletHealth(d: TodayDigest, batteryPct: int, lastSeenMin: int, graceTalkMin: int, onCall: bool, stuckTask: StuckTaskKind, by: DigestActor): bool =
  by == TabletHost and batteryPct >= 0 and batteryPct <= 100 and
  lastSeenMin >= d.health.lastSeenMin and graceTalkMin >= d.health.lastGraceTalkMin and graceTalkMin <= lastSeenMin and
  (stuckTask == NoStuckTask or d.sharingEnabled)

pure def updateTabletHealth(d: TodayDigest, batteryPct: int, lastSeenMin: int, graceTalkMin: int, onCall: bool, stuckTask: StuckTaskKind, by: DigestActor): TodayDigest =
  { ...d, tabletReported: true,
    health: { batteryPct: batteryPct, lastSeenMin: lastSeenMin, stuckTask: stuckTask,
      stuckSinceMin: if (stuckTask == NoStuckTask) 0 else if (stuckTask == d.health.stuckTask) d.health.stuckSinceMin else lastSeenMin,
      online: true, onCall: onCall, lastGraceTalkMin: graceTalkMin } }

pure def canTabletWentOffline(d: TodayDigest, by: DigestActor): bool =
  by == CloudRelay and d.tabletReported and d.health.online

pure def tabletWentOffline(d: TodayDigest, by: DigestActor): TodayDigest =
  { ...d, health: { ...d.health, online: false, onCall: false } }

pure def canClearStuckTask(d: TodayDigest, by: DigestActor): bool =
  (by == TabletHost or by == SeniorOwner) and d.health.stuckTask != NoStuckTask

pure def clearStuckTask(d: TodayDigest, by: DigestActor): TodayDigest =
  { ...d, health: { ...d.health, stuckTask: NoStuckTask, stuckSinceMin: 0 } }

pure def alwaysStuckTaskWasReported(d: TodayDigest): bool =
  (d.health.stuckTask != NoStuckTask implies (d.tabletReported and d.health.stuckSinceMin <= d.health.lastSeenMin)) and
  (d.health.stuckTask == NoStuckTask implies d.health.stuckSinceMin == 0)

pure def stepTabletReportNeverForgotten(before: TodayDigest, after: TodayDigest): bool =
  before.tabletReported implies after.tabletReported

pure def alwaysTabletHealthBoundsValid(d: TodayDigest): bool =
  d.health.batteryPct >= 0 and d.health.batteryPct <= 100 and
  d.health.lastSeenMin >= 0 and d.health.lastGraceTalkMin >= 0 and d.health.lastGraceTalkMin <= d.health.lastSeenMin and
  (d.health.online implies d.tabletReported) and (d.health.onCall implies d.health.online) and d.nextSeq >= 1

pure def stepOnlyTheRelayReportsOffline(before: TodayDigest, via: str, after: TodayDigest): bool =
  (before.health.online and not(after.health.online)) implies via == "tabletWentOffline"
```

### The top line is one of on a call, offline since, or talked to Grace, and Battery low shows only while online under 20%

Before the first report the top line says nothing is known yet. While the tablet is offline it says "Offline since 3:40 pm · nothing after that is known" and her photo is dimmed; otherwise it says she is on a call if she is, or when she last talked to Grace. "Battery low" joins the line only while the tablet is online with its battery under 20%. There are no battery, network or last-seen tiles.

```quint
pure def heroLine(d: TodayDigest): HeroLine =
  if (not(d.tabletReported)) HeroNotYetHeard
  else if (tabletOffline(d)) HeroOfflineSince
  else if (d.health.onCall) HeroOnCall
  else HeroTalkedToGrace

pure def photoDimmed(d: TodayDigest): bool = tabletOffline(d)

pure def showsBatteryLow(d: TodayDigest): bool = d.tabletReported and d.health.online and d.health.batteryPct < 20

pure def lawOfflineIsTheTopLine(d: TodayDigest): bool =
  (tabletOffline(d) iff heroLine(d) == HeroOfflineSince) and (photoDimmed(d) iff tabletOffline(d))

pure def lawBatteryLowOnlyWhileOnline(d: TodayDigest): bool =
  showsBatteryLow(d) implies (d.health.online and d.health.batteryPct < 20)
```

## Story: See first what needs me, and what is happening now

> As Susan, I want Needs you to hold only what waits on me, most urgent first:
> a problem at home, Margaret asking for me, her call I missed, a reminder she
> missed, a co-sign, or her being stuck. I want rides, deliveries and visits
> under way on one Now card instead, "Nothing needs you" only when that is
> true and her tablet is online, and to see when David is already on a call
> with Margaret about a row, so that we don't both ring her. When she reports
> a problem at home or asks for help, I want to see what she reported, video
> call her, and say it's dealt with, which closes it on her tablet too.

### Needs you rows stand only for what was observed, and a missed reminder row for a reminder the tablet recorded missed

The household relay raises a row when it observes something waiting on the caregiver: a problem at home she reported (raised with the caregiver's urgent push), her ask for help, a call of hers that went unanswered, or a co-sign. It raises a missed-reminder row only for a reminder the tablet recorded as missed while sharing is on and whose plan [tells the family](../app/calendar.md), and the row goes when the tablet records another outcome for it or the entry leaves Home. Each row appears once, and only the relay clears a row, when what it stood for is resolved, such as a call back connecting; a problem at home and her ask are resolved only by the Care Circle closing them, below. The stuck row is never stored: it is the stuck task the tablet reported, "Stuck on a sign-in page · 2:05 pm", with See her screen.

```quint
pure def hasNeed(d: TodayDigest, kind: NeedKind, refId: str, seq: int): bool =
  d.needs.some(n => n.kind == kind and n.refId == refId and n.seq == seq)

pure def canRaiseNeed(d: TodayDigest, kind: NeedKind, refId: str, atMin: int, by: DigestActor): bool =
  by == CloudRelay and kind != StuckNeed and kind != MissedReminderNeed and refId != "" and
  atMin >= 0 and atMin < 1440 and not(hasNeed(d, kind, refId, 0))

pure def raiseNeed(d: TodayDigest, kind: NeedKind, refId: str, atMin: int, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.append({ kind: kind, refId: refId, seq: 0, sinceMin: atMin, helperOnCall: "" }) }

pure def canRaiseMissedReminder(d: TodayDigest, seq: int, atMin: int, by: DigestActor): bool =
  by == CloudRelay and d.sharingEnabled and atMin >= 0 and atMin < 1440 and
  d.entries.some(e => e.seqNum == seq and isMissedReminder(e)) and not(hasNeed(d, MissedReminderNeed, "reminder", seq))

pure def raiseMissedReminder(d: TodayDigest, seq: int, atMin: int, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.append({ kind: MissedReminderNeed, refId: "reminder", seq: seq, sinceMin: atMin, helperOnCall: "" }) }

pure def raisesMissedRow(e: DigestEntry, tellFamily: bool): bool = tellFamily and isMissedReminder(e)

pure def lawMissedRowOnlyWhenHerPlanTellsTheFamily(e: DigestEntry, tellFamily: bool): bool =
  raisesMissedRow(e, tellFamily) implies (tellFamily and e.outcome.state == CAL::Missed)

pure def canResolveNeed(d: TodayDigest, kind: NeedKind, refId: str, by: DigestActor): bool =
  by == CloudRelay and kind != HazardNeed and kind != SheAskedNeed and d.needs.some(n => n.kind == kind and n.refId == refId)

pure def resolveNeed(d: TodayDigest, kind: NeedKind, refId: str, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.select(n => not(n.kind == kind and n.refId == refId)) }

pure def alwaysMissedReminderRowsMatchMissedEntries(d: TodayDigest): bool =
  d.needs.every(n =>
    n.kind != StuckNeed and n.refId != "" and
    (n.kind == MissedReminderNeed implies d.entries.some(e => e.seqNum == n.seq and isMissedReminder(e))))

pure def stepNeedsRowsOnlyFromTheRelay(before: TodayDigest, via: str, after: TodayDigest): bool =
  after.needs.length() > before.needs.length() implies (via == "raiseNeed" or via == "raiseMissedReminder")
```

### Needs you ranks a problem at home first, and the calm line never shows while the tablet is offline

Rows are ordered: a problem at home, her ask for help, a missed call, a missed reminder, a co-sign, and being stuck. "Nothing needs you" shows only while the tablet is online and no row waits, so never before the tablet's first report.

```quint
pure def needRank(kind: NeedKind): int =
  match kind {
    | HazardNeed => 1
    | SheAskedNeed => 2
    | MissedCallNeed => 3
    | MissedReminderNeed => 4
    | CoSignNeed => 5
    | StuckNeed => 6
  }

pure def stuckRows(d: TodayDigest): List[NeedsYouItem] =
  if (d.health.stuckTask != NoStuckTask) List({ kind: StuckNeed, refId: "tablet", seq: 0, sinceMin: d.health.stuckSinceMin, helperOnCall: "" })
  else List()

pure def rowsRanked(d: TodayDigest, r: int): List[NeedsYouItem] = d.needs.select(n => needRank(n.kind) == r)

pure def needsShown(d: TodayDigest): List[NeedsYouItem] =
  rowsRanked(d, 1).concat(rowsRanked(d, 2)).concat(rowsRanked(d, 3)).concat(rowsRanked(d, 4)).concat(rowsRanked(d, 5))
    .concat(stuckRows(d))

pure def nothingNeedsYou(d: TodayDigest): bool = d.health.online and needsShown(d).length() == 0

pure def lawCalmLineNeverShowsWhileOffline(d: TodayDigest): bool =
  not(d.health.online) implies not(nothingNeedsYou(d))

pure def lawHazardLeads(d: TodayDigest): bool =
  d.needs.some(n => n.kind == HazardNeed) implies
    needsShown(d).nthOr(0, { kind: StuckNeed, refId: "", seq: 0, sinceMin: 0, helperOnCall: "" }).kind == HazardNeed
```

### A problem at home or her ask reads in the Care Circle's words, offers Video call, and goes only when the Care Circle closes it

The row for a problem at home names her as this caregiver calls her and every problem open in the [Care Circle](../shared/careCircle.md), with the time it came: "Mom reported a gas smell · 9:41 am", or "Mom reported a gas smell and water that won't stop · 9:41 am" when two are open. Her ask reads "Mom asked for help · 9:41 am". Both rows, and a missed call's, offer **Video call** her ("Video call Mom"); a missed reminder's opens the reminder, a co-sign's opens the sheet and being stuck offers See her screen. On Susan's phone only, a problem at home or her ask also offers **It's dealt with**, which closes all the problems at home, or her ask, in the Care Circle, the same close Margaret has on her tablet; no other helper's phone shows it. The household relay takes a problem-at-home or ask row away only when the Care Circle reports that one closed, whether Susan closed it here or Margaret on her tablet; nothing else clears it.

```quint
type RowAction = VideoCallHer | OpenTheReminder | OpenTheSheet | SeeHerScreen
type RowClose = NoClose | ClosesHomeProblems | ClosesHerAsk

pure def rowAction(kind: NeedKind): RowAction =
  match kind {
    | HazardNeed => VideoCallHer
    | SheAskedNeed => VideoCallHer
    | MissedCallNeed => VideoCallHer
    | MissedReminderNeed => OpenTheReminder
    | CoSignNeed => OpenTheSheet
    | StuckNeed => SeeHerScreen
  }

pure def rowClose(kind: NeedKind): RowClose =
  match kind {
    | HazardNeed => ClosesHomeProblems
    | SheAskedNeed => ClosesHerAsk
    | MissedCallNeed => NoClose
    | MissedReminderNeed => NoClose
    | CoSignNeed => NoClose
    | StuckNeed => NoClose
  }

pure def hazardRowWords(problems: Set[CC::HazardKind]): List[str] =
  (if (problems.contains(CC::GasSmell)) List("a gas smell") else List())
    .concat(if (problems.contains(CC::WaterWontStop)) List("water that won't stop") else List())
    .concat(if (problems.contains(CC::SmokeOrSparks)) List("smoke or sparks") else List())

pure def showsDealtWith(circle: CC::CareCircle, kind: NeedKind, me: CC::ActorRole): bool =
  me == CC::PrimaryCaregiver and
    ((rowClose(kind) == ClosesHomeProblems and CC::canCloseHomeHazard(circle, me)) or
      (rowClose(kind) == ClosesHerAsk and CC::canCloseHelpAlert(circle, me)))

pure def dealtWithInCircle(circle: CC::CareCircle, kind: NeedKind, me: CC::ActorRole): CC::CareCircle =
  if (not(showsDealtWith(circle, kind, me))) circle
  else if (rowClose(kind) == ClosesHomeProblems) CC::closeHomeHazard(circle, me)
  else CC::closeHelpAlert(circle, me)

pure def closedRowKind(concern: CC::AlertConcern): NeedKind =
  if (concern == CC::HomeProblem) HazardNeed else SheAskedNeed

pure def canCircleClosed(d: TodayDigest, concern: CC::AlertConcern, by: DigestActor): bool =
  by == CloudRelay and d.needs.some(n => n.kind == closedRowKind(concern))

pure def circleClosed(d: TodayDigest, concern: CC::AlertConcern, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.select(n => n.kind != closedRowKind(concern)) }

pure def lawHazardRowNamesEveryOpenProblem(problems: Set[CC::HazardKind]): bool =
  (problems.contains(CC::GasSmell) iff hazardRowWords(problems).includes("a gas smell")) and
    (problems.contains(CC::WaterWontStop) iff hazardRowWords(problems).includes("water that won't stop")) and
    (problems.contains(CC::SmokeOrSparks) iff hazardRowWords(problems).includes("smoke or sparks"))

pure def lawHazardAndAskRowsOfferVideoCall(kind: NeedKind): bool =
  (kind == HazardNeed or kind == SheAskedNeed) implies rowAction(kind) == VideoCallHer

pure def lawDealtWithClosesItInTheCircle(circle: CC::CareCircle, kind: NeedKind, me: CC::ActorRole): bool =
  showsDealtWith(circle, kind, me) implies
    ((kind == HazardNeed implies not(CC::homePaused(dealtWithInCircle(circle, kind, me)))) and
      (kind == SheAskedNeed implies CC::alertOf(dealtWithInCircle(circle, kind, me), CC::HelpAsked) == CC::NoAlert))

pure def lawOnlySusansPhoneShowsDealtWith(circle: CC::CareCircle, kind: NeedKind, me: CC::ActorRole): bool =
  showsDealtWith(circle, kind, me) implies (me == CC::PrimaryCaregiver and (kind == HazardNeed or kind == SheAskedNeed))

pure def stepHazardAndAskRowsGoOnlyWhenTheCircleCloses(before: TodayDigest, via: str, after: TodayDigest): bool =
  Set(HazardNeed, SheAskedNeed).forall(k =>
    (before.needs.some(n => n.kind == k) and not(after.needs.some(n => n.kind == k))) implies via == "circleClosed")

pure val problemsValues = Set(Set(), Set(CC::GasSmell), Set(CC::GasSmell, CC::WaterWontStop), Set(CC::WaterWontStop, CC::SmokeOrSparks))
pure val circleValues = Set(
  CC::initial,
  CC::reportHomeHazard(CC::initial, CC::GasSmell, CC::SeniorOwner),
  CC::askSusanForHelp(CC::initial, CC::SeniorOwner))
pure val meValues = Set(CC::PrimaryCaregiver, CC::FamilyMember, CC::SeniorOwner)
pure val concernValues = Set(CC::HomeProblem, CC::HelpAsked)
```

### A row says another helper is on a call with her about it, with Join, only while the relay observes that call

When the household relay observes a live call with her about a Needs you row that another helper is in, the row reads "David is on a call with" and her name as this caregiver calls her, and its button becomes **Join**. When the relay observes that call end, the row goes back to its own words and button. Nothing else, such as a helper saying they will handle it, sets it.

```quint
type RowButton = RowOwnButton | JoinTheCall

pure def rowButton(n: NeedsYouItem): RowButton = if (n.helperOnCall != "") JoinTheCall else RowOwnButton

pure def isRow(n: NeedsYouItem, kind: NeedKind, refId: str, seq: int): bool = n.kind == kind and n.refId == refId and n.seq == seq

pure def canHelperCallAbout(d: TodayDigest, kind: NeedKind, refId: str, seq: int, helper: str, by: DigestActor): bool =
  by == CloudRelay and helper != "" and d.needs.some(n => isRow(n, kind, refId, seq) and n.helperOnCall != helper)

pure def helperCallAbout(d: TodayDigest, kind: NeedKind, refId: str, seq: int, helper: str, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.listMap(n => if (isRow(n, kind, refId, seq)) { ...n, helperOnCall: helper } else n) }

pure def canHelperCallEnded(d: TodayDigest, kind: NeedKind, refId: str, seq: int, by: DigestActor): bool =
  by == CloudRelay and d.needs.some(n => isRow(n, kind, refId, seq) and n.helperOnCall != "")

pure def helperCallEnded(d: TodayDigest, kind: NeedKind, refId: str, seq: int, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.listMap(n => if (isRow(n, kind, refId, seq)) { ...n, helperOnCall: "" } else n) }

pure def lawJoinOnlyWhileAHelperIsOnTheCall(n: NeedsYouItem): bool =
  (rowButton(n) == JoinTheCall) iff (n.helperOnCall != "")

pure def stepOnlyTheRelaySaysWhoIsOnACall(before: TodayDigest, via: str, after: TodayDigest): bool =
  after.needs.every(n => n.helperOnCall == "" or
    before.needs.some(b => isRow(b, n.kind, n.refId, n.seq) and b.helperOnCall == n.helperOnCall) or
    via == "helperCallAbout")
```

### What is under way shows on the one Now card, never as a Needs you row

The relay reports what is under way now: a ride on its way, a delivery arriving or a visit going on, from the ride, delivery and services records; or that nothing is. Home shows it on one Now card, which names what it is about. Nothing under way leaves no card.

```quint
pure def canReportNow(d: TodayDigest, kind: NowKind, refId: str, atMin: int, by: DigestActor): bool =
  by == CloudRelay and atMin >= 0 and atMin < 1440 and
  ((kind == NothingNow) iff (refId == "")) and (kind != d.now.nowKind or refId != d.now.nowRef)

pure def reportNow(d: TodayDigest, kind: NowKind, refId: str, atMin: int, by: DigestActor): TodayDigest =
  { ...d, now: if (kind == NothingNow) nothingNow else { nowKind: kind, nowRef: refId, nowSince: atMin } }

pure def showsNowCard(d: TodayDigest): bool = d.now.nowKind != NothingNow

pure def alwaysNowCardNamesWhatItIsAbout(d: TodayDigest): bool =
  (d.now.nowKind == NothingNow iff d.now.nowRef == "") and (d.now.nowKind == NothingNow implies d.now == nothingNow)
```

## Story: Respect her care plan and sharing on Home

> As Margaret, I want my chosen care plan and my sharing switch to govern what
> appears on my family's Home, to clear what they had whenever I tighten it,
> and my family to see the plan by its plain prototype name — On her own,
> With her OK, or Without waiting — only on my page.

### A primary caregiver changes the care plan only outside Independent

She may change the care plan at any time. While the plan is `Independent` nobody else may; once she has moved it to `Collaborative` or `ManagedMemorySupport`, the `PrimaryCaregiver` may adjust it too.

```quint
pure def canChangeCarePlanMode(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and d.careMode != Independent)) and nextMode != d.careMode

pure def lawIndependentCarePlanChangesOnlyByTheSenior(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (d.careMode == Independent and by != SeniorOwner) implies not(canChangeCarePlanMode(d, nextMode, by))
```

### The care plan reads On her own, With her OK or Without waiting, each with its one-line meaning, only on her page

Her page names the care plan using the prototype's canonical labels — **On her own** (`Independent`, "She approves everything herself"), **With her OK** (`Collaborative`, "You help when she says yes"), or **Without waiting** (`ManagedMemorySupport`, "Screen help starts by itself unless she says Not now"). The meanings name nobody, so they read the same whatever this caregiver calls her. No header or badge shows the plan anywhere else.

```quint
type CarePlanPlace = HerPage | AnyHeader

pure def carePlanName(mode: CarePlanMode): str =
  match mode {
    | Independent => "On her own"
    | Collaborative => "With her OK"
    | ManagedMemorySupport => "Without waiting"
  }

pure def carePlanMeaning(mode: CarePlanMode): str =
  match mode {
    | Independent => "She approves everything herself"
    | Collaborative => "You help when she says yes"
    | ManagedMemorySupport => "Screen help starts by itself unless she says Not now"
  }

pure def showsCarePlan(place: CarePlanPlace): bool = place == HerPage

pure def lawEachCarePlanHasItsOwnName(left: CarePlanMode, right: CarePlanMode): bool =
  ((carePlanName(left) == carePlanName(right)) iff (left == right)) and
  ((carePlanMeaning(left) == carePlanMeaning(right)) iff (left == right))

pure def lawCarePlanOnlyOnHerPage(place: CarePlanPlace): bool =
  showsCarePlan(place) iff place == HerPage
```

### Tightening the care plan or pausing sharing clears what is out of scope

Under `Independent`, only `SummaryOnly` items may appear. `Collaborative` adds `DetailedTimeline`, and `ManagedMemorySupport` adds `FullCareOversight`. Whenever the care plan becomes more restrictive, cached entries are cleared at once so no higher-detail history lingers on the caregiver's phone; when she pauses sharing, Today, any stuck task and every missed-reminder row clear at once. Only she changes her sharing choice: a report saved to the household's enclave by anyone else, or by her own tablet without a choice in it, keeps the choice she made.

```quint
pure def changeCarePlanMode(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): TodayDigest = {
  val kept = if (modeRank(nextMode) >= modeRank(d.careMode)) d.entries else List()
  { ...d, careMode: nextMode, entries: kept, needs: keepMissedReminderRows(d.needs, kept) }
}

pure def canSetSharingEnabled(d: TodayDigest, allowSharing: bool, by: DigestActor): bool =
  by == SeniorOwner and allowSharing != d.sharingEnabled

pure def setSharingEnabled(d: TodayDigest, allowSharing: bool, by: DigestActor): TodayDigest = {
  val kept = if (allowSharing) d.entries else List()
  { ...d,
    sharingEnabled: allowSharing,
    entries: kept,
    needs: keepMissedReminderRows(d.needs, kept),
    health: if (allowSharing) d.health else { ...d.health, stuckTask: NoStuckTask, stuckSinceMin: 0 } }
}

pure def alwaysActivityDigestRespectsPrivacyScope(d: TodayDigest): bool =
  (not(d.sharingEnabled) implies (d.entries.length() == 0 and d.health.stuckTask == NoStuckTask)) and
  d.entries.every(e => levelRank(e.level) <= modeRank(d.careMode))

pure def stepTighteningPrivacyNeverRetainsOutOfScopeEntries(before: TodayDigest, after: TodayDigest): bool =
  after.entries.every(e => levelRank(e.level) <= modeRank(after.careMode))

pure def lawIndependentBlocksDetailedTimeline(d: TodayDigest, kind: TodayKind, minuteOfDay: int): bool =
  d.careMode == Independent implies not(canRecordToday(d, kind, DetailedTimeline, minuteOfDay, TabletHost))
```

### Outcomes, an offline tablet, every kind of Needs you row, a problem at home closed, a stuck task, a helper on a call about a row, the Now card, a privacy pause and managed oversight are reachable

```quint
pure val batteryPctValues = Set(-5, 0, 15, 85, 100, 105)
pure val lastSeenMinValues = Set(-1, 0, 5, 480, 600)
pure val graceTalkMinValues = Set(-1, 0, 5, 470)
pure val minuteOfDayValues = Set(-1, 460, 484, 720, 1500)
pure val atMinValues = Set(-1, 0, 490, 1500)
pure val seqValues = Set(0, 1, 2)
pure val refIdValues = Set("", "call-1", "ride-1")
pure val helperValues = Set("", "David")
pure val nValues = Set(
  { kind: SheAskedNeed, refId: "call-1", seq: 0, sinceMin: 490, helperOnCall: "" },
  { kind: SheAskedNeed, refId: "call-1", seq: 0, sinceMin: 490, helperOnCall: "David" })
pure val nextNameValues = Set("", "Margaret", "Arthur")
pure val reportedOnline: TodayDigest = updateTabletHealth(initial, 62, 480, 470, false, NoStuckTask, TabletHost)
pure val dValues = Set(initial, { ...initial, careMode: Collaborative }, { ...initial, careMode: ManagedMemorySupport },
  reportedOnline, tabletWentOffline(reportedOnline, CloudRelay),
  raiseNeed(reportedOnline, HazardNeed, "call-1", 490, CloudRelay))
pure val eValues = Set(
  { seqNum: 1, kind: ReminderItem, level: SummaryOnly, minuteOfDay: 460, outcome: outcomeOf(CAL::Done, false) },
  { seqNum: 2, kind: ReminderItem, level: SummaryOnly, minuteOfDay: 720, outcome: outcomeOf(CAL::Missed, false) },
  { seqNum: 3, kind: ReminderItem, level: SummaryOnly, minuteOfDay: 720, outcome: CAL::noOutcome })
pure val weight_recordToday = 4
pure val weight_recordOutcome = 4
pure val weight_raiseNeed = 3

pure def sometimesReminderDoneToday(d: TodayDigest): bool =
  d.entries.some(e => e.kind == ReminderItem and e.outcome.state == CAL::Done)

pure def sometimesMarkedDoneByACaregiver(d: TodayDigest): bool =
  d.entries.some(e => e.outcome.state == CAL::Done and e.outcome.who == CAL::Caregiver)

pure def sometimesOfflineHidesLaterOutcomes(d: TodayDigest): bool =
  tabletOffline(d) and d.entries.some(e => e.minuteOfDay >= d.health.lastSeenMin and not(CAL::finished(e.outcome)))

pure def sometimesMissedReminderNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == MissedReminderNeed)

pure def sometimesMissedCallNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == MissedCallNeed)

pure def sometimesHazardNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == HazardNeed)

pure def sometimesCoSignNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == CoSignNeed)

pure def sometimesStuckRowShown(d: TodayDigest): bool =
  needsShown(d).some(n => n.kind == StuckNeed)

pure def sometimesRideOnTheNowCard(d: TodayDigest): bool =
  d.now.nowKind == RideOnItsWay

pure def sometimesHelperOnACallAboutARow(d: TodayDigest): bool =
  d.needs.some(n => rowButton(n) == JoinTheCall)

pure def sometimesOnACall(d: TodayDigest): bool =
  heroLine(d) == HeroOnCall

pure def sometimesPrivacyPausedClearsDigest(d: TodayDigest): bool =
  not(d.sharingEnabled) and d.entries.length() == 0

pure def sometimesManagedModeAllowsOversight(d: TodayDigest): bool =
  d.careMode == ManagedMemorySupport and d.entries.some(e => e.level == FullCareOversight)

pure val eval_witness_sometimesReminderDoneToday = (
  ("recordToday", ReminderItem, SummaryOnly, 460, TabletHost),
  ("recordOutcome", 1, CAL::Done, false, TabletHost))

pure val eval_witness_sometimesMarkedDoneByACaregiver = (
  ("recordToday", ReminderItem, SummaryOnly, 460, TabletHost),
  ("recordOutcome", 1, CAL::Done, true, TabletHost))

pure val eval_witness_sometimesOfflineHidesLaterOutcomes = (
  ("updateTabletHealth", 62, 480, 470, false, NoStuckTask, TabletHost),
  ("recordToday", ReminderItem, SummaryOnly, 720, TabletHost),
  ("tabletWentOffline", CloudRelay))

pure val eval_witness_sometimesMissedReminderNeedsYou = (
  ("recordToday", ReminderItem, SummaryOnly, 460, TabletHost),
  ("recordOutcome", 1, CAL::Missed, false, TabletHost),
  ("raiseMissedReminder", 1, 490, CloudRelay))

pure val eval_witness_canEntryLeft = (
  ("recordToday", ReminderItem, SummaryOnly, 460, TabletHost),
  ("entryLeft", 1, TabletHost))

pure val eval_witness_sometimesMissedCallNeedsYou = ("raiseNeed", MissedCallNeed, "call-1", 490, CloudRelay)

pure val eval_witness_sometimesHazardNeedsYou = ("raiseNeed", HazardNeed, "call-1", 490, CloudRelay)

pure val eval_witness_canCircleClosed = (
  ("raiseNeed", HazardNeed, "call-1", 490, CloudRelay),
  ("circleClosed", CC::HomeProblem, CloudRelay))

pure val eval_witness_sometimesCoSignNeedsYou = ("raiseNeed", CoSignNeed, "ride-1", 490, CloudRelay)

pure val eval_witness_sometimesStuckRowShown =
  ("updateTabletHealth", 62, 5, 0, false, StuckSignIn, TabletHost)

pure val eval_witness_sometimesRideOnTheNowCard = ("reportNow", RideOnItsWay, "ride-1", 490, CloudRelay)

pure val eval_witness_sometimesHelperOnACallAboutARow = (
  ("raiseNeed", SheAskedNeed, "call-1", 490, CloudRelay),
  ("helperCallAbout", SheAskedNeed, "call-1", 0, "David", CloudRelay))

pure val eval_witness_canHelperCallEnded = (
  ("raiseNeed", SheAskedNeed, "call-1", 490, CloudRelay),
  ("helperCallAbout", SheAskedNeed, "call-1", 0, "David", CloudRelay),
  ("helperCallEnded", SheAskedNeed, "call-1", 0, CloudRelay))

pure val eval_witness_sometimesOnACall = ("updateTabletHealth", 62, 5, 0, true, NoStuckTask, TabletHost)

pure val eval_witness_canResolveNeed = (
  ("raiseNeed", MissedCallNeed, "call-1", 490, CloudRelay),
  ("resolveNeed", MissedCallNeed, "call-1", CloudRelay))

pure val eval_witness_sometimesManagedModeAllowsOversight = (
  ("changeCarePlanMode", ManagedMemorySupport, SeniorOwner),
  ("recordToday", ReminderItem, FullCareOversight, 484, TabletHost))

pure val eval_witness_canClearStuckTask = (
  ("updateTabletHealth", 62, 5, 0, false, StuckSignIn, TabletHost),
  ("clearStuckTask", SeniorOwner))
```
