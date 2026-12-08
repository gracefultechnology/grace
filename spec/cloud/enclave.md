# Zone-1 HIPAA Enclave HTTP surface

The enclave server (`apps/cloud`) declares 63 HTTP routes:
one unauthenticated liveness probe (`GET /health`), one invite-code-scoped
pairing lookup (`GET /api/product/enclave/companion/pairing/invite`), one
shared-secret carrier inbound webhook
(`POST /api/product/enclave/concierge/voice/carrier`), one signed provider
adapter event intake (`POST /api/product/enclave/concierge/provider-events`),
and 58 session-authenticated household PHI, compliance, care-circle, calling,
benefits, document, vault, reminders, wellness, device-hardening,
concierge, provider operation, and companion sync routes, plus an authenticated
synthetic grocery lookup. Every route is
declared once as an `EnclaveEndpoint` instance checked at generation time for
Zone-1 BAA posture, distinct `(method, path)`, anonymous-access restriction,
and sender admission. Every enclave credential stays secret behind a named
`*.egress.vibe` module.

The synthetic pilot runs separately with the `grace_pilot` database and both
BAA flags false. It serves liveness, authenticated household access and
audit reads, household invitations and service preferences, synthetic
ride, grocery, bill and home-service journeys, their provider operations and
signed provider adapter events. Pilot clients enter fictional
records. Only approved development and sandbox services are configured.
Health and medication records, document uploads, vault, carrier and
protected compliance endpoints are excluded. Only in this mode, a tablet may
send its active Eliza device key in the Authorization bearer header. The
enclave checks the key with Eliza on every request and uses the same household
membership and invitation rules as it does for a sign-in session. Cookies
still carry only sign-in sessions, and device leases are refused in all modes.

## Domain

### Enclave HTTP actors and mutation counters

Mutating enclave requests arrive from an authenticated household member
holding a verified Grace session token (`SignedInSession`), from the executed-BAA
telephony carrier delivering a shared-secret inbound voice webhook
(`CarrierWebhook`), or from Grace's private provider adapter service delivering
a provider event signed with the enclave system secret over the method, path,
timestamp and raw body (`ProviderAdapter`). Read-only routes serve liveness, enclave health, audit
chain reads, household domain snapshots, concierge vertical reads, and
companion sync reads.

```quint
type EnclaveHttpActor = SignedInSession | CarrierWebhook | ProviderAdapter
type EnclaveGateway = {
  auditWrites: int,
  phiAdmissions: int,
  zoneTwoDispatches: int,
  shredExecutions: int,
  householdMutations: int,
  conciergeMutations: int,
  companionSyncs: int,
  carrierWebhooks: int,
  providerEvents: int,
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
  providerEvents: 0,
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
  e.providerEvents >= 0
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

pure def canMutateConciergeOperations(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def mutateConciergeOperations(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, conciergeMutations: e.conciergeMutations + 1 }
```

### Carrier voice webhooks require the carrier webhook sender

```quint
pure def canDeliverCarrierVoiceWebhook(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == CarrierWebhook

pure def deliverCarrierVoiceWebhook(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, carrierWebhooks: e.carrierWebhooks + 1 }
```

### Provider adapter events require the signed provider adapter sender

The provider adapter verifies each vendor's signature over the vendor's raw
payload on its own public webhook, then forwards a normalized event. The
enclave admits it only with a fresh HMAC of the enclave system secret over the
request method, path, timestamp and SHA-256 of the raw body, resolves the
household from the stored provider operation that the event names, records the
event once in a durable inbox, and applies it through the same provider
operation transitions as a status poll.

```quint
pure def canDeliverProviderEvent(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == ProviderAdapter

pure def deliverProviderEvent(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, providerEvents: e.providerEvents + 1 }

pure val providerEventMaxSkewSeconds: int = 300

pure def providerEventSignatureFresh(nowSeconds: int, timestampSeconds: int): bool =
  timestampSeconds > 0 and
  nowSeconds - timestampSeconds <= providerEventMaxSkewSeconds and
  timestampSeconds - nowSeconds <= providerEventMaxSkewSeconds
```

### Sensitive enclave counters only advance on their dedicated route transitions

```quint
pure def stepSensitiveCountersOnlyAdvanceOnTheirRoute(before: EnclaveGateway, via: str, after: EnclaveGateway): bool =
  (after.auditWrites > before.auditWrites implies via == "appendAudit") and
  (after.phiAdmissions > before.phiAdmissions implies via == "admitPhiRoute") and
  (after.zoneTwoDispatches > before.zoneTwoDispatches implies via == "dispatchZoneTwo") and
  (after.shredExecutions > before.shredExecutions implies via == "shredHousehold") and
  (after.carrierWebhooks > before.carrierWebhooks implies via == "deliverCarrierVoiceWebhook") and
  (after.providerEvents > before.providerEvents implies via == "deliverProviderEvent")
```

### Core compliance, household, concierge, companion, and carrier webhook routes are all reachable

```quint
pure def sometimesPhiAndAuditUsed(e: EnclaveGateway): bool =
  e.auditWrites > 0 and e.phiAdmissions > 0

pure def sometimesZoneTwoAndShredUsed(e: EnclaveGateway): bool =
  e.zoneTwoDispatches > 0 and e.shredExecutions > 0

pure def sometimesCarrierWebhookDelivered(e: EnclaveGateway): bool =
  e.carrierWebhooks > 0

pure def sometimesProviderEventDelivered(e: EnclaveGateway): bool =
  e.providerEvents > 0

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
pure val conciergeGroceryPilotRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/grocery/pilot", does: "appendAudit", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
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
pure val conciergeOperationsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/concierge/operations", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val conciergeOperationsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/operations", does: "mutateConciergeOperations", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val providerEventsRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/concierge/provider-events", does: "deliverProviderEvent", as: senderName(ProviderAdapter), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: true,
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

pure val syntheticBenefitsRoute: str = "/api/product/enclave/benefits"

pure def syntheticPilotPath(path: str): bool = Set(
  "/api/product/enclave/health",
  "/api/product/enclave/audit/chain",
  "/api/product/enclave/circle",
  "/api/product/enclave/benefits",
  "/api/product/enclave/companion/pairing",
  "/api/product/enclave/companion/pairing/invite",
  "/api/product/enclave/companion/services",
  "/api/product/enclave/concierge/rides",
  "/api/product/enclave/concierge/grocery",
  "/api/product/enclave/concierge/grocery/pilot",
  "/api/product/enclave/concierge/bill-pay",
  "/api/product/enclave/concierge/home-services",
  "/api/product/enclave/concierge/operations",
  "/api/product/enclave/concierge/provider-events"
).contains(path)

pure def verticalRoutePath(vertical: str): str =
  if (vertical == "rides") "/api/product/enclave/concierge/rides"
  else if (vertical == "grocery") "/api/product/enclave/concierge/grocery"
  else if (vertical == "bill-pay") "/api/product/enclave/concierge/bill-pay"
  else if (vertical == "home-services") "/api/product/enclave/concierge/home-services"
  else if (vertical == "medications") "/api/product/enclave/concierge/medications"
  else if (vertical == "human-desk") "/api/product/enclave/concierge/human-desk"
  else if (vertical == "voice") "/api/product/enclave/concierge/voice"
  else ""

pure def servedToMember(path: str, allowAnonymous: bool, syntheticPilot: bool): bool =
  not(allowAnonymous) and (not(syntheticPilot) or syntheticPilotPath(path))

pure def groceryPilotAvailable(syntheticPilot: bool, adapterConfigured: bool): bool =
  syntheticPilot and adapterConfigured

pure def pilotRouteAdvertised(path: str, allowAnonymous: bool, groceryPilotEnabledForMember: bool): bool =
  servedToMember(path, allowAnonymous, true) and
    path != syntheticBenefitsRoute and
    (path != "/api/product/enclave/concierge/grocery/pilot" or groceryPilotEnabledForMember)

pure def providerAvailable(vertical: str, adapterConfigured: bool, syntheticPilot: bool): bool =
  adapterConfigured and (not(syntheticPilot) or syntheticPilotPath(verticalRoutePath(vertical)))
```

### Synthetic Benefits stops at application preparation

Signed-in pilot household members with Benefits permission can screen synthetic
answers, prepare packets and withdraw drafts. The pilot uses the sample catalog
and refuses agency handoff, submission, evidence, decisions and catalog changes.
Health advertises access with `availability.benefitsDrafts` for members with
Benefits permission. The path is absent from the general route list so that
older tablet builds cannot offer their agency navigation controls.

```quint
pure def benefitsActionAvailable(syntheticPilot: bool, requestedAction: str): bool =
  not(syntheticPilot) or Set("setFact", "confirmFact", "sayNotForMe", "prepareCase", "withdrawCase", "markAlreadyHas").contains(requestedAction)

pure def pilotBenefitsDrafts(memberMayManageBenefits: bool): bool =
  memberMayManageBenefits and servedToMember(syntheticBenefitsRoute, false, true)
```

### Protected enclave requests require direct ingress

Except for the liveness probe, the protected enclave refuses requests marked
with Cloudflare proxy headers. The synthetic pilot accepts staging gateway
requests bearing those headers and applies its ordinary origin, route,
identity, and household checks.

```quint
pure def enclaveDeniesCloudflareProxy(syntheticPilot: bool, cloudflareHeaders: bool): bool =
  not(syntheticPilot) and cloudflareHeaders
```

## Story: Tell signed-in devices which pilot journeys this deployment serves

> As Margaret's tablet or Susan's Companion, I want the enclave's signed-in
> health answer to list the household routes it serves to me and the concierge
> verticals whose provider adapter is configured, so that I offer only journeys
> that can complete and an unrelated account learns nothing about a household.

### Availability lists member routes and configured provider verticals from the served route set

The authenticated `GET /api/product/enclave/health` answer names the caller's
household, member and role. On the synthetic pilot it adds `availability` with
the paths `pilotRouteAdvertised` admits, and each vertical
among `rides`, `grocery`, `bill-pay`, `home-services`, `medications`,
`human-desk` and `voice` for which `providerAvailable` holds given whether its
adapter URL and key are configured. The grocery pilot lookup appears for grocery
roles only when the synthetic pilot has a valid adapter URL and key. A caller
without a household is refused by the household check before any availability
is computed.

```quint
pure val verticalValues = Set("rides", "grocery", "bill-pay", "home-services", "medications", "human-desk", "voice")
pure val pathValues = Set("/health", "/api/product/enclave/health", "/api/product/enclave/benefits", "/api/product/enclave/concierge/rides", "/api/product/enclave/concierge/medications", "/api/product/enclave/concierge/provider-events", "/api/product/enclave/concierge/grocery/pilot")

pure def lawPilotProvidersNeedServedRoute(vertical: str, adapterConfigured: bool): bool =
  providerAvailable(vertical, adapterConfigured, true) implies
    adapterConfigured and syntheticPilotPath(verticalRoutePath(vertical))

pure def lawAnonymousRoutesNeverListed(path: str, allowAnonymous: bool, syntheticPilot: bool): bool =
  allowAnonymous implies not(servedToMember(path, allowAnonymous, syntheticPilot))

pure def lawGroceryPilotRequiresSyntheticAdapter(syntheticPilot: bool, adapterConfigured: bool): bool =
  groceryPilotAvailable(syntheticPilot, adapterConfigured) implies (syntheticPilot and adapterConfigured)
```

## Story: Keep Zone-1 enclave session, carrier, KMS, and S3 credentials secret behind egress sinks

> As Grace Cloud's security engineer, I want every enclave bearer session token,
> carrier webhook shared secret, AWS KMS key, and AWS S3 key branded as a spec
> secret that can leave only through a named `*.egress.vibe` module, so that no
> credential can ever be logged, echoed, serialized, or passed to an unintended
> sink.

### Enclave session tokens leave only into Eliza identity bearer headers and one-way caller digests

The synthetic pilot's device bearer uses this same secret boundary and
identity endpoint. The protected enclave continues to require a sign-in
session.

```quint
type SecretEnclaveSessionToken = str

pure def enclaveAllowsDeviceBearer(syntheticPilot: bool): bool = syntheticPilot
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

### Synthetic grocery adapter keys leave only into the fixed pilot request's authorization header

```quint
type SecretGroceryPilotAdapterKey = str

pure def declassifyGroceryPilotAdapterKeyPresent(key: SecretGroceryPilotAdapterKey): bool = key != ""
pure def declassifyToGroceryPilotBearerHeader(key: SecretGroceryPilotAdapterKey): str = key
```

### Telnyx BAA voice API keys leave only into Telnyx authorization headers

The Zone-1 Telnyx BAA API key (`SecretTelnyxApiKey`) is declassified exclusively inside the Telnyx egress module to populate the `Authorization: Bearer` header on BAA-covered SIP/voice API requests.

```quint
type SecretTelnyxApiKey = str

pure def declassifyTelnyxApiKeyPresent(key: SecretTelnyxApiKey): bool = key != ""
pure def declassifyToTelnyxBearerHeader(key: SecretTelnyxApiKey): str = key
```
