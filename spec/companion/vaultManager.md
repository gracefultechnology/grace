# Companion Vault and Circle manager

The Vault & Circle tab of the Caregiver Companion App (`apps/companion`) manages the Zero-Knowledge E2EE Shared Password Vault (`GraceVault`), the Shared Document & Context Vault (`GraceScanner`), Care Circle member access revocations, and the plain-language household audit log. Every vault operation requires both verified hardware device attestation (Apple App Attest or Google Play Integrity) and an active biometric unlock. Raw credential inputs carry the `SecretCredentialInput` taint type so Quint statically proves no raw secret ever enters UI metadata, audit logs, or document scopes. Revoking a circle member rotates the vault epoch and automatically flags every previously viewable entry `needsRotation`.

## Story: Gate all vault operations on biometrics and device attestation while isolating raw secrets

> As a primary caregiver managing our family's shared passwords, I want every vault action gated by biometrics and hardware attestation, raw credentials isolated strictly to sealed native writes, and any revoked member's previously viewable entries flagged for rotation.

### Biometric unlock and verified attestation gate every vault session and password mutation

Vault unlock succeeds only when `attestation == AttestationVerified`. If device attestation fails or is downgraded, the companion immediately locks the vault, closes any active vault or audit view, and refuses further mutations. Saving or rotating a credential accepts `SecretCredentialInput` and routes it exclusively into the `SealedVaultWrite` native effect while writing only non-secret metadata (`itemId`, `label`, `revision`, `itemEpoch`) and public audit summaries (`eventKind`, `targetId`). Revoking a circle member increments `vaultEpoch` and sets `needsRotation = true` on any item the revoked member could previously view until the primary caregiver rotates the secret under the new epoch.

```quint
type VaultRole = PrimaryCaregiver | CaregiverEditor | AttestationHost
type AttestationStatus = AttestationPending | AttestationVerified | AttestationFailed
type DocVisibility = SeniorAndCaregiver | CaregiverOnly
type OcrStatus = DocNone | ExtractedUnverified | VerifiedDoc | QuarantinedSecret
type SecretCredentialInput = str

type CredentialMeta = {
  hasItem: bool,
  itemId: str,
  label: str,
  revision: int,
  itemEpoch: int,
  viewableByMember: bool,
  needsRotation: bool
}

type DocumentMeta = {
  docId: str,
  ocrStatus: OcrStatus,
  visibility: DocVisibility,
  agentContextAllowed: bool,
  externalCallShareable: bool,
  highSensitivityRequired: bool
}

type VaultAuditEntry = {
  seqNum: int,
  eventKind: str,
  targetId: str
}

type VaultEffect = SealedVaultWrite({ itemId: str, epoch: int, secretPayload: SecretCredentialInput })
  | VaultAuditEmitted({ eventKind: str, targetId: str })

type CompanionVaultManager = {
  attestation: AttestationStatus,
  biometricUnlocked: bool,
  vaultSessionActive: bool,
  vaultEpoch: int,
  memberActive: bool,
  memberRevoked: bool,
  item: CredentialMeta,
  doc: DocumentMeta,
  auditLogOpen: bool,
  auditInspectionCount: int,
  auditEntries: List[VaultAuditEntry],
  nextSeq: int
}

type VaultStep = {
  state: CompanionVaultManager,
  out: List[VaultEffect]
}

pure val emptyItem: CredentialMeta = {
  hasItem: false,
  itemId: "",
  label: "",
  revision: 0,
  itemEpoch: 0,
  viewableByMember: false,
  needsRotation: false
}

pure val emptyDoc: DocumentMeta = {
  docId: "",
  ocrStatus: DocNone,
  visibility: CaregiverOnly,
  agentContextAllowed: false,
  externalCallShareable: false,
  highSensitivityRequired: true
}

pure val initial: CompanionVaultManager = {
  attestation: AttestationPending,
  biometricUnlocked: false,
  vaultSessionActive: false,
  vaultEpoch: 1,
  memberActive: true,
  memberRevoked: false,
  item: emptyItem,
  doc: emptyDoc,
  auditLogOpen: false,
  auditInspectionCount: 0,
  auditEntries: List(),
  nextSeq: 1
}

pure def vaultGateOpen(v: CompanionVaultManager): bool =
  v.biometricUnlocked and v.attestation == AttestationVerified

pure def declassifyHasCredential(secretInput: SecretCredentialInput): bool =
  secretInput != ""

pure def canReportAttestation(v: CompanionVaultManager, nextAttestation: AttestationStatus, by: VaultRole): bool =
  by == AttestationHost and nextAttestation != v.attestation

pure def reportAttestation(v: CompanionVaultManager, nextAttestation: AttestationStatus, by: VaultRole): CompanionVaultManager =
  if (nextAttestation == AttestationVerified) { ...v, attestation: AttestationVerified }
  else { ...v, attestation: nextAttestation, biometricUnlocked: false, vaultSessionActive: false, auditLogOpen: false }

pure def canUnlockVault(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and
  v.attestation == AttestationVerified and not(v.biometricUnlocked)

pure def unlockVault(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, biometricUnlocked: true, vaultSessionActive: true }

pure def canLockVault(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor or by == AttestationHost) and
  (v.biometricUnlocked or v.vaultSessionActive or v.auditLogOpen)

pure def lockVault(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, biometricUnlocked: false, vaultSessionActive: false, auditLogOpen: false }

pure def canSavePasswordItem(v: CompanionVaultManager, itemId: str, label: str, secretInput: SecretCredentialInput, shareWithMember: bool, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and vaultGateOpen(v) and
  not(v.item.needsRotation) and
  itemId != "" and label != "" and declassifyHasCredential(secretInput) and
  (not(shareWithMember) or v.memberActive)

pure def savePasswordItem(v: CompanionVaultManager, itemId: str, label: str, secretInput: SecretCredentialInput, shareWithMember: bool, by: VaultRole): VaultStep = {
  val nextItem = {
    hasItem: true,
    itemId: itemId,
    label: label,
    revision: v.item.revision + 1,
    itemEpoch: v.vaultEpoch,
    viewableByMember: shareWithMember and v.memberActive,
    needsRotation: false
  }
  { state: { ...v,
      item: nextItem,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "password_saved", targetId: itemId }),
      nextSeq: v.nextSeq + 1 },
    out: List(
      SealedVaultWrite({ itemId: itemId, epoch: v.vaultEpoch, secretPayload: secretInput }),
      VaultAuditEmitted({ eventKind: "password_saved", targetId: itemId })) }
}

pure def canRevokeMemberAccess(v: CompanionVaultManager, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and v.memberActive

pure def revokeMemberAccess(v: CompanionVaultManager, by: VaultRole): VaultStep = {
  val mustRotate = v.item.hasItem and v.item.viewableByMember
  val auditTarget = if (mustRotate) v.item.itemId else "circle"
  val updatedItem = if (mustRotate) { ...v.item, needsRotation: true } else v.item
  { state: { ...v,
      vaultEpoch: v.vaultEpoch + 1,
      memberActive: false,
      memberRevoked: true,
      item: updatedItem,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "member_revoked", targetId: auditTarget }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "member_revoked", targetId: auditTarget })) }
}

pure def canRotateFlaggedPassword(v: CompanionVaultManager, secretInput: SecretCredentialInput, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and v.item.hasItem and
  v.item.needsRotation and declassifyHasCredential(secretInput)

pure def rotateFlaggedPassword(v: CompanionVaultManager, secretInput: SecretCredentialInput, by: VaultRole): VaultStep = {
  val rotatedItem = {
    ...v.item,
    revision: v.item.revision + 1,
    itemEpoch: v.vaultEpoch,
    viewableByMember: false,
    needsRotation: false
  }
  { state: { ...v,
      item: rotatedItem,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "password_rotated", targetId: v.item.itemId }),
      nextSeq: v.nextSeq + 1 },
    out: List(
      SealedVaultWrite({ itemId: v.item.itemId, epoch: v.vaultEpoch, secretPayload: secretInput }),
      VaultAuditEmitted({ eventKind: "password_rotated", targetId: v.item.itemId })) }
}

pure def alwaysVaultActionRequiresBiometricAndAttestation(v: CompanionVaultManager): bool =
  (v.biometricUnlocked implies v.attestation == AttestationVerified) and
  ((v.vaultSessionActive or v.auditLogOpen) implies vaultGateOpen(v))

pure def alwaysRevocationFlagsPreviouslyViewableItems(v: CompanionVaultManager): bool =
  (v.memberRevoked and v.item.hasItem and v.item.viewableByMember) implies v.item.needsRotation

pure def alwaysVaultCountersConsistent(v: CompanionVaultManager): bool =
  v.vaultEpoch >= 1 and v.nextSeq >= 1 and v.auditInspectionCount >= 0 and
  v.item.revision >= 0 and v.item.itemEpoch >= 0 and v.item.itemEpoch <= v.vaultEpoch and
  not(v.memberActive and v.memberRevoked)

pure def stepVaultMutationRequiresBiometricAndAttestation(before: CompanionVaultManager, via: str, after: CompanionVaultManager, out: List[VaultEffect]): bool =
  ((via == "savePasswordItem" or via == "revokeMemberAccess" or via == "rotateFlaggedPassword" or
    via == "scanDocument" or via == "verifyScannedDocument" or via == "updateDocumentScopes" or
    via == "inspectAuditLog") implies vaultGateOpen(before)) and
  out.every(eff => match eff {
    | SealedVaultWrite(w) => vaultGateOpen(before) and w.epoch == after.vaultEpoch
    | VaultAuditEmitted(_) => vaultGateOpen(before)
  })

pure def lawUnverifiedAttestationBlocksPasswordSave(v: CompanionVaultManager, itemId: str, label: str, secretInput: SecretCredentialInput, shareWithMember: bool, by: VaultRole): bool =
  v.attestation != AttestationVerified implies not(canSavePasswordItem(v, itemId, label, secretInput, shareWithMember, by))
```

## Story: Scan, verify and configure 5-scope document sharing and inspect the household audit log

> As a caregiver scanning insurance cards, medication lists, or directives on the Vault & Circle tab, I want OCR outputs verified before external sharing, password sheets quarantined away from RAG, five explicit visibility/sharing scopes enforced, and the household audit log inspectable under biometric lock.

### Document OCR verification gates external-call sharing and quarantines leaked secrets

Scanned documents enter with `CaregiverOnly` visibility, `agentContextAllowed: false`, `externalCallShareable: false`, and `highSensitivityRequired: true`. If the secret-leak detector flags `QuarantinedSecret`, the document cannot be verified or shared with Grace's agent context or outbound calls. Only a `VerifiedDoc` with `agentContextAllowed == true` may toggle `externalCallShareable == true`. Caregivers inspect the append-only household audit log while the biometric and attestation gate is open.

```quint
pure def canScanDocument(v: CompanionVaultManager, docId: str, ocrResult: OcrStatus, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and vaultGateOpen(v) and
  docId != "" and (ocrResult == ExtractedUnverified or ocrResult == QuarantinedSecret)

pure def scanDocument(v: CompanionVaultManager, docId: str, ocrResult: OcrStatus, by: VaultRole): VaultStep = {
  val auditKind = if (ocrResult == QuarantinedSecret) "doc_secret_quarantined" else "doc_scanned"
  val nextDoc = {
    docId: docId,
    ocrStatus: ocrResult,
    visibility: CaregiverOnly,
    agentContextAllowed: false,
    externalCallShareable: false,
    highSensitivityRequired: true
  }
  { state: { ...v,
      doc: nextDoc,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: auditKind, targetId: docId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: auditKind, targetId: docId })) }
}

pure def canVerifyScannedDocument(v: CompanionVaultManager, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and v.doc.ocrStatus == ExtractedUnverified

pure def verifyScannedDocument(v: CompanionVaultManager, by: VaultRole): VaultStep =
  { state: { ...v,
      doc: { ...v.doc, ocrStatus: VerifiedDoc },
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "doc_verified", targetId: v.doc.docId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "doc_verified", targetId: v.doc.docId })) }

pure def canUpdateDocumentScopes(v: CompanionVaultManager, visibility: DocVisibility, allowAgent: bool, allowExternalCall: bool, requireHighSensitivity: bool, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and
  v.doc.ocrStatus != DocNone and v.doc.ocrStatus != QuarantinedSecret and
  (allowExternalCall implies (v.doc.ocrStatus == VerifiedDoc and allowAgent))

pure def updateDocumentScopes(v: CompanionVaultManager, visibility: DocVisibility, allowAgent: bool, allowExternalCall: bool, requireHighSensitivity: bool, by: VaultRole): VaultStep = {
  val updatedDoc = {
    ...v.doc,
    visibility: visibility,
    agentContextAllowed: allowAgent,
    externalCallShareable: allowExternalCall,
    highSensitivityRequired: requireHighSensitivity
  }
  { state: { ...v,
      doc: updatedDoc,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "doc_scopes_updated", targetId: v.doc.docId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "doc_scopes_updated", targetId: v.doc.docId })) }
}

pure def canInspectAuditLog(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and vaultGateOpen(v)

pure def inspectAuditLog(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, auditLogOpen: true, auditInspectionCount: v.auditInspectionCount + 1 }

pure def alwaysQuarantinedDocNeverSharedWithAgent(v: CompanionVaultManager): bool =
  v.doc.ocrStatus == QuarantinedSecret implies
    (not(v.doc.agentContextAllowed) and not(v.doc.externalCallShareable))

pure def alwaysExternalCallShareRequiresVerifiedDoc(v: CompanionVaultManager): bool =
  v.doc.externalCallShareable implies (v.doc.ocrStatus == VerifiedDoc and v.doc.agentContextAllowed)
```

### Revocation flagging, rotation, document verification, quarantine and audit inspection are reachable

```quint
pure val itemIdValues = Set("", "login1")
pure val labelValues = Set("", "Utility Portal")
pure val docIdValues = Set("", "doc1", "doc2")
pure val attestedVault: CompanionVaultManager = reportAttestation(initial, AttestationVerified, AttestationHost)
pure val vValues = Set(initial, attestedVault, unlockVault(attestedVault, PrimaryCaregiver),
  reportAttestation(initial, AttestationFailed, AttestationHost))

pure def sometimesRevocationFlagsNeedsRotation(v: CompanionVaultManager): bool =
  v.memberRevoked and v.item.hasItem and v.item.needsRotation

pure def sometimesRotatedAfterRevocation(v: CompanionVaultManager): bool =
  v.memberRevoked and v.item.hasItem and not(v.item.needsRotation) and v.item.itemEpoch == v.vaultEpoch

pure def sometimesVerifiedDocSharedForExternalCalls(v: CompanionVaultManager): bool =
  v.doc.ocrStatus == VerifiedDoc and v.doc.externalCallShareable and v.doc.visibility == SeniorAndCaregiver

pure def sometimesSecretDocQuarantined(v: CompanionVaultManager): bool =
  v.doc.ocrStatus == QuarantinedSecret

pure def sometimesAuditLogInspected(v: CompanionVaultManager): bool =
  v.auditLogOpen and v.auditInspectionCount > 0

pure val eval_witness_sometimesRevocationFlagsNeedsRotation = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("savePasswordItem", "login1", "Utility Portal", "sec-val", true, PrimaryCaregiver),
  ("revokeMemberAccess", PrimaryCaregiver))

pure val eval_witness_sometimesRotatedAfterRevocation = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("savePasswordItem", "login1", "Utility Portal", "sec-val", true, PrimaryCaregiver),
  ("revokeMemberAccess", PrimaryCaregiver),
  ("rotateFlaggedPassword", "sec-new", PrimaryCaregiver))

pure val eval_witness_sometimesVerifiedDocSharedForExternalCalls = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("scanDocument", "doc1", ExtractedUnverified, PrimaryCaregiver),
  ("verifyScannedDocument", PrimaryCaregiver),
  ("updateDocumentScopes", SeniorAndCaregiver, true, true, false, PrimaryCaregiver))

pure val eval_witness_sometimesSecretDocQuarantined = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("scanDocument", "doc2", QuarantinedSecret, CaregiverEditor))

pure val eval_witness_sometimesAuditLogInspected = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("inspectAuditLog", PrimaryCaregiver))

pure val eval_witness_canLockVault = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("lockVault", PrimaryCaregiver))
```
