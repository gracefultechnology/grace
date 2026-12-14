# Zero-Knowledge E2EE Shared Password Vault and Executor Recovery

The shared household password vault is strictly restricted to the senior (`SeniorOwner` / `VaultSenior`) and Admin companion (`PrimaryCaregiver` / `VaultPrimaryCaregiver`). Non-admin companions (`CaregiverEditor`, `CareHelper` / nurse caregiver, `FamilyMember`) and `ConciergeAgent` are strictly prohibited from reading, storing, autofilling, revealing, or holding wrapped keys for passwords. Admin devices derive keys via Argon2id (`m=64 MiB, t=3, p=4`, mobile floor `p=1`), wrap Household KEKs using RFC 9180 HPKE (`X25519 + HKDF-SHA256`) signed by the granting primary caregiver's Ed25519 key, and encrypt each credential under a random AES-256-GCM per-item DEK sealed on-device by Android StrongBox or iOS Secure Enclave. Plaintext never enters Grace Cloud, LLMs, screen sharing, transcripts, or human concierge staff.

This module enforces static `SecretVaultItem` taint isolation, the anti-scam `SeniorAutofillOnly` mode, epoch rotation with external password rotation checklists on member revocation, and the 72-hour 2-of-2 Shamir Executor Vault Recovery protocol. There is no emergency or break-glass path into it.

## Story: Pair the senior tablet and enforce zero-knowledge secret isolation

> As a primary caregiver, I want the sign-ins the family keeps together for the
> household, such as the utility or pharmacy account, shared only with the
> caregivers I grant and with my mother's tablet once I pair it, while her own
> passwords stay only on her tablet, and every plaintext credential stays out
> of AI prompts, logs, screen sharing and the concierge.

### Plaintext secrets stay strictly inside SecretVaultItem and are accessible only to senior and Admin

The primary caregiver (Admin) pairs the senior tablet after hardware attestation and SAS/QR verification and manages household credentials inside `SecretVaultItem`. Static secrecy verification guarantees `SecretVaultItem` can only enter `sealedSecret` or native autofill/reveal effects (`NativeAutofill`, `NativeReveal`)—never public notices, summaries, or non-secret state. Only `VaultSenior` (when paired) and `VaultPrimaryCaregiver` (Admin) may store, autofill, or reveal password vault entries; `VaultCaregiverEditor`, `VaultCareHelper`, `VaultFamilyMember`, and `VaultConcierge` are all hard-denied. Either `VaultPrimaryCaregiver` or `VaultSenior` may switch `seniorVaultMode`; in `SeniorAutofillOnly` anti-scam mode, the paired senior tablet can autofill verified HTTPS origins seamlessly while native plaintext reveal and senior credential writes require `SeniorFull` mode.

```quint
type VaultMode = SeniorFull | SeniorAutofillOnly
type VaultActor = VaultSenior | VaultPrimaryCaregiver | VaultCaregiverEditor | VaultCareHelper | VaultFamilyMember | VaultExecutor | VaultConcierge | VaultEnclave
type RecoveryPhase = RecoveryIdle | RecoveryPending72h | RecoveryVetoed | RecoveryCompleted
type SecretVaultItem = str
type SecretVaultPassphrase = str
pure def declassifyToArgon2Kdf(passphrase: SecretVaultPassphrase): str = passphrase
pure def declassifyToAesGcmSeal(secretItem: SecretVaultItem): str = secretItem
type ShamirShareCheck = { index: int, byteLength: int, commitmentVerified: bool }
pure def validShamirShare(share: ShamirShareCheck): bool =
  (share.index == 1 or share.index == 2) and share.byteLength > 0 and share.commitmentVerified
type Argon2FloorCheck = { memoryKiB: int, passes: int, parallelism: int, tagLength: int }
pure def validArgon2Floor(profile: Argon2FloorCheck): bool =
  profile.memoryKiB >= 65536 and profile.passes >= 3 and profile.parallelism >= 1 and profile.tagLength == 32
type VaultEffect =
  NativeAutofill({ origin: str, payload: SecretVaultItem })
  | NativeReveal({ payload: SecretVaultItem })
  | PublicVaultNotice({ noticeCode: str, vaultEpoch: int })
  | CriticalRecoveryAlert({ alertKind: str })
type SharedVault = {
  epoch: int,
  seniorVaultMode: VaultMode,
  tabletPaired: bool,
  activeMemberIds: Set[str],
  revokedMemberIds: Set[str],
  memberEpoch: str -> int,
  itemCount: int,
  needsRotationCount: int,
  sealedSecret: SecretVaultItem,
  lastActionSummary: str,
  recoveryPhase: RecoveryPhase,
  recoveryElapsedHours: int,
  executorShareVerified: bool,
  enclaveShareEscrowed: bool,
  recoveryAlertsSent: bool,
  recoveryVetoCount: int
}
type VaultStepResult = { state: SharedVault, out: List[VaultEffect] }

pure val recoveryDelayHours: int = 72
pure val initial: SharedVault = {
  epoch: 1,
  seniorVaultMode: SeniorAutofillOnly,
  tabletPaired: false,
  activeMemberIds: Set("primary"),
  revokedMemberIds: Set(),
  memberEpoch: Map().put("primary", 1),
  itemCount: 0,
  needsRotationCount: 0,
  sealedSecret: "",
  lastActionSummary: "idle",
  recoveryPhase: RecoveryIdle,
  recoveryElapsedHours: 0,
  executorShareVerified: false,
  enclaveShareEscrowed: true,
  recoveryAlertsSent: false,
  recoveryVetoCount: 0
}

pure def canPairSeniorTablet(v: SharedVault, by: VaultActor): bool =
  by == VaultPrimaryCaregiver and not(v.tabletPaired)

pure def pairSeniorTablet(v: SharedVault, by: VaultActor): VaultStepResult = {
  state: {
    ...v,
    tabletPaired: true,
    activeMemberIds: v.activeMemberIds.union(Set("senior")),
    memberEpoch: v.memberEpoch.put("senior", v.epoch),
    lastActionSummary: "tablet_paired"
  },
  out: List(PublicVaultNotice({ noticeCode: "tablet_paired", vaultEpoch: v.epoch }))
}

pure def canGrantMemberKey(v: SharedVault, memberId: str, by: VaultActor): bool =
  by == VaultPrimaryCaregiver and memberId != "" and memberId != "primary" and memberId != "senior" and
    not(v.activeMemberIds.contains(memberId)) and not(v.revokedMemberIds.contains(memberId))

pure def grantMemberKey(v: SharedVault, memberId: str, by: VaultActor): VaultStepResult = {
  state: {
    ...v,
    activeMemberIds: v.activeMemberIds.union(Set(memberId)),
    memberEpoch: v.memberEpoch.put(memberId, v.epoch),
    lastActionSummary: "key_granted"
  },
  out: List(PublicVaultNotice({ noticeCode: "key_granted", vaultEpoch: v.epoch }))
}

pure def canStoreVaultItem(v: SharedVault, by: VaultActor): bool =
  by == VaultPrimaryCaregiver or
    (by == VaultSenior and v.tabletPaired and v.seniorVaultMode == SeniorFull)

pure def storeVaultItem(v: SharedVault, secretPayload: SecretVaultItem, by: VaultActor): VaultStepResult = {
  state: {
    ...v,
    itemCount: v.itemCount + 1,
    sealedSecret: secretPayload,
    lastActionSummary: "stored"
  },
  out: List(PublicVaultNotice({ noticeCode: "item_stored", vaultEpoch: v.epoch }))
}

pure def canAutofillOnVerifiedOrigin(v: SharedVault, origin: str, by: VaultActor): bool =
  origin != "" and v.itemCount > 0 and
    ((by == VaultSenior and v.tabletPaired) or by == VaultPrimaryCaregiver)

pure def autofillOnVerifiedOrigin(v: SharedVault, origin: str, by: VaultActor): VaultStepResult = {
  state: { ...v, lastActionSummary: "autofilled" },
  out: List(
    NativeAutofill({ origin: origin, payload: v.sealedSecret }),
    PublicVaultNotice({ noticeCode: "item_autofilled", vaultEpoch: v.epoch })
  )
}

pure def canRevealVaultItem(v: SharedVault, by: VaultActor): bool =
  v.itemCount > 0 and
    (by == VaultPrimaryCaregiver or (by == VaultSenior and v.tabletPaired and v.seniorVaultMode == SeniorFull))

pure def revealVaultItem(v: SharedVault, by: VaultActor): VaultStepResult = {
  state: { ...v, lastActionSummary: "revealed" },
  out: List(
    NativeReveal({ payload: v.sealedSecret }),
    PublicVaultNotice({ noticeCode: "item_revealed", vaultEpoch: v.epoch })
  )
}

pure def canSetSeniorVaultMode(v: SharedVault, targetMode: VaultMode, by: VaultActor): bool =
  (by == VaultPrimaryCaregiver or by == VaultSenior) and targetMode != v.seniorVaultMode

pure def setSeniorVaultMode(v: SharedVault, targetMode: VaultMode, by: VaultActor): VaultStepResult = {
  state: { ...v, seniorVaultMode: targetMode, lastActionSummary: "mode_changed" },
  out: List(PublicVaultNotice({ noticeCode: "mode_changed", vaultEpoch: v.epoch }))
}

pure def alwaysVaultCountersValid(v: SharedVault): bool =
  v.epoch >= 1 and v.itemCount >= 0 and v.needsRotationCount >= 0 and
    v.needsRotationCount <= v.itemCount and v.recoveryElapsedHours >= 0 and v.recoveryVetoCount >= 0

pure def stepAutofillOnlyNeverRevealsSecret(before: SharedVault, via: str, after: SharedVault, out: List[VaultEffect]): bool =
  (before.seniorVaultMode == SeniorAutofillOnly and via == "autofillOnVerifiedOrigin") implies
    out.every(eff => match eff { | NativeReveal(_) => false | _ => true })

pure def lawAutofillOnlyBlocksSeniorReveal(v: SharedVault): bool =
  v.seniorVaultMode == SeniorAutofillOnly implies not(canRevealVaultItem(v, VaultSenior))

pure def lawConciergeHardDeniedOnVault(v: SharedVault, origin: str): bool =
  not(canStoreVaultItem(v, VaultConcierge)) and
  not(canRevealVaultItem(v, VaultConcierge)) and
  not(canAutofillOnVerifiedOrigin(v, origin, VaultConcierge))

pure def lawOnlyAdminCompanionAccessesPasswords(v: SharedVault, origin: str): bool =
  Set(VaultCaregiverEditor, VaultCareHelper, VaultFamilyMember, VaultConcierge).forall(actor =>
    not(canStoreVaultItem(v, actor)) and
    not(canRevealVaultItem(v, actor)) and
    not(canAutofillOnVerifiedOrigin(v, origin, actor)) and
    not(canGrantMemberKey(v, "admin2", actor)))

pure def lawPublicVaultNoticeIgnoresSecretPayload(
  v: SharedVault,
  firstSecret: SecretVaultItem,
  secondSecret: SecretVaultItem,
  by: VaultActor
): bool =
  storeVaultItem(v, firstSecret, by).out == storeVaultItem(v, secondSecret, by).out and
  storeVaultItem(v, firstSecret, by).state.lastActionSummary == storeVaultItem(v, secondSecret, by).state.lastActionSummary

pure def sometimesSeniorAutofillOnlyWorksWithoutReveal(v: SharedVault): bool =
  v.seniorVaultMode == SeniorAutofillOnly and v.lastActionSummary == "autofilled"
```

## Story: Rotate vault epoch on member revocation and flag external credentials

> As a primary caregiver, when I revoke a caregiver or helper from the circle, I
> want the vault to advance its cryptographic epoch immediately so the revoked
> member never receives the new key, and flag previously viewable items for
> external password rotation.

### Revoking a member removes them from active grants, increments the epoch, and flags viewable items

Only `VaultPrimaryCaregiver` may revoke an active non-primary, non-senior member, moving them to `revokedMemberIds`, incrementing `epoch` by one, and setting `needsRotationCount` to `itemCount` so the primary caregiver receives a checklist—cleared one item at a time via `clearRotatedItemFlag`—to rotate external passwords the revoked member could previously have read. Revoked members remain strictly behind the current epoch (`memberEpoch < epoch`) and can never be re-granted under the revoked key identity.

```quint
pure def canRevokeMemberAndRotateEpoch(v: SharedVault, memberId: str, by: VaultActor): bool =
  by == VaultPrimaryCaregiver and memberId != "primary" and memberId != "senior" and
    v.activeMemberIds.contains(memberId)

pure def revokeMemberAndRotateEpoch(v: SharedVault, memberId: str, by: VaultActor): VaultStepResult = {
  val nextEpoch = v.epoch + 1
  {
    state: {
      ...v,
      epoch: nextEpoch,
      activeMemberIds: v.activeMemberIds.exclude(Set(memberId)),
      revokedMemberIds: v.revokedMemberIds.union(Set(memberId)),
      needsRotationCount: v.itemCount,
      lastActionSummary: "epoch_rotated"
    },
    out: List(PublicVaultNotice({ noticeCode: "epoch_rotated", vaultEpoch: nextEpoch }))
  }
}

pure def canClearRotatedItemFlag(v: SharedVault, by: VaultActor): bool =
  by == VaultPrimaryCaregiver and v.needsRotationCount > 0

pure def clearRotatedItemFlag(v: SharedVault, by: VaultActor): VaultStepResult = {
  state: { ...v, needsRotationCount: v.needsRotationCount - 1, lastActionSummary: "external_rotated" },
  out: List(PublicVaultNotice({ noticeCode: "external_rotated", vaultEpoch: v.epoch }))
}

pure def alwaysActiveAndRevokedDisjoint(v: SharedVault): bool =
  v.activeMemberIds.contains("primary") and
    not(v.revokedMemberIds.contains("senior")) and
    v.activeMemberIds.forall(id => not(v.revokedMemberIds.contains(id)))

pure def alwaysRevokedMemberCannotReceiveCurrentEpochKey(v: SharedVault): bool =
  v.activeMemberIds.forall(id => v.memberEpoch.getOr(id, 0) <= v.epoch) and
    v.revokedMemberIds.forall(id => v.memberEpoch.getOr(id, 0) < v.epoch)

pure def stepEpochMonotonicAndRevocationFlagsItems(before: SharedVault, via: str, after: SharedVault): bool =
  after.epoch >= before.epoch and
    (via == "revokeMemberAndRotateEpoch" implies
      after.epoch == before.epoch + 1 and after.needsRotationCount == before.itemCount)

pure def sometimesRevocationFlagsExternalRotation(v: SharedVault): bool =
  v.epoch >= 2 and v.needsRotationCount >= 1
```

## Story: Execute or veto 72-hour 2-of-2 Shamir Executor Vault Recovery

> As a primary caregiver planning for incapacitation, I want an appointed executor
> holding Share A to combine with the escrowed enclave Share B only after a full
> 72-hour uncancelled delay with loud alerts, while any active primary caregiver
> or the senior owner can veto the recovery immediately.

### Executor recovery requires both Shamir shares, loud alerts, and 72 uncancelled hours, and aborts immediately on veto

An appointed `VaultExecutor` presenting verified Share A alongside the enclave's escrowed Share B moves recovery into `RecoveryPending72h` and immediately blasts critical alerts to all active admins and the senior tablet. Either `VaultPrimaryCaregiver` or `VaultSenior` may veto recovery at any instant during the 72-hour window, resetting elapsed hours and clearing the executor's claim immediately. Completion is possible only after `recoveryElapsedHours >= 72` with both shares verified and alerts dispatched.

```quint
pure def canInitiateExecutorRecovery(v: SharedVault, hasExecutorShare: bool, by: VaultActor): bool =
  by == VaultExecutor and hasExecutorShare and v.enclaveShareEscrowed and
    (v.recoveryPhase == RecoveryIdle or v.recoveryPhase == RecoveryVetoed)

pure def initiateExecutorRecovery(v: SharedVault, hasExecutorShare: bool, by: VaultActor): VaultStepResult = {
  state: {
    ...v,
    recoveryPhase: RecoveryPending72h,
    recoveryElapsedHours: 0,
    executorShareVerified: true,
    recoveryAlertsSent: true,
    lastActionSummary: "recovery_pending"
  },
  out: List(CriticalRecoveryAlert({ alertKind: "executor_recovery_started_72h" }))
}

pure def canAdvanceRecoveryClock(v: SharedVault, deltaHours: int, by: VaultActor): bool =
  by == VaultEnclave and v.recoveryPhase == RecoveryPending72h and deltaHours > 0

pure def advanceRecoveryClock(v: SharedVault, deltaHours: int, by: VaultActor): VaultStepResult = {
  state: { ...v, recoveryElapsedHours: v.recoveryElapsedHours + deltaHours },
  out: List()
}

pure def canVetoExecutorRecovery(v: SharedVault, by: VaultActor): bool =
  (by == VaultPrimaryCaregiver or by == VaultSenior) and v.recoveryPhase == RecoveryPending72h

pure def vetoExecutorRecovery(v: SharedVault, by: VaultActor): VaultStepResult = {
  state: {
    ...v,
    recoveryPhase: RecoveryVetoed,
    recoveryElapsedHours: 0,
    executorShareVerified: false,
    recoveryAlertsSent: false,
    recoveryVetoCount: v.recoveryVetoCount + 1,
    lastActionSummary: "recovery_vetoed"
  },
  out: List(CriticalRecoveryAlert({ alertKind: "executor_recovery_vetoed" }))
}

pure def canCompleteExecutorRecovery(v: SharedVault, by: VaultActor): bool =
  by == VaultEnclave and v.recoveryPhase == RecoveryPending72h and
    v.executorShareVerified and v.enclaveShareEscrowed and v.recoveryAlertsSent and
    v.recoveryElapsedHours >= recoveryDelayHours

pure def completeExecutorRecovery(v: SharedVault, by: VaultActor): VaultStepResult = {
  state: { ...v, recoveryPhase: RecoveryCompleted, lastActionSummary: "recovery_completed" },
  out: List(CriticalRecoveryAlert({ alertKind: "executor_recovery_completed" }))
}

pure def alwaysExecutorRecoveryRequiresFull72hUncancelledDelay(v: SharedVault): bool =
  (v.recoveryPhase == RecoveryCompleted implies
    v.recoveryElapsedHours >= recoveryDelayHours and v.executorShareVerified and v.enclaveShareEscrowed and v.recoveryAlertsSent) and
  (v.recoveryPhase == RecoveryPending72h implies
    v.executorShareVerified and v.enclaveShareEscrowed and v.recoveryAlertsSent)

pure def stepActiveAdminOrSeniorVetoAbortsRecoveryImmediately(before: SharedVault, via: str, after: SharedVault): bool =
  via == "vetoExecutorRecovery" implies
    after.recoveryPhase == RecoveryVetoed and after.recoveryElapsedHours == 0 and not(after.executorShareVerified)

pure def lawExecutorCannotCompleteBefore72Hours(v: SharedVault): bool =
  v.recoveryElapsedHours < recoveryDelayHours implies not(canCompleteExecutorRecovery(v, VaultEnclave))

pure def sometimesExecutorRecoveryVetoed(v: SharedVault): bool =
  v.recoveryPhase == RecoveryVetoed and v.recoveryVetoCount >= 1

pure def sometimesExecutorRecoveryCompletedAfter72h(v: SharedVault): bool =
  v.recoveryPhase == RecoveryCompleted and v.recoveryElapsedHours >= recoveryDelayHours

pure val memberIdValues = Set("", "primary", "senior", "editor1", "helper1")
pure val originValues = Set("", "https://bank.example", "https://clinic.example")
pure val deltaHoursValues = Set(0, 24, 48, 72)
pure val vValues = Set(
  initial,
  pairSeniorTablet(initial, VaultPrimaryCaregiver).state,
  storeVaultItem(pairSeniorTablet(initial, VaultPrimaryCaregiver).state, "s1", VaultPrimaryCaregiver).state
)
pure val eval_witness_sometimesSeniorAutofillOnlyWorksWithoutReveal = (
  ("pairSeniorTablet", VaultPrimaryCaregiver),
  ("storeVaultItem", "s1", VaultPrimaryCaregiver),
  ("autofillOnVerifiedOrigin", "https://bank.example", VaultSenior)
)
pure val eval_witness_canRevealVaultItem = (
  ("pairSeniorTablet", VaultPrimaryCaregiver),
  ("storeVaultItem", "s1", VaultPrimaryCaregiver),
  ("setSeniorVaultMode", SeniorFull, VaultPrimaryCaregiver),
  ("revealVaultItem", VaultSenior)
)
pure val eval_witness_sometimesRevocationFlagsExternalRotation = (
  ("grantMemberKey", "editor1", VaultPrimaryCaregiver),
  ("storeVaultItem", "s1", VaultPrimaryCaregiver),
  ("revokeMemberAndRotateEpoch", "editor1", VaultPrimaryCaregiver)
)
pure val eval_witness_canClearRotatedItemFlag = (
  ("grantMemberKey", "editor1", VaultPrimaryCaregiver),
  ("storeVaultItem", "s1", VaultPrimaryCaregiver),
  ("revokeMemberAndRotateEpoch", "editor1", VaultPrimaryCaregiver),
  ("clearRotatedItemFlag", VaultPrimaryCaregiver)
)
pure val eval_witness_sometimesExecutorRecoveryVetoed = (
  ("initiateExecutorRecovery", true, VaultExecutor),
  ("advanceRecoveryClock", 24, VaultEnclave),
  ("vetoExecutorRecovery", VaultSenior)
)
pure val eval_witness_sometimesExecutorRecoveryCompletedAfter72h = (
  ("initiateExecutorRecovery", true, VaultExecutor),
  ("advanceRecoveryClock", 72, VaultEnclave),
  ("completeExecutorRecovery", VaultEnclave)
)
```
