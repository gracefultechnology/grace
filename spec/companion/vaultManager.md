# Companion: her documents, photos, saved details, Admin-only passwords, accessibility settings and the activity log

Her page on the Companion has three groups, each naming her as this caregiver calls her: **About** her, **How** she **gets help** and **Her things** (with Mom chosen at pairing: About Mom, How Mom gets help). Her things holds her **Documents**, **Saved details** and the **Activity** log. It has no **Passwords**, **Photos** or **Tablet settings** section, because those are not offered yet. Each document she shared with family has two switches: **Family can see it** and **Grace can use it to help** her, again with the word this caregiver calls her. Changing a switch needs this phone's device attestation (Apple App Attest or Google Play Integrity) and a Face ID or fingerprint unlock; reading the Activity log needs only a verified phone. Each document carries the [document vault's](../shared/documentVault.md) status: a document the enclave quarantined for holding a password, PIN or card code is never one Grace can use, and Grace can use only a document whose words a caregiver checked. Revoking someone from the circle is the [Care Circle's](../shared/careCircle.md), and the rotation it starts for the household's shared sign-ins is the [shared vault's](../shared/vaultCrypto.md). Who may call her, see her screen, and control her screen are independent switches in the Care Circle.

## Story: Choose who sees each of Margaret's documents and whether Grace may use it

> As Susan, I want each document Margaret shared with us to have two plain
> switches, Family can see it and Grace can use it to help her, changed only
> after Face ID on a phone that proved it is genuine.

Adding a document from the phone is not offered yet: the phone cannot send the document itself, so her page has no control to upload one.

### Face ID on a verified phone opens the switches, and a failed attestation closes them at once

Unlocking succeeds only on a phone whose attestation is verified, after its own biometric check. If attestation fails or is downgraded, the Companion locks at once and closes the Activity log. A caregiver may lock again at any time.

```quint
import documentVault as DV from "../shared/documentVault"

type VaultRole = PrimaryCaregiver | CaregiverEditor | CareHelper | FamilyMember | AttestationHost | EnclaveRelay
type AttestationStatus = AttestationPending | AttestationVerified | AttestationFailed

type DocumentShare = {
  docId: str,
  familyCanSee: bool,
  graceCanUse: bool,
  status: DV::DocStatus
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
  passwordsOpen: bool,
  passwordOpsCount: int,
  parityEditsCount: int,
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
  passwordsOpen: false,
  passwordOpsCount: 0,
  parityEditsCount: 0,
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
  else { ...v, attestation: nextAttestation, biometricUnlocked: false, vaultSessionActive: false, passwordsOpen: false, auditLogOpen: false }

pure def canUnlockVault(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and
  v.attestation == AttestationVerified and not(v.biometricUnlocked)

pure def unlockVault(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, biometricUnlocked: true, vaultSessionActive: true }

pure def canLockVault(v: CompanionVaultManager, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor or by == AttestationHost) and
  (v.biometricUnlocked or v.vaultSessionActive or v.passwordsOpen or v.auditLogOpen)

pure def lockVault(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, biometricUnlocked: false, vaultSessionActive: false, passwordsOpen: false, auditLogOpen: false }

pure def alwaysVaultActionRequiresBiometricAndAttestation(v: CompanionVaultManager): bool =
  (v.biometricUnlocked implies v.attestation == AttestationVerified) and
  (v.vaultSessionActive implies vaultGateOpen(v)) and
  (v.passwordsOpen implies vaultGateOpen(v)) and
  (v.auditLogOpen implies v.attestation == AttestationVerified)

pure def lawUnverifiedAttestationBlocksDocumentSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool, by: VaultRole): bool =
  v.attestation != AttestationVerified implies not(canSetDocumentSwitches(v, docId, familyCanSee, graceCanUse, by))
```

### Device attestation and biometric unlock run only through native GraceVault calls

`GraceVault` attestation, biometric unlock, and key derivation run only on iOS and Android through checked `NativeCall` instances and never fall back to a browser build.

```quint
import nativeBridge.* from "../kinds/nativeBridge"

pure val vaultVerifyAttestation: NativeCall = {
  plugin: "GraceVault",
  method: "verifyDeviceAttestation",
  does: "reportAttestation",
  as: senderName(AttestationHost),
  platforms: Set(Ios, Android),
  permissions: Set(Keychain),
  machine: reflected
}

pure val vaultAuthenticateBiometric: NativeCall = {
  plugin: "GraceVault",
  method: "authenticateBiometric",
  does: "unlockVault",
  as: senderName(PrimaryCaregiver),
  platforms: Set(Ios, Android),
  permissions: Set(Biometrics),
  machine: reflected
}

pure val vaultDeriveArgon2Key: NativeCall = {
  plugin: "GraceVault",
  method: "deriveArgon2Key",
  does: "",
  as: "",
  platforms: Set(Ios, Android),
  permissions: Set(Keychain),
  machine: reflected
}
```

### Only the primary caregiver changes a document's two switches, only while unlocked, and Grace never uses a document that holds a secret or whose words nobody checked

The enclave lists each document she shared with family, with its two switches as the household has them saved and the document vault's status: quarantined for holding a password, PIN or card code, words not yet checked, or words checked by a caregiver. It lists a document again when any of these changed, so the phone never shows a switch as it was not saved. Grace can use it reads off for a document Grace could not use whatever was saved. The enclave reports when a caregiver checks a document's words. While the phone is unlocked, the primary caregiver may turn Family can see it and Grace can use it on or off; an editor sees the switches as lines. Grace can use a document only while family can see it and only once its words were checked, and never a quarantined one, so neither Grace nor an outbound call reads from it. Each change is recorded in the household's log.

```quint
pure def hasDoc(v: CompanionVaultManager, docId: str): bool = v.docs.some(d => d.docId == docId)

pure def listable(status: DV::DocStatus): bool =
  status == DV::QuarantinedSecret or status == DV::ExtractedUnverified or status == DV::VerifiedDoc

pure def listedDoc(docId: str, status: DV::DocStatus, familyCanSee: bool, graceCanUse: bool): DocumentShare =
  { docId: docId, familyCanSee: familyCanSee, status: status,
    graceCanUse: graceCanUse and familyCanSee and status == DV::VerifiedDoc }

pure def canDocumentListed(v: CompanionVaultManager, docId: str, status: DV::DocStatus, familyCanSee: bool, graceCanUse: bool, by: VaultRole): bool =
  by == EnclaveRelay and docId != "" and listable(status) and
  not(v.docs.some(d => d == listedDoc(docId, status, familyCanSee, graceCanUse)))

pure def documentListed(v: CompanionVaultManager, docId: str, status: DV::DocStatus, familyCanSee: bool, graceCanUse: bool, by: VaultRole): CompanionVaultManager = {
  val listed = listedDoc(docId, status, familyCanSee, graceCanUse)
  { ...v, docs: if (hasDoc(v, docId)) v.docs.listMap(d => if (d.docId == docId) listed else d) else v.docs.append(listed) }
}

pure def canDocumentChecked(v: CompanionVaultManager, docId: str, by: VaultRole): bool =
  by == EnclaveRelay and v.docs.some(d => d.docId == docId and d.status == DV::ExtractedUnverified)

pure def documentChecked(v: CompanionVaultManager, docId: str, by: VaultRole): CompanionVaultManager =
  { ...v, docs: v.docs.listMap(d => if (d.docId == docId and d.status == DV::ExtractedUnverified) { ...d, status: DV::VerifiedDoc } else d) }

pure def graceMayUse(d: DocumentShare, familyCanSee: bool): bool =
  familyCanSee and d.status == DV::VerifiedDoc

pure def canSetDocumentSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and
  v.docs.some(d => d.docId == docId and not(d.familyCanSee == familyCanSee and d.graceCanUse == graceCanUse)) and
  v.docs.every(d => d.docId == docId implies (graceCanUse implies graceMayUse(d, familyCanSee)))

pure def setDocumentSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool, by: VaultRole): VaultStep =
  { state: { ...v,
      docs: v.docs.listMap(d => if (d.docId == docId) { ...d, familyCanSee: familyCanSee, graceCanUse: graceCanUse } else d),
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "doc_switches_changed", targetId: docId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "doc_switches_changed", targetId: docId })) }

pure def alwaysQuarantinedDocNeverSharedWithAgent(v: CompanionVaultManager): bool =
  v.docs.every(d => d.status == DV::QuarantinedSecret implies not(d.graceCanUse))

pure def alwaysExternalCallShareRequiresVerifiedDoc(v: CompanionVaultManager): bool =
  v.docs.every(d => d.graceCanUse implies (d.familyCanSee and d.status == DV::VerifiedDoc))

pure def stepVaultMutationRequiresBiometricAndAttestation(before: CompanionVaultManager, via: str, after: CompanionVaultManager, out: List[VaultEffect]): bool =
  ((via == "setDocumentSwitches" or via == "openPasswords" or via == "managePasswordItem") implies vaultGateOpen(before)) and
  out.every(eff => match eff {
    | VaultAuditEmitted(_) => vaultGateOpen(before)
  })

pure def lawListedSwitchesAreTheSavedOnes(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool): bool =
  documentListed(v, docId, DV::VerifiedDoc, familyCanSee, graceCanUse, EnclaveRelay).docs.every(d =>
    d.docId == docId implies (d.familyCanSee == familyCanSee and (d.graceCanUse iff (graceCanUse and familyCanSee))))

pure def lawEditorCannotChangeSwitches(v: CompanionVaultManager, docId: str, familyCanSee: bool, graceCanUse: bool): bool =
  not(canSetDocumentSwitches(v, docId, familyCanSee, graceCanUse, CaregiverEditor))
```

## Story: Admin-only password management and companion parity over photos, saved details, and tablet settings

> As Susan (Admin / PrimaryCaregiver), I want to unlock and view or manage
> household passwords on my verified phone after biometrics, while non-admin
> caregivers (editors, nurse caregivers, family members) can never open or
> manage passwords, and permitted caregivers can manage photos, documents,
> saved details, and tablet accessibility settings symmetrically with the tablet.

Passwords are not offered yet: nothing keeps a household password for the Companion, so one typed here would be lost. For every role, an admin's included, her page has no Passwords section and no control to open, add, change or remove one, and nothing is reported or recorded in the Activity log as a saved password. The admin-only rule below holds for the day they are offered. Documents and saved details do not depend on it.

Tablet settings are not offered yet either: her tablet keeps its own text size, voice pace and quiet hours and reads none from the Companion, so one chosen here would change nothing. Saved details are notes the family keeps about her, and the page says so: Grace on her tablet does not use them. What was saved before stays with the household.

### Only Admin (`PrimaryCaregiver`) may unlock and manage passwords; editors and admins may edit non-password household parity items

Opening or managing household passwords requires `PrimaryCaregiver` and an unlocked attested vault gate; `CaregiverEditor`, `CareHelper`, and `FamilyMember` are hard-denied. Managing photos, saved details, tablet accessibility settings (text size, voice pace, quiet hours), and About her (her home address, phone number, doctor, pharmacy and allergies) is permitted for `PrimaryCaregiver` and `CaregiverEditor` on a verified phone. A change is made to what the household has saved, read again just before saving, so it keeps what was added before. It reads as saved only once the household has it.

```quint
type ParitySection = ManagePhotos | ManageSavedDetails | ManageTabletAccessibility | ManageAboutHer

pure def canOpenPasswords(v: CompanionVaultManager, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and not(v.passwordsOpen)

pure def openPasswords(v: CompanionVaultManager, by: VaultRole): VaultStep =
  { state: { ...v,
      passwordsOpen: true,
      passwordOpsCount: v.passwordOpsCount + 1,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "passwords_opened", targetId: "household_vault" }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "passwords_opened", targetId: "household_vault" })) }

pure def canManagePasswordItem(v: CompanionVaultManager, itemId: str, by: VaultRole): bool =
  by == PrimaryCaregiver and vaultGateOpen(v) and v.passwordsOpen and itemId != ""

pure def managePasswordItem(v: CompanionVaultManager, itemId: str, by: VaultRole): VaultStep =
  { state: { ...v,
      passwordOpsCount: v.passwordOpsCount + 1,
      auditEntries: v.auditEntries.append({ seqNum: v.nextSeq, eventKind: "password_item_updated", targetId: itemId }),
      nextSeq: v.nextSeq + 1 },
    out: List(VaultAuditEmitted({ eventKind: "password_item_updated", targetId: itemId })) }

pure def canEditHouseholdParity(v: CompanionVaultManager, section: ParitySection, by: VaultRole): bool =
  (by == PrimaryCaregiver or by == CaregiverEditor) and v.attestation == AttestationVerified

pure def editHouseholdParity(v: CompanionVaultManager, section: ParitySection, by: VaultRole): CompanionVaultManager =
  { ...v, parityEditsCount: v.parityEditsCount + 1 }

pure def lawOnlyAdminCompanionAccessesPasswords(v: CompanionVaultManager, itemId: str): bool =
  Set(CaregiverEditor, CareHelper, FamilyMember, AttestationHost, EnclaveRelay).forall(role =>
    not(canOpenPasswords(v, role)) and not(canManagePasswordItem(v, itemId, role)))

pure def stepPasswordsOpenedOnlyByAdmin(before: CompanionVaultManager, via: str, after: CompanionVaultManager): bool =
  (after.passwordsOpen and not(before.passwordsOpen)) implies via == "openPasswords"
```

## Story: Read what happened in the household

> As Susan, I want the Activity log of what Grace and the family did, in plain
> words, on a phone that proved it is genuine, without Face ID standing in the
> way.

### The Activity log opens on a verified phone, and its record only grows

Only the primary caregiver opens the Activity log, as the [Care Circle](../shared/careCircle.md) allows, on a phone whose attestation is verified; no biometric unlock is needed. Nobody else is offered it. Its entries are only ever added.

```quint
pure def canInspectAuditLog(v: CompanionVaultManager, by: VaultRole): bool =
  by == PrimaryCaregiver and v.attestation == AttestationVerified

pure def inspectAuditLog(v: CompanionVaultManager, by: VaultRole): CompanionVaultManager =
  { ...v, auditLogOpen: true, auditInspectionCount: v.auditInspectionCount + 1 }

pure def alwaysVaultCountersConsistent(v: CompanionVaultManager): bool =
  v.nextSeq >= 1 and v.auditInspectionCount >= 0 and v.passwordOpsCount >= 0 and v.parityEditsCount >= 0 and
  v.auditEntries.length() == v.nextSeq - 1

pure def stepAuditLogOnlyGrows(before: CompanionVaultManager, after: CompanionVaultManager): bool =
  after.auditEntries.length() >= before.auditEntries.length()
```

### Shared documents, Grace allowed to use a checked one, a quarantined document, and the Activity log are reachable

```quint
pure val docIdValues = Set("", "doc1", "doc2")
pure val itemIdValues = Set("", "pw1")
pure val attestedVault: CompanionVaultManager = reportAttestation(initial, AttestationVerified, AttestationHost)
pure val vValues = Set(initial, attestedVault, unlockVault(attestedVault, PrimaryCaregiver),
  reportAttestation(initial, AttestationFailed, AttestationHost))

pure def sometimesVerifiedDocSharedForExternalCalls(v: CompanionVaultManager): bool =
  v.docs.some(d => d.graceCanUse and d.familyCanSee and d.status == DV::VerifiedDoc)

pure def sometimesSecretDocQuarantined(v: CompanionVaultManager): bool =
  v.docs.some(d => d.status == DV::QuarantinedSecret)

pure def sometimesAuditLogInspected(v: CompanionVaultManager): bool =
  v.auditLogOpen and v.auditInspectionCount > 0

pure def sometimesPrimaryCaregiverManagesPasswords(v: CompanionVaultManager): bool =
  v.passwordsOpen and v.passwordOpsCount >= 2

pure val eval_witness_sometimesVerifiedDocSharedForExternalCalls = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("documentListed", "doc1", DV::ExtractedUnverified, true, false, EnclaveRelay),
  ("documentChecked", "doc1", EnclaveRelay),
  ("setDocumentSwitches", "doc1", true, true, PrimaryCaregiver))

pure val eval_witness_sometimesSecretDocQuarantined = ("documentListed", "doc2", DV::QuarantinedSecret, true, false, EnclaveRelay)

pure val eval_witness_sometimesAuditLogInspected = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("inspectAuditLog", PrimaryCaregiver))

pure val eval_witness_sometimesPrimaryCaregiverManagesPasswords = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("openPasswords", PrimaryCaregiver),
  ("managePasswordItem", "pw1", PrimaryCaregiver))

pure val eval_witness_canEditHouseholdParity = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("editHouseholdParity", ManageTabletAccessibility, CaregiverEditor))

pure val eval_witness_canLockVault = (
  ("reportAttestation", AttestationVerified, AttestationHost),
  ("unlockVault", PrimaryCaregiver),
  ("lockVault", PrimaryCaregiver))
```
