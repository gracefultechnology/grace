# Companion Today digest and tablet health

The Today tab of the Caregiver Companion App (`apps/companion`) presents a calm narrative summary of the senior's day — wake time, medication check-ins, meals, and daily activity — alongside live senior tablet health (battery percentage, Wi-Fi connectivity, last-seen minutes, and any active stuck-task alert). Every item surfaced on the Today tab strictly obeys the household's `CarePlanMode` (`Independent`, `Collaborative`, or `ManagedMemorySupport`) and the senior's sharing toggle. Under FDA January 2026 General Wellness boundaries, the consumer Today digest never displays clinical diagnostic scores or algorithmic medical assessments.

## Story: Follow the senior's daily rhythm without clinical diagnoses

> As a caregiver checking the Today tab, I want a clear timeline of wake, pill, meal, and activity updates under the senior's actual name without any misleading clinical diagnosis scores.

### Only non-diagnostic wellness rhythm entries enter the Today timeline

The tablet host reports daily rhythm events (`WakeUp`, `PillsLogged`, `MealLogged`, `ActivityNote`) tagged with their visibility level and minute of day. Clinical diagnostic scores (`DiagnosticScore`) are refused at ingestion so the Today digest stays strictly within non-SaMD wellness journaling and administrative care coordination. A device that has heard nothing from the household starts with no name, the most private care plan and a tablet that has not reported.

```quint
type DigestActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | FamilyMember | CareHelper | TabletHost
type CarePlanMode = Independent | Collaborative | ManagedMemorySupport
type VisibilityLevel = SummaryOnly | DetailedTimeline | FullCareOversight
type RhythmKind = WakeUp | PillsLogged | MealLogged | ActivityNote | DiagnosticScore
type WifiStatus = WifiConnected | WifiWeak | WifiOffline
type StuckTaskKind = NoStuckTask | StuckWebsitePrompt | StuckSignIn | StuckPaymentReview

type TabletHealth = {
  batteryPct: int,
  wifi: WifiStatus,
  lastSeenMin: int,
  stuckTask: StuckTaskKind
}

type DigestEntry = {
  seqNum: int,
  kind: RhythmKind,
  level: VisibilityLevel,
  minuteOfDay: int
}

type TodayDigest = {
  seniorName: str,
  careMode: CarePlanMode,
  sharingEnabled: bool,
  entries: List[DigestEntry],
  nextSeq: int,
  tabletReported: bool,
  health: TabletHealth,
  diagnosticScoresShown: int
}

pure val initial: TodayDigest = {
  seniorName: "",
  careMode: Independent,
  sharingEnabled: true,
  entries: List(),
  nextSeq: 1,
  tabletReported: false,
  health: { batteryPct: 0, wifi: WifiOffline, lastSeenMin: 0, stuckTask: NoStuckTask },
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
    entries: d.entries.append({ seqNum: d.nextSeq, kind: kind, level: level, minuteOfDay: minuteOfDay }),
    nextSeq: d.nextSeq + 1 }

pure def alwaysNoDiagnosticScoresShown(d: TodayDigest): bool =
  d.diagnosticScoresShown == 0 and d.entries.every(e => e.kind != DiagnosticScore)

pure def lawDiagnosticScoreAlwaysRefused(d: TodayDigest, level: VisibilityLevel, minuteOfDay: int): bool =
  not(canRecordRhythm(d, DiagnosticScore, level, minuteOfDay, TabletHost))
```

### The senior's display name is dynamic and, once known, never blanked

Updating the senior profile changes the displayed name used across Today headers and timelines while rejecting empty labels, so a name once known is never blanked.

```quint
pure def canRenameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): bool =
  (by == SeniorOwner or by == PrimaryCaregiver) and nextName != "" and nextName != d.seniorName

pure def renameSeniorProfile(d: TodayDigest, nextName: str, by: DigestActor): TodayDigest =
  { ...d, seniorName: nextName }

pure def stepDisplayNameNeverBlanked(before: TodayDigest, after: TodayDigest): bool =
  before.seniorName != "" implies after.seniorName != ""
```

## Story: Monitor live tablet health and stuck-task alerts

> As a caregiver, I want to see the senior tablet's battery level, Wi-Fi status, last check-in time, and whether the senior is stuck on a task so I know when to offer remote help.

### Tablet health telemetry stays bounded and respects sharing privacy

Health reports update battery percentage (`0` to `100`), Wi-Fi status, monotonic last-seen time, and active stuck-task alerts. While the senior has paused activity sharing, stuck-task details are withheld so only basic device readiness remains visible. Until the tablet's first report arrives nothing is known about it, so no battery, Wi-Fi or last-seen value is shown. Either the senior or the tablet host clears a stuck-task banner once resolved.

```quint
pure def canUpdateTabletHealth(d: TodayDigest, batteryPct: int, wifi: WifiStatus, lastSeenMin: int, stuckTask: StuckTaskKind, by: DigestActor): bool =
  by == TabletHost and batteryPct >= 0 and batteryPct <= 100 and
  lastSeenMin >= d.health.lastSeenMin and (stuckTask == NoStuckTask or d.sharingEnabled)

pure def updateTabletHealth(d: TodayDigest, batteryPct: int, wifi: WifiStatus, lastSeenMin: int, stuckTask: StuckTaskKind, by: DigestActor): TodayDigest =
  { ...d, tabletReported: true, health: { batteryPct: batteryPct, wifi: wifi, lastSeenMin: lastSeenMin, stuckTask: stuckTask } }

pure def canClearStuckTask(d: TodayDigest, by: DigestActor): bool =
  (by == TabletHost or by == SeniorOwner) and d.health.stuckTask != NoStuckTask

pure def clearStuckTask(d: TodayDigest, by: DigestActor): TodayDigest =
  { ...d, health: { ...d.health, stuckTask: NoStuckTask } }

pure def alwaysStuckTaskWasReported(d: TodayDigest): bool =
  d.health.stuckTask != NoStuckTask implies d.tabletReported

pure def stepTabletReportNeverForgotten(before: TodayDigest, after: TodayDigest): bool =
  before.tabletReported implies after.tabletReported

pure def alwaysTabletHealthBoundsValid(d: TodayDigest): bool =
  d.health.batteryPct >= 0 and d.health.batteryPct <= 100 and
  d.health.lastSeenMin >= 0 and d.nextSeq >= 1
```

## Story: Respect CarePlanMode privacy boundaries on the Today tab

> As an older adult, I want my chosen CarePlanMode and sharing switch to govern what appears on my family's Today screen, immediately clearing cached detail whenever I tighten privacy.

### A primary caregiver changes the care plan only outside Independent

The senior may change the care plan at any time. While the plan is `Independent` nobody else may; once the senior has moved it to `Collaborative` or `ManagedMemorySupport`, the `PrimaryCaregiver` may adjust it too.

```quint
pure def canChangeCarePlanMode(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (by == SeniorOwner or (by == PrimaryCaregiver and d.careMode != Independent)) and nextMode != d.careMode

pure def lawIndependentCarePlanChangesOnlyByTheSenior(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): bool =
  (d.careMode == Independent and by != SeniorOwner) implies not(canChangeCarePlanMode(d, nextMode, by))
```

### Tightening CarePlanMode or pausing sharing purges out-of-scope timeline entries

Under `Independent`, only `SummaryOnly` items may appear. `Collaborative` adds `DetailedTimeline`, and `ManagedMemorySupport` adds `FullCareOversight`. Whenever `CarePlanMode` becomes more restrictive, cached entries are purged immediately so no higher-detail history lingers on the caregiver's device; when the senior pauses sharing, both the timeline and any stuck-task alert clear immediately.

```quint
pure def changeCarePlanMode(d: TodayDigest, nextMode: CarePlanMode, by: DigestActor): TodayDigest =
  { ...d,
    careMode: nextMode,
    entries: if (modeRank(nextMode) >= modeRank(d.careMode)) d.entries else List() }

pure def canSetSharingEnabled(d: TodayDigest, allowSharing: bool, by: DigestActor): bool =
  by == SeniorOwner and allowSharing != d.sharingEnabled

pure def setSharingEnabled(d: TodayDigest, allowSharing: bool, by: DigestActor): TodayDigest =
  { ...d,
    sharingEnabled: allowSharing,
    entries: if (allowSharing) d.entries else List(),
    health: if (allowSharing) d.health else { ...d.health, stuckTask: NoStuckTask } }

pure def alwaysActivityDigestRespectsPrivacyScope(d: TodayDigest): bool =
  (not(d.sharingEnabled) implies (d.entries.length() == 0 and d.health.stuckTask == NoStuckTask)) and
  d.entries.every(e => levelRank(e.level) <= modeRank(d.careMode))

pure def stepTighteningPrivacyNeverRetainsOutOfScopeEntries(before: TodayDigest, after: TodayDigest): bool =
  after.entries.every(e => levelRank(e.level) <= modeRank(after.careMode))

pure def lawIndependentBlocksDetailedTimeline(d: TodayDigest, kind: RhythmKind, minuteOfDay: int): bool =
  d.careMode == Independent implies not(canRecordRhythm(d, kind, DetailedTimeline, minuteOfDay, TabletHost))
```

### Daily rhythm, stuck tasks, privacy pause and managed oversight are reachable

```quint
pure val batteryPctValues = Set(-5, 0, 15, 85, 100, 105)
pure val lastSeenMinValues = Set(-1, 0, 5, 10)
pure val minuteOfDayValues = Set(-1, 460, 484, 720, 1500)
pure val nextNameValues = Set("", "Margaret", "Arthur")
pure val dValues = Set(initial, { ...initial, careMode: Collaborative }, { ...initial, careMode: ManagedMemorySupport })

pure def sometimesRhythmTimelineRecorded(d: TodayDigest): bool =
  d.entries.some(e => e.kind == PillsLogged)

pure def sometimesStuckTaskAlertShown(d: TodayDigest): bool =
  d.health.stuckTask != NoStuckTask

pure def sometimesPrivacyPausedClearsDigest(d: TodayDigest): bool =
  not(d.sharingEnabled) and d.entries.length() == 0

pure def sometimesManagedModeAllowsOversight(d: TodayDigest): bool =
  d.careMode == ManagedMemorySupport and d.entries.some(e => e.level == FullCareOversight)

pure val eval_witness_sometimesManagedModeAllowsOversight = (
  ("changeCarePlanMode", ManagedMemorySupport, SeniorOwner),
  ("recordRhythm", PillsLogged, FullCareOversight, 484, TabletHost))

pure val eval_witness_canClearStuckTask = (
  ("updateTabletHealth", 62, WifiConnected, 5, StuckSignIn, TabletHost),
  ("clearStuckTask", SeniorOwner))
```
