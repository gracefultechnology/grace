# Fail-Closed Zone-2 Scrubbing Boundary

Grace bridges Zone-1 healthcare context with Zone-2 non-BAA consumer vendors: Stripe (SSA §1179 raw payment clearing), Plaid (read-only elder-fraud banking signals), Instacart (grocery ordering), MealMe (direct grocery and meal discovery, quoting, and fulfillment), Uber Guest (non-medical consumer rides), Google Places (local business lookup), and APNs/FCM (mobile push notification relays). No Protected Health Information (PHI) and no enclave secret credentials (`SecretClinicalNote`, `SecretCardPan`, `SecretMealMeApiKey`, `SecretMealMeWebhookSecret`, or raw vault credentials) may ever cross from Zone 1 into any Zone-2 vendor. This spec models PHI values with the secret type `SecretPhiField` so static taint checking forbids any PHI value from entering a Zone-2 projection, Stripe metadata record, MealMe payload, or push payload, while the runtime scrubber fails closed on unallowlisted fields, secret credentials, non-opaque Stripe metadata, or detected PHI.

## Story: Scrub all outbound Zone-2 requests with a fail-closed per-vendor allowlist

> As a household member and compliance officer, I want every outbound request to Stripe, Plaid, Instacart, MealMe, Uber Guest, Google Places, and APNs/FCM to pass a fail-closed schema projection so zero medical PHI, enclave secrets, or unallowlisted fields ever leave the HIPAA enclave.

### Only allowlisted non-PHI fields with clean scrubber checks cross into Zone 2

`SecretPhiField` marks raw medical context (diagnoses, medications, clinic specialties, and clinical care notes) as secret. Zone-1 state may hold `SecretPhiField`, and `projectAllowlisted` builds a public `ZoneTwoProjection` without touching `SecretPhiField`. Before dispatching to a Zone-2 vendor, `declassifyPhiDetected` emits only a one-bit boolean flag indicating whether any secret PHI string is attached to the outbound candidate; if that flag is true, or if the field is not on that vendor's strict allowlist, or if the public payload is empty, dispatch is refused and the boundary records a fail-closed block.

```quint
type BoundaryActor = ConciergeBroker | BillingBroker | PushBroker
type SecretPhiField = str
type ZoneTwoVendor =
  | StripeVendor
  | PlaidVendor
  | InstacartVendor
  | MealMeVendor
  | UberGuestVendor
  | GooglePlacesVendor
  | ApnsFcmVendor
type FieldKind =
  | OpaqueHouseholdIdField
  | GenericPlanCodeField
  | OpaqueEventIdField
  | GenericPushCategoryField
  | DeliveryAddressField
  | CurbsideMobilityNoteField
  | ItemSkuListField
  | StoreMenuIdField
  | FulfillmentModeField
  | DeliveryWindowField
  | TipAmountField
  | DeliveryInstructionsField
  | SubstitutionPrefField
  | CustomerOrderIdField
  | PlaceCategoryQueryField
  | MedicalDiagnosisField
  | MedicationNameField
  | ClinicSpecialtyField
  | ClinicalNoteField
  | CardPanField
  | MealMeApiKeyField
  | MealMeWebhookSecretField
  | VaultCredentialField
  | UnlistedCustomField
type ScrubDecision =
  | ScrubIdle
  | DispatchedClean
  | BlockedUnallowlisted
  | BlockedPhiDetected
  | BlockedEmptyValue
type ZoneTwoProjection = {
  projectedVendor: ZoneTwoVendor,
  projectedField: FieldKind,
  projectedValue: str
}
type ZoneTwoEffect =
  | ZoneTwoEgressSent({ vendor: ZoneTwoVendor, fieldKind: FieldKind, publicValue: str })
  | ZoneTwoEgressBlocked({ blockedVendor: ZoneTwoVendor, blockedField: FieldKind, reason: ScrubDecision })
type BoundaryState = {
  zoneOnePhiContext: SecretPhiField,
  dispatchedCount: int,
  blockedCount: int,
  stripeSentCount: int,
  pushSentCount: int,
  lastDecision: ScrubDecision,
  lastSentVendor: ZoneTwoVendor,
  lastSentField: FieldKind,
  lastSentValue: str
}
type BoundaryStep = { state: BoundaryState, out: List[ZoneTwoEffect] }

pure val initial: BoundaryState = {
  zoneOnePhiContext: "",
  dispatchedCount: 0,
  blockedCount: 0,
  stripeSentCount: 0,
  pushSentCount: 0,
  lastDecision: ScrubIdle,
  lastSentVendor: StripeVendor,
  lastSentField: OpaqueHouseholdIdField,
  lastSentValue: ""
}

pure def isPhiFieldKind(fk: FieldKind): bool =
  fk == MedicalDiagnosisField or fk == MedicationNameField or fk == ClinicSpecialtyField or fk == ClinicalNoteField

pure def isSecretCredentialFieldKind(fk: FieldKind): bool =
  fk == CardPanField or fk == MealMeApiKeyField or fk == MealMeWebhookSecretField or fk == VaultCredentialField

pure def isStripeOpaqueField(fk: FieldKind): bool =
  fk == OpaqueHouseholdIdField or fk == GenericPlanCodeField

pure def isZeroPhiPushField(fk: FieldKind): bool =
  fk == OpaqueEventIdField or fk == GenericPushCategoryField

pure def isMealMeAllowlistedField(fk: FieldKind): bool =
  fk == OpaqueHouseholdIdField or
  fk == DeliveryAddressField or
  fk == StoreMenuIdField or
  fk == ItemSkuListField or
  fk == FulfillmentModeField or
  fk == DeliveryWindowField or
  fk == TipAmountField or
  fk == DeliveryInstructionsField or
  fk == SubstitutionPrefField or
  fk == CustomerOrderIdField

pure def isAllowlistedForVendor(v: ZoneTwoVendor, fk: FieldKind): bool =
  match v {
    | StripeVendor => isStripeOpaqueField(fk)
    | PlaidVendor => fk == OpaqueHouseholdIdField
    | InstacartVendor => fk == OpaqueHouseholdIdField or fk == DeliveryAddressField or fk == ItemSkuListField
    | MealMeVendor => isMealMeAllowlistedField(fk)
    | UberGuestVendor => fk == OpaqueHouseholdIdField or fk == DeliveryAddressField or fk == CurbsideMobilityNoteField
    | GooglePlacesVendor => fk == PlaceCategoryQueryField
    | ApnsFcmVendor => isZeroPhiPushField(fk)
  }

pure def actorOwnsVendor(actor: BoundaryActor, v: ZoneTwoVendor): bool =
  match v {
    | StripeVendor => actor == BillingBroker
    | PlaidVendor => actor == BillingBroker
    | InstacartVendor => actor == ConciergeBroker
    | MealMeVendor => actor == ConciergeBroker
    | UberGuestVendor => actor == ConciergeBroker
    | GooglePlacesVendor => actor == ConciergeBroker
    | ApnsFcmVendor => actor == PushBroker
  }

pure def declassifyPhiDetected(phi: SecretPhiField): bool = phi != ""

pure def projectAllowlisted(
  v: ZoneTwoVendor,
  fk: FieldKind,
  publicValue: str,
  phiContext: SecretPhiField
): ZoneTwoProjection = {
  projectedVendor: v,
  projectedField: fk,
  projectedValue: publicValue
}

pure def canStageZoneOnePhi(b: BoundaryState, phiNote: SecretPhiField, by: BoundaryActor): bool =
  by == ConciergeBroker

pure def stageZoneOnePhi(b: BoundaryState, phiNote: SecretPhiField, by: BoundaryActor): BoundaryState =
  { ...b, zoneOnePhiContext: phiNote }

pure def canDispatchZoneTwo(
  b: BoundaryState,
  vendor: ZoneTwoVendor,
  fieldKind: FieldKind,
  publicValue: str,
  attachedPhi: SecretPhiField,
  by: BoundaryActor
): bool =
  actorOwnsVendor(by, vendor) and
  isAllowlistedForVendor(vendor, fieldKind) and
  not(isPhiFieldKind(fieldKind)) and
  not(declassifyPhiDetected(attachedPhi)) and
  publicValue != ""

pure def dispatchZoneTwo(
  b: BoundaryState,
  vendor: ZoneTwoVendor,
  fieldKind: FieldKind,
  publicValue: str,
  attachedPhi: SecretPhiField,
  by: BoundaryActor
): BoundaryStep = {
  val projected = projectAllowlisted(vendor, fieldKind, publicValue, attachedPhi)
  {
    state: {
      ...b,
      dispatchedCount: b.dispatchedCount + 1,
      stripeSentCount: if (vendor == StripeVendor) b.stripeSentCount + 1 else b.stripeSentCount,
      pushSentCount: if (vendor == ApnsFcmVendor) b.pushSentCount + 1 else b.pushSentCount,
      lastDecision: DispatchedClean,
      lastSentVendor: projected.projectedVendor,
      lastSentField: projected.projectedField,
      lastSentValue: projected.projectedValue
    },
    out: List(ZoneTwoEgressSent({
      vendor: projected.projectedVendor,
      fieldKind: projected.projectedField,
      publicValue: projected.projectedValue
    }))
  }
}

pure def classifyBlockReason(vendor: ZoneTwoVendor, fieldKind: FieldKind, publicValue: str, phiFound: bool): ScrubDecision =
  if (phiFound or isPhiFieldKind(fieldKind)) BlockedPhiDetected
  else if (not(isAllowlistedForVendor(vendor, fieldKind))) BlockedUnallowlisted
  else BlockedEmptyValue

pure def canBlockZoneTwo(
  b: BoundaryState,
  vendor: ZoneTwoVendor,
  fieldKind: FieldKind,
  publicValue: str,
  attachedPhi: SecretPhiField,
  by: BoundaryActor
): bool =
  actorOwnsVendor(by, vendor) and (
    declassifyPhiDetected(attachedPhi) or
    not(isAllowlistedForVendor(vendor, fieldKind)) or
    isPhiFieldKind(fieldKind) or
    publicValue == ""
  )

pure def blockZoneTwo(
  b: BoundaryState,
  vendor: ZoneTwoVendor,
  fieldKind: FieldKind,
  publicValue: str,
  attachedPhi: SecretPhiField,
  by: BoundaryActor
): BoundaryStep = {
  val reason = classifyBlockReason(vendor, fieldKind, publicValue, declassifyPhiDetected(attachedPhi))
  {
    state: {
      ...b,
      blockedCount: b.blockedCount + 1,
      lastDecision: reason
    },
    out: List(ZoneTwoEgressBlocked({
      blockedVendor: vendor,
      blockedField: fieldKind,
      reason: reason
    }))
  }
}
```

## Story: Keep Stripe metadata strictly opaque and fail closed on unlisted fields

> As a billing and privacy engineer, I want Stripe metadata to accept only opaque household identifiers and generic plan codes, APNs/FCM to accept only opaque event IDs and generic categories, and every unlisted or clinical field to fail closed across all Zone-2 vendors.

### Zero PHI crosses to any Zone-2 vendor and Stripe receives only opaque identifiers

```quint
pure def alwaysZeroPhiCrossesToZone2Vendor(b: BoundaryState): bool =
  isAllowlistedForVendor(b.lastSentVendor, b.lastSentField) and
  not(isPhiFieldKind(b.lastSentField)) and
  not(isSecretCredentialFieldKind(b.lastSentField)) and
  (b.dispatchedCount > 0 implies b.lastSentValue != "")

pure def alwaysStripeMetadataContainsOnlyOpaqueIds(b: BoundaryState): bool =
  (b.lastSentVendor == StripeVendor implies isStripeOpaqueField(b.lastSentField)) and
  (b.lastSentVendor == ApnsFcmVendor implies isZeroPhiPushField(b.lastSentField)) and
  b.dispatchedCount >= 0 and b.blockedCount >= 0 and
  b.stripeSentCount >= 0 and b.stripeSentCount <= b.dispatchedCount and
  b.pushSentCount >= 0 and b.pushSentCount <= b.dispatchedCount

pure def alwaysFailClosedDecisionsTracked(b: BoundaryState): bool =
  (b.lastDecision == DispatchedClean implies b.dispatchedCount > 0) and
  ((b.lastDecision == BlockedUnallowlisted or b.lastDecision == BlockedPhiDetected or b.lastDecision == BlockedEmptyValue) implies
    b.blockedCount > 0)

pure def stepZoneTwoEgressStrictlyAllowlisted(before: BoundaryState, after: BoundaryState, out: List[ZoneTwoEffect]): bool =
  out.every(eff => match eff {
    | ZoneTwoEgressSent(s) =>
      isAllowlistedForVendor(s.vendor, s.fieldKind) and
      not(isPhiFieldKind(s.fieldKind)) and
      not(isSecretCredentialFieldKind(s.fieldKind)) and
      s.publicValue != "" and
      (s.vendor == StripeVendor implies isStripeOpaqueField(s.fieldKind)) and
      (s.vendor == ApnsFcmVendor implies isZeroPhiPushField(s.fieldKind))
    | ZoneTwoEgressBlocked(bl) =>
      after.blockedCount == before.blockedCount + 1 and bl.reason != ScrubIdle and bl.reason != DispatchedClean
  })

pure def lawPhiKindsNeverAllowlisted(vendor: ZoneTwoVendor, fieldKind: FieldKind): bool =
  isPhiFieldKind(fieldKind) implies not(isAllowlistedForVendor(vendor, fieldKind))

pure def lawSecretCredentialsNeverAllowlisted(vendor: ZoneTwoVendor, fieldKind: FieldKind): bool =
  isSecretCredentialFieldKind(fieldKind) implies not(isAllowlistedForVendor(vendor, fieldKind))

pure def lawUnlistedFieldFailsClosed(vendor: ZoneTwoVendor): bool =
  not(isAllowlistedForVendor(vendor, UnlistedCustomField))

pure def lawStripeAcceptsOnlyOpaqueFields(fieldKind: FieldKind): bool =
  isAllowlistedForVendor(StripeVendor, fieldKind) implies isStripeOpaqueField(fieldKind)

pure def lawApnsFcmAcceptsOnlyZeroPhiPushFields(fieldKind: FieldKind): bool =
  isAllowlistedForVendor(ApnsFcmVendor, fieldKind) implies isZeroPhiPushField(fieldKind)

pure def lawProjectionIsIndependentOfSecretPhi(
  vendor: ZoneTwoVendor,
  fieldKind: FieldKind,
  publicValue: str,
  phiFirst: SecretPhiField,
  phiSecond: SecretPhiField
): bool =
  projectAllowlisted(vendor, fieldKind, publicValue, phiFirst) ==
    projectAllowlisted(vendor, fieldKind, publicValue, phiSecond)
```

### Clean Stripe, push and concierge dispatches as well as fail-closed blocks are reachable

```quint
pure val publicValueValues = Set("", "hh_opaque_01", "grace_care_plus", "care_update", "curbside_assist")
pure val attachedPhiValues = Set("", "lisinopril_10mg")
pure val phiNoteValues = Set("", "oncology_followup")
pure val phiFirstValues = Set("", "dx_hypertension")
pure val phiSecondValues = Set("", "rx_metformin")

pure def sometimesStripeOpaqueMetadataDispatched(b: BoundaryState): bool =
  b.stripeSentCount > 0 and b.lastSentVendor == StripeVendor and isStripeOpaqueField(b.lastSentField)

pure def sometimesZeroPhiPushDispatched(b: BoundaryState): bool =
  b.pushSentCount > 0 and b.lastSentVendor == ApnsFcmVendor

pure def sometimesUnallowlistedFieldBlocked(b: BoundaryState): bool =
  b.lastDecision == BlockedUnallowlisted and b.blockedCount > 0

pure def sometimesSecretPhiBlockedAtBoundary(b: BoundaryState): bool =
  b.lastDecision == BlockedPhiDetected and b.blockedCount > 0

pure def sometimesMealMeAllowlistedDispatched(b: BoundaryState): bool =
  b.dispatchedCount > 0 and b.lastSentVendor == MealMeVendor and isMealMeAllowlistedField(b.lastSentField)

pure def sometimesMealMeSecretBlocked(b: BoundaryState): bool =
  b.lastDecision == BlockedUnallowlisted and b.blockedCount > 0

pure val eval_witness_sometimesStripeOpaqueMetadataDispatched =
  ("dispatchZoneTwo", StripeVendor, OpaqueHouseholdIdField, "hh_opaque_01", "", BillingBroker)

pure val eval_witness_sometimesZeroPhiPushDispatched =
  ("dispatchZoneTwo", ApnsFcmVendor, GenericPushCategoryField, "care_update", "", PushBroker)

pure val eval_witness_sometimesUnallowlistedFieldBlocked =
  ("blockZoneTwo", StripeVendor, UnlistedCustomField, "hh_opaque_01", "", BillingBroker)

pure val eval_witness_sometimesSecretPhiBlockedAtBoundary = (
  ("stageZoneOnePhi", "oncology_followup", ConciergeBroker),
  ("blockZoneTwo", UberGuestVendor, CurbsideMobilityNoteField, "curbside_assist", "lisinopril_10mg", ConciergeBroker)
)

pure val eval_witness_sometimesMealMeAllowlistedDispatched =
  ("dispatchZoneTwo", MealMeVendor, DeliveryInstructionsField, "curbside_assist", "", ConciergeBroker)

pure val eval_witness_sometimesMealMeSecretBlocked =
  ("blockZoneTwo", MealMeVendor, CardPanField, "hh_opaque_01", "", ConciergeBroker)
```

### Every Zone-2 vendor allowlist entry is declared as a checked ZoneTwoAllowRule instance

```quint
import zoneTwoRule.* from "../kinds/zoneTwoRule"
pure val stripeHouseholdRule: ZoneTwoAllowRule = { vendor: "StripeVendor", fieldKind: "OpaqueHouseholdIdField", actor: senderName(BillingBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val stripePlanRule: ZoneTwoAllowRule = { vendor: "StripeVendor", fieldKind: "GenericPlanCodeField", actor: senderName(BillingBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val plaidHouseholdRule: ZoneTwoAllowRule = { vendor: "PlaidVendor", fieldKind: "OpaqueHouseholdIdField", actor: senderName(BillingBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val instacartHouseholdRule: ZoneTwoAllowRule = { vendor: "InstacartVendor", fieldKind: "OpaqueHouseholdIdField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val instacartAddressRule: ZoneTwoAllowRule = { vendor: "InstacartVendor", fieldKind: "DeliveryAddressField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val instacartSkusRule: ZoneTwoAllowRule = { vendor: "InstacartVendor", fieldKind: "ItemSkuListField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeHouseholdRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "OpaqueHouseholdIdField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val mealMeAddressRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "DeliveryAddressField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeStoreMenuRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "StoreMenuIdField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeSkusRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "ItemSkuListField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeFulfillmentRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "FulfillmentModeField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeWindowRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "DeliveryWindowField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeTipRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "TipAmountField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeDropoffRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "DeliveryInstructionsField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeSubstitutionRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "SubstitutionPrefField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val mealMeCustomerOrderIdRule: ZoneTwoAllowRule = { vendor: "MealMeVendor", fieldKind: "CustomerOrderIdField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val uberGuestHouseholdRule: ZoneTwoAllowRule = { vendor: "UberGuestVendor", fieldKind: "OpaqueHouseholdIdField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val uberGuestAddressRule: ZoneTwoAllowRule = { vendor: "UberGuestVendor", fieldKind: "DeliveryAddressField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val uberGuestMobilityRule: ZoneTwoAllowRule = { vendor: "UberGuestVendor", fieldKind: "CurbsideMobilityNoteField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val googlePlacesCategoryRule: ZoneTwoAllowRule = { vendor: "GooglePlacesVendor", fieldKind: "PlaceCategoryQueryField", actor: senderName(ConciergeBroker), isPhi: false, opaqueOnly: false, machine: reflected }
pure val apnsFcmEventRule: ZoneTwoAllowRule = { vendor: "ApnsFcmVendor", fieldKind: "OpaqueEventIdField", actor: senderName(PushBroker), isPhi: false, opaqueOnly: true, machine: reflected }
pure val apnsFcmCategoryRule: ZoneTwoAllowRule = { vendor: "ApnsFcmVendor", fieldKind: "GenericPushCategoryField", actor: senderName(PushBroker), isPhi: false, opaqueOnly: true, machine: reflected }
```
