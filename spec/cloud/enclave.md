# Zone-1 HIPAA Enclave HTTP surface

The Zone-1 HIPAA PHI Enclave server (`apps/cloud`) exposes 64 HTTP routes:
one unauthenticated liveness probe (`GET /health`), one invite-code-scoped
pairing lookup (`GET /api/product/enclave/companion/pairing/invite`), two
shared-secret inbound webhooks
(`POST /api/product/enclave/concierge/voice/carrier` and
`POST /api/product/enclave/concierge/grocery/webhook`), and 60
session-authenticated household PHI, compliance, care-circle, calling,
benefits, document, vault, reminders, wellness, device-hardening,
concierge, and companion sync routes. Every route is
declared once as an `EnclaveEndpoint` instance checked at generation time for
Zone-1 BAA posture, distinct `(method, path)`, anonymous-access restriction,
and sender admission. Every enclave credential stays secret behind a named
`*.egress.vibe` module.

## Domain

### Enclave HTTP actors and mutation counters

Mutating enclave requests arrive either from an authenticated household member
holding a verified Grace session token (`SignedInSession`), from the executed-BAA
telephony carrier delivering a shared-secret inbound voice webhook
(`CarrierWebhook`), or from MealMe delivering a shared-secret grocery tracking
webhook (`MealMeWebhook`, verified with timing-safe secret comparison and
re-fetched authoritatively via `GET /account/orders` before advancing order
state). Read-only routes serve liveness, enclave health, audit
chain reads, household domain snapshots, concierge vertical reads, and
companion sync reads.

```quint
type EnclaveHttpActor = SignedInSession | CarrierWebhook | MealMeWebhook
type EnclaveGateway = {
  auditWrites: int,
  phiAdmissions: int,
  zoneTwoDispatches: int,
  shredExecutions: int,
  householdMutations: int,
  conciergeMutations: int,
  companionSyncs: int,
  carrierWebhooks: int,
  mealmeWebhooks: int,
}
pure val initial: EnclaveGateway = {
  auditWrites: 0,
  phiAdmissions: 0,
  zoneTwoDispatches: 0,
  shredExecutions: 0,
  householdMutations: 0,
  conciergeMutations: 0,
  companionSyncs: 0,
  carrierWebhooks: 0,
  mealmeWebhooks: 0,
}
```

### Enclave mutation counters never go negative

```quint
pure def alwaysEnclaveCountersNonNegative(e: EnclaveGateway): bool =
  e.auditWrites >= 0 and
  e.phiAdmissions >= 0 and
  e.zoneTwoDispatches >= 0 and
  e.shredExecutions >= 0 and
  e.householdMutations >= 0 and
  e.conciergeMutations >= 0 and
  e.companionSyncs >= 0 and
  e.carrierWebhooks >= 0 and
  e.mealmeWebhooks >= 0
```

## Story: Route Zone-1 HIPAA enclave endpoints with BAA and sender admission

> As Grace Cloud's HIPAA enclave operator, I want every Zone-1 HTTP route
> declared once as a checked `EnclaveEndpoint` with its method, path, Zone-1
> BAA requirement, audit category, anonymous-access policy, and admitted sender,
> so that no unauthenticated caller can reach PHI routes, carrier webhooks are
> isolated on their own path, and server dispatch cannot drift from the spec.

### Signed-in sessions drive core compliance, household, concierge, and companion mutations

```quint
pure def canAppendAudit(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def appendAudit(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, auditWrites: e.auditWrites + 1 }

pure def canAdmitPhiRoute(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def admitPhiRoute(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, phiAdmissions: e.phiAdmissions + 1 }

pure def canDispatchZoneTwo(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def dispatchZoneTwo(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, zoneTwoDispatches: e.zoneTwoDispatches + 1 }

pure def canShredHousehold(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def shredHousehold(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, shredExecutions: e.shredExecutions + 1 }

pure def canMutateCircle(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateCircle(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateCalling(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateCalling(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateBenefits(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateBenefits(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canUploadDocument(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def uploadDocument(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canDeleteDocument(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def deleteDocument(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateVaultEnvelopes(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateVaultEnvelopes(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateVaultRecovery(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateVaultRecovery(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateConciergeTasks(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeTasks(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeVoice(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeVoice(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeRides(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeRides(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeGrocery(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeGrocery(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeMedications(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeMedications(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeBillPay(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeBillPay(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeHomeServices(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeHomeServices(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canMutateConciergeHumanDesk(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeHumanDesk(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }

pure def canSyncCompanionDigest(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionDigest(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionCalendar(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionCalendar(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionServices(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionServices(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionNotifications(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionNotifications(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionPairing(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionPairing(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionMedia(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionMedia(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canSyncCompanionPushToken(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionPushToken(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, companionSyncs: e.companionSyncs + 1 }

pure def canMutateReminders(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateReminders(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateWellness(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateWellness(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateDeviceHardening(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateDeviceHardening(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canMutateComplianceB2b(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateComplianceB2b(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }
```

### Carrier voice and MealMe grocery webhooks require their dedicated webhook senders

```quint
pure def canDeliverCarrierVoiceWebhook(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == CarrierWebhook

pure def deliverCarrierVoiceWebhook(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, carrierWebhooks: e.carrierWebhooks + 1 }

pure def canDeliverMealMeWebhook(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == MealMeWebhook

pure def deliverMealMeWebhook(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, mealmeWebhooks: e.mealmeWebhooks + 1 }
```

### Sensitive enclave counters only advance on their dedicated route transitions

```quint
pure def stepSensitiveCountersOnlyAdvanceOnTheirRoute(before: EnclaveGateway, via: str, after: EnclaveGateway): bool =
  (after.auditWrites > before.auditWrites implies via == "appendAudit") and
  (after.phiAdmissions > before.phiAdmissions implies via == "admitPhiRoute") and
  (after.zoneTwoDispatches > before.zoneTwoDispatches implies via == "dispatchZoneTwo") and
  (after.shredExecutions > before.shredExecutions implies via == "shredHousehold") and
  (after.carrierWebhooks > before.carrierWebhooks implies via == "deliverCarrierVoiceWebhook") and
  (after.mealmeWebhooks > before.mealmeWebhooks implies via == "deliverMealMeWebhook")
```

### Core compliance, household, concierge, companion, carrier webhook, and MealMe webhook routes are all reachable

```quint
pure def sometimesPhiAndAuditUsed(e: EnclaveGateway): bool =
  e.auditWrites > 0 and e.phiAdmissions > 0

pure def sometimesZoneTwoAndShredUsed(e: EnclaveGateway): bool =
  e.zoneTwoDispatches > 0 and e.shredExecutions > 0

pure def sometimesCarrierWebhookDelivered(e: EnclaveGateway): bool =
  e.carrierWebhooks > 0

pure def sometimesMealMeWebhookDelivered(e: EnclaveGateway): bool =
  e.mealmeWebhooks > 0

pure def sometimesDomainRoutesUsed(e: EnclaveGateway): bool =
  e.householdMutations > 0 and e.conciergeMutations > 0 and e.companionSyncs > 0
```

### Liveness probe and core compliance enclave routes

```quint
import enclaveEndpoint.* from "../kinds/enclaveEndpoint"

pure val livenessHealthRoute: EnclaveEndpoint = {
  method: Get, path: "/health", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: true,
}
pure val enclaveHealthRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/health", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val auditAppendRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/audit", does: "appendAudit", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val auditChainRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/audit/chain", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val phiRouteEndpoint: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/phi/route", does: "admitPhiRoute", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val zoneTwoDispatchRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/zone2/dispatch", does: "dispatchZoneTwo", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val privacyShredRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/privacy/shred", does: "shredHousehold", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
```

### Shared household, calling, benefits, document, and vault enclave routes

```quint
pure val circleGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/circle", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val circlePostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/circle", does: "mutateCircle", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val callingGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/calling", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "RemoteControl", allowAnonymous: false,
}
pure val callingPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/calling", does: "mutateCalling", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "RemoteControl", allowAnonymous: false,
}
pure val benefitsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/benefits", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val benefitsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/benefits", does: "mutateBenefits", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val documentsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/documents", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val documentsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/documents", does: "uploadDocument", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val documentsDeleteRoute: EnclaveEndpoint = {
  method: Delete, path: "/api/product/enclave/documents", does: "deleteDocument", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val vaultEnvelopesGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/vault/envelopes", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val vaultEnvelopesPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/vault/envelopes", does: "mutateVaultEnvelopes", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val vaultRecoveryGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/vault/recovery", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
pure val vaultRecoveryPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/vault/recovery", does: "mutateVaultRecovery", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Vault", allowAnonymous: false,
}
```

### Concierge vertical and carrier voice webhook enclave routes

```quint
pure val conciergeTasksGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/tasks", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeTasksPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/tasks", does: "mutateConciergeTasks", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeVoiceGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/voice", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "VoiceCall", allowAnonymous: false,
}
pure val conciergeVoicePostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/voice", does: "mutateConciergeVoice", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "VoiceCall", allowAnonymous: false,
}
pure val carrierVoiceWebhookRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/voice/carrier", does: "deliverCarrierVoiceWebhook", as: senderName(CarrierWebhook), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "VoiceCall", allowAnonymous: true,
}
pure val conciergeRidesGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/rides", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeRidesPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/rides", does: "mutateConciergeRides", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGroceryGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/grocery", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGroceryPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery", does: "mutateConciergeGrocery", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGrocerySearchRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery/search", does: "mutateConciergeGrocery", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGroceryQuoteRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery/quote", does: "mutateConciergeGrocery", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGroceryPaymentMethodsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/grocery/payment-methods", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeGroceryPaymentMethodsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery/payment-methods", does: "mutateConciergeGrocery", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val mealmeGroceryWebhookRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery/webhook", does: "deliverMealMeWebhook", as: senderName(MealMeWebhook), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: true,
}
pure val conciergeMedicationsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/medications", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeMedicationsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/medications", does: "mutateConciergeMedications", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeBillPayGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/bill-pay", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeBillPayPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/bill-pay", does: "mutateConciergeBillPay", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeHomeServicesGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/home-services", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeHomeServicesPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/home-services", does: "mutateConciergeHomeServices", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeHumanDeskGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/human-desk", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeHumanDeskPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/human-desk", does: "mutateConciergeHumanDesk", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
```

### Companion sync enclave routes

```quint
pure val companionDigestGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/digest", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionDigestPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/digest", does: "syncCompanionDigest", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionCalendarGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/calendar", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionCalendarPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/calendar", does: "syncCompanionCalendar", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionServicesGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/services", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionServicesPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/services", does: "syncCompanionServices", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionNotificationsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/notifications", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionNotificationsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/notifications", does: "syncCompanionNotifications", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionPairingGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/pairing", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionPairingPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/pairing", does: "syncCompanionPairing", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionMediaGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/media", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionMediaPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/media", does: "syncCompanionMedia", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionPairingInviteRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/pairing/invite", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: true,
}
pure val companionPushTokenPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/push-token", does: "syncCompanionPushToken", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val remindersGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/reminders", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val remindersPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/reminders", does: "mutateReminders", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val wellnessGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/wellness", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val wellnessPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/wellness", does: "mutateWellness", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val deviceHardeningGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/device/hardening", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val deviceHardeningPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/device/hardening", does: "mutateDeviceHardening", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val complianceB2bQuestionnaireGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/compliance/b2b-questionnaire", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val complianceB2bQuestionnairePostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/compliance/b2b-questionnaire", does: "mutateComplianceB2b", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
```

## Story: Keep Zone-1 enclave session, carrier, KMS, and S3 credentials secret behind egress sinks

> As Grace Cloud's security engineer, I want every enclave bearer session token,
> carrier webhook shared secret, AWS KMS key, and AWS S3 key branded as a spec
> secret that can leave only through a named `*.egress.vibe` module, so that no
> credential can ever be logged, echoed, serialized, or passed to an unintended
> sink.

### Enclave session tokens leave only into Eliza identity bearer headers and one-way caller digests

```quint
type SecretEnclaveSessionToken = str

pure def declassifyEnclaveSessionPresent(token: SecretEnclaveSessionToken): bool = token != ""
pure def declassifyToEnclaveBearerHeader(token: SecretEnclaveSessionToken): str = token
pure def declassifyToEnclaveCallerDigest(token: SecretEnclaveSessionToken): str = token
```

### Carrier webhook shared secrets leave only into timing-safe comparison

```quint
type SecretCarrierWebhookSecret = str

pure def declassifyCarrierSecretPresent(secret: SecretCarrierWebhookSecret): bool = secret != ""
pure def declassifyToCarrierVerify(secret: SecretCarrierWebhookSecret): str = secret
```

### KMS and S3 crypto-shred API keys leave only into their respective authorization headers

```quint
type SecretKmsApiKey = str

pure def declassifyKmsApiKeyPresent(key: SecretKmsApiKey): bool = key != ""
pure def declassifyToKmsBearerHeader(key: SecretKmsApiKey): str = key

type SecretS3ApiKey = str

pure def declassifyS3ApiKeyPresent(key: SecretS3ApiKey): bool = key != ""
pure def declassifyToS3BearerHeader(key: SecretS3ApiKey): str = key

type SecretEnclaveSystemSecret = str

pure def declassifySystemSecretPresent(secret: SecretEnclaveSystemSecret): bool = secret != ""
pure def declassifyToSystemActorVerify(secret: SecretEnclaveSystemSecret): str = secret

type SecretLiveKitApiSecret = str

pure def declassifyLiveKitSecretPresent(secret: SecretLiveKitApiSecret): bool = secret != ""
pure def declassifyToLiveKitJwtSign(secret: SecretLiveKitApiSecret): str = secret

type SecretPushAuthToken = str

pure def declassifyPushAuthTokenPresent(token: SecretPushAuthToken): bool = token != ""
pure def declassifyToPushAuthHeader(token: SecretPushAuthToken): str = token
```

### Telnyx BAA voice API keys leave only into Telnyx authorization headers

The Zone-1 Telnyx BAA API key (`SecretTelnyxApiKey`) is declassified exclusively inside the Telnyx egress module to populate the `Authorization: Bearer` header on BAA-covered SIP/voice API requests.

```quint
type SecretTelnyxApiKey = str

pure def declassifyTelnyxApiKeyPresent(key: SecretTelnyxApiKey): bool = key != ""
pure def declassifyToTelnyxBearerHeader(key: SecretTelnyxApiKey): str = key
```

### MealMe API keys, webhook secrets, and delivery access codes leave only through their dedicated egress sinks

The MealMe API key (`SecretMealMeApiKey`) is declassified exclusively in `packages/concierge/src/providers/mealme.egress.vibe` to populate the `Id-Token` header on MealMe API requests. The MealMe webhook secret (`SecretMealMeWebhookSecret`) is declassified exclusively in `apps/cloud/src/enclave/mealmeWebhook.egress.vibe` for timing-safe signature verification on `POST /api/product/enclave/concierge/grocery/webhook` before authoritative `GET /account/orders` reconciliation. Gate and door access codes (`SecretDeliveryAccessCode`) remain Zone-1 enclave secrets that are never exposed to the LLM or lock-screen push relays and are declassified exclusively at MealMe checkout egress.

```quint
type SecretMealMeApiKey = str

pure def declassifyMealMeApiKeyPresent(key: SecretMealMeApiKey): bool = key != ""
pure def declassifyToMealMeIdTokenHeader(key: SecretMealMeApiKey): str = key

type SecretMealMeWebhookSecret = str

pure def declassifyMealMeWebhookSecretPresent(secret: SecretMealMeWebhookSecret): bool = secret != ""
pure def declassifyToMealMeWebhookVerify(secret: SecretMealMeWebhookSecret): str = secret

type SecretDeliveryAccessCode = str

pure def declassifyDeliveryAccessCodePresent(code: SecretDeliveryAccessCode): bool = code != ""
pure def declassifyToMealMeCheckoutDropoff(code: SecretDeliveryAccessCode): str = code
```
