# Proactive Senior Wellness Check-Ins, Cognitive Enrichment and Layout Stability Lock

Grace delivers senior-paced proactive daily companionship and cognitive enrichment across the tablet without any external hardware recorder, wearable, or dedicated AI phone number. Proactive check-ins respect configured quiet hours, daily frequency caps, senior snooze, and senior opt-out so Grace never feels repetitive or intrusive. Entertainment and utility modules (solo and 2-player family games, ad-free music and radio, audiobooks and podcasts with voice bookmarking, Life Story Memoir, and Toolbox utilities such as Magnifier, Flashlight, and Calculator) are individually toggleable per household care plan. Under `ManagedMemorySupport`, a strict Layout Stability Lock prevents unapproved Home tile changes or surprise call-overlay widget injections (such as injecting a disabled game icon during a family video call).

## Story: Offer senior-paced proactive daily check-ins respecting quiet hours, snooze and opt-out

> As an older adult, I want Grace to offer gentle daily wellness check-ins on my schedule while honoring my quiet hours, snooze requests, daily cap, and opt-out preference, using only my tablet with no external wearable or recorder.

### Proactive check-ins pause for quiet hours, snooze, opt-out and daily limits

Proactive check-ins fire only when quiet hours are inactive, the senior has not opted out of proactive prompts, the current check-in is neither active nor snoozed, and the daily cap has not been reached. Turning quiet hours on or opting out immediately dismisses any currently prompted check-in card. No external hardware recorder is ever attached.

```quint
type EnrichmentActor = SeniorParticipant | PrimaryAdmin | ProactiveScheduler | ReleaseUpdater
type CarePlanTier = IndependentTier | CollaborativeTier | ManagedMemorySupport
type EnrichmentModule =
  | GamesModule
  | RadioAndMusicModule
  | AudiobooksAndPodcastsModule
  | LifeStoryMemoirModule
  | UtilityToolboxModule
type CheckInStatus = CheckInIdle | CheckInPrompted | CheckInSnoozed | CheckInCompleted
type EnrichmentEffect =
  | ProactiveCheckInOffered({ checkInCountToday: int })
  | CheckInSnoozedBySenior
  | ModuleOpened({ openedModule: EnrichmentModule })
  | LayoutMutationBlocked
  | CallOverlayBlocked({ blockedModule: EnrichmentModule })
type WellnessEnrichment = {
  carePlan: CarePlanTier,
  layoutLocked: bool,
  approvedLayoutVersion: int,
  homeTileCount: int,
  callOverlayWidgetCount: int,
  quietHoursActive: bool,
  proactiveOptOut: bool,
  dailyCheckInCap: int,
  checkInsToday: int,
  checkInStatus: CheckInStatus,
  gamesEnabled: bool,
  radioEnabled: bool,
  audiobooksEnabled: bool,
  memoirEnabled: bool,
  toolboxEnabled: bool,
  activeModuleOpen: bool,
  activeModule: EnrichmentModule,
  externalRecorderAttached: bool
}
type EnrichmentStep = { state: WellnessEnrichment, out: List[EnrichmentEffect] }

pure val initial: WellnessEnrichment = {
  carePlan: CollaborativeTier,
  layoutLocked: false,
  approvedLayoutVersion: 1,
  homeTileCount: 6,
  callOverlayWidgetCount: 0,
  quietHoursActive: false,
  proactiveOptOut: false,
  dailyCheckInCap: 3,
  checkInsToday: 0,
  checkInStatus: CheckInIdle,
  gamesEnabled: true,
  radioEnabled: true,
  audiobooksEnabled: true,
  memoirEnabled: true,
  toolboxEnabled: true,
  activeModuleOpen: false,
  activeModule: RadioAndMusicModule,
  externalRecorderAttached: false
}

pure def isModuleEnabled(w: WellnessEnrichment, modKind: EnrichmentModule): bool =
  match modKind {
    | GamesModule => w.gamesEnabled
    | RadioAndMusicModule => w.radioEnabled
    | AudiobooksAndPodcastsModule => w.audiobooksEnabled
    | LifeStoryMemoirModule => w.memoirEnabled
    | UtilityToolboxModule => w.toolboxEnabled
  }

pure def canSetQuietHours(w: WellnessEnrichment, active: bool, by: EnrichmentActor): bool =
  (by == SeniorParticipant or by == PrimaryAdmin) and active != w.quietHoursActive

pure def setQuietHours(w: WellnessEnrichment, active: bool, by: EnrichmentActor): WellnessEnrichment = {
  ...w,
  quietHoursActive: active,
  checkInStatus: if (active and w.checkInStatus == CheckInPrompted) CheckInIdle else w.checkInStatus
}

pure def canSetProactiveOptOut(w: WellnessEnrichment, optedOut: bool, by: EnrichmentActor): bool =
  by == SeniorParticipant and optedOut != w.proactiveOptOut

pure def setProactiveOptOut(w: WellnessEnrichment, optedOut: bool, by: EnrichmentActor): WellnessEnrichment = {
  ...w,
  proactiveOptOut: optedOut,
  checkInStatus: if (optedOut and w.checkInStatus == CheckInPrompted) CheckInIdle else w.checkInStatus
}

pure def canOfferProactiveCheckIn(w: WellnessEnrichment, by: EnrichmentActor): bool =
  by == ProactiveScheduler and
  not(w.quietHoursActive) and
  not(w.proactiveOptOut) and
  w.checkInStatus != CheckInPrompted and
  w.checkInStatus != CheckInSnoozed and
  w.checkInsToday < w.dailyCheckInCap

pure def offerProactiveCheckIn(w: WellnessEnrichment, by: EnrichmentActor): EnrichmentStep = {
  val nextCount = w.checkInsToday + 1
  {
    state: {
      ...w,
      checkInsToday: nextCount,
      checkInStatus: CheckInPrompted
    },
    out: List(ProactiveCheckInOffered({ checkInCountToday: nextCount }))
  }
}

pure def canSnoozeCheckIn(w: WellnessEnrichment, by: EnrichmentActor): bool =
  by == SeniorParticipant and w.checkInStatus == CheckInPrompted

pure def snoozeCheckIn(w: WellnessEnrichment, by: EnrichmentActor): EnrichmentStep = {
  state: { ...w, checkInStatus: CheckInSnoozed },
  out: List(CheckInSnoozedBySenior)
}

pure def canCompleteCheckIn(w: WellnessEnrichment, by: EnrichmentActor): bool =
  by == SeniorParticipant and w.checkInStatus == CheckInPrompted

pure def completeCheckIn(w: WellnessEnrichment, by: EnrichmentActor): WellnessEnrichment =
  { ...w, checkInStatus: CheckInCompleted }

pure def canResetDailyCheckIns(w: WellnessEnrichment, by: EnrichmentActor): bool =
  by == ProactiveScheduler and (w.checkInsToday > 0 or w.checkInStatus != CheckInIdle)

pure def resetDailyCheckIns(w: WellnessEnrichment, by: EnrichmentActor): WellnessEnrichment =
  { ...w, checkInsToday: 0, checkInStatus: CheckInIdle }
```

## Story: Toggle enrichment modules and enforce ManagedMemorySupport Layout Stability Lock

> As a primary caregiver supporting a parent with memory changes, I want to toggle games, radio, audiobooks, memoir, and toolbox utilities individually and enforce a Layout Stability Lock in `ManagedMemorySupport` so unapproved Home tile changes or surprise call-overlay icons never appear.

### Disabled modules stay inaccessible and ManagedMemorySupport blocks unapproved tile or call-overlay injections

Enabling or disabling a module updates its household toggle and immediately closes that module if it was open. Switching into `ManagedMemorySupport` engages `layoutLocked` and clears call-overlay widgets to zero. Under `layoutLocked`, software release updates cannot alter Home tile counts or inject call-overlay widgets; only `PrimaryAdmin` may publish an explicit Home tile change, advancing `approvedLayoutVersion`, and call-overlay widgets are refused whenever the layout is locked or the module is disabled.

```quint
pure def canSetCarePlanTier(w: WellnessEnrichment, nextTier: CarePlanTier, by: EnrichmentActor): bool =
  by == PrimaryAdmin and nextTier != w.carePlan

pure def setCarePlanTier(w: WellnessEnrichment, nextTier: CarePlanTier, by: EnrichmentActor): WellnessEnrichment = {
  val shouldLock = nextTier == ManagedMemorySupport
  {
    ...w,
    carePlan: nextTier,
    layoutLocked: shouldLock,
    callOverlayWidgetCount: if (shouldLock) 0 else w.callOverlayWidgetCount
  }
}

pure def canToggleModule(w: WellnessEnrichment, modKind: EnrichmentModule, enableMod: bool, by: EnrichmentActor): bool =
  (by == PrimaryAdmin or (by == SeniorParticipant and w.carePlan == IndependentTier)) and
  isModuleEnabled(w, modKind) != enableMod

pure def toggleModule(w: WellnessEnrichment, modKind: EnrichmentModule, enableMod: bool, by: EnrichmentActor): WellnessEnrichment = {
  val closeNow = not(enableMod) and w.activeModuleOpen and w.activeModule == modKind
  {
    ...w,
    gamesEnabled: if (modKind == GamesModule) enableMod else w.gamesEnabled,
    radioEnabled: if (modKind == RadioAndMusicModule) enableMod else w.radioEnabled,
    audiobooksEnabled: if (modKind == AudiobooksAndPodcastsModule) enableMod else w.audiobooksEnabled,
    memoirEnabled: if (modKind == LifeStoryMemoirModule) enableMod else w.memoirEnabled,
    toolboxEnabled: if (modKind == UtilityToolboxModule) enableMod else w.toolboxEnabled,
    activeModuleOpen: if (closeNow) false else w.activeModuleOpen
  }
}

pure def canOpenModule(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): bool =
  by == SeniorParticipant and isModuleEnabled(w, modKind)

pure def openModule(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): EnrichmentStep = {
  state: { ...w, activeModuleOpen: true, activeModule: modKind },
  out: List(ModuleOpened({ openedModule: modKind }))
}

pure def canCloseModule(w: WellnessEnrichment, by: EnrichmentActor): bool =
  by == SeniorParticipant and w.activeModuleOpen

pure def closeModule(w: WellnessEnrichment, by: EnrichmentActor): WellnessEnrichment =
  { ...w, activeModuleOpen: false }

pure def canApplyApprovedHomeTileChange(w: WellnessEnrichment, nextTileCount: int, by: EnrichmentActor): bool =
  by == PrimaryAdmin and nextTileCount >= 1 and nextTileCount <= 8 and nextTileCount != w.homeTileCount

pure def applyApprovedHomeTileChange(w: WellnessEnrichment, nextTileCount: int, by: EnrichmentActor): WellnessEnrichment =
  { ...w, homeTileCount: nextTileCount, approvedLayoutVersion: w.approvedLayoutVersion + 1 }

pure def canAttachCallOverlayWidget(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): bool =
  by == PrimaryAdmin and not(w.layoutLocked) and isModuleEnabled(w, modKind) and w.callOverlayWidgetCount < 2

pure def attachCallOverlayWidget(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): WellnessEnrichment =
  { ...w, callOverlayWidgetCount: w.callOverlayWidgetCount + 1 }

pure def canBlockUnapprovedInjection(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): bool =
  by == ReleaseUpdater and (w.layoutLocked or not(isModuleEnabled(w, modKind)))

pure def blockUnapprovedInjection(w: WellnessEnrichment, modKind: EnrichmentModule, by: EnrichmentActor): EnrichmentStep = {
  state: w,
  out: List(LayoutMutationBlocked, CallOverlayBlocked({ blockedModule: modKind }))
}

pure def alwaysProactiveCheckInRespectsQuietHoursSnoozeAndOptOut(w: WellnessEnrichment): bool =
  (w.checkInStatus == CheckInPrompted implies (not(w.quietHoursActive) and not(w.proactiveOptOut))) and
  w.checkInsToday >= 0 and w.dailyCheckInCap >= 1 and w.checkInsToday <= w.dailyCheckInCap

pure def alwaysActiveModuleIsEnabled(w: WellnessEnrichment): bool =
  w.activeModuleOpen implies isModuleEnabled(w, w.activeModule)

pure def alwaysManagedMemorySupportLocksLayoutAndCallOverlays(w: WellnessEnrichment): bool =
  (w.carePlan == ManagedMemorySupport implies w.layoutLocked) and
  (w.layoutLocked implies w.callOverlayWidgetCount == 0) and
  w.homeTileCount >= 1 and w.homeTileCount <= 8 and
  w.callOverlayWidgetCount >= 0 and w.approvedLayoutVersion >= 1

pure def alwaysZeroExternalHardwareRecorder(w: WellnessEnrichment): bool =
  not(w.externalRecorderAttached)

pure def stepLayoutStabilityLockBlocksUnapprovedMutations(
  before: WellnessEnrichment,
  via: str,
  after: WellnessEnrichment
): bool =
  (before.layoutLocked and via != "applyApprovedHomeTileChange") implies
    (after.homeTileCount == before.homeTileCount and after.callOverlayWidgetCount == 0)

pure def lawQuietHoursBlocksProactiveCheckIn(w: WellnessEnrichment): bool =
  w.quietHoursActive implies not(canOfferProactiveCheckIn(w, ProactiveScheduler))

pure def lawSnoozeAndOptOutBlockProactiveCheckIn(w: WellnessEnrichment): bool =
  (w.proactiveOptOut or w.checkInStatus == CheckInSnoozed) implies
    not(canOfferProactiveCheckIn(w, ProactiveScheduler))

pure def lawDisabledModuleCannotOpenOrOverlay(w: WellnessEnrichment, modKind: EnrichmentModule): bool =
  not(isModuleEnabled(w, modKind)) implies
    (not(canOpenModule(w, modKind, SeniorParticipant)) and
     not(canAttachCallOverlayWidget(w, modKind, PrimaryAdmin)))

pure def lawReleaseUpdaterNeverMutatesHomeLayout(w: WellnessEnrichment, nextTileCount: int): bool =
  not(canApplyApprovedHomeTileChange(w, nextTileCount, ReleaseUpdater))

pure def lawManagedMemoryBlocksCallOverlay(w: WellnessEnrichment, modKind: EnrichmentModule): bool =
  (w.carePlan == ManagedMemorySupport and w.layoutLocked) implies
    not(canAttachCallOverlayWidget(w, modKind, PrimaryAdmin))
```

### Proactive check-ins, snooze, opt-out, module toggling and ManagedMemorySupport lock are reachable

```quint
pure val nextTileCountValues = Set(0, 4, 6, 9)
pure val wValues = Set(
  initial,
  setQuietHours(initial, true, SeniorParticipant),
  setProactiveOptOut(initial, true, SeniorParticipant),
  snoozeCheckIn(offerProactiveCheckIn(initial, ProactiveScheduler).state, SeniorParticipant).state,
  setCarePlanTier(initial, ManagedMemorySupport, PrimaryAdmin),
  toggleModule(initial, GamesModule, false, PrimaryAdmin)
)

pure def sometimesProactiveCheckInOfferedAndCompleted(w: WellnessEnrichment): bool =
  w.checkInsToday > 0 and w.checkInStatus == CheckInCompleted

pure def sometimesCheckInSnoozedBySenior(w: WellnessEnrichment): bool =
  w.checkInStatus == CheckInSnoozed

pure def sometimesEnrichmentModuleOpened(w: WellnessEnrichment): bool =
  w.activeModuleOpen and w.activeModule == LifeStoryMemoirModule

pure def sometimesManagedMemoryLayoutLockedWithGamesOff(w: WellnessEnrichment): bool =
  w.carePlan == ManagedMemorySupport and w.layoutLocked and
  not(w.gamesEnabled) and w.callOverlayWidgetCount == 0

pure val eval_witness_sometimesProactiveCheckInOfferedAndCompleted = (
  ("offerProactiveCheckIn", ProactiveScheduler),
  ("completeCheckIn", SeniorParticipant)
)

pure val eval_witness_sometimesCheckInSnoozedBySenior = (
  ("offerProactiveCheckIn", ProactiveScheduler),
  ("snoozeCheckIn", SeniorParticipant)
)

pure val eval_witness_sometimesEnrichmentModuleOpened =
  ("openModule", LifeStoryMemoirModule, SeniorParticipant)

pure val eval_witness_sometimesManagedMemoryLayoutLockedWithGamesOff = (
  ("setCarePlanTier", ManagedMemorySupport, PrimaryAdmin),
  ("toggleModule", GamesModule, false, PrimaryAdmin),
  ("blockUnapprovedInjection", GamesModule, ReleaseUpdater)
)

pure val eval_witness_canResetDailyCheckIns = (
  ("offerProactiveCheckIn", ProactiveScheduler),
  ("resetDailyCheckIns", ProactiveScheduler)
)

pure val eval_witness_canCloseModule = (
  ("openModule", GamesModule, SeniorParticipant),
  ("closeModule", SeniorParticipant)
)
```
