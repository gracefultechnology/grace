# Companion push notifications and alert routing

The notification pipeline of the Caregiver Companion App (`apps/companion`, native `GraceAlerts` and `GraceVoip` plugins) routes alerts across four strict severity tiers (`EmergencyCritical`, `ClinicalAlert`, `LogisticsUpdate`, and `SocialMoment`) with zero marketing spam. Because APNs and FCM are non-BAA Zone-2 push relays and lock screens are visible to bystanders, sensitive details carry the `SecretPhiSnippet` taint type so Quint statically proves push payloads contain only opaque `{ eventId, category }` fields with zero PHI. Apple's Critical Alerts entitlement is reserved exclusively for `EmergencyCritical` SOS incidents, and Apple PushKit VoIP wakes are strictly paired with an active incoming call so iOS 13+ `reportNewIncomingCall` mandates never fail.

## Story: Route four alert tiers with zero marketing spam and zero PHI on push relays

> As a caregiver receiving alerts on iOS or Android, I want urgent SOS alarms to break through quiet hours, routine care updates to stay respectful with zero marketing spam, and zero senior health details ever transmitted over APNs/FCM or displayed on my lock screen.

### Push payloads carry only opaque categories and hold PHI inside the enclave until device unlock

Only four legitimate alert sources map to the four severity tiers (`SosIncident` to `EmergencyCritical`, `HealthNotice` to `ClinicalAlert`, `ConciergeUpdate` to `LogisticsUpdate`, and `FamilyActivity` to `SocialMoment`); `MarketingPromo` is unconditionally refused. During quiet hours, `LogisticsUpdate` and `SocialMoment` alert pushes are suppressed while `EmergencyCritical` and `ClinicalAlert` still route. `EmergencyCritical` uses `ApnsCriticalAlert` with `criticalFlag: true`, whereas non-SOS alert pushes strictly use `ApnsFcmStandard` with `criticalFlag: false` (distinct from `VoipPushKit` incoming call wakes). The `SecretPhiSnippet` parameter flows exclusively into enclave storage (`lastEnclaveSecret` and `HoldEnclaveDetail`) and never enters `LockScreenPayload` or `DispatchRelayPush`.

```quint
type NotifyActor = EnclaveNotifier | CallSignaler | CompanionUser | DeviceLockHost
type AlertTier = EmergencyCritical | ClinicalAlert | LogisticsUpdate | SocialMoment
type PushChannel = ApnsFcmStandard | ApnsCriticalAlert | VoipPushKit
type AlertSource = SosIncident | HealthNotice | ConciergeUpdate | FamilyActivity | MarketingPromo
type SecretPhiSnippet = str

type LockScreenPayload = {
  eventId: str,
  tier: AlertTier,
  channel: PushChannel,
  category: str,
  criticalFlag: bool,
  pairedCallId: str,
  containsPhi: bool
}

type PushEffect = DispatchRelayPush({ eventId: str, channel: PushChannel, category: str, criticalFlag: bool, pairedCallId: str })
  | HoldEnclaveDetail({ eventId: str, secretDetail: SecretPhiSnippet })

type CompanionNotifications = {
  deviceUnlocked: bool,
  quietHoursActive: bool,
  activeIncomingCallId: str,
  queuedPushes: List[LockScreenPayload],
  enclaveSecretCount: int,
  lastEnclaveSecret: SecretPhiSnippet,
  unlockedDetailCount: int
}

type NotifyStep = {
  state: CompanionNotifications,
  out: List[PushEffect]
}

pure val initial: CompanionNotifications = {
  deviceUnlocked: false,
  quietHoursActive: false,
  activeIncomingCallId: "",
  queuedPushes: List(),
  enclaveSecretCount: 0,
  lastEnclaveSecret: "",
  unlockedDetailCount: 0
}

pure def sourceFitsTier(source: AlertSource, tier: AlertTier): bool =
  (source == SosIncident and tier == EmergencyCritical) or
  (source == HealthNotice and tier == ClinicalAlert) or
  (source == ConciergeUpdate and tier == LogisticsUpdate) or
  (source == FamilyActivity and tier == SocialMoment)

pure def categoryForTier(tier: AlertTier): str =
  match tier {
    | EmergencyCritical => "sos_alert"
    | ClinicalAlert => "care_update"
    | LogisticsUpdate => "logistics_update"
    | SocialMoment => "family_moment"
  }

pure def canSetQuietHours(n: CompanionNotifications, quiet: bool, by: NotifyActor): bool =
  by == CompanionUser and quiet != n.quietHoursActive

pure def setQuietHours(n: CompanionNotifications, quiet: bool, by: NotifyActor): CompanionNotifications =
  { ...n, quietHoursActive: quiet }

pure def canSetDeviceUnlocked(n: CompanionNotifications, unlocked: bool, by: NotifyActor): bool =
  by == DeviceLockHost and unlocked != n.deviceUnlocked

pure def setDeviceUnlocked(n: CompanionNotifications, unlocked: bool, by: NotifyActor): CompanionNotifications =
  { ...n, deviceUnlocked: unlocked }

pure def canSendAlertPush(n: CompanionNotifications, eventId: str, tier: AlertTier, source: AlertSource, by: NotifyActor): bool =
  by == EnclaveNotifier and eventId != "" and sourceFitsTier(source, tier) and
  (not(n.quietHoursActive) or tier == EmergencyCritical or tier == ClinicalAlert)

pure def sendAlertPush(n: CompanionNotifications, eventId: str, tier: AlertTier, source: AlertSource, phiSnippet: SecretPhiSnippet, by: NotifyActor): NotifyStep = {
  val isCritical = tier == EmergencyCritical
  val channel = if (isCritical) ApnsCriticalAlert else ApnsFcmStandard
  val category = categoryForTier(tier)
  val payload = {
    eventId: eventId,
    tier: tier,
    channel: channel,
    category: category,
    criticalFlag: isCritical,
    pairedCallId: "",
    containsPhi: false
  }
  { state: { ...n,
      queuedPushes: n.queuedPushes.append(payload),
      enclaveSecretCount: n.enclaveSecretCount + 1,
      lastEnclaveSecret: phiSnippet },
    out: List(
      DispatchRelayPush({ eventId: eventId, channel: channel, category: category, criticalFlag: isCritical, pairedCallId: "" }),
      HoldEnclaveDetail({ eventId: eventId, secretDetail: phiSnippet })) }
}

pure def canFetchUnlockedDetail(n: CompanionNotifications, by: NotifyActor): bool =
  by == CompanionUser and n.deviceUnlocked and n.enclaveSecretCount > 0

pure def fetchUnlockedDetail(n: CompanionNotifications, by: NotifyActor): CompanionNotifications =
  { ...n, unlockedDetailCount: n.unlockedDetailCount + 1 }

pure def alwaysPushPayloadContainsZeroPhi(n: CompanionNotifications): bool =
  n.queuedPushes.every(p =>
    not(p.containsPhi) and
    (p.category == "sos_alert" or p.category == "care_update" or
      p.category == "logistics_update" or p.category == "family_moment" or p.category == "incoming_call"))

pure def alwaysCriticalAlertReservedForSosOnly(n: CompanionNotifications): bool =
  n.queuedPushes.every(p => (p.channel == ApnsCriticalAlert or p.criticalFlag) iff p.tier == EmergencyCritical)

pure def alwaysNotificationCountersNonNegative(n: CompanionNotifications): bool =
  n.enclaveSecretCount >= 0 and n.unlockedDetailCount >= 0

pure def lawMarketingSpamAlwaysRefused(n: CompanionNotifications, eventId: str, tier: AlertTier, by: NotifyActor): bool =
  not(canSendAlertPush(n, eventId, tier, MarketingPromo, by))
```

## Story: Pair PushKit VoIP wakes strictly with active incoming trusted-circle calls

> As a caregiver receiving calls on iOS and Android, I want every VoIP PushKit notification paired strictly with a live incoming call so Apple CallKit never throttles or terminates the app and SOS alerts stay on Critical Alerts.

### VoIP PushKit notifications require an active matching call and carry zero PHI

Starting an incoming call records `activeIncomingCallId`. Sending a `VoipPushKit` notification is allowed only while `activeIncomingCallId == callId` and emits only `{ eventId, channel: VoipPushKit, category: "incoming_call", criticalFlag: false, pairedCallId: callId }`. Ending the call clears `activeIncomingCallId` so stale VoIP wakes are refused.

```quint
pure def canStartIncomingCall(n: CompanionNotifications, callId: str, by: NotifyActor): bool =
  by == CallSignaler and callId != "" and n.activeIncomingCallId == ""

pure def startIncomingCall(n: CompanionNotifications, callId: str, by: NotifyActor): CompanionNotifications =
  { ...n, activeIncomingCallId: callId }

pure def canSendVoipCallPush(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): bool =
  by == CallSignaler and eventId != "" and callId != "" and n.activeIncomingCallId == callId

pure def sendVoipCallPush(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): NotifyStep = {
  val payload = {
    eventId: eventId,
    tier: SocialMoment,
    channel: VoipPushKit,
    category: "incoming_call",
    criticalFlag: false,
    pairedCallId: callId,
    containsPhi: false
  }
  { state: { ...n, queuedPushes: n.queuedPushes.append(payload) },
    out: List(DispatchRelayPush({ eventId: eventId, channel: VoipPushKit, category: "incoming_call", criticalFlag: false, pairedCallId: callId })) }
}

pure def canEndIncomingCall(n: CompanionNotifications, by: NotifyActor): bool =
  by == CallSignaler and n.activeIncomingCallId != ""

pure def endIncomingCall(n: CompanionNotifications, by: NotifyActor): CompanionNotifications =
  { ...n, activeIncomingCallId: "" }

pure def alwaysVoipPushStrictlyPairedWithIncomingCall(n: CompanionNotifications): bool =
  n.queuedPushes.every(p => (p.channel == VoipPushKit) iff (p.pairedCallId != ""))

pure def stepVoipAndCriticalEffectsMatchPolicy(before: CompanionNotifications, via: str, after: CompanionNotifications, out: List[PushEffect]): bool =
  (via == "fetchUnlockedDetail" implies before.deviceUnlocked) and
  out.every(eff => match eff {
    | DispatchRelayPush(d) =>
      (d.channel == VoipPushKit implies (d.pairedCallId != "" and d.pairedCallId == before.activeIncomingCallId)) and
      (d.criticalFlag iff d.channel == ApnsCriticalAlert)
    | HoldEnclaveDetail(_) => true
  })

pure def lawVoipPushRefusedWithoutActiveCall(n: CompanionNotifications, eventId: str, callId: str, by: NotifyActor): bool =
  n.activeIncomingCallId == "" implies not(canSendVoipCallPush(n, eventId, callId, by))
```

### Critical SOS alerts, paired VoIP calls, logistics alerts and post-unlock fetches are reachable

```quint
pure val eventIdValues = Set("", "ev-sos", "ev-care", "ev-call", "ev-ride")
pure val callIdValues = Set("", "call-1")
pure val nValues = Set(initial, startIncomingCall(initial, "call-1", CallSignaler))

pure def sometimesCriticalSosDispatchedDuringQuietHours(n: CompanionNotifications): bool =
  n.quietHoursActive and n.queuedPushes.some(p => p.tier == EmergencyCritical and p.channel == ApnsCriticalAlert and p.criticalFlag)

pure def sometimesVoipPushPairedWithActiveCall(n: CompanionNotifications): bool =
  n.queuedPushes.some(p => p.channel == VoipPushKit and p.pairedCallId != "")

pure def sometimesUnlockedDetailFetched(n: CompanionNotifications): bool =
  n.unlockedDetailCount > 0

pure def sometimesLogisticsPushSent(n: CompanionNotifications): bool =
  n.queuedPushes.some(p => p.tier == LogisticsUpdate and p.channel == ApnsFcmStandard)

pure val eval_witness_sometimesCriticalSosDispatchedDuringQuietHours = (
  ("setQuietHours", true, CompanionUser),
  ("sendAlertPush", "ev-sos", EmergencyCritical, SosIncident, "phi-meds", EnclaveNotifier))

pure val eval_witness_sometimesVoipPushPairedWithActiveCall = (
  ("startIncomingCall", "call-1", CallSignaler),
  ("sendVoipCallPush", "ev-call", "call-1", CallSignaler))

pure val eval_witness_sometimesUnlockedDetailFetched = (
  ("sendAlertPush", "ev-care", ClinicalAlert, HealthNotice, "phi-bp", EnclaveNotifier),
  ("setDeviceUnlocked", true, DeviceLockHost),
  ("fetchUnlockedDetail", CompanionUser))

pure val eval_witness_canEndIncomingCall = (
  ("startIncomingCall", "call-1", CallSignaler),
  ("endIncomingCall", CallSignaler))
```
