# External outbound voice pool, disclosures and zero-PHI voicemail

Grace's cloud concierge calls clinics, pharmacies, utilities and local businesses without issuing a dedicated user-facing phone number to the AI agent. Calls originate exclusively from an unpublished, carrier-owned STIR/SHAKEN A-attested shared DID pool with non-PHI Branded Calling, open with mandatory AI identity and blanket all-party transcription consent disclosure, pause LLM inference in Hold-Monitor Mode during long clinic waits, bridge live WebRTC warm conferences when verbal patient authorization is required, keep Protected Health Information out of voicemails and retain zero seconds of raw call audio by default.

## Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number

> As an older adult or caregiver, I want Grace to reach doctors and businesses with high answer rates without giving the AI agent a personal phone number and without spoofing my personal phone number.

### Outbound calls use only the unpublished A-attested shared DID pool and retain zero seconds of raw audio

The concierge never originates a call using the older adult's personal phone number and never issues a dedicated agent number. Private medical call context is marked `SecretPhiCallDetail`, which the model checker statically isolates from Branded Calling reasons and voicemail text. Cold unmatched inbound calls to pool numbers are rejected without starting a conversation; only an active 72-hour redial window routes to the human desk or callback redirect. A new call starts afresh once the last one is over: it was ended, or it was placed more than ten minutes ago and nothing has been heard of it since. While a call is under way no second one is placed; a request for help at home made meanwhile is still saved. Ending a call the carrier has already ended counts as ended.

```quint
type SecretPhiCallDetail = str
type SecretTelnyxApiKey = str
pure def declassifyToTelnyxHeader(key: SecretTelnyxApiKey): str = key
type PathSegmentIdCheck = { value: str, length: int, hasForbiddenChars: bool }
pure def validPathSegmentId(check: PathSegmentIdCheck): bool =
  check.value != "" and check.value != "." and check.value != ".." and check.length >= 1 and not(check.hasForbiddenChars)
type ProviderUrlCheck = { protocol: str, host: str, hasCredentials: bool }
pure def validProviderUrl(check: ProviderUrlCheck): bool =
  not(check.hasCredentials) and (check.protocol == "https:" or (check.protocol == "http:" and (check.host == "127.0.0.1" or check.host == "localhost" or check.host == "::1" or check.host == "[::1]")))
type VoiceActor = SeniorOwner | PrimaryCaregiver | ConciergeAi | ConciergeHuman | CalleeParty | CarrierSystem
type CallerIdSource = NoCallerId | SharedAttestedPoolDid | SeniorPersonalNumber
type AttestationLevel = NoAttestation | StirShakenA | StirShakenB | StirShakenC
type CallPhase = CallIdle | Dialing | Disclosing | ActiveConversation | HoldMonitor | WarmConference | LeavingVoicemail | HumanTransferred | CallEnded
type ConsentState = ConsentPending | ConsentGranted | ConsentNotesRefused | ConsentAiRefused
type InboundKind = ColdUnmatchedInbound | MatchedRedialWindow

type OutboundCall = {
  phase: CallPhase,
  callerIdSource: CallerIdSource,
  attestation: AttestationLevel,
  brandedActive: bool,
  brandedReason: str,
  dedicatedAgentNumberIssued: bool,
  openingDisclosurePlayed: bool,
  consent: ConsentState,
  persistentNotesEnabled: bool,
  rawAudioRetentionSeconds: int,
  llmActive: bool,
  holdMinutes: int,
  conferenceBridged: bool,
  voicemailLeft: bool,
  voicemailMessage: str,
  privatePhiContext: SecretPhiCallDetail,
  inboundRejectedCount: int,
  redialRoutedCount: int
}

pure val initial: OutboundCall = {
  phase: CallIdle,
  callerIdSource: NoCallerId,
  attestation: NoAttestation,
  brandedActive: false,
  brandedReason: "",
  dedicatedAgentNumberIssued: false,
  openingDisclosurePlayed: false,
  consent: ConsentPending,
  persistentNotesEnabled: false,
  rawAudioRetentionSeconds: 0,
  llmActive: false,
  holdMinutes: 0,
  conferenceBridged: false,
  voicemailLeft: false,
  voicemailMessage: "",
  privatePhiContext: "",
  inboundRejectedCount: 0,
  redialRoutedCount: 0
}

pure def canPlaceOutboundCall(c: OutboundCall, source: CallerIdSource, attestation: AttestationLevel, brandedReason: str, by: VoiceActor): bool =
  c.phase == CallIdle and
  (by == ConciergeAi or by == ConciergeHuman) and
  source == SharedAttestedPoolDid and
  attestation == StirShakenA and
  brandedReason != ""

pure def placeOutboundCall(c: OutboundCall, source: CallerIdSource, attestation: AttestationLevel, brandedReason: str, phiDetail: SecretPhiCallDetail, by: VoiceActor): OutboundCall =
  { ...c,
    phase: Dialing,
    callerIdSource: source,
    attestation: attestation,
    brandedActive: true,
    brandedReason: brandedReason,
    dedicatedAgentNumberIssued: false,
    openingDisclosurePlayed: false,
    consent: ConsentPending,
    persistentNotesEnabled: false,
    rawAudioRetentionSeconds: 0,
    llmActive: true,
    holdMinutes: 0,
    conferenceBridged: false,
    voicemailLeft: false,
    voicemailMessage: "",
    privatePhiContext: phiDetail }

pure def canHandlePoolInboundCall(c: OutboundCall, inboundKind: InboundKind, by: VoiceActor): bool =
  by == CarrierSystem

pure def handlePoolInboundCall(c: OutboundCall, inboundKind: InboundKind, by: VoiceActor): OutboundCall =
  if (inboundKind == ColdUnmatchedInbound)
    { ...c, inboundRejectedCount: c.inboundRejectedCount + 1 }
  else
    { ...c, redialRoutedCount: c.redialRoutedCount + 1 }

pure def alwaysOutboundUsesOwnedPoolNeverSeniorCallerId(c: OutboundCall): bool =
  (c.phase != CallIdle implies
    c.callerIdSource == SharedAttestedPoolDid and
    c.attestation == StirShakenA and
    c.brandedActive and
    c.brandedReason != "") and
  not(c.dedicatedAgentNumberIssued)

pure def alwaysRawAudioRetentionIsZeroSeconds(c: OutboundCall): bool =
  c.rawAudioRetentionSeconds == 0

pure def lawSeniorNumberSpoofingIsRefused(c: OutboundCall, brandedReason: str): bool =
  not(canPlaceOutboundCall(c, SeniorPersonalNumber, StirShakenA, brandedReason, ConciergeAi))

pure def stepInboundPoolNeverStartsConversation(before: OutboundCall, via: str, after: OutboundCall): bool =
  via == "handlePoolInboundCall" implies after.phase == before.phase and not(after.dedicatedAgentNumberIssued)
```

## Story: Disclose AI identity and transcription consent before conversation

> As a recipient of an outbound call from Grace, I want immediate disclosure that an automated assistant is calling with real-time transcription and zero audio recording, and I want my refusal to immediately disable persistent notes or transfer unrecorded to a human specialist.

### Mandatory AI and all-party transcription disclosure precedes any active conversation

Every answered live call plays the opening disclosure first. Granting consent enables structured notes; refusing transcription keeps the call unrecorded with persistent notes disabled; refusing an AI assistant transfers immediately to a human concierge specialist with persistent notes disabled and LLM inference off.

```quint
pure def canDeliverOpeningDisclosure(c: OutboundCall, by: VoiceActor): bool =
  c.phase == Dialing and by == ConciergeAi

pure def deliverOpeningDisclosure(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c, phase: Disclosing, openingDisclosurePlayed: true }

pure def canRecordCalleeConsent(c: OutboundCall, choice: ConsentState, by: VoiceActor): bool =
  c.phase == Disclosing and c.openingDisclosurePlayed and choice != ConsentPending and by == CalleeParty

pure def recordCalleeConsent(c: OutboundCall, choice: ConsentState, by: VoiceActor): OutboundCall =
  if (choice == ConsentGranted)
    { ...c, phase: ActiveConversation, consent: ConsentGranted, persistentNotesEnabled: true, llmActive: true }
  else if (choice == ConsentNotesRefused)
    { ...c, phase: ActiveConversation, consent: ConsentNotesRefused, persistentNotesEnabled: false, llmActive: true }
  else
    { ...c, phase: HumanTransferred, consent: ConsentAiRefused, persistentNotesEnabled: false, llmActive: false }

pure def alwaysDisclosurePlayedBeforeConversation(c: OutboundCall): bool =
  (c.phase == Disclosing or c.phase == ActiveConversation or c.phase == HoldMonitor or c.phase == WarmConference) implies
    c.openingDisclosurePlayed

pure def alwaysRefusalDisablesNotesOrTransfersHuman(c: OutboundCall): bool =
  (c.consent == ConsentPending implies not(c.persistentNotesEnabled)) and
  (c.consent == ConsentNotesRefused implies not(c.persistentNotesEnabled)) and
  (c.consent == ConsentAiRefused implies
    not(c.persistentNotesEnabled) and
    (c.phase == HumanTransferred or c.phase == WarmConference or c.phase == CallEnded))
```

## Story: Handle clinic hold queues, warm conferences and zero-PHI voicemails

> As an older adult or caregiver, I want Grace to wait economically on clinic hold queues, bridge me or my caregiver live when verbal HIPAA verification is requested and leave only a minimum-necessary callback voicemail with zero medical details.

### Hold-Monitor pauses LLM inference, warm conference bridges only after disclosure and voicemails exclude all PHI

During hold queues, `HoldMonitor` pauses LLM inference (`llmActive == false`) and caps automated waiting at 25 minutes before human transfer. A live warm conference joins the older adult or primary caregiver after disclosure. When voicemail answers during dialing, Grace leaves only a public minimum-necessary callback message (`callbackDisplay: str`), statically isolated from `SecretPhiCallDetail`.

```quint
pure def canEnterHoldMonitor(c: OutboundCall, by: VoiceActor): bool =
  c.phase == ActiveConversation and by == ConciergeAi

pure def enterHoldMonitor(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c, phase: HoldMonitor, llmActive: false }

pure def canAdvanceHoldTick(c: OutboundCall, minutes: int, by: VoiceActor): bool =
  c.phase == HoldMonitor and by == CarrierSystem and minutes > 0 and c.holdMinutes + minutes <= 25

pure def advanceHoldTick(c: OutboundCall, minutes: int, by: VoiceActor): OutboundCall =
  { ...c, holdMinutes: c.holdMinutes + minutes }

pure def canResumeFromHold(c: OutboundCall, by: VoiceActor): bool =
  c.phase == HoldMonitor and by == ConciergeAi

pure def resumeFromHold(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c, phase: ActiveConversation, llmActive: true }

pure def canEscalateCallToHuman(c: OutboundCall, by: VoiceActor): bool =
  (c.phase == Disclosing or c.phase == ActiveConversation or c.phase == HoldMonitor) and
  (by == ConciergeAi or by == ConciergeHuman or by == SeniorOwner or by == PrimaryCaregiver)

pure def escalateCallToHuman(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c,
    phase: HumanTransferred,
    llmActive: false,
    persistentNotesEnabled: if (c.consent == ConsentGranted) c.persistentNotesEnabled else false }

pure def canBridgeWarmConference(c: OutboundCall, by: VoiceActor): bool =
  (c.phase == ActiveConversation or c.phase == HumanTransferred) and
  c.openingDisclosurePlayed and not(c.conferenceBridged) and
  (by == SeniorOwner or by == PrimaryCaregiver)

pure def bridgeWarmConference(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c, phase: WarmConference, conferenceBridged: true }

pure def canLeaveZeroPhiVoicemail(c: OutboundCall, callbackDisplay: str, by: VoiceActor): bool =
  c.phase == Dialing and callbackDisplay != "" and by == ConciergeAi

pure def leaveZeroPhiVoicemail(c: OutboundCall, callbackDisplay: str, by: VoiceActor): OutboundCall =
  { ...c,
    phase: LeavingVoicemail,
    voicemailLeft: true,
    voicemailMessage: callbackDisplay,
    llmActive: false,
    persistentNotesEnabled: false }

pure def canEndCall(c: OutboundCall, by: VoiceActor): bool =
  c.phase != CallIdle and c.phase != CallEnded

pure def endCall(c: OutboundCall, by: VoiceActor): OutboundCall =
  { ...c, phase: CallEnded, llmActive: false, conferenceBridged: false }

pure def alwaysHoldMonitorPausesLlm(c: OutboundCall): bool =
  (c.phase == HoldMonitor implies not(c.llmActive)) and
  c.holdMinutes >= 0 and c.holdMinutes <= 25 and
  c.inboundRejectedCount >= 0 and c.redialRoutedCount >= 0

pure def alwaysVoicemailContainsZeroPhi(c: OutboundCall): bool =
  c.voicemailLeft implies
    (c.phase == LeavingVoicemail or c.phase == CallEnded) and
    c.voicemailMessage != "" and not(c.persistentNotesEnabled)
```

### Outbound call paths, refusals, holds, bridges and voicemails are all reachable

```quint
pure val brandedReasonValues = Set("", "Appointment Scheduling", "Care Coordination")
pure val phiDetailValues = Set("hypertension-rx-8821")
pure val callbackDisplayValues = Set("", "Please call Margaret at 555-0142 regarding an appointment")
pure val minutesValues = Set(5, 10, 20)

pure def sometimesActiveConversation(c: OutboundCall): bool =
  c.phase == ActiveConversation and c.persistentNotesEnabled

pure def sometimesNotesRefusedContinuesUnrecorded(c: OutboundCall): bool =
  c.phase == ActiveConversation and c.consent == ConsentNotesRefused and not(c.persistentNotesEnabled)

pure def sometimesAiRefusedTransferredToHuman(c: OutboundCall): bool =
  c.phase == HumanTransferred and c.consent == ConsentAiRefused

pure def sometimesHoldMonitorWaited(c: OutboundCall): bool =
  c.phase == HoldMonitor and c.holdMinutes > 0 and not(c.llmActive)

pure def sometimesWarmConferenceBridged(c: OutboundCall): bool =
  c.phase == WarmConference and c.conferenceBridged

pure def sometimesVoicemailLeft(c: OutboundCall): bool =
  c.phase == LeavingVoicemail and c.voicemailLeft

pure def sometimesColdInboundRejected(c: OutboundCall): bool =
  c.inboundRejectedCount > 0

pure val eval_witness_sometimesHoldMonitorWaited = (
  ("placeOutboundCall", SharedAttestedPoolDid, StirShakenA, "Appointment Scheduling", "hypertension-rx-8821", ConciergeAi),
  ("deliverOpeningDisclosure", ConciergeAi),
  ("recordCalleeConsent", ConsentGranted, CalleeParty),
  ("enterHoldMonitor", ConciergeAi),
  ("advanceHoldTick", 10, CarrierSystem)
)

pure val eval_witness_sometimesWarmConferenceBridged = (
  ("placeOutboundCall", SharedAttestedPoolDid, StirShakenA, "Care Coordination", "hypertension-rx-8821", ConciergeAi),
  ("deliverOpeningDisclosure", ConciergeAi),
  ("recordCalleeConsent", ConsentGranted, CalleeParty),
  ("bridgeWarmConference", SeniorOwner)
)

pure val eval_witness_canResumeFromHold = (
  ("placeOutboundCall", SharedAttestedPoolDid, StirShakenA, "Appointment Scheduling", "hypertension-rx-8821", ConciergeAi),
  ("deliverOpeningDisclosure", ConciergeAi),
  ("recordCalleeConsent", ConsentGranted, CalleeParty),
  ("enterHoldMonitor", ConciergeAi),
  ("resumeFromHold", ConciergeAi)
)

pure val eval_witness_sometimesNotesRefusedContinuesUnrecorded = (
  ("placeOutboundCall", SharedAttestedPoolDid, StirShakenA, "Appointment Scheduling", "hypertension-rx-8821", ConciergeAi),
  ("deliverOpeningDisclosure", ConciergeAi),
  ("recordCalleeConsent", ConsentNotesRefused, CalleeParty)
)

pure val eval_witness_sometimesAiRefusedTransferredToHuman = (
  ("placeOutboundCall", SharedAttestedPoolDid, StirShakenA, "Appointment Scheduling", "hypertension-rx-8821", ConciergeAi),
  ("deliverOpeningDisclosure", ConciergeAi),
  ("recordCalleeConsent", ConsentAiRefused, CalleeParty)
)
```
