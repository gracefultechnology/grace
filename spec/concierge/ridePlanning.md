# Multi-leg appointment-linked ride planning and failover

Grace plans single-leg and round-trip rides around calendar appointments and mobility needs, computing pickup buffers from travel ETA, check-in lead time and mobility boarding requirements. Medical rides route exclusively through HIPAA BAA providers with deterministic failover (`UberHealth` to `LyftHealthcare` to `HumanWav`), non-medical errands scrub medical PHI before Zone-2 dispatch and a flexible `"Ready to Go Home"` return leg stays preserved even when a clinic runs late.

## Story: Plan an appointment-linked ride with mobility buffers and zero driver PHI

> As an older adult or caregiver, I want Grace to schedule pickups with enough time for my mobility needs, keep my medical notes private from rideshare drivers and non-BAA services and require caregiver approval when a fare exceeds my cap.

### Pickup times include travel, check-in and mobility boarding buffers while isolating medical notes

`SecretMedicalNote` statically isolates clinical appointment details from both `driverInstructions` and `zoneTwoPayload`. Medical appointments route only to HIPAA BAA or human wheelchair-accessible providers (`UberHealth`, `LyftHealthcare`, `HumanWav`), never to non-BAA `ZoneTwoStandard`. Every medical appointment stages a flexible return leg (`ReturnFlexibleStaged`).

```quint
type SecretMedicalNote = str
type RideActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | RideOrchestrator | DriverWebhook | ConciergeHuman
type MobilityClass = Standard | WheelchairAccessible | DoorThroughDoor
type RideProvider = NoProvider | UberHealth | LyftHealthcare | HumanWav | ZoneTwoStandard
type TripPurpose = MedicalAppointment | NonMedicalErrand
type OutboundLegPhase = OutboundPlanned | OutboundDispatched | DriverAssigned | SeniorPickedUp | OutboundCompleted
type ReturnLegPhase = ReturnNone | ReturnFlexibleStaged | ReturnDispatched | ReturnCompleted

type MultiLegRide = {
  purpose: TripPurpose,
  mobilityClass: MobilityClass,
  provider: RideProvider,
  outboundPhase: OutboundLegPhase,
  returnPhase: ReturnLegPhase,
  appointmentTimeMin: int,
  travelEtaMin: int,
  checkInLeadMin: int,
  boardingBufferMin: int,
  pickupTimeMin: int,
  appointmentRunningLateMin: int,
  liveEtaMin: int,
  failoverStage: int,
  fareCapCents: int,
  estimatedFareCents: int,
  caregiverApproved: bool,
  driverInstructions: str,
  zoneTwoPayload: str,
  privateMedicalNote: SecretMedicalNote
}

pure val initial: MultiLegRide = {
  purpose: MedicalAppointment,
  mobilityClass: Standard,
  provider: NoProvider,
  outboundPhase: OutboundPlanned,
  returnPhase: ReturnNone,
  appointmentTimeMin: 0,
  travelEtaMin: 0,
  checkInLeadMin: 0,
  boardingBufferMin: 0,
  pickupTimeMin: 0,
  appointmentRunningLateMin: 0,
  liveEtaMin: 0,
  failoverStage: 0,
  fareCapCents: 0,
  estimatedFareCents: 0,
  caregiverApproved: false,
  driverInstructions: "",
  zoneTwoPayload: "",
  privateMedicalNote: ""
}

pure def isRidePlanner(by: RideActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver or by == CaregiverEditor

pure def isRideCaregiver(by: RideActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def boardingBufferFor(mobility: MobilityClass): int =
  match mobility {
    | Standard => 5
    | WheelchairAccessible => 15
    | DoorThroughDoor => 15
  }

pure def initialProviderFor(purpose: TripPurpose, mobility: MobilityClass): RideProvider =
  if (purpose == MedicalAppointment)
    (if (mobility == DoorThroughDoor) HumanWav else UberHealth)
  else
    (if (mobility == Standard) ZoneTwoStandard else HumanWav)

pure def canPlanRide(
  r: MultiLegRide,
  purpose: TripPurpose,
  mobilityClass: MobilityClass,
  apptMin: int,
  travelMin: int,
  checkInMin: int,
  roundTrip: bool,
  fareCapCents: int,
  estFareCents: int,
  driverNote: str,
  by: RideActor
): bool =
  r.provider == NoProvider and r.outboundPhase == OutboundPlanned and isRidePlanner(by) and
  apptMin > 0 and travelMin > 0 and checkInMin >= 0 and
  apptMin > travelMin + checkInMin + boardingBufferFor(mobilityClass) and
  (purpose == MedicalAppointment implies roundTrip) and
  fareCapCents >= 0 and estFareCents >= 0 and driverNote != ""

pure def planRide(
  r: MultiLegRide,
  purpose: TripPurpose,
  mobilityClass: MobilityClass,
  apptMin: int,
  travelMin: int,
  checkInMin: int,
  roundTrip: bool,
  fareCapCents: int,
  estFareCents: int,
  driverNote: str,
  medicalNote: SecretMedicalNote,
  by: RideActor
): MultiLegRide = {
  val buffer = boardingBufferFor(mobilityClass)
  val chosen = initialProviderFor(purpose, mobilityClass)
  { ...r,
    purpose: purpose,
    mobilityClass: mobilityClass,
    provider: chosen,
    outboundPhase: OutboundPlanned,
    returnPhase: if (roundTrip) ReturnFlexibleStaged else ReturnNone,
    appointmentTimeMin: apptMin,
    travelEtaMin: travelMin,
    checkInLeadMin: checkInMin,
    boardingBufferMin: buffer,
    pickupTimeMin: apptMin - travelMin - checkInMin - buffer,
    appointmentRunningLateMin: 0,
    liveEtaMin: travelMin,
    failoverStage: if (chosen == HumanWav) 2 else 0,
    fareCapCents: fareCapCents,
    estimatedFareCents: estFareCents,
    caregiverApproved: isRideCaregiver(by),
    driverInstructions: driverNote,
    zoneTwoPayload: if (chosen == ZoneTwoStandard) driverNote else "",
    privateMedicalNote: medicalNote }
}

pure def canApproveOverCapRide(r: MultiLegRide, by: RideActor): bool =
  r.provider != NoProvider and r.outboundPhase == OutboundPlanned and
  r.estimatedFareCents > r.fareCapCents and not(r.caregiverApproved) and isRideCaregiver(by)

pure def approveOverCapRide(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, caregiverApproved: true }

pure def alwaysPickupBufferRespected(r: MultiLegRide): bool =
  (r.provider != NoProvider implies
    r.boardingBufferMin == boardingBufferFor(r.mobilityClass) and
    r.pickupTimeMin == r.appointmentTimeMin - r.travelEtaMin - r.checkInLeadMin - r.boardingBufferMin and
    r.pickupTimeMin > 0 and r.travelEtaMin > 0 and r.checkInLeadMin >= 0) and
  (r.provider == NoProvider implies r.outboundPhase == OutboundPlanned and r.returnPhase == ReturnNone and r.appointmentRunningLateMin == 0)

pure def alwaysDriverReceivesZeroMedicalPhi(r: MultiLegRide): bool =
  (r.provider != NoProvider implies r.driverInstructions != "") and
  (r.provider == ZoneTwoStandard implies r.purpose == NonMedicalErrand and r.zoneTwoPayload != "") and
  ((r.provider != NoProvider and r.purpose == MedicalAppointment) implies
    (r.provider == UberHealth or r.provider == LyftHealthcare or r.provider == HumanWav))

pure def alwaysNonMedicalRideScrubbedForZone2(r: MultiLegRide): bool =
  r.zoneTwoPayload != "" implies r.purpose == NonMedicalErrand and r.provider == ZoneTwoStandard
```

## Story: Track live ETA, fail over providers and preserve the flexible return leg

> As an older adult or caregiver, I want Grace to mirror live driver ETAs, automatically fail over from Uber Health to Lyft Healthcare to a human WAV specialist on cancellations or stalls and hold my flexible "Ready to Go Home" return ride even when my doctor runs late.

### Dispatch enforces fare caps, failover follows the deterministic chain and delays preserve the return leg

If a driver cancels or stalls, failover steps deterministically from `UberHealth` to `LyftHealthcare`, and from `LyftHealthcare` or `ZoneTwoStandard` to `HumanWav`. Recording an appointment delay increments `appointmentRunningLateMin` without cancelling or dispatching the staged flexible return leg, which dispatches only when the older adult or a caregiver signals `"Ready to Go Home"` after outbound arrival.

```quint
pure def canDispatchOutbound(r: MultiLegRide, by: RideActor): bool =
  r.provider != NoProvider and r.outboundPhase == OutboundPlanned and
  (r.estimatedFareCents <= r.fareCapCents or r.caregiverApproved) and
  (by == RideOrchestrator or isRidePlanner(by))

pure def dispatchOutbound(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, outboundPhase: OutboundDispatched }

pure def canUpdateDriverEta(r: MultiLegRide, etaMin: int, by: RideActor): bool =
  (r.outboundPhase == OutboundDispatched or r.outboundPhase == DriverAssigned) and
  etaMin >= 0 and by == DriverWebhook

pure def updateDriverEta(r: MultiLegRide, etaMin: int, by: RideActor): MultiLegRide =
  { ...r, outboundPhase: DriverAssigned, liveEtaMin: etaMin }

pure def canFailoverProvider(r: MultiLegRide, by: RideActor): bool =
  (r.outboundPhase == OutboundDispatched or r.outboundPhase == DriverAssigned) and
  (r.provider == UberHealth or r.provider == LyftHealthcare or r.provider == ZoneTwoStandard) and
  (by == RideOrchestrator or by == ConciergeHuman)

pure def failoverProvider(r: MultiLegRide, by: RideActor): MultiLegRide =
  if (r.provider == UberHealth)
    { ...r, provider: LyftHealthcare, failoverStage: 1, outboundPhase: OutboundDispatched }
  else
    { ...r, provider: HumanWav, failoverStage: 2, outboundPhase: OutboundDispatched, zoneTwoPayload: "" }

pure def canMarkSeniorPickedUp(r: MultiLegRide, by: RideActor): bool =
  r.outboundPhase == DriverAssigned and by == DriverWebhook

pure def markSeniorPickedUp(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, outboundPhase: SeniorPickedUp }

pure def canCompleteOutbound(r: MultiLegRide, by: RideActor): bool =
  r.outboundPhase == SeniorPickedUp and by == DriverWebhook

pure def completeOutbound(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, outboundPhase: OutboundCompleted, liveEtaMin: 0 }

pure def canRecordAppointmentDelay(r: MultiLegRide, extraMin: int, by: RideActor): bool =
  r.outboundPhase == OutboundCompleted and r.returnPhase == ReturnFlexibleStaged and
  extraMin > 0 and (by == RideOrchestrator or isRidePlanner(by))

pure def recordAppointmentDelay(r: MultiLegRide, extraMin: int, by: RideActor): MultiLegRide =
  { ...r, appointmentRunningLateMin: r.appointmentRunningLateMin + extraMin }

pure def canTriggerReadyToGoHome(r: MultiLegRide, by: RideActor): bool =
  r.outboundPhase == OutboundCompleted and r.returnPhase == ReturnFlexibleStaged and isRidePlanner(by)

pure def triggerReadyToGoHome(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, returnPhase: ReturnDispatched }

pure def canCompleteReturn(r: MultiLegRide, by: RideActor): bool =
  r.outboundPhase == OutboundCompleted and r.returnPhase == ReturnDispatched and by == DriverWebhook

pure def completeReturn(r: MultiLegRide, by: RideActor): MultiLegRide =
  { ...r, returnPhase: ReturnCompleted }

pure def alwaysOverCapRequiresCaregiverApproval(r: MultiLegRide): bool =
  (r.outboundPhase != OutboundPlanned and r.estimatedFareCents > r.fareCapCents) implies r.caregiverApproved

pure def alwaysReturnRequiresCompletedOutbound(r: MultiLegRide): bool =
  (r.returnPhase == ReturnDispatched or r.returnPhase == ReturnCompleted) implies r.outboundPhase == OutboundCompleted

pure def alwaysLateAppointmentPreservesFlexibleReturnLeg(r: MultiLegRide): bool =
  (r.appointmentRunningLateMin > 0 implies r.outboundPhase == OutboundCompleted and r.returnPhase != ReturnNone) and
  r.appointmentRunningLateMin >= 0 and r.liveEtaMin >= 0 and r.failoverStage >= 0 and r.failoverStage <= 2

pure def stepFailoverFollowsDeterministicChain(before: MultiLegRide, via: str, after: MultiLegRide): bool =
  via == "failoverProvider" implies
    ((before.provider == UberHealth and after.provider == LyftHealthcare) or
     ((before.provider == LyftHealthcare or before.provider == ZoneTwoStandard) and after.provider == HumanWav))
```

### Multi-leg medical rides, failovers, late return triggers and Zone-2 errands are reachable

```quint
pure val apptMinValues = Set(600)
pure val travelMinValues = Set(20)
pure val checkInMinValues = Set(15)
pure val fareCapCentsValues = Set(4500)
pure val estFareCentsValues = Set(3200, 6200)
pure val driverNoteValues = Set("", "Main entrance, foldable walker")
pure val medicalNoteValues = Set("Cardiology pacemaker follow-up")
pure val etaMinValues = Set(4, 12)
pure val extraMinValues = Set(35)

pure def sometimesFailoverToHumanWav(r: MultiLegRide): bool =
  r.purpose == MedicalAppointment and r.provider == HumanWav and r.failoverStage == 2

pure def sometimesLateAppointmentReturnCompleted(r: MultiLegRide): bool =
  r.appointmentRunningLateMin > 0 and r.returnPhase == ReturnCompleted

pure def sometimesZoneTwoErrandCompleted(r: MultiLegRide): bool =
  r.purpose == NonMedicalErrand and r.provider == ZoneTwoStandard and r.outboundPhase == OutboundCompleted

pure def sometimesOverCapRideApproved(r: MultiLegRide): bool =
  r.outboundPhase == OutboundDispatched and r.estimatedFareCents > r.fareCapCents and r.caregiverApproved

pure val eval_witness_sometimesFailoverToHumanWav = (
  ("planRide", MedicalAppointment, WheelchairAccessible, 600, 20, 15, true, 4500, 3200, "Main entrance, foldable walker", "Cardiology pacemaker follow-up", SeniorOwner),
  ("dispatchOutbound", RideOrchestrator),
  ("failoverProvider", RideOrchestrator),
  ("failoverProvider", RideOrchestrator)
)

pure val eval_witness_sometimesLateAppointmentReturnCompleted = (
  ("planRide", MedicalAppointment, Standard, 600, 20, 15, true, 4500, 3200, "Main entrance, foldable walker", "Cardiology pacemaker follow-up", SeniorOwner),
  ("dispatchOutbound", RideOrchestrator),
  ("updateDriverEta", 4, DriverWebhook),
  ("markSeniorPickedUp", DriverWebhook),
  ("completeOutbound", DriverWebhook),
  ("recordAppointmentDelay", 35, RideOrchestrator),
  ("triggerReadyToGoHome", SeniorOwner),
  ("completeReturn", DriverWebhook)
)

pure val eval_witness_sometimesZoneTwoErrandCompleted = (
  ("planRide", NonMedicalErrand, Standard, 600, 20, 15, false, 4500, 3200, "Main entrance, foldable walker", "Cardiology pacemaker follow-up", SeniorOwner),
  ("dispatchOutbound", RideOrchestrator),
  ("updateDriverEta", 4, DriverWebhook),
  ("markSeniorPickedUp", DriverWebhook),
  ("completeOutbound", DriverWebhook)
)

pure val eval_witness_sometimesOverCapRideApproved = (
  ("planRide", MedicalAppointment, Standard, 600, 20, 15, true, 4500, 6200, "Main entrance, foldable walker", "Cardiology pacemaker follow-up", SeniorOwner),
  ("approveOverCapRide", PrimaryCaregiver),
  ("dispatchOutbound", RideOrchestrator)
)
```
