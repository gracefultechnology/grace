# Senior Tablet and Companion Device Hardening and Remote Wipe

Grace enforces hardware-backed endpoint integrity across both senior tablets (stock Android launcher builds and production Grace AOSP `user` builds) and caregiver companion phones (iOS and Android). Before the PHI enclave issues an mTLS device lease, the endpoint must pass its platform attestation: Google Play Integrity on stock Android tablets and Android companion phones, Apple App Attest on iOS companion phones, or Android Key Attestation with AVB 2.0 Verified Boot (`lockedBootloader`, SELinux `enforcing`, signed `user` build) on Grace AOSP tablets. Failed or downgraded attestation suspends the mTLS lease, Password Vault, and Remote Screen Control immediately. Cleartext HTTP traffic is strictly blocked on Grace domains (remediating `network_security.xml` and `apps/app/scripts/android.ts`). Tablets enforce two-tier automatic logoff (3-minute Vault/PHI lock and 5-minute ambient privacy blank), and authenticated remote wipe destroys hardware Keystore keys first before erasing local files.

## Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic

> As a platform security engineer, I want every tablet and companion device to prove valid platform attestation before receiving an mTLS lease, suspend Password Vault and Remote Control immediately if attestation fails, and permanently block cleartext traffic on Grace domains.

### Valid platform attestation gates mTLS leases and failed attestation suspends vault and remote control

Each device platform admits only its matching attestation proof, and Grace AOSP tablets additionally require verified AVB 2.0 boot integrity (`avbVerified`). Whenever attestation fails or is downgraded, the enclave revokes the mTLS lease and suspends both Password Vault and Remote Screen Control immediately. No transition permits cleartext traffic on Grace domains.

```quint
type HardeningActor = DeviceOwnerAgent | PrimaryAdmin | EnclaveAttester | TheftSupport
type DevicePlatform = StockAndroidTablet | AospGraceTablet | CompanionIos | CompanionAndroid
type AttestationKind =
  | AttestNone
  | PlayIntegrityVerified
  | AppleAppAttestVerified
  | AospKeyAttestAvbVerified
  | AttestFailed
type WipePhase = WipeIdle | KeystoreDestroyedPhase | FullyWipedPhase
type HardeningEffect =
  | MtlsLeaseIssued({ leasedPlatform: DevicePlatform })
  | AttestationSuspended({ suspendedPlatform: DevicePlatform })
  | VaultAutoLocked({ lockedAtIdleSec: int })
  | AmbientPrivacyBlanked({ blankedAtIdleSec: int })
  | RemoteLockApplied
  | KeystoreKeysDestroyed
  | LocalFilesWiped
type DeviceHardening = {
  platform: DevicePlatform,
  attestation: AttestationKind,
  avbVerified: bool,
  cleartextPermitted: bool,
  mtlsLeaseActive: bool,
  vaultUnlocked: bool,
  vaultSuspended: bool,
  remoteControlActive: bool,
  remoteControlSuspended: bool,
  ambientPrivacyBlanked: bool,
  idleSeconds: int,
  offlineDays: int,
  reportedStolen: bool,
  wipePhase: WipePhase,
  keystoreDestroyed: bool,
  localFilesErased: bool
}
type HardeningStep = { state: DeviceHardening, out: List[HardeningEffect] }

pure val vaultAutoLockSeconds: int = 180
pure val ambientAutoBlankSeconds: int = 300
pure val stolenDeadManDays: int = 14

pure val initial: DeviceHardening = {
  platform: AospGraceTablet,
  attestation: AttestNone,
  avbVerified: false,
  cleartextPermitted: false,
  mtlsLeaseActive: false,
  vaultUnlocked: false,
  vaultSuspended: true,
  remoteControlActive: false,
  remoteControlSuspended: true,
  ambientPrivacyBlanked: false,
  idleSeconds: 0,
  offlineDays: 0,
  reportedStolen: false,
  wipePhase: WipeIdle,
  keystoreDestroyed: false,
  localFilesErased: false
}

type AttestationCheck = { devPlatform: DevicePlatform, att: AttestationKind, avbOk: bool }

pure def validAttestation(check: AttestationCheck): bool = {
  val devPlatform = check.devPlatform
  match devPlatform {
    | StockAndroidTablet => check.att == PlayIntegrityVerified
    | AospGraceTablet => check.att == AospKeyAttestAvbVerified and check.avbOk
    | CompanionIos => check.att == AppleAppAttestVerified
    | CompanionAndroid => check.att == PlayIntegrityVerified
  }
}

pure def validAttestationForPlatform(devPlatform: DevicePlatform, att: AttestationKind, avbOk: bool): bool =
  validAttestation({ devPlatform: devPlatform, att: att, avbOk: avbOk })

pure def canEnrollPlatform(d: DeviceHardening, targetPlatform: DevicePlatform, by: HardeningActor): bool =
  by == DeviceOwnerAgent and d.wipePhase == WipeIdle and targetPlatform != d.platform

pure def enrollPlatform(d: DeviceHardening, targetPlatform: DevicePlatform, by: HardeningActor): DeviceHardening = {
  ...d,
  platform: targetPlatform,
  attestation: AttestNone,
  avbVerified: false,
  mtlsLeaseActive: false,
  vaultUnlocked: false,
  vaultSuspended: true,
  remoteControlActive: false,
  remoteControlSuspended: true
}

pure def canIssueAttestedLease(d: DeviceHardening, att: AttestationKind, avbOk: bool, by: HardeningActor): bool =
  by == EnclaveAttester and
  d.wipePhase == WipeIdle and
  not(d.reportedStolen) and
  validAttestationForPlatform(d.platform, att, avbOk)

pure def issueAttestedLease(d: DeviceHardening, att: AttestationKind, avbOk: bool, by: HardeningActor): HardeningStep = {
  state: {
    ...d,
    attestation: att,
    avbVerified: avbOk,
    mtlsLeaseActive: true,
    vaultSuspended: false,
    remoteControlSuspended: false
  },
  out: List(MtlsLeaseIssued({ leasedPlatform: d.platform }))
}

pure def canFailAttestation(d: DeviceHardening, by: HardeningActor): bool =
  by == EnclaveAttester and d.wipePhase == WipeIdle and d.attestation != AttestFailed

pure def failAttestation(d: DeviceHardening, by: HardeningActor): HardeningStep = {
  state: {
    ...d,
    attestation: AttestFailed,
    avbVerified: false,
    mtlsLeaseActive: false,
    vaultUnlocked: false,
    vaultSuspended: true,
    remoteControlActive: false,
    remoteControlSuspended: true
  },
  out: List(AttestationSuspended({ suspendedPlatform: d.platform }))
}

pure def canUnlockVault(d: DeviceHardening, by: HardeningActor): bool =
  by == DeviceOwnerAgent and
  d.wipePhase == WipeIdle and
  d.mtlsLeaseActive and
  not(d.vaultSuspended) and
  not(d.vaultUnlocked) and
  d.idleSeconds < vaultAutoLockSeconds

pure def unlockVault(d: DeviceHardening, by: HardeningActor): DeviceHardening =
  { ...d, vaultUnlocked: true, ambientPrivacyBlanked: false }

pure def canStartRemoteControl(d: DeviceHardening, by: HardeningActor): bool =
  by == DeviceOwnerAgent and
  d.wipePhase == WipeIdle and
  d.mtlsLeaseActive and
  not(d.remoteControlSuspended) and
  not(d.remoteControlActive) and
  d.idleSeconds < ambientAutoBlankSeconds

pure def startRemoteControl(d: DeviceHardening, by: HardeningActor): DeviceHardening =
  { ...d, remoteControlActive: true, ambientPrivacyBlanked: false }
```

## Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe

> As a primary caregiver and security officer, I want the senior tablet to lock the Password Vault after 3 minutes of inactivity, switch to a zero-PHI ambient privacy screen after 5 minutes, lock stolen offline devices, and destroy hardware Keystore keys before erasing local files on remote wipe.

### Inactivity locks vault at 3 minutes and blanks ambient screens at 5 minutes, while remote wipe destroys Keystore keys first

Advancing the idle clock locks an unlocked vault at `180` seconds (3 minutes) and switches the tablet to a zero-PHI ambient privacy screen at `300` seconds (5 minutes). Reporting a device stolen immediately locks and suspends the mTLS lease, vault, and remote control, enforcing a 14-day dead-man lock when offline. Remote wipe proceeds strictly in order: `PrimaryAdmin` destroys hardware Keystore keys (`KeystoreDestroyedPhase`), and only after `keystoreDestroyed` is true does `DeviceOwnerAgent` erase local files (`FullyWipedPhase`).

```quint
pure def canAdvanceIdleClock(d: DeviceHardening, deltaSec: int, by: HardeningActor): bool =
  by == DeviceOwnerAgent and d.wipePhase == WipeIdle and deltaSec > 0

pure def advanceIdleClock(d: DeviceHardening, deltaSec: int, by: HardeningActor): HardeningStep = {
  val elapsed = d.idleSeconds + deltaSec
  val lockVaultNow = elapsed >= vaultAutoLockSeconds
  val blankAmbientNow = elapsed >= ambientAutoBlankSeconds
  {
    state: {
      ...d,
      idleSeconds: elapsed,
      vaultUnlocked: if (lockVaultNow) false else d.vaultUnlocked,
      ambientPrivacyBlanked: if (blankAmbientNow) true else d.ambientPrivacyBlanked
    },
    out:
      if (blankAmbientNow and lockVaultNow)
        List(VaultAutoLocked({ lockedAtIdleSec: elapsed }), AmbientPrivacyBlanked({ blankedAtIdleSec: elapsed }))
      else if (lockVaultNow)
        List(VaultAutoLocked({ lockedAtIdleSec: elapsed }))
      else
        List()
  }
}

pure def canRecordActivity(d: DeviceHardening, by: HardeningActor): bool =
  by == DeviceOwnerAgent and
  d.wipePhase == WipeIdle and
  not(d.reportedStolen and d.offlineDays >= stolenDeadManDays) and
  (d.idleSeconds > 0 or d.ambientPrivacyBlanked)

pure def recordActivity(d: DeviceHardening, by: HardeningActor): DeviceHardening =
  { ...d, idleSeconds: 0, ambientPrivacyBlanked: false }

pure def canRemoteLockStolenDevice(d: DeviceHardening, offlineSpan: int, by: HardeningActor): bool =
  (by == PrimaryAdmin or by == TheftSupport) and
  d.wipePhase == WipeIdle and
  offlineSpan >= 0 and
  offlineSpan >= d.offlineDays

pure def remoteLockStolenDevice(d: DeviceHardening, offlineSpan: int, by: HardeningActor): HardeningStep = {
  state: {
    ...d,
    reportedStolen: true,
    offlineDays: offlineSpan,
    mtlsLeaseActive: false,
    vaultUnlocked: false,
    vaultSuspended: true,
    remoteControlActive: false,
    remoteControlSuspended: true,
    ambientPrivacyBlanked: true
  },
  out: List(RemoteLockApplied)
}

pure def canDestroyHardwareKeystore(d: DeviceHardening, by: HardeningActor): bool =
  by == PrimaryAdmin and d.wipePhase == WipeIdle

pure def destroyHardwareKeystore(d: DeviceHardening, by: HardeningActor): HardeningStep = {
  state: {
    ...d,
    wipePhase: KeystoreDestroyedPhase,
    keystoreDestroyed: true,
    mtlsLeaseActive: false,
    vaultUnlocked: false,
    vaultSuspended: true,
    remoteControlActive: false,
    remoteControlSuspended: true,
    ambientPrivacyBlanked: true
  },
  out: List(KeystoreKeysDestroyed)
}

pure def canEraseLocalFiles(d: DeviceHardening, by: HardeningActor): bool =
  by == DeviceOwnerAgent and
  d.wipePhase == KeystoreDestroyedPhase and
  d.keystoreDestroyed and
  not(d.localFilesErased)

pure def eraseLocalFiles(d: DeviceHardening, by: HardeningActor): HardeningStep = {
  state: {
    ...d,
    wipePhase: FullyWipedPhase,
    localFilesErased: true
  },
  out: List(LocalFilesWiped)
}

pure def alwaysCleartextBlockedOnGraceDomains(d: DeviceHardening): bool =
  not(d.cleartextPermitted)

pure def alwaysMtlsLeaseRequiresValidAttestation(d: DeviceHardening): bool =
  d.mtlsLeaseActive implies
    (validAttestationForPlatform(d.platform, d.attestation, d.avbVerified) and
     d.wipePhase == WipeIdle and not(d.reportedStolen))

pure def alwaysFailedAttestationSuspendsVaultAndRemoteControl(d: DeviceHardening): bool =
  (not(validAttestationForPlatform(d.platform, d.attestation, d.avbVerified)) implies
    (not(d.mtlsLeaseActive) and not(d.vaultUnlocked) and d.vaultSuspended and
     not(d.remoteControlActive) and d.remoteControlSuspended)) and
  (d.vaultSuspended implies not(d.vaultUnlocked)) and
  (d.remoteControlSuspended implies not(d.remoteControlActive))

pure def alwaysTwoTierAutoLockEnforced(d: DeviceHardening): bool =
  d.idleSeconds >= 0 and d.offlineDays >= 0 and
  (d.idleSeconds >= vaultAutoLockSeconds implies not(d.vaultUnlocked)) and
  (d.idleSeconds >= ambientAutoBlankSeconds implies d.ambientPrivacyBlanked) and
  ((d.reportedStolen and d.offlineDays >= stolenDeadManDays) implies
    (not(d.mtlsLeaseActive) and not(d.vaultUnlocked) and d.vaultSuspended and
     not(d.remoteControlActive) and d.remoteControlSuspended and d.ambientPrivacyBlanked))

pure def alwaysRemoteWipeDestroysKeystoreBeforeFiles(d: DeviceHardening): bool =
  (d.localFilesErased implies d.keystoreDestroyed) and
  (d.wipePhase == WipeIdle iff (not(d.keystoreDestroyed) and not(d.localFilesErased))) and
  (d.wipePhase == KeystoreDestroyedPhase iff (d.keystoreDestroyed and not(d.localFilesErased))) and
  (d.wipePhase == FullyWipedPhase iff (d.keystoreDestroyed and d.localFilesErased)) and
  (d.keystoreDestroyed implies
    (not(d.mtlsLeaseActive) and not(d.vaultUnlocked) and d.vaultSuspended and
     not(d.remoteControlActive) and d.remoteControlSuspended and d.ambientPrivacyBlanked))

pure def stepWipeIrreversibleAndCleartextBlocked(before: DeviceHardening, after: DeviceHardening): bool =
  not(after.cleartextPermitted) and
  (before.keystoreDestroyed implies after.keystoreDestroyed) and
  (before.localFilesErased implies after.localFilesErased)

pure def lawAospRequiresAvbForAttestation(att: AttestationKind): bool =
  not(validAttestationForPlatform(AospGraceTablet, att, false))

pure def lawUnverifiedAttestationNeverIssuesLease(d: DeviceHardening, avbOk: bool): bool =
  not(canIssueAttestedLease(d, AttestFailed, avbOk, EnclaveAttester))
```

### Attested leasing, failure suspension, two-tier auto-lock and Keystore-first wipe are reachable

```quint
pure val deltaSecValues = Set(0, 60, 180, 300)
pure val offlineSpanValues = Set(0, 7, 14)
pure val dValues = Set(
  initial,
  issueAttestedLease(initial, AospKeyAttestAvbVerified, true, EnclaveAttester).state,
  destroyHardwareKeystore(initial, PrimaryAdmin).state
)

pure def sometimesAospLeaseAndVaultActive(d: DeviceHardening): bool =
  d.platform == AospGraceTablet and d.mtlsLeaseActive and d.vaultUnlocked and d.remoteControlActive

pure def sometimesFailedAttestationSuspendedDevice(d: DeviceHardening): bool =
  d.attestation == AttestFailed and d.vaultSuspended and d.remoteControlSuspended and not(d.mtlsLeaseActive)

pure def sometimesTwoTierAutoLockTriggered(d: DeviceHardening): bool =
  d.idleSeconds >= ambientAutoBlankSeconds and not(d.vaultUnlocked) and d.ambientPrivacyBlanked

pure def sometimesRemoteWipeCompletedKeystoreFirst(d: DeviceHardening): bool =
  d.wipePhase == FullyWipedPhase and d.keystoreDestroyed and d.localFilesErased

pure val eval_witness_sometimesAospLeaseAndVaultActive = (
  ("issueAttestedLease", AospKeyAttestAvbVerified, true, EnclaveAttester),
  ("unlockVault", DeviceOwnerAgent),
  ("startRemoteControl", DeviceOwnerAgent)
)

pure val eval_witness_sometimesFailedAttestationSuspendedDevice = (
  ("issueAttestedLease", AospKeyAttestAvbVerified, true, EnclaveAttester),
  ("unlockVault", DeviceOwnerAgent),
  ("failAttestation", EnclaveAttester)
)

pure val eval_witness_sometimesTwoTierAutoLockTriggered = (
  ("issueAttestedLease", AospKeyAttestAvbVerified, true, EnclaveAttester),
  ("unlockVault", DeviceOwnerAgent),
  ("advanceIdleClock", 180, DeviceOwnerAgent),
  ("advanceIdleClock", 120, DeviceOwnerAgent)
)

pure val eval_witness_sometimesRemoteWipeCompletedKeystoreFirst = (
  ("destroyHardwareKeystore", PrimaryAdmin),
  ("eraseLocalFiles", DeviceOwnerAgent)
)

pure val eval_witness_canRecordActivity = (
  ("advanceIdleClock", 60, DeviceOwnerAgent),
  ("recordActivity", DeviceOwnerAgent)
)
```

### Device attestation, auto-lock and remote-wipe bridge calls use only GraceDevice and GraceAttestation

The app asks Android for a hardware attestation, reports its result and
reports that the tablet is in use only through these two plugins. The calls
that lock a stolen tablet and wipe it are defined here for the same reason,
so that no other path can do either. The household service can record the
primary administrator's request to wipe a tablet, but nothing carries that
request to the tablet yet: no part of the app calls the lock or the wipe.

```quint
import nativeBridge as NB from "../kinds/nativeBridge"

pure val graceDeviceAttestationReportCall: NB::NativeCall = { plugin: "GraceDevice", method: "getAttestationReport", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Keychain), machine: reflected }
pure val graceDeviceReportAttestationCall: NB::NativeCall = { plugin: "GraceDevice", method: "reportAttestationResult", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Keychain), machine: reflected }
pure val graceDeviceRecordActivityCall: NB::NativeCall = { plugin: "GraceDevice", method: "recordUserActivity", does: "recordActivity", as: senderName(DeviceOwnerAgent), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceDeviceApplyRemoteLockCall: NB::NativeCall = { plugin: "GraceDevice", method: "applyRemoteLock", does: "remoteLockStolenDevice", as: senderName(PrimaryAdmin), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceDevicePerformRemoteWipeCall: NB::NativeCall = { plugin: "GraceDevice", method: "performRemoteWipe", does: "destroyHardwareKeystore", as: senderName(PrimaryAdmin), platforms: Set(NB::Android), permissions: Set(NB::Keychain), machine: reflected }
pure val graceAttestationBuildReportCall: NB::NativeCall = { plugin: "GraceAttestation", method: "buildReport", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::Keychain), machine: reflected }
```
