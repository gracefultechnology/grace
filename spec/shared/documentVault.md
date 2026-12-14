# Shared Important Documents and Agent Context Vault

Grace stores household documents—insurance cards, medication schedules, provider directories, legal directives, home troubleshooting guides, care routines and life stories, concierge call summaries, and general documents—inside the HIPAA PHI Enclave encrypted under per-household KMS keys. Unlike the [Zero-Knowledge Shared Password Vault](./vaultCrypto.md), verified documents can supply task-minimized, cited context to Grace's AI assistant and outbound concierge calls strictly under five explicit visibility and sharing scopes.

A pre-index secret-leak quarantine blocks scanned password sheets, PINs, or card CVVs from entering OCR/RAG indexes and prompts migration to the Password Vault. High-sensitivity documents expose only an existence pointer to Grace and to outbound calls until a primary caregiver grants a single-use 15-minute step-up read lease; the lease never stands between Margaret and her own papers. On the tablet, Documents shows the tablet's own papers and the family vault as one list, newest first, and a paper from the tablet reaches the vault only when Margaret taps "Share with Susan".

## Story: Ingest, sanitize, quarantine secrets, and verify household documents

> As a primary caregiver or older adult, I want scanned or uploaded household
> documents sanitized, checked for accidental passwords or CVVs before indexing,
> and held in a verification gate until a caregiver confirms the extracted facts.

### Quarantined secret documents are never indexed and only verified documents enter agent retrieval

Every ingested document increments `versionNumber`, resets to `PendingOcr`, and clears prior retrieval flags until the enclave pipeline completes sanitization and secret scanning. If the pre-index detector spots password or card-secret contamination, the document enters `QuarantinedSecret` with indexing, agent context, external sharing, and step-up leases forced off. Clean documents move to `ExtractedUnverified` and become `VerifiedDoc` only after `DocPrimaryCaregiver` or `DocCaregiverEditor` confirms them. `DocConciergeAgent` may ingest only non-sensitive `CallAndServiceHistory` summaries and may never verify documents or grant step-up leases.

```quint
type DocCategory =
  InsuranceCard
  | MedicationSchedule
  | CareProviderContact
  | LegalDirective
  | HomeTroubleshootingGuide
  | CareRoutineAndLifeStory
  | CallAndServiceHistory
  | GeneralDocument
type DocVisibility = SeniorAndCaregiver | CaregiverOnly
type DocStatus = PendingOcr | QuarantinedSecret | ExtractedUnverified | VerifiedDoc | ArchivedDoc
type DocActor = DocSenior | DocPrimaryCaregiver | DocCaregiverEditor | DocConciergeAgent | DocEnclavePipeline
type DocumentVault = {
  category: DocCategory,
  versionNumber: int,
  docStatus: DocStatus,
  indexedForRag: bool,
  visibility: DocVisibility,
  agentContextAllowed: bool,
  externalCallShareable: bool,
  highSensitivity: bool,
  stepUpLeaseRemainingMin: int,
  quarantineCount: int
}

pure val maxStepUpLeaseMin: int = 15
pure val initial: DocumentVault = {
  category: GeneralDocument,
  versionNumber: 0,
  docStatus: PendingOcr,
  indexedForRag: false,
  visibility: SeniorAndCaregiver,
  agentContextAllowed: false,
  externalCallShareable: false,
  highSensitivity: false,
  stepUpLeaseRemainingMin: 0,
  quarantineCount: 0
}

pure def canIngestDocument(
  d: DocumentVault,
  category: DocCategory,
  visibility: DocVisibility,
  highSensitivity: bool,
  by: DocActor
): bool =
  by == DocPrimaryCaregiver or
    by == DocCaregiverEditor or
    (by == DocSenior and visibility == SeniorAndCaregiver) or
    (by == DocConciergeAgent and category == CallAndServiceHistory and
      visibility == SeniorAndCaregiver and not(highSensitivity))

pure def ingestDocument(
  d: DocumentVault,
  category: DocCategory,
  visibility: DocVisibility,
  highSensitivity: bool,
  by: DocActor
): DocumentVault = {
  ...d,
  category: category,
  versionNumber: d.versionNumber + 1,
  docStatus: PendingOcr,
  indexedForRag: false,
  visibility: visibility,
  agentContextAllowed: false,
  externalCallShareable: false,
  highSensitivity: highSensitivity,
  stepUpLeaseRemainingMin: 0
}

pure def canCompleteSanitizeAndOcr(d: DocumentVault, by: DocActor): bool =
  by == DocEnclavePipeline and d.versionNumber > 0 and d.docStatus == PendingOcr

pure def completeSanitizeAndOcr(d: DocumentVault, secretDetected: bool, by: DocActor): DocumentVault =
  if (secretDetected) {
    ...d,
    docStatus: QuarantinedSecret,
    indexedForRag: false,
    agentContextAllowed: false,
    externalCallShareable: false,
    stepUpLeaseRemainingMin: 0,
    quarantineCount: d.quarantineCount + 1
  } else {
    ...d,
    docStatus: ExtractedUnverified,
    indexedForRag: false
  }

pure def canVerifyExtraction(
  d: DocumentVault,
  allowAgentContext: bool,
  allowExternalCall: bool,
  by: DocActor
): bool =
  (by == DocPrimaryCaregiver or by == DocCaregiverEditor) and
    d.docStatus == ExtractedUnverified and
    (not(allowExternalCall) or allowAgentContext)

pure def verifyExtraction(
  d: DocumentVault,
  allowAgentContext: bool,
  allowExternalCall: bool,
  by: DocActor
): DocumentVault = {
  ...d,
  docStatus: VerifiedDoc,
  indexedForRag: allowAgentContext,
  agentContextAllowed: allowAgentContext,
  externalCallShareable: allowExternalCall
}

pure def alwaysQuarantinedSecretDocNeverIndexed(d: DocumentVault): bool =
  d.docStatus == QuarantinedSecret implies
    not(d.indexedForRag) and not(d.agentContextAllowed) and
      not(d.externalCallShareable) and d.stepUpLeaseRemainingMin == 0

pure def alwaysOnlyVerifiedDocIndexedOrExternalShareable(d: DocumentVault): bool =
  (d.indexedForRag implies d.docStatus == VerifiedDoc and d.agentContextAllowed) and
    (d.externalCallShareable implies d.docStatus == VerifiedDoc and d.agentContextAllowed)

pure def alwaysVersionsAndCountersNonNegative(d: DocumentVault): bool =
  d.versionNumber >= 0 and d.quarantineCount >= 0 and
    (d.versionNumber == 0 implies d.docStatus == PendingOcr and not(d.indexedForRag) and d.stepUpLeaseRemainingMin == 0)

pure def stepVersionAndQuarantineMonotonic(before: DocumentVault, after: DocumentVault): bool =
  after.versionNumber >= before.versionNumber and after.quarantineCount >= before.quarantineCount

pure def sometimesSecretDocumentQuarantined(d: DocumentVault): bool =
  d.docStatus == QuarantinedSecret and d.quarantineCount >= 1
```

## Story: Enforce five visibility scopes and 15-minute step-up read leases

> As a primary caregiver, I want to control whether each verified document is
> visible to the senior, hidden as caregiver-only, eligible for agent context,
> shareable on outbound concierge calls, or gated behind a 15-minute step-up lease.

### Retrieval pre-filters respect visibility, verification, and active step-up leases before any model sees content

SQL pre-filtering evaluates `visibleToSeniorPrompt`, `eligibleForAgentRetrieval`, and `eligibleForExternalCall` before similarity scoring. `CaregiverOnly` documents are strictly hidden from senior chat prompts. High-sensitivity records (`LegalDirective`, financial statements) expose only `existencePointerOnly` until `DocPrimaryCaregiver` grants a step-up lease bounded at `15` minutes, which expires deterministically as time advances or when the document is archived or replaced.

```quint
pure def visibleToSeniorPrompt(d: DocumentVault): bool =
  d.docStatus == VerifiedDoc and d.indexedForRag and d.visibility == SeniorAndCaregiver and
    d.agentContextAllowed and (not(d.highSensitivity) or d.stepUpLeaseRemainingMin > 0)

pure def eligibleForAgentRetrieval(d: DocumentVault, forSeniorChat: bool): bool =
  d.docStatus == VerifiedDoc and d.indexedForRag and d.agentContextAllowed and
    (not(forSeniorChat) or d.visibility == SeniorAndCaregiver) and
    (not(d.highSensitivity) or d.stepUpLeaseRemainingMin > 0)

pure def eligibleForExternalCall(d: DocumentVault): bool =
  d.docStatus == VerifiedDoc and d.indexedForRag and d.agentContextAllowed and
    d.externalCallShareable and (not(d.highSensitivity) or d.stepUpLeaseRemainingMin > 0)

pure def existencePointerOnly(d: DocumentVault): bool =
  d.docStatus == VerifiedDoc and d.indexedForRag and d.agentContextAllowed and
    d.highSensitivity and d.stepUpLeaseRemainingMin == 0

pure def canUpdateScopes(
  d: DocumentVault,
  visibility: DocVisibility,
  allowAgentContext: bool,
  allowExternalCall: bool,
  highSensitivity: bool,
  by: DocActor
): bool =
  (by == DocPrimaryCaregiver or
    (by == DocSenior and d.visibility == SeniorAndCaregiver and visibility == SeniorAndCaregiver and
      not(d.highSensitivity) and not(highSensitivity))) and
    d.docStatus == VerifiedDoc and
    (not(allowExternalCall) or allowAgentContext)

pure def updateScopes(
  d: DocumentVault,
  visibility: DocVisibility,
  allowAgentContext: bool,
  allowExternalCall: bool,
  highSensitivity: bool,
  by: DocActor
): DocumentVault = {
  ...d,
  visibility: visibility,
  agentContextAllowed: allowAgentContext,
  externalCallShareable: allowExternalCall,
  indexedForRag: allowAgentContext,
  highSensitivity: highSensitivity,
  stepUpLeaseRemainingMin: if (highSensitivity) d.stepUpLeaseRemainingMin else 0
}

pure def canGrantStepUpLease(d: DocumentVault, durationMin: int, by: DocActor): bool =
  by == DocPrimaryCaregiver and d.docStatus == VerifiedDoc and d.highSensitivity and
    durationMin > 0 and durationMin <= maxStepUpLeaseMin

pure def grantStepUpLease(d: DocumentVault, durationMin: int, by: DocActor): DocumentVault = {
  ...d,
  stepUpLeaseRemainingMin: durationMin
}

pure def canTickStepUpLease(d: DocumentVault, elapsedMin: int, by: DocActor): bool =
  by == DocEnclavePipeline and d.stepUpLeaseRemainingMin > 0 and elapsedMin > 0

pure def tickStepUpLease(d: DocumentVault, elapsedMin: int, by: DocActor): DocumentVault = {
  ...d,
  stepUpLeaseRemainingMin: if (elapsedMin >= d.stepUpLeaseRemainingMin) 0 else d.stepUpLeaseRemainingMin - elapsedMin
}

pure def canArchiveDocument(d: DocumentVault, by: DocActor): bool =
  (by == DocPrimaryCaregiver or (by == DocSenior and d.visibility == SeniorAndCaregiver)) and
    d.versionNumber > 0 and d.docStatus != ArchivedDoc

pure def archiveDocument(d: DocumentVault, by: DocActor): DocumentVault = {
  ...d,
  docStatus: ArchivedDoc,
  indexedForRag: false,
  agentContextAllowed: false,
  externalCallShareable: false,
  stepUpLeaseRemainingMin: 0
}

pure def alwaysStepUpLeaseBoundedAt15Min(d: DocumentVault): bool =
  d.stepUpLeaseRemainingMin >= 0 and d.stepUpLeaseRemainingMin <= maxStepUpLeaseMin and
    (d.stepUpLeaseRemainingMin > 0 implies d.docStatus == VerifiedDoc and d.highSensitivity)

pure def lawCaregiverOnlyNeverVisibleToSeniorPrompt(d: DocumentVault): bool =
  d.visibility == CaregiverOnly implies
    not(visibleToSeniorPrompt(d)) and not(eligibleForAgentRetrieval(d, true))

pure def lawUnverifiedOrQuarantinedBlockedFromExternalCall(d: DocumentVault): bool =
  d.docStatus != VerifiedDoc implies
    not(eligibleForExternalCall(d)) and not(eligibleForAgentRetrieval(d, false))

pure def lawHighSensitivityRequiresActiveStepUpLease(d: DocumentVault): bool =
  (d.highSensitivity and d.stepUpLeaseRemainingMin <= 0) implies
    not(eligibleForAgentRetrieval(d, false)) and
      not(eligibleForAgentRetrieval(d, true)) and
      not(eligibleForExternalCall(d))

pure def lawConciergeCannotVerifyOrGrantStepUp(d: DocumentVault, durationMin: int): bool =
  not(canVerifyExtraction(d, true, false, DocConciergeAgent)) and
    not(canGrantStepUpLease(d, durationMin, DocConciergeAgent))

pure def sometimesVerifiedDocShareableOnExternalCall(d: DocumentVault): bool =
  eligibleForExternalCall(d)

pure def sometimesHighSensitivityLeasedAndRetrieved(d: DocumentVault): bool =
  d.highSensitivity and d.stepUpLeaseRemainingMin > 0 and eligibleForAgentRetrieval(d, false)

pure def sometimesCaregiverOnlyDocHiddenFromSenior(d: DocumentVault): bool =
  d.visibility == CaregiverOnly and eligibleForAgentRetrieval(d, false) and not(eligibleForAgentRetrieval(d, true))

pure val durationMinValues = Set(0, 5, 15, 20)
pure val elapsedMinValues = Set(0, 5, 15, 20)
pure val dValues = Set(
  initial,
  verifyExtraction(completeSanitizeAndOcr(ingestDocument(initial, InsuranceCard, SeniorAndCaregiver, false, DocPrimaryCaregiver), false, DocEnclavePipeline), true, true, DocPrimaryCaregiver),
  verifyExtraction(completeSanitizeAndOcr(ingestDocument(initial, LegalDirective, CaregiverOnly, true, DocPrimaryCaregiver), false, DocEnclavePipeline), true, false, DocPrimaryCaregiver)
)
pure val eval_witness_sometimesSecretDocumentQuarantined = (
  ("ingestDocument", GeneralDocument, SeniorAndCaregiver, false, DocSenior),
  ("completeSanitizeAndOcr", true, DocEnclavePipeline)
)
pure val eval_witness_sometimesVerifiedDocShareableOnExternalCall = (
  ("ingestDocument", InsuranceCard, SeniorAndCaregiver, false, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline),
  ("verifyExtraction", true, true, DocPrimaryCaregiver)
)
pure val eval_witness_sometimesHighSensitivityLeasedAndRetrieved = (
  ("ingestDocument", LegalDirective, SeniorAndCaregiver, true, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline),
  ("verifyExtraction", true, false, DocPrimaryCaregiver),
  ("grantStepUpLease", 15, DocPrimaryCaregiver)
)
pure val eval_witness_sometimesCaregiverOnlyDocHiddenFromSenior = (
  ("ingestDocument", MedicationSchedule, CaregiverOnly, false, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline),
  ("verifyExtraction", true, false, DocPrimaryCaregiver)
)
pure val eval_witness_canTickStepUpLease = (
  ("ingestDocument", LegalDirective, SeniorAndCaregiver, true, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline),
  ("verifyExtraction", true, false, DocPrimaryCaregiver),
  ("grantStepUpLease", 15, DocPrimaryCaregiver),
  ("tickStepUpLease", 15, DocEnclavePipeline)
)
pure val eval_witness_canUpdateScopes = (
  ("ingestDocument", InsuranceCard, SeniorAndCaregiver, false, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline),
  ("verifyExtraction", true, false, DocPrimaryCaregiver),
  ("updateScopes", SeniorAndCaregiver, true, true, false, DocPrimaryCaregiver)
)
pure val eval_witness_canArchiveDocument = (
  ("ingestDocument", GeneralDocument, SeniorAndCaregiver, false, DocPrimaryCaregiver),
  ("archiveDocument", DocPrimaryCaregiver)
)
```

## Story: Read my own papers and share one with Susan

> As an older adult, I want to open any paper of mine in Documents, my will
> included, without waiting on anyone, and to send a paper from my tablet to
> the family's documents only when I tap "Share with Susan" myself.

### Margaret can always open her own papers, and a lease gates only Grace and outbound calls

A paper visible to the senior opens for her whenever it is saved and not archived, whether or not it is high sensitivity and whether or not a step-up lease is running. The lease decides only what Grace may use as context and what an outbound call may share.

```quint
pure def seniorMayOpen(d: DocumentVault): bool =
  d.versionNumber > 0 and d.docStatus != ArchivedDoc and d.visibility == SeniorAndCaregiver

pure def lawHerOwnReadingIsNeverGatedByALease(d: DocumentVault, durationMin: int): bool =
  seniorMayOpen(d) == seniorMayOpen({ ...d, highSensitivity: true, stepUpLeaseRemainingMin: 0 }) and
    seniorMayOpen(d) == seniorMayOpen({ ...d, stepUpLeaseRemainingMin: durationMin })

pure def sometimesSeniorOpensHighSensitivityWithoutLease(d: DocumentVault): bool =
  seniorMayOpen(d) and d.highSensitivity and d.stepUpLeaseRemainingMin == 0

pure val eval_witness_sometimesSeniorOpensHighSensitivityWithoutLease = (
  ("ingestDocument", LegalDirective, SeniorAndCaregiver, true, DocPrimaryCaregiver),
  ("completeSanitizeAndOcr", false, DocEnclavePipeline)
)
```

### A paper from the tablet reaches the family vault only by the senior's own tap, and stays one she can see

The tablet adds a paper to the vault only as the senior, from her tap on "Share with Susan", and what she shares is always visible to her. Nothing on the tablet shares a paper by itself.

```quint
pure def lawSharedFromTheTabletStaysHers(d: DocumentVault, category: DocCategory, visibility: DocVisibility, highSensitivity: bool): bool =
  canIngestDocument(d, category, visibility, highSensitivity, DocSenior) implies visibility == SeniorAndCaregiver

pure def sometimesSeniorSharedAPaper(d: DocumentVault): bool =
  d.versionNumber == 1 and d.visibility == SeniorAndCaregiver and d.docStatus == PendingOcr

pure val eval_witness_sometimesSeniorSharedAPaper = ("ingestDocument", GeneralDocument, SeniorAndCaregiver, false, DocSenior)
```
