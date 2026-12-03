# Companion Home: is she OK, what needs me, and today's outcomes

Home is the Companion's first tab. Its header is the senior's photo and name with one status line: online with when she last talked to Grace, offline since when, or on a call. Below it, **Needs you** lists what is waiting on the caregiver, and the **Today** strip shows each reminder and event of the day with its outcome. Every item obeys the household's `CarePlanMode` (`Independent`, `Collaborative`, or `ManagedMemorySupport`) and the senior's sharing switch, and under FDA January 2026 General Wellness boundaries nothing here is a clinical diagnostic score. Home tells only what was observed: while her tablet is offline it says so first, and it claims nothing about what happened after the tablet's last contact.

## Story: Follow the senior's daily rhythm without clinical diagnoses

> As a caregiver opening Home, I want her day's reminders, meals and activity
> with how each went, under her actual name, without any misleading clinical
> diagnosis scores.

### Only non-diagnostic wellness rhythm entries enter the Today timeline

The tablet host reports daily rhythm entries (`WakeUp`, `ReminderDue`, `MealLogged`, `ActivityNote`) tagged with their visibility level and minute of day. A reminder starts as not yet done; the others are facts already done. Clinical diagnostic scores (`DiagnosticScore`) are refused at ingestion so Home stays strictly within non-SaMD wellness journaling and administrative care coordination. A device that has heard nothing from the household starts with no name, the most private care plan, a tablet that has not reported and nothing waiting.

```quint
type DigestActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | CareHelper | TabletHost | CloudRelay
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type VisibilityLevel = SummaryOnly | DetailedTimeline | FullCareOversight
type RhythmKind = WakeUp | ReminderDue | MealLogged | ActivityNote | DiagnosticScore
type Outcome = NotYet | Reminded | Snoozed | Done | Skipped | Missed | OutcomeUnknown
type WifiStatus = WifiConnected | WifiWeak | WifiOffline
type StuckTaskKind = NoStuckTask | StuckWebsitePrompt | StuckSignIn | StuckPaymentReview
type NeedKind = TabletOfflineNeed | HazardNeed | SheAskedNeed | MissedCallNeed | MissedReminderNeed | CoSignNeed | RideNeed

type TabletHealth = {
  batteryPct: int,
  wifi: WifiStatus,
  lastSeenMin: int,
  stuckTask: StuckTaskKind,
  online: bool,
  lastGraceTalkMin: int
}

type DigestEntry = {
  seqNum: int,
  kind: RhythmKind,
  level: VisibilityLevel,
  minuteOfDay: int,
  went: Outcome
}

type NeedsYouItem = {
  kind: NeedKind,
  refId: str,
  seq: int,
  sinceMin: int
}

type TodayDigest = {
  seniorName: str,
  careMode: CarePlanMode,
  sharingEnabled: bool,
  entries: List[DigestEntry],
  nextSeq: int,
  tabletReported: bool,
  health: TabletHealth,
  needs: List[NeedsYouItem],
  diagnosticScoresShown: int
}

pure val initial: TodayDigest = {
  seniorName: "",
  careMode: Independent,
  sharingEnabled: true,
  entries: List(),
  nextSeq: 1,
  tabletReported: false,
  health: { batteryPct: 0, wifi: WifiOffline, lastSeenMin: 0, stuckTask: NoStuckTask, online: false, lastGraceTalkMin: 0 },
  needs: List(),
  diagnosticScoresShown: 0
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

pure def canRecordRhythm(d: TodayDigest, kind: RhythmKind, level: VisibilityLevel, minuteOfDay: int, by: DigestActor): bool =
  by == TabletHost and d.sharingEnabled and kind != DiagnosticScore and
  levelRank(level) <= modeRank(d.careMode) and minuteOfDay >= 0 and minuteOfDay < 1440

pure def recordRhythm(d: TodayDigest, kind: RhythmKind, level: VisibilityLevel, minuteOfDay: int, by: DigestActor): TodayDigest =
  { ...d,
    entries: d.entries.append({ seqNum: d.nextSeq, kind: kind, level: level, minuteOfDay: minuteOfDay,
      went: if (kind == ReminderDue) NotYet else Done }),
    nextSeq: d.nextSeq + 1 }

pure def alwaysNoDiagnosticScoresShown(d: TodayDigest): bool =
  d.diagnosticScoresShown == 0 and d.entries.every(e => e.kind != DiagnosticScore)

pure def lawDiagnosticScoreAlwaysRefused(d: TodayDigest, level: VisibilityLevel, minuteOfDay: int): bool =
  not(canRecordRhythm(d, DiagnosticScore, level, minuteOfDay, TabletHost))
```

### The senior's display name is dynamic and, once known, never blanked

Updating the senior profile changes the displayed name used across Home and the timelines while rejecting empty labels, so a name once known is never blanked.

```quint
pure def canRenameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and nextName != "" and nextName != d.seniorName

pure def renameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): TodayDigest =
  { ...d, seniorName: nextName }

pure def stepDisplayNameNeverBlanked(before: TodayDigest, after: TodayDigest): bool =
  before.seniorName != "" implies after.seniorName != ""
```

## Story: See how each reminder went today

> As a caregiver, I want each of today's reminders shown with how it went (done,
> reminded, snoozed, not yet, skipped or missed) as the tablet recorded it, and
> never a guess.

### A reminder's outcome comes only from the tablet, and each outcome has its own words

Only the tablet records how a reminder went, for a reminder entry it reported, and never as "not known". Each outcome has distinct words that are its accessible name beside its glyph: "Done", "Asking now", "Snoozed", "Not yet", "Skipped", "Not marked done", and "Not known, tablet offline". A late Done after Missed is recorded like any other outcome.

```quint
pure def outcomeWords(o: Outcome): str =
  match o {
    | NotYet => "Not yet"
    | Reminded => "Asking now"
    | Snoozed => "Snoozed"
    | Done => "Done"
    | Skipped => "Skipped"
    | Missed => "Not marked done"
    | OutcomeUnknown => "Not known, tablet offline"
  }

pure def lawEachOutcomeHasDistinctWords(left: Outcome, right: Outcome): bool =
  (outcomeWords(left) == outcomeWords(right)) iff (left == right)

pure def isMissedReminder(e: DigestEntry): bool = e.kind == ReminderDue and e.went == Missed

pure def keepMissedReminderRows(needs: List[NeedsYouItem], entries: List[DigestEntry]): List[NeedsYouItem] =
  needs.select(n => n.kind != MissedReminderNeed or entries.some(e => e.seqNum == n.seq and isMissedReminder(e)))

pure def canRecordOutcome(d: TodayDigest, seq: int, went: Outcome, by: DigestActor): bool =
  by == TabletHost and went != OutcomeUnknown and
  d.entries.some(e => e.seqNum == seq and e.kind == ReminderDue and e.went != went)

pure def recordOutcome(d: TodayDigest, seq: int, went: Outcome, by: DigestActor): TodayDigest = {
  val updated = d.entries.listMap(e => if (e.seqNum == seq) { ...e, went: went } else e)
  { ...d, entries: updated, needs: keepMissedReminderRows(d.needs, updated) }
}

pure def alwaysOutcomesAreRecorded(d: TodayDigest): bool =
  d.entries.every(e => e.went != OutcomeUnknown and (e.kind != ReminderDue implies e.went == Done))
```

### While the tablet is offline, nothing after its last contact shows as known

Home shows each entry's recorded outcome while the tablet is online. Once the household relay reports the tablet offline, every entry at or after the tablet's last contact shows "Not known, tablet offline" instead, so no done, missed or not-yet mark appears for a time nobody could see.

```quint
pure def tabletOffline(d: TodayDigest): bool = d.tabletReported and not(d.health.online)

pure def shownOutcome(d: TodayDigest, e: DigestEntry): Outcome =
  if (tabletOffline(d) and e.minuteOfDay >= d.health.lastSeenMin) OutcomeUnknown else e.went

pure def lawOfflineOutcomesAfterLastContactAreUnknown(d: TodayDigest, e: DigestEntry): bool =
  (tabletOffline(d) and e.minuteOfDay >= d.health.lastSeenMin) implies shownOutcome(d, e) == OutcomeUnknown

pure def lawOnlineOutcomesAreAsRecorded(d: TodayDigest, e: DigestEntry): bool =
  not(tabletOffline(d)) implies shownOutcome(d, e) == e.went
```

## Story: Monitor live tablet health and stuck-task alerts

> As a caregiver, I want to see whether her tablet is online, when she last
> talked to Grace, whether its battery is low, and whether she is stuck on a
> task, so I know when to call or offer screen help.

### Tablet health telemetry stays bounded and respects sharing privacy

Each report from the tablet marks it online and updates battery percentage (`0` to `100`), Wi-Fi status, a monotonic last-contact time, when she last talked to Grace (never after the last contact) and any stuck-task alert. Only the household relay, which stops hearing from the tablet, reports it offline; the tablet never reports itself. While the senior has paused activity sharing, stuck-task details are withheld so only basic device readiness remains visible. Until the tablet's first report arrives nothing is known about it, so no battery, Wi-Fi or last-seen value is shown. Either the senior or the tablet host clears a stuck-task banner once resolved.

```quint
pure def canUpdateTabletHealth(d: TodayDigest, batteryPct: int, wifi: WifiStatus, lastSeenMin: int, graceTalkMin: int, stuckTask: StuckTaskKind, by: DigestActor): bool =
  by == TabletHost and batteryPct >= 0 and batteryPct <= 100 and
  lastSeenMin >= d.health.lastSeenMin and graceTalkMin >= d.health.lastGraceTalkMin and graceTalkMin <= lastSeenMin and
  (stuckTask == NoStuckTask or d.sharingEnabled)

pure def updateTabletHealth(d: TodayDigest, batteryPct: int, wifi: WifiStatus, lastSeenMin: int, graceTalkMin: int, stuckTask: StuckTaskKind, by: DigestActor): TodayDigest =
  { ...d, tabletReported: true,
    health: { batteryPct: batteryPct, wifi: wifi, lastSeenMin: lastSeenMin, stuckTask: stuckTask, online: true, lastGraceTalkMin: graceTalkMin } }

pure def canTabletWentOffline(d: TodayDigest, by: DigestActor): bool =
  by == CloudRelay and d.tabletReported and d.health.online

pure def tabletWentOffline(d: TodayDigest, by: DigestActor): TodayDigest =
  { ...d, health: { ...d.health, online: false } }

pure def canClearStuckTask(d: TodayDigest, by: DigestActor): bool =
  (by == TabletHost or by == SeniorOwner) and d.health.stuckTask != NoStuckTask

pure def clearStuckTask(d: TodayDigest, by: DigestActor): TodayDigest =
  { ...d, health: { ...d.health, stuckTask: NoStuckTask } }

pure def lowBattery(d: TodayDigest): bool = d.tabletReported and d.health.batteryPct < 20

pure def alwaysStuckTaskWasReported(d: TodayDigest): bool =
  d.health.stuckTask != NoStuckTask implies d.tabletReported

pure def stepTabletReportNeverForgotten(before: TodayDigest, after: TodayDigest): bool =
  before.tabletReported implies after.tabletReported

pure def alwaysTabletHealthBoundsValid(d: TodayDigest): bool =
  d.health.batteryPct >= 0 and d.health.batteryPct <= 100 and
  d.health.lastSeenMin >= 0 and d.health.lastGraceTalkMin >= 0 and d.health.lastGraceTalkMin <= d.health.lastSeenMin and
  (d.health.online implies d.tabletReported) and d.nextSeq >= 1

pure def stepOnlyTheRelayReportsOffline(before: TodayDigest, via: str, after: TodayDigest): bool =
  (before.health.online and not(after.health.online)) implies via == "tabletWentOffline"
```

## Story: See first what needs me

> As a caregiver, I want Home to list what is waiting on me, most urgent first:
> that I can't see her tablet, a hazard she reported, her asking for help, a
> call of hers I missed, a reminder she missed, a co-sign, a ride. And I want
> "Nothing needs you" only when that is true.

### Needs you rows stand only for what was observed, and a missed reminder row for a reminder the tablet recorded missed

The household relay raises a row when it observes something waiting on the caregiver: a home hazard she reported (raised with the caregiver's urgent alert), her ask for help, a call of hers that went unanswered, a co-sign, or a ride under way. It raises a missed-reminder row only for a reminder the tablet recorded as missed while sharing is on, and the row goes when the tablet records another outcome for it or the entry leaves Home. Each row appears once, and only the relay clears a row, when what it stood for is resolved, such as a call back connecting. The tablet-offline row is never stored: it is derived from the tablet being offline.

```quint
pure def hasNeed(d: TodayDigest, kind: NeedKind, refId: str, seq: int): bool =
  d.needs.some(n => n.kind == kind and n.refId == refId and n.seq == seq)

pure def canRaiseNeed(d: TodayDigest, kind: NeedKind, refId: str, atMin: int, by: DigestActor): bool =
  by == CloudRelay and kind != TabletOfflineNeed and kind != MissedReminderNeed and refId != "" and
  atMin >= 0 and atMin < 1440 and not(hasNeed(d, kind, refId, 0))

pure def raiseNeed(d: TodayDigest, kind: NeedKind, refId: str, atMin: int, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.append({ kind: kind, refId: refId, seq: 0, sinceMin: atMin }) }

pure def canRaiseMissedReminder(d: TodayDigest, seq: int, atMin: int, by: DigestActor): bool =
  by == CloudRelay and d.sharingEnabled and atMin >= 0 and atMin < 1440 and
  d.entries.some(e => e.seqNum == seq and isMissedReminder(e)) and not(hasNeed(d, MissedReminderNeed, "reminder", seq))

pure def raiseMissedReminder(d: TodayDigest, seq: int, atMin: int, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.append({ kind: MissedReminderNeed, refId: "reminder", seq: seq, sinceMin: atMin }) }

pure def canResolveNeed(d: TodayDigest, kind: NeedKind, refId: str, by: DigestActor): bool =
  by == CloudRelay and d.needs.some(n => n.kind == kind and n.refId == refId)

pure def resolveNeed(d: TodayDigest, kind: NeedKind, refId: str, by: DigestActor): TodayDigest =
  { ...d, needs: d.needs.select(n => not(n.kind == kind and n.refId == refId)) }

pure def alwaysMissedReminderRowsMatchMissedEntries(d: TodayDigest): bool =
  d.needs.every(n =>
    n.kind != TabletOfflineNeed and n.refId != "" and
    (n.kind == MissedReminderNeed implies d.entries.some(e => e.seqNum == n.seq and isMissedReminder(e))))

pure def stepNeedsRowsOnlyFromTheRelay(before: TodayDigest, via: str, after: TodayDigest): bool =
  after.needs.length() > before.needs.length() implies (via == "raiseNeed" or via == "raiseMissedReminder")
```

### Needs you leads with the offline warning while the tablet is offline, then ranks by urgency, and says "Nothing needs you" only when nothing does

Rows are ordered: can't see her tablet, then a hazard, her ask for help, a missed call, a missed reminder, a co-sign, and a ride. While the tablet is offline the first row is always "Can't see her tablet", with its last contact, so the calm "Nothing needs you" line never shows then.

```quint
pure def needRank(kind: NeedKind): int =
  match kind {
    | TabletOfflineNeed => 0
    | HazardNeed => 1
    | SheAskedNeed => 2
    | MissedCallNeed => 3
    | MissedReminderNeed => 4
    | CoSignNeed => 5
    | RideNeed => 6
  }

pure def offlineRows(d: TodayDigest): List[NeedsYouItem] =
  if (tabletOffline(d)) List({ kind: TabletOfflineNeed, refId: "tablet", seq: 0, sinceMin: d.health.lastSeenMin }) else List()

pure def needsShown(d: TodayDigest): List[NeedsYouItem] =
  offlineRows(d).concat(List(1, 2, 3, 4, 5, 6).foldl(List(), (acc, r) => acc.concat(d.needs.select(n => needRank(n.kind) == r))))

pure def nothingNeedsYou(d: TodayDigest): bool = not(tabletOffline(d)) and d.needs.length() == 0

pure def lawOfflineRowLeadsAndIsNeverCalm(d: TodayDigest): bool =
  tabletOffline(d) implies
    (needsShown(d).nthOr(0, { kind: HazardNeed, refId: "", seq: 0, sinceMin: 0 }).kind == TabletOfflineNeed and
      not(nothingNeedsYou(d)))

pure def lawHazardLeadsWhileOnline(d: TodayDigest): bool =
  (not(tabletOffline(d)) and d.needs.some(n => n.kind == HazardNeed)) implies
    needsShown(d).nthOr(0, { kind: RideNeed, refId: "", seq: 0, sinceMin: 0 }).kind == HazardNeed
```

## Story: Respect CarePlanMode privacy boundaries on Home

> As an older adult, I want my chosen CarePlanMode and sharing switch to govern
> what appears on my family's Home screen, immediately clearing cached detail
> whenever I tighten privacy.

### A primary caregiver changes the care plan only outside Independent

The senior may change the care plan at any time. While the plan is `Independent` nobody else may; once the senior has moved it to `Collaborative` or `ManagedMemorySupport`, the `PrimaryCaregiver` may adjust it too.

```quint
pure def canChangeCarePlanMode(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and d.careMode != Independent)) and nextMode != d.careMode

pure def lawIndependentCarePlanChangesOnlyByTheSenior(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (d.careMode == Independent and by != SeniorOwner) implies not(canChangeCarePlanMode(d, nextMode, by))
```

### Tightening CarePlanMode or pausing sharing purges out-of-scope timeline entries

Under `Independent`, only `SummaryOnly` items may appear. `Collaborative` adds `DetailedTimeline`, and `ManagedMemorySupport` adds `FullCareOversight`. Whenever `CarePlanMode` becomes more restrictive, cached entries are purged immediately so no higher-detail history lingers on the caregiver's device; when the senior pauses sharing, the timeline, any stuck-task alert and every missed-reminder row clear immediately.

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
    health: if (allowSharing) d.health else { ...d.health, stuckTask: NoStuckTask } }
}

pure def alwaysActivityDigestRespectsPrivacyScope(d: TodayDigest): bool =
  (not(d.sharingEnabled) implies (d.entries.length() == 0 and d.health.stuckTask == NoStuckTask)) and
  d.entries.every(e => levelRank(e.level) <= modeRank(d.careMode))

pure def stepTighteningPrivacyNeverRetainsOutOfScopeEntries(before: TodayDigest, after: TodayDigest): bool =
  after.entries.every(e => levelRank(e.level) <= modeRank(after.careMode))

pure def lawIndependentBlocksDetailedTimeline(d: TodayDigest, kind: RhythmKind, minuteOfDay: int): bool =
  d.careMode == Independent implies not(canRecordRhythm(d, kind, DetailedTimeline, minuteOfDay, TabletHost))
```

### Outcomes, an offline tablet, every kind of Needs you row, stuck tasks, a privacy pause and managed oversight are reachable

```quint
pure val batteryPctValues = Set(-5, 0, 15, 85, 100, 105)
pure val lastSeenMinValues = Set(-1, 0, 5, 480, 600)
pure val graceTalkMinValues = Set(-1, 0, 5, 470)
pure val minuteOfDayValues = Set(-1, 460, 484, 720, 1500)
pure val atMinValues = Set(-1, 0, 490, 1500)
pure val seqValues = Set(0, 1, 2)
pure val refIdValues = Set("", "call-1", "ride-1")
pure val nextNameValues = Set("", "Margaret", "Arthur")
pure val dValues = Set(initial, { ...initial, careMode: Collaborative }, { ...initial, careMode: ManagedMemorySupport },
  updateTabletHealth(initial, 62, WifiConnected, 480, 470, NoStuckTask, TabletHost),
  tabletWentOffline(updateTabletHealth(initial, 62, WifiConnected, 480, 470, NoStuckTask, TabletHost), CloudRelay),
  raiseNeed(updateTabletHealth(initial, 62, WifiConnected, 480, 470, NoStuckTask, TabletHost), HazardNeed, "call-1", 490, CloudRelay))
pure val eValues = Set(
  { seqNum: 1, kind: ReminderDue, level: SummaryOnly, minuteOfDay: 460, went: Done },
  { seqNum: 2, kind: ReminderDue, level: SummaryOnly, minuteOfDay: 720, went: Missed })
pure val weight_recordRhythm = 4
pure val weight_recordOutcome = 4
pure val weight_raiseNeed = 3

pure def sometimesRhythmTimelineRecorded(d: TodayDigest): bool =
  d.entries.some(e => e.kind == ReminderDue and e.went == Done)

pure def sometimesOfflineHidesLaterOutcomes(d: TodayDigest): bool =
  tabletOffline(d) and d.entries.some(e => e.minuteOfDay >= d.health.lastSeenMin)

pure def sometimesMissedReminderNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == MissedReminderNeed)

pure def sometimesMissedCallNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == MissedCallNeed)

pure def sometimesHazardNeedsYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == HazardNeed)

pure def sometimesCoSignAndRideNeedYou(d: TodayDigest): bool =
  d.needs.some(n => n.kind == CoSignNeed) and d.needs.some(n => n.kind == RideNeed)

pure def sometimesStuckTaskAlertShown(d: TodayDigest): bool =
  d.health.stuckTask != NoStuckTask

pure def sometimesPrivacyPausedClearsDigest(d: TodayDigest): bool =
  not(d.sharingEnabled) and d.entries.length() == 0

pure def sometimesManagedModeAllowsOversight(d: TodayDigest): bool =
  d.careMode == ManagedMemorySupport and d.entries.some(e => e.level == FullCareOversight)

pure val eval_witness_sometimesRhythmTimelineRecorded = (
  ("recordRhythm", ReminderDue, SummaryOnly, 460, TabletHost),
  ("recordOutcome", 1, Done, TabletHost))

pure val eval_witness_sometimesOfflineHidesLaterOutcomes = (
  ("updateTabletHealth", 62, WifiConnected, 480, 470, NoStuckTask, TabletHost),
  ("recordRhythm", ReminderDue, SummaryOnly, 720, TabletHost),
  ("tabletWentOffline", CloudRelay))

pure val eval_witness_sometimesMissedReminderNeedsYou = (
  ("recordRhythm", ReminderDue, SummaryOnly, 460, TabletHost),
  ("recordOutcome", 1, Missed, TabletHost),
  ("raiseMissedReminder", 1, 490, CloudRelay))

pure val eval_witness_sometimesMissedCallNeedsYou = ("raiseNeed", MissedCallNeed, "call-1", 490, CloudRelay)

pure val eval_witness_sometimesHazardNeedsYou = ("raiseNeed", HazardNeed, "call-1", 490, CloudRelay)

pure val eval_witness_sometimesCoSignAndRideNeedYou = (
  ("raiseNeed", CoSignNeed, "ride-1", 490, CloudRelay),
  ("raiseNeed", RideNeed, "ride-1", 490, CloudRelay))

pure val eval_witness_canResolveNeed = (
  ("raiseNeed", MissedCallNeed, "call-1", 490, CloudRelay),
  ("resolveNeed", MissedCallNeed, "call-1", CloudRelay))

pure val eval_witness_sometimesManagedModeAllowsOversight = (
  ("changeCarePlanMode", ManagedMemorySupport, SeniorOwner),
  ("recordRhythm", ReminderDue, FullCareOversight, 484, TabletHost))

pure val eval_witness_canClearStuckTask = (
  ("updateTabletHealth", 62, WifiConnected, 5, 0, StuckSignIn, TabletHost),
  ("clearStuckTask", SeniorOwner))
```
