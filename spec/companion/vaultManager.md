# Companion: Mom's documents and the activity log

Mom's page on the Companion has three groups: **About Mom**, **How Mom gets help** and **Her things**. Her things holds her **Documents**, **Benefits** and the **Activity** log. Her passwords stay only in her tablet's vault: the Companion lists none, keeps none and saves none. Each document she shared with family has two switches: **Family can see it** and **Grace can use it to help Mom**. Changing a switch needs this phone's device attestation (Apple App Attest or Google Play Integrity) and a Face ID or fingerprint unlock; reading the Activity log needs only a verified phone. A document the enclave found holding a password, PIN or card code is never one Grace can use. Who may call her and see or help on her screen is the [Care Circle's](../shared/careCircle.md): the Companion shows a grant Margaret gives as a line ("David can see Mom's screen · Mom sets this") rather than a switch.

## Story: Choose who sees each of Mom's documents and whether Grace may use it

> As Susan, I want each document Mom shared with us to have two plain
> switches, Family can see it and Grace can use it to help Mom, changed only
> after Face ID on a phone that proved it is genuine.

### Face ID on a verified phone opens the switches, and a failed attestation closes them at once

Unlocking succeeds only on a phone whose attestation is verified, after its own biometric check. If attestation fails or is downgraded, the Companion locks at once and closes the Activity log. A caregiver may lock again at any time.

```quint
type VaultRole = PrimaryCaregiver | CaregiverEditor | AttestationHost | EnclaveRelay
type AttestationStatus = AttestationPending | AttestationVerified | AttestationFailed

type DocumentShare = {
  docId: str,
  familyCanSee: bool,
  graceCanUse: bool,
  holdsSecret: bool
}

type VaultAuditEntry = {
  seqNum: int,
  eventKind: str,
  targetId: str
}

type VaultEffect = VaultAuditEmitted({ eventKind: str, targetId: str })

type CompanionVaultManager = {
  attestation: AttestationStatus,
  biometricUnlocked: bool,
  vaultSessionActive: bool,
  docs: List[DocumentShare],
  auditLogOpen: bool,
  auditInspectionCount: int,
  auditEntries: List[VaultAuditEntry],
  nextSeq: int
}

type VaultStep = {
  state: CompanionVaultManager,
  out: List[VaultEffect]
}

pure val initial: CompanionVaultManager = {
  attestation: AttestationPending,
  biometricUnlocked: false,
  vaultSessionActive: false,
  docs: List(),
  auditLogOpen: false,
  auditInspectionCount: 0,
  auditEntries: List(),
  nextSeq: 1
}

pure def vaultGateOpen(v: CompanionVaultManager): bool =
  v.biometricUnlocked and v.attestation == AttestationVerified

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

pure def alwaysVaultActionRequiresBiometricAndAttestation(v: CompanionVaultManager): bool =
  (v.biometricUnlocked implies v.attestation == AttestationVerified) and
  (v.vaultSessionActive implies vaultGateOpen(v)) and
  (v.auditLogOpen implies v.attestation == AttestationVerified)
```

### Only the primary caregiver changes a document's two switches, only while unlocked, and Grace never uses a document that holds a secret

The enclave lists each document she shared with family, with both switches as she left them and whether it found a password, PIN or card code in it. While the phone is unlocked, the primary caregiver may turn Family can see it and Grace can use it to help Mom on or off; an editor sees the switches as lines. Grace can use a document only while family can see it, and never one holding a secret. Each change is recorded in the household's log.

```quint
pure def hasDoc(v: CompanionVaultManager, docId: str): bool = v.docs.some(d => d.docId == docId)

pure def canDocumentListed(v: CompanionVaultManager, docId: str, holdsSecret: bool, by: VaultRole): bool =
  by == EnclaveRelay and docId != "" and not(hasDoc(v, docId))

pure def documentListed(v: CompanionVaultManager, docId: str, holdsSecret: bool, by: VaultRole): CompanionVaultManager =
  { ...v, docs: v.docs.append({ docId: docId, familyCanSee: true, graceCanUse: false, holdsSecret: holdsSecret }) }

pure def canSetDocumentSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and
  v.docs.some(d => d.docId == docId and not(d.familyCanSee == familyCanSee and d.graceCanUse == graceCanUse) and
    (graceCanUse implies (familyCanSee and not(d.holdsSecret))))

pure def setDocumentSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool, by: VaultRole): VaultStep =
  { state: { ...v,
      docs: v.docs.listMap(d => if (d.docId == docId) { ...d, familyCanSee: familyCanSee, graceCanUse: graceCanUse } else d),
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "doc_switches_changed", targetId: docId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "doc_switches_changed", targetId: docId })) }

pure def alwaysGraceNeverUsesASecretOrHiddenDocument(v: CompanionVaultManager): bool =
  v.docs.every(d => d.graceCanUse implies (d.familyCanSee and not(d.holdsSecret)))

pure def stepSwitchesChangeOnlyUnlocked(before: CompanionVaultManager, via: str, after: CompanionVaultManager, out: List[VaultEffect]): bool =
  (via == "setDocumentSwitches" implies vaultGateOpen(before)) and
  out.every(eff => match eff {
    | VaultAuditEmitted(_) => vaultGateOpen(before)
  })

pure def lawEditorCannotChangeSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool): bool =
  not(canSetDocumentSwitches(v, docId, familyCanSee, graceCanUse, CaregiverEditor))
```

## Story: Read what happened in the household

> As Susan, I want the Activity log of what Grace and the family did, in plain
> words, on a phone that proved it is genuine, without Face ID standing in the
> way.

### The Activity log opens on a verified phone, and its record only grows

A caregiver opens the Activity log on a phone whose attestation is verified; no biometric unlock is needed. Its entries are only ever added.

```quint
pure def canInspectAuditLog(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and v.attestation == AttestationVerified

pure def inspectAuditLog(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, auditLogOpen: true, auditInspectionCount: v.auditInspectionCount + 1 }

pure def alwaysVaultCountersConsistent(v: CompanionVaultManager): bool =
  v.nextSeq >= 1 and v.auditInspectionCount >= 0 and v.auditEntries.length() == v.nextSeq - 1

pure def stepAuditLogOnlyGrows(before: CompanionVaultManager, after: CompanionVaultManager): bool =
  after.auditEntries.length() >= before.auditEntries.length()
```

### Shared documents, Grace allowed to use one, a secret-holding document, and the Activity log are reachable

```quint
pure val docIdValues = Set("", "doc1", "doc2")
pure val attestedVault: CompanionVaultManager = reportAttestation(initial, AttestationVerified, AttestationHost)
pure val vValues = Set(initial, attestedVault, unlockVault(attestedVault, PrimaryCaregiver),
  reportAttestation(initial, AttestationFailed, AttestationHost))

pure def sometimesGraceMayUseADocument(v: CompanionVaultManager): bool =
  v.docs.some(d => d.graceCanUse and d.familyCanSee)

pure def sometimesSecretDocumentListed(v: CompanionVaultManager): bool =
  v.docs.some(d => d.holdsSecret and not(d.graceCanUse))

pure def sometimesAuditLogInspected(v: CompanionVaultManager): bool =
  v.auditLogOpen and v.auditInspectionCount > 0

pure val eval_witness_sometimesGraceMayUseADocument = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("documentListed", "doc1", false, EnclaveRelay),
  ("setDocumentSwitches", "doc1", true, true, PrimaryCaregiver))

pure val eval_witness_sometimesSecretDocumentListed = ("documentListed", "doc2", true, EnclaveRelay)

pure val eval_witness_sometimesAuditLogInspected = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("inspectAuditLog", PrimaryCaregiver))

pure val eval_witness_canLockVault = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("lockVault", PrimaryCaregiver))
```
