# Zone-1 HIPAA Enclave HTTP surface

The Zone-1 HIPAA PHI Enclave server (`apps/cloud`) exposes 67 HTTP routes:
one unauthenticated liveness probe (`GET /health`), one invite-code-scoped
pairing lookup (`GET /api/product/enclave/companion/pairing/invite`), one
shared-secret carrier inbound webhook
(`POST /api/product/enclave/concierge/voice/carrier`), one signed provider
adapter event intake (`POST /api/product/enclave/concierge/provider-events`),
and 63 session-authenticated household PHI, compliance, care-circle, calling,
document, household file, vault, reminders, wellness, device-hardening,
concierge, provider operation, and companion sync routes. Every route is
declared once as an `EnclaveEndpoint` instance checked at generation time for
Zone-1 BAA posture, distinct `(method, path)`, anonymous-access restriction,
and sender admission. Every enclave credential stays secret behind a named
`*.egress.vibe` module.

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

### Inbound request identifiers are bounded safe tokens

An inbound `X-Request-Id` header is echoed on responses only when it is a
non-empty 1-to-64-character token made solely of `[A-Za-z0-9._-]`; otherwise the
enclave mints a fresh identifier.

```quint
type RequestIdCheck = {
  value: str,
  length: int,
  safeChars: bool,
}

pure def validRequestId(check: RequestIdCheck): bool =
  check.value != "" and
  check.length >= 1 and
  check.length <= 64 and
  check.safeChars
```

### Enclave video calling and remote control default off and enforce dual gating

Both `GRACE_ENABLE_VIDEO_CALLING` (`videoCallingEnabled`) and `GRACE_ENABLE_REMOTE_CONTROL` (`remoteControlEnabled`) default to `false`. Calling endpoints and LiveKit room tokens require `videoCallingEnabled == true`, while screen-share/remote-control endpoints, screen permission grants (`setScreenView`/`setScreenControl`), and LiveKit data-channel control grants require `enclaveEffectiveRemoteControl(flags)` (`videoCallingEnabled and remoteControlEnabled`). When `remoteControlEnabled` is `false` (even when `videoCallingEnabled` is `true`), remote-control and screen-permission endpoints fail closed with `403`.

```quint
type EnclaveFeatureFlags = {
  videoCallingEnabled: bool,
  remoteControlEnabled: bool,
}

pure val defaultEnclaveFeatureFlags: EnclaveFeatureFlags = {
  videoCallingEnabled: false,
  remoteControlEnabled: false,
}

pure def enclaveEffectiveRemoteControl(flags: EnclaveFeatureFlags): bool =
  flags.videoCallingEnabled and flags.remoteControlEnabled

pure def enclaveAdmitsCallingAction(flags: EnclaveFeatureFlags): bool =
  flags.videoCallingEnabled

pure def enclaveAdmitsRemoteControlAction(flags: EnclaveFeatureFlags): bool =
  enclaveEffectiveRemoteControl(flags)

pure def lawEnclaveFeatureFlagsDefaultOffAndDualGated(flags: EnclaveFeatureFlags): bool =
  not(defaultEnclaveFeatureFlags.videoCallingEnabled) and
  not(defaultEnclaveFeatureFlags.remoteControlEnabled) and
  not(enclaveAdmitsCallingAction(defaultEnclaveFeatureFlags)) and
  not(enclaveAdmitsRemoteControlAction(defaultEnclaveFeatureFlags)) and
  (enclaveAdmitsRemoteControlAction(flags) implies enclaveAdmitsCallingAction(flags)) and
  (not(flags.remoteControlEnabled) implies not(enclaveAdmitsRemoteControlAction(flags)))

pure val flagsValues = Set(
  { videoCallingEnabled: false, remoteControlEnabled: false },
  { videoCallingEnabled: true, remoteControlEnabled: false },
  { videoCallingEnabled: false, remoteControlEnabled: true },
  { videoCallingEnabled: true, remoteControlEnabled: true }
)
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

pure def canUploadDocument(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def uploadDocument(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canDeleteDocument(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def deleteDocument(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canAnnounceMedia(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def announceMedia(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canStoreMediaContent(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def storeMediaContent(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
  { ...e, householdMutations: e.householdMutations + 1 }

pure def canRemoveMedia(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def removeMedia(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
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

pure def canSyncCompanionStations(e: EnclaveGateway, by: EnclaveHttpActor): bool =
  by == SignedInSession

pure def syncCompanionStations(e: EnclaveGateway, by: EnclaveHttpActor): EnclaveGateway =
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

### Shared household, calling, document, and vault enclave routes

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
pure val mediaGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/media", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val mediaPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/media", does: "announceMedia", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val mediaDeleteRoute: EnclaveEndpoint = {
  method: Delete, path: "/api/product/enclave/media", does: "removeMedia", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val mediaContentGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/media/content", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
}
pure val mediaContentPutRoute: EnclaveEndpoint = {
  method: Put, path: "/api/product/enclave/media/content", does: "storeMediaContent", as: senderName(SignedInSession), machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Phi", allowAnonymous: false,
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
pure val companionStationsGetRoute: EnclaveEndpoint = {
  method: Get, path: "/api/product/enclave/companion/stations", does: "", as: "", machine: reflected,
  zone: Zone1, baaRequired: true, auditCategory: "Auth", allowAnonymous: false,
}
pure val companionStationsPostRoute: EnclaveEndpoint = {
  method: Post, path: "/api/product/enclave/companion/stations", does: "syncCompanionStations", as: senderName(SignedInSession), machine: reflected,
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

### The household works out a sleeping tablet's alarms by the calendar's own rule

A sleeping tablet cannot run the calendar, so the household answers her
tablet's reminders read with the alarm times beside the list
([calendar](../app/calendar.md), "A sleeping tablet looks for changed
reminders about every fifteen minutes"). Whether a day still asks at its time,
asks once more or waits for next week is the calendar's own rule, read here
from the calendar, so a tablet that sleeps and one that is awake ask at the
same times. Only her tablet is given them.

```quint
import calendar as CAL from "../app/calendar"
type TabletAsk = { atItsTime: bool, onceMore: bool, fromNextWeek: bool }
pure def tabletAsk(dayState: CAL::OutcomeState, comesBack: bool, startsAt: int, laterUntil: int, clockNow: int): TabletAsk = {
  atItsTime: CAL::asksAtItsTime(dayState, startsAt, clockNow),
  onceMore: CAL::asksOnceMore(dayState, 0, startsAt, laterUntil, clockNow),
  fromNextWeek: CAL::repeatsFromNextWeek(comesBack, dayState, startsAt, clockNow)
}
pure val dayStateValues: Set[CAL::OutcomeState] = Set(CAL::Upcoming, CAL::Reminded, CAL::Snoozed, CAL::Done, CAL::Skipped, CAL::Missed)
pure val startsAtValues = Set(0, 10, 1800000, 3600000)
pure val laterUntilValues = Set(0, 900010, 1800010, 2700000)
pure val clockNowValues = Set(0, 9, 10, 1800009, 1800010, 3600000)
pure def lawAnAnsweredDayRingsTheTabletOnlyNextWeek(dayState: CAL::OutcomeState, comesBack: bool, startsAt: int, laterUntil: int, clockNow: int): bool =
  val ask = tabletAsk(dayState, comesBack, startsAt, laterUntil, clockNow)
  Set(CAL::Done, CAL::Skipped, CAL::Missed).contains(dayState) implies
    (not(ask.atItsTime) and not(ask.onceMore) and (ask.fromNextWeek iff comesBack))
```

## Story: Keep a household's photos and papers in one place

> As someone in the family, I want every photo and paper we send to stay in our
> household's own store until one of us removes it, so that what I send never
> replaces what somebody else sent, and I am told it arrived only when it did.

The enclave holds the actual files. Each is written to the household's own
folder in the encrypted bucket, under the household's own key, so deleting the
account ends the key and empties the folder. The enclave itself can open a
file, to check it and to hand it to the family; this is not a store that only
the family can open, and no screen may say that it is. No app sends a file here
yet: the tablet's photos and papers stay on the tablet until sharing is built on
these routes. The store is not live either. The deployment has no bucket for
these files, no key made for each household and no credentials the running
service can sign with, so storing, opening and removing a file answer that the
store is unavailable. It is live only once a file has been stored, opened and
removed through the deployed service.

### Every household file is its own record, and sending one never changes another

A device announces a file under an identifier it chose, with its kind, name,
type, byte count and SHA-256, and then sends the bytes. Announcing the same file
again under the same identifier, or sending the same bytes again, changes
nothing and answers as the first time, so a device that lost the reply can
simply repeat itself. The same identifier with anything different is refused.
Removing a file removes that file and its receipts and no other. The file leaves
the list at once. Its bytes are removed from the bucket next, and she is told it
is removed only when they are gone; bytes the bucket did not remove are written
down and tried again when the removal is repeated or another file is removed.

The person herself, her primary caregiver, a caregiver who can edit and a family
member send photos; a care helper only looks at them. Papers are for the person
and the caregivers who may use her documents. Grace's assistant and the help
desk see no household file. The person, her primary caregiver and whoever sent a
file and may still send that kind may remove it. A household keeps at most 2,000 files, and every one that may be
seen is listed.

```quint
import careCircle as CC from "../shared/careCircle"

type MediaKind = HouseholdPhoto | HouseholdPaper
type MediaState = MediaExpected | MediaAvailable | MediaQuarantined
type HouseholdFile = { id: str, sender: str, kind: MediaKind, name: str, contentType: str, bytes: int, hash: str, state: MediaState }
type MediaAdmission = NewMedia | SameMedia | TakenMedia | MediaStoreFull
pure val mostHouseholdFiles: int = 2000

pure def maySeeMedia(role: CC::ActorRole, kind: MediaKind): bool = match kind {
  | HouseholdPhoto => role != CC::ConciergeAgent
  | HouseholdPaper => role == CC::SeniorOwner or role == CC::PrimaryCaregiver or role == CC::CaregiverEditor
}
pure def maySendMedia(role: CC::ActorRole, kind: MediaKind): bool = role != CC::CareHelper and maySeeMedia(role, kind)
pure def mayRemoveMedia(role: CC::ActorRole, kind: MediaKind, sentIt: bool): bool =
  role == CC::SeniorOwner or role == CC::PrimaryCaregiver or (sentIt and maySendMedia(role, kind))

pure def isSameMedia(held: HouseholdFile, sent: HouseholdFile): bool =
  held.id == sent.id and held.sender == sent.sender and held.kind == sent.kind and held.name == sent.name and
  held.contentType == sent.contentType and held.bytes == sent.bytes and held.hash == sent.hash
pure def mediaAdmission(sameId: List[HouseholdFile], count: int, sent: HouseholdFile): MediaAdmission =
  if (sameId.length() > 0) (if (sameId.every(f => isSameMedia(f, sent))) SameMedia else TakenMedia)
  else if (count >= mostHouseholdFiles) MediaStoreFull else NewMedia
pure def filesAfterSending(files: List[HouseholdFile], sent: HouseholdFile): List[HouseholdFile] =
  if (mediaAdmission(files.select(f => f.id == sent.id), files.length(), sent) == NewMedia) files.append(sent) else files
pure def filesAfterRemoving(files: List[HouseholdFile], id: str): List[HouseholdFile] = files.select(f => f.id != id)

pure def lawSendingAFileNeverChangesAnother(files: List[HouseholdFile], sent: HouseholdFile): bool =
  files.every(f => filesAfterSending(files, sent).some(kept => kept == f))
pure def lawSendingAFileTwiceKeepsOneRecord(files: List[HouseholdFile], sent: HouseholdFile): bool =
  filesAfterSending(filesAfterSending(files, sent), sent) == filesAfterSending(files, sent)
pure def lawRemovingAFileLeavesTheOthers(files: List[HouseholdFile], sent: HouseholdFile): bool =
  files.every(f => f.id == sent.id or filesAfterRemoving(files, sent.id).some(kept => kept == f))
pure def lawWhoeverSendsAFileMaySeeIt(role: CC::ActorRole, kind: MediaKind): bool =
  maySendMedia(role, kind) implies maySeeMedia(role, kind)
pure def lawWhoeverRemovesAFileMaySendIt(role: CC::ActorRole, kind: MediaKind, sentIt: bool): bool =
  mayRemoveMedia(role, kind, sentIt) implies maySendMedia(role, kind)
pure val photoFromSusan: HouseholdFile = { id: "photo-1", sender: "primary", kind: HouseholdPhoto, name: "Lake.jpg", contentType: "image/jpeg", bytes: 3, hash: "a1", state: MediaAvailable }
pure val paperFromMargaret: HouseholdFile = { id: "paper-1", sender: "senior", kind: HouseholdPaper, name: "Letter.pdf", contentType: "application/pdf", bytes: 5, hash: "b2", state: MediaExpected }
pure val filesValues: Set[List[HouseholdFile]] = Set(List(), List(photoFromSusan), List(photoFromSusan, paperFromMargaret))
pure val sentValues: Set[HouseholdFile] = Set(photoFromSusan, paperFromMargaret, { ...photoFromSusan, sender: "senior" }, { ...photoFromSusan, hash: "c3" })
```

### A file is available only after all its bytes arrived and matched its hash

Nobody can list or open a file that was only announced. The bytes are sent on
their own, up to 20 MB, which is also the most one file on the tablet may be;
every other request keeps its 128 KB limit. The enclave reads the bytes only for
the member who announced the file, and never more than were announced. While the
bytes travel to or from the bucket nothing else in the household waits, so a slow
upload cannot hold up a call for help; once they are stored the enclave checks
again that the file is still wanted, and removes the bytes if it is not. The
enclave counts and hashes what
arrived and stores it only when both are what was announced. An upload that was
cut off or changed on the way leaves the file unavailable, and the device sends
it again. A file is checked against its hash once more each time it is opened.

The words of a paper, read on the device that sends it, are checked for
passwords, card numbers and the other secrets of
[the document vault](../shared/documentVault.md) before any byte is accepted. A
paper that holds one is quarantined: its bytes are refused, and it is never
listed or opened. The words are not kept. Where the bucket or its key is not
set up, a file is refused and nothing is reported as kept.

```quint
pure val mostMediaBytes: int = 20971520
pure val mediaContentTypes: List[str] = List("image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf")
pure def isContentOf(kind: MediaKind, contentType: str): bool =
  mediaContentTypes.some(t => t == contentType) and ((contentType == "application/pdf") == (kind == HouseholdPaper))
pure def mediaAnnounced(secretFound: bool): MediaState = if (secretFound) MediaQuarantined else MediaExpected
pure def fitsMediaLimit(bytes: int): bool = bytes > 0 and bytes <= mostMediaBytes
pure def mediaAfterBytes(held: MediaState, announced: int, arrived: int, hashMatches: bool): MediaState =
  if (held == MediaExpected and arrived == announced and hashMatches) MediaAvailable else held
pure def mayOpenMedia(role: CC::ActorRole, kind: MediaKind, held: MediaState): bool =
  held == MediaAvailable and maySeeMedia(role, kind)
pure def lawACutOffUploadIsNeverAvailable(announced: int, arrived: int, hashMatches: bool): bool =
  mediaAfterBytes(MediaExpected, announced, arrived, hashMatches) == MediaAvailable implies (arrived == announced and hashMatches)
pure def lawAPaperHoldingASecretIsNeverOpened(role: CC::ActorRole, kind: MediaKind, arrived: int, hashMatches: bool): bool =
  not(mayOpenMedia(role, kind, mediaAfterBytes(mediaAnnounced(true), arrived, arrived, hashMatches)))
pure val announcedValues = Set(1, 3)
pure val arrivedValues = Set(0, 2, 3)
```

### A file is reported received only by the device that has it

A sender is told that a file arrived for somebody only after that person's own
device fetched the bytes and reported back with the hash of what it holds. The
list does not give the hash, so a device that has not fetched the file cannot
report it. The report counts for the signed-in person who makes it, never for a
name in the request, and the sender's own device is not a receipt. A device that
reports twice is recorded once.

```quint
pure def mayReportReceived(role: CC::ActorRole, kind: MediaKind, held: MediaState, sentIt: bool, hashMatches: bool): bool =
  mayOpenMedia(role, kind, held) and not(sentIt) and hashMatches
pure def lawOnlyAnAvailableFileIsReceived(role: CC::ActorRole, kind: MediaKind, held: MediaState, sentIt: bool, hashMatches: bool): bool =
  mayReportReceived(role, kind, held, sentIt, hashMatches) implies (held == MediaAvailable and hashMatches and not(sentIt))
```

## Story: Keep Zone-1 enclave session, carrier, KMS, and S3 credentials secret behind egress sinks

> As Grace Cloud's security engineer, I want every enclave bearer session token,
> carrier webhook shared secret, AWS KMS key, and AWS S3 key branded as a spec
> secret that can leave only through a named `*.egress.vibe` module, so that no
> credential can ever be logged, echoed, serialized, or passed to an unintended
> sink.

### Enclave session tokens leave only into Eliza identity bearer headers and one-way caller digests

Only when running in synthetic pilot mode (`ENCLAVE_ZONE_MODE=synthetic-pilot`, without protected health data) may a tablet send its active Eliza device key in the Authorization bearer header. The enclave checks the key with Eliza on every request and applies the same household membership and invitation rules as it does for a sign-in session. Cookies still carry only sign-in sessions, device leases are refused in all modes, and the protected enclave continues to require a sign-in session.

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

### Telnyx BAA voice API keys leave only into Telnyx authorization headers

The Zone-1 Telnyx BAA API key (`SecretTelnyxApiKey`) is declassified exclusively inside the Telnyx egress module to populate the `Authorization: Bearer` header on BAA-covered SIP/voice API requests.

```quint
type SecretTelnyxApiKey = str

pure def declassifyTelnyxApiKeyPresent(key: SecretTelnyxApiKey): bool = key != ""
pure def declassifyToTelnyxBearerHeader(key: SecretTelnyxApiKey): str = key
```

### Ambient AWS SigV4 credentials leave only into KMS and S3 signing sinks

Ambient AWS credentials (`SecretAwsSecretAccessKey` and `SecretAwsSessionToken`)
used by crypto-shredding and the household file store are sealed at the boundary and declassified exclusively
inside the crypto-shred egress module for SigV4 request signing and the
`x-amz-security-token` header.

```quint
type SecretAwsSecretAccessKey = str

pure def declassifyAwsSecretAccessKeyPresent(key: SecretAwsSecretAccessKey): bool = key != ""
pure def declassifyToAwsSigV4Signing(key: SecretAwsSecretAccessKey): str = key

type SecretAwsSessionToken = str

pure def declassifyAwsSessionTokenPresent(token: SecretAwsSessionToken): bool = token != ""
pure def declassifyToAwsSecurityTokenHeader(token: SecretAwsSessionToken): str = token
```

### Zone-2 vendor API keys leave only into vendor egress headers

Zone-2 vendor credentials (`SecretStripeApiKey`, `SecretPlaidApiKey`,
`SecretGroceryApiKey`, `SecretUberHealthApiKey`, and `SecretGooglePlacesApiKey`)
are sealed on entry and declassified exclusively inside the Zone-2 egress module
to populate each vendor's outbound authentication header.

```quint
type SecretStripeApiKey = str

pure def declassifyStripeApiKeyPresent(key: SecretStripeApiKey): bool = key != ""
pure def declassifyToStripeBearerHeader(key: SecretStripeApiKey): str = key

type SecretPlaidApiKey = str

pure def declassifyPlaidApiKeyPresent(key: SecretPlaidApiKey): bool = key != ""
pure def declassifyToPlaidBearerHeader(key: SecretPlaidApiKey): str = key

type SecretGroceryApiKey = str

pure def declassifyGroceryApiKeyPresent(key: SecretGroceryApiKey): bool = key != ""
pure def declassifyToGroceryBearerHeader(key: SecretGroceryApiKey): str = key

type SecretUberHealthApiKey = str

pure def declassifyUberHealthApiKeyPresent(key: SecretUberHealthApiKey): bool = key != ""
pure def declassifyToUberHealthBearerHeader(key: SecretUberHealthApiKey): str = key

type SecretGooglePlacesApiKey = str

pure def declassifyGooglePlacesApiKeyPresent(key: SecretGooglePlacesApiKey): bool = key != ""
pure def declassifyToGooglePlacesHeader(key: SecretGooglePlacesApiKey): str = key
```
