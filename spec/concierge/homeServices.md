# Handyman and home services vetting, address privacy and hazard override

Grace coordinates household repairs and local errands by checking the family's Trusted Pros directory first before searching Google Places New, collecting vetted quotes through Grace's shared outbound voice pool while withholding the older adult's street address and personal phone number until a caregiver approves the quote, and immediately overriding normal vendor dispatch to 911 or the local utility on urgent home hazards.

## Story: Vet home-service quotes without exposing address or personal phone

> As a caregiver, I want Grace to check our Trusted Pros first before searching Google Places New, collect quotes from the shared outbound voice pool and never reveal my loved one's street address or personal phone number until I approve a specific vetted vendor quote.

### Trusted Pros are checked before Google Places New and address stays withheld until caregiver approval

`SecretHomeAddress` statically prevents the older adult's street address from entering `PlaceQuoteCall` effects. Only `ReleaseAddressToVendor`, emitted after `PrimaryCaregiver` or `CaregiverEditor` approves a recorded quote, may transmit `SecretHomeAddress` to the chosen vendor. Discovered by the proof: every `VendorDispatched` state already records both `addressReleased` and `personalPhoneReleased` so completing service preserves them inductively.

```quint
type SecretHomeAddress = str
type HomeActor = SeniorOwner | PrimaryCaregiver | CaregiverEditor | ConciergeAgent | EmergencySystem
type VendorSource = NoVendorSource | TrustedProsDirectory | GooglePlacesNew
type HazardKind = NoHazard | GasLeak | ActiveFlood | ElectricalFire
type ServicePhase =
  ServiceIdle
  | CheckingTrustedPros
  | SearchingGooglePlaces
  | CollectingQuotes
  | QuotePendingApproval
  | QuoteApproved
  | VendorDispatched
  | SafetyOverrideActive
  | ServiceCompleted
  | ServiceCancelled

type HomeServiceDispatch = {
  phase: ServicePhase,
  trustedProsChecked: bool,
  trustedProAvailable: bool,
  vendorSource: VendorSource,
  selectedVendorId: str,
  budgetCapCents: int,
  quotedCents: int,
  caregiverApprovedQuote: bool,
  addressReleased: bool,
  personalPhoneReleased: bool,
  usesSharedOutboundPool: bool,
  hazard: HazardKind,
  emergencyNotified: bool,
  homeAddress: SecretHomeAddress,
  completionInvoiceRef: str
}

type HomeServiceEffect =
  PlaceQuoteCall({ vendorId: str, callerPool: str, jobSummary: str })
  | ReleaseAddressToVendor({ vendorId: str, streetAddress: SecretHomeAddress })
  | TriggerEmergencySafetyOverride({ hazard: HazardKind })

type HomeServiceStep = { state: HomeServiceDispatch, out: List[HomeServiceEffect] }

pure val initial: HomeServiceDispatch = {
  phase: ServiceIdle,
  trustedProsChecked: false,
  trustedProAvailable: false,
  vendorSource: NoVendorSource,
  selectedVendorId: "",
  budgetCapCents: 0,
  quotedCents: 0,
  caregiverApprovedQuote: false,
  addressReleased: false,
  personalPhoneReleased: false,
  usesSharedOutboundPool: false,
  hazard: NoHazard,
  emergencyNotified: false,
  homeAddress: "",
  completionInvoiceRef: ""
}

pure def isHomeCaregiver(by: HomeActor): bool =
  by == PrimaryCaregiver or by == CaregiverEditor

pure def isHomeHousehold(by: HomeActor): bool =
  by == SeniorOwner or isHomeCaregiver(by)

pure def raisesHomeSos(by: HomeActor): bool =
  by == SeniorOwner or by == PrimaryCaregiver

pure def canOpenServiceRequest(h: HomeServiceDispatch, budgetCapCents: int, hazard: HazardKind, by: HomeActor): bool =
  h.phase == ServiceIdle and budgetCapCents > 0 and isHomeHousehold(by) and
    (hazard != NoHazard implies raisesHomeSos(by))

pure def openServiceRequest(h: HomeServiceDispatch, budgetCapCents: int, hazard: HazardKind, homeAddress: SecretHomeAddress, by: HomeActor): HomeServiceStep =
  if (hazard != NoHazard)
    {
      state: { ...h,
        phase: SafetyOverrideActive,
        budgetCapCents: budgetCapCents,
        hazard: hazard,
        emergencyNotified: true,
        homeAddress: homeAddress },
      out: List(TriggerEmergencySafetyOverride({ hazard: hazard }))
    }
  else
    {
      state: { ...h,
        phase: CheckingTrustedPros,
        trustedProsChecked: false,
        trustedProAvailable: false,
        vendorSource: NoVendorSource,
        selectedVendorId: "",
        budgetCapCents: budgetCapCents,
        usesSharedOutboundPool: true,
        hazard: NoHazard,
        emergencyNotified: false,
        homeAddress: homeAddress },
      out: List()
    }

pure def canCheckTrustedPros(h: HomeServiceDispatch, foundPro: bool, vendorId: str, by: HomeActor): bool =
  h.phase == CheckingTrustedPros and by == ConciergeAgent and (foundPro implies vendorId != "")

pure def checkTrustedPros(h: HomeServiceDispatch, foundPro: bool, vendorId: str, by: HomeActor): HomeServiceDispatch =
  if (foundPro)
    { ...h,
      phase: CollectingQuotes,
      trustedProsChecked: true,
      trustedProAvailable: true,
      vendorSource: TrustedProsDirectory,
      selectedVendorId: vendorId }
  else
    { ...h,
      phase: SearchingGooglePlaces,
      trustedProsChecked: true,
      trustedProAvailable: false,
      vendorSource: NoVendorSource,
      selectedVendorId: "" }

pure def canSelectGooglePlacesVendor(h: HomeServiceDispatch, vendorId: str, by: HomeActor): bool =
  h.phase == SearchingGooglePlaces and h.trustedProsChecked and not(h.trustedProAvailable) and
  vendorId != "" and by == ConciergeAgent

pure def selectGooglePlacesVendor(h: HomeServiceDispatch, vendorId: str, by: HomeActor): HomeServiceDispatch =
  { ...h, phase: CollectingQuotes, vendorSource: GooglePlacesNew, selectedVendorId: vendorId }

pure def canPlaceVendorQuoteCall(h: HomeServiceDispatch, jobSummary: str, by: HomeActor): bool =
  h.phase == CollectingQuotes and h.selectedVendorId != "" and jobSummary != "" and by == ConciergeAgent

pure def placeVendorQuoteCall(h: HomeServiceDispatch, jobSummary: str, by: HomeActor): HomeServiceStep = {
  state: h,
  out: List(PlaceQuoteCall({
    vendorId: h.selectedVendorId,
    callerPool: "shared-attested-pool",
    jobSummary: jobSummary
  }))
}

pure def canRecordVendorQuote(h: HomeServiceDispatch, quotedCents: int, by: HomeActor): bool =
  h.phase == CollectingQuotes and h.selectedVendorId != "" and quotedCents > 0 and by == ConciergeAgent

pure def recordVendorQuote(h: HomeServiceDispatch, quotedCents: int, by: HomeActor): HomeServiceDispatch =
  { ...h, phase: QuotePendingApproval, quotedCents: quotedCents, caregiverApprovedQuote: false }

pure def canApproveVendorQuote(h: HomeServiceDispatch, by: HomeActor): bool =
  h.phase == QuotePendingApproval and h.quotedCents > 0 and isHomeCaregiver(by)

pure def approveVendorQuote(h: HomeServiceDispatch, by: HomeActor): HomeServiceDispatch =
  { ...h, phase: QuoteApproved, caregiverApprovedQuote: true }

pure def canReleaseAddressAndDispatch(h: HomeServiceDispatch, by: HomeActor): bool =
  h.phase == QuoteApproved and h.caregiverApprovedQuote and h.selectedVendorId != "" and
  (by == ConciergeAgent or isHomeCaregiver(by))

pure def releaseAddressAndDispatch(h: HomeServiceDispatch, by: HomeActor): HomeServiceStep = {
  state: { ...h, phase: VendorDispatched, addressReleased: true, personalPhoneReleased: true },
  out: List(ReleaseAddressToVendor({ vendorId: h.selectedVendorId, streetAddress: h.homeAddress }))
}

pure def canCompleteService(h: HomeServiceDispatch, invoiceRef: str, by: HomeActor): bool =
  h.phase == VendorDispatched and invoiceRef != "" and (by == ConciergeAgent or isHomeHousehold(by))

pure def completeService(h: HomeServiceDispatch, invoiceRef: str, by: HomeActor): HomeServiceDispatch =
  { ...h, phase: ServiceCompleted, completionInvoiceRef: invoiceRef }

pure def canCancelService(h: HomeServiceDispatch, by: HomeActor): bool =
  (h.phase == CheckingTrustedPros or h.phase == SearchingGooglePlaces or h.phase == CollectingQuotes or
    h.phase == QuotePendingApproval or h.phase == QuoteApproved) and isHomeHousehold(by)

pure def cancelService(h: HomeServiceDispatch, by: HomeActor): HomeServiceDispatch =
  { ...h, phase: ServiceCancelled }

pure def alwaysTrustedProsCheckedBeforeGooglePlaces(h: HomeServiceDispatch): bool =
  ((h.phase == SearchingGooglePlaces or h.vendorSource == GooglePlacesNew) implies
    h.trustedProsChecked and not(h.trustedProAvailable)) and
  ((h.phase == CollectingQuotes or h.phase == QuotePendingApproval or h.phase == QuoteApproved or
    h.phase == VendorDispatched or h.phase == ServiceCompleted) implies
    h.trustedProsChecked and h.selectedVendorId != "" and h.vendorSource != NoVendorSource)

pure def alwaysAddressWithheldUntilVendorApproved(h: HomeServiceDispatch): bool =
  ((h.addressReleased or h.personalPhoneReleased) implies
    h.caregiverApprovedQuote and h.selectedVendorId != "" and
    (h.phase == VendorDispatched or h.phase == ServiceCompleted or h.phase == SafetyOverrideActive)) and
  ((h.phase == CheckingTrustedPros or h.phase == SearchingGooglePlaces or h.phase == CollectingQuotes or
    h.phase == QuotePendingApproval or h.phase == QuoteApproved) implies
    h.usesSharedOutboundPool and not(h.addressReleased) and not(h.personalPhoneReleased)) and
  ((h.phase == QuoteApproved or h.phase == VendorDispatched or h.phase == ServiceCompleted) implies
    h.caregiverApprovedQuote and h.quotedCents > 0) and
  ((h.phase == VendorDispatched or h.phase == ServiceCompleted) implies
    h.addressReleased and h.personalPhoneReleased) and
  (h.phase == ServiceCompleted implies h.completionInvoiceRef != "")

pure def stepAddressEffectRequiresCaregiverApproval(before: HomeServiceDispatch, after: HomeServiceDispatch, out: List[HomeServiceEffect]): bool =
  out.every(e => match e {
    | ReleaseAddressToVendor(_) => before.phase == QuoteApproved and before.caregiverApprovedQuote and before.selectedVendorId != ""
    | PlaceQuoteCall(_) => before.phase == CollectingQuotes and before.usesSharedOutboundPool and not(before.addressReleased) and not(before.personalPhoneReleased)
    | TriggerEmergencySafetyOverride(_) => after.phase == SafetyOverrideActive and after.emergencyNotified
  })
```

## Story: Override vendor dispatch immediately on urgent home hazards

> As an older adult or caregiver, I want a gas leak, active flood or electrical fire reported at any point to immediately stop handyman scheduling and trigger emergency 911 or utility safety override.

### Any urgent hazard immediately activates SafetyOverrideActive and notifies emergency response

Reporting a hazard raises an SOS as the person who reported it, so only someone who may raise one, the older adult or the primary caregiver (`raisesHomeSos`), can report it; nobody else raises an SOS in their name. They can report it from every phase: before any request, during one, after one ended, and again while an override is active. The emergency response is asked first, and `emergencyNotified` is recorded only once it has accepted. `resolveSafetyOverride`, by a household member or the emergency system, returns the service to `ServiceIdle` with nothing left of the interrupted job.

```quint
pure def canTriggerUrgentHazardOverride(h: HomeServiceDispatch, hazard: HazardKind, by: HomeActor): bool =
  hazard != NoHazard and raisesHomeSos(by)

pure def triggerUrgentHazardOverride(h: HomeServiceDispatch, hazard: HazardKind, by: HomeActor): HomeServiceStep = {
  state: { ...h, phase: SafetyOverrideActive, hazard: hazard, emergencyNotified: true },
  out: List(TriggerEmergencySafetyOverride({ hazard: hazard }))
}

pure def canResolveSafetyOverride(h: HomeServiceDispatch, by: HomeActor): bool =
  h.phase == SafetyOverrideActive and (isHomeHousehold(by) or by == EmergencySystem)

pure def resolveSafetyOverride(h: HomeServiceDispatch, by: HomeActor): HomeServiceDispatch = initial

pure def lawHazardReportNeverBlocked(h: HomeServiceDispatch, by: HomeActor): bool =
  raisesHomeSos(by) implies
    (canTriggerUrgentHazardOverride(h, GasLeak, by) and canTriggerUrgentHazardOverride(h, ActiveFlood, by) and
      canTriggerUrgentHazardOverride(h, ElectricalFire, by))

pure def alwaysHazardTriggersImmediateSafetyOverride(h: HomeServiceDispatch): bool =
  (h.hazard != NoHazard iff h.phase == SafetyOverrideActive) and
  (h.phase == SafetyOverrideActive implies h.emergencyNotified)
```

### Trusted Pros, Google Places fallback, address release and hazard overrides are reachable

```quint
pure val budgetCapCentsValues = Set(35000)
pure val homeAddressValues = Set("412 Maple Grove Lane Apt 3B")
pure val vendorIdValues = Set("", "trusted-plumbing-1", "gplaces-handyman-9")
pure val jobSummaryValues = Set("", "Kitchen faucet drip repair")
pure val quotedCentsValues = Set(18500)
pure val invoiceRefValues = Set("", "inv-3091")

pure def sometimesTrustedProCompleted(h: HomeServiceDispatch): bool =
  h.phase == ServiceCompleted and h.vendorSource == TrustedProsDirectory

pure def sometimesGooglePlacesCompleted(h: HomeServiceDispatch): bool =
  h.phase == ServiceCompleted and h.vendorSource == GooglePlacesNew

pure def sometimesHazardOverrideActive(h: HomeServiceDispatch): bool =
  h.phase == SafetyOverrideActive and h.hazard == GasLeak and h.emergencyNotified

pure def sometimesSafetyOverrideAfterCompletion(h: HomeServiceDispatch): bool =
  h.phase == SafetyOverrideActive and h.completionInvoiceRef != ""

pure def sometimesServiceCancelled(h: HomeServiceDispatch): bool =
  h.phase == ServiceCancelled

pure val eval_witness_sometimesTrustedProCompleted = (
  ("openServiceRequest", 35000, NoHazard, "412 Maple Grove Lane Apt 3B", SeniorOwner),
  ("checkTrustedPros", true, "trusted-plumbing-1", ConciergeAgent),
  ("placeVendorQuoteCall", "Kitchen faucet drip repair", ConciergeAgent),
  ("recordVendorQuote", 18500, ConciergeAgent),
  ("approveVendorQuote", PrimaryCaregiver),
  ("releaseAddressAndDispatch", ConciergeAgent),
  ("completeService", "inv-3091", PrimaryCaregiver)
)

pure val eval_witness_sometimesGooglePlacesCompleted = (
  ("openServiceRequest", 35000, NoHazard, "412 Maple Grove Lane Apt 3B", SeniorOwner),
  ("checkTrustedPros", false, "", ConciergeAgent),
  ("selectGooglePlacesVendor", "gplaces-handyman-9", ConciergeAgent),
  ("placeVendorQuoteCall", "Kitchen faucet drip repair", ConciergeAgent),
  ("recordVendorQuote", 18500, ConciergeAgent),
  ("approveVendorQuote", PrimaryCaregiver),
  ("releaseAddressAndDispatch", ConciergeAgent),
  ("completeService", "inv-3091", PrimaryCaregiver)
)

pure val eval_witness_sometimesSafetyOverrideAfterCompletion = (
  ("openServiceRequest", 35000, NoHazard, "412 Maple Grove Lane Apt 3B", SeniorOwner),
  ("checkTrustedPros", true, "trusted-plumbing-1", ConciergeAgent),
  ("recordVendorQuote", 18500, ConciergeAgent),
  ("approveVendorQuote", PrimaryCaregiver),
  ("releaseAddressAndDispatch", ConciergeAgent),
  ("completeService", "inv-3091", PrimaryCaregiver),
  ("triggerUrgentHazardOverride", GasLeak, SeniorOwner)
)

pure val eval_witness_canResolveSafetyOverride = (
  ("triggerUrgentHazardOverride", GasLeak, SeniorOwner),
  ("resolveSafetyOverride", SeniorOwner)
)

pure val eval_witness_canTriggerUrgentHazardOverride = (
  ("openServiceRequest", 35000, NoHazard, "412 Maple Grove Lane Apt 3B", SeniorOwner),
  ("triggerUrgentHazardOverride", GasLeak, SeniorOwner)
)
```
