# Grace updates on Grace OS and tablets

Grace keeps her launcher software current across three Android environments:
Grace OS (`/product/priv-app/Grace` with `INSTALL_SELF_UPDATES` and
`ai.eliza.systemupdater`), a Lenovo or other managed tablet where
`GraceDeviceOwner` owns the device, and a standalone launcher APK on stock
Android. This module owns update eligibility, signing-certificate verification,
monotonic version admission, busy deferral, installation authority and separate
OS system update visibility.

Every update candidate must be newer than the installed `versionCode` and signed
by the pinned certificate. Grace never forces an install or restart while a
person is speaking, paying a bill, taking a photo, adding a file or on a call. Silent background install
is permitted only under Grace OS privileged authority, managed device-owner
authority, or a standalone APK whose owner has already granted Android's install
permission. System OS update controls appear only on a Grace OS image. Which
kind of tablet this is comes from [what this tablet lets Grace do](./deviceEdition.md).

## Story: Keep Grace and Grace OS up to date safely

> As a person using Grace on a tablet, I can see whether Grace is up to date in
> Settings › About this tablet, check for updates, and install a verified newer
> update without interrupting a conversation or payment. On Grace OS, I can also
> see and check system OS updates separately.

### Only a newer candidate signed by the pinned certificate is admitted

Downgrades, replays of the same version, unsigned packages and packages signed
by any other certificate are refused before downloading or installing. A
release list may also carry releases signed by others, such as a test build's.
Grace passes over those and reads only the one signed by the pinned
certificate.

```quint
import deviceEdition as DE from "./deviceEdition"

type UpdateActor = UpdatePerson | UpdateHost
type UpdateAuthority = OsPrivileged | ManagedDeviceOwner | StandardApk
type UpdateStatus = NotSetUp | NotChecked | UpToDate | Checking | Available | Downloading | ReadyToInstall | Installing | Failed | PermissionNeeded
type OsUpdateStatus = OsUpdateUnavailable | OsNotSetUp | OsNotChecked | OsUpToDate | OsChecking | OsUpdateAvailable | OsDownloading | OsReadyToReboot | OsUpdateFailed
type UpdateCandidate = { versionCode: int, signerSha256: str }
type UpdateState = {
  authority: UpdateAuthority,
  osImage: bool,
  installPermissionGranted: bool,
  installedVersion: int,
  expectedSignerSha256: str,
  status: UpdateStatus,
  candidateVersion: int,
  checked: bool,
  busy: bool,
  osStatus: OsUpdateStatus,
  generation: int
}

pure val initial: UpdateState = {
  authority: StandardApk,
  osImage: false,
  installPermissionGranted: false,
  installedVersion: 1000,
  expectedSignerSha256: "grace-release-pin",
  status: NotChecked,
  candidateVersion: 0,
  checked: false,
  busy: false,
  osStatus: OsUpdateUnavailable,
  generation: 0
}

pure def validCandidate(installedVersion: int, expectedSigner: str, candidate: UpdateCandidate): bool =
  candidate.versionCode > installedVersion and expectedSigner != "" and candidate.signerSha256 == expectedSigner

pure def lawRejectsDowngradeOrEqualVersion(installedVersion: int, expectedSigner: str, candidate: UpdateCandidate): bool =
  candidate.versionCode <= installedVersion implies not(validCandidate(installedVersion, expectedSigner, candidate))

pure def lawRejectsWrongSigner(installedVersion: int, expectedSigner: str, candidate: UpdateCandidate): bool =
  candidate.signerSha256 != expectedSigner implies not(validCandidate(installedVersion, expectedSigner, candidate))
```

### Silent install requires Grace OS, managed device-owner or granted install permission

On Grace OS (`OsPrivileged`) and on a managed Lenovo tablet
(`ManagedDeviceOwner`), Grace installs verified launcher updates silently without
a system confirmation sheet. On a standalone APK (`StandardApk`), silent
install requires Android's install-unknown-apps permission; without it, Grace
moves to `PermissionNeeded` so the person can grant permission in Android
settings. A Grace OS image that does not give Grace the right to install her
own updates is treated by whether she is the device owner, like any other
tablet.

```quint
pure def updateAuthority(facts: DE::DeviceFacts): UpdateAuthority =
  if (facts.osImage and facts.selfUpdates) OsPrivileged else if (facts.managed) ManagedDeviceOwner else StandardApk

pure def lawTheTabletDecidesSilentInstall(facts: DE::DeviceFacts, granted: bool): bool =
  allowsSilentInstall(updateAuthority(facts), granted) iff (DE::abilitiesOf(facts).updatesSilently or granted)

pure def allowsSilentInstall(authority: UpdateAuthority, installPermissionGranted: bool): bool =
  authority == OsPrivileged or authority == ManagedDeviceOwner or (authority == StandardApk and installPermissionGranted)

pure def lawSilentInstallRequiresAuthority(authority: UpdateAuthority, granted: bool): bool =
  allowsSilentInstall(authority, granted) iff
    (authority == OsPrivileged or authority == ManagedDeviceOwner or (authority == StandardApk and granted))

pure def lawStandardApkWithoutPermissionNeedsConsent(authority: UpdateAuthority, granted: bool): bool =
  (authority == StandardApk and not(granted)) implies not(allowsSilentInstall(authority, granted))
```

### Busy activity defers installation and system updates appear only on Grace OS

While the person is speaking, paying a bill, taking a photo, adding a file or
on a call (`busy == true`), Grace never begins installing an update. A call
counts from its first ring until it has ended, and so does the screen being
shared: an install would close Grace and drop the call. A photo or file counts
from when the camera or the file picker opens until it is saved or she backs
out, because an install would close Grace and lose it. A website in the browser
that asks for a photo or a file does not count yet: the browser does not tell
Grace when it does. OS system update controls and
status are visible only when `osImage == true`.

```quint
type TabletActivity = { speaking: bool, paying: bool, capturing: bool, inCall: bool }
pure def holdsUpdates(activity: TabletActivity): bool =
  activity.speaking or activity.paying or activity.capturing or activity.inCall
pure def lawACallHoldsUpdates(activity: TabletActivity): bool =
  (activity.inCall implies holdsUpdates(activity)) and
  (holdsUpdates(activity) implies (activity.speaking or activity.paying or activity.capturing or activity.inCall))
pure def lawTakingAPhotoOrAddingAFileHoldsUpdates(activity: TabletActivity): bool =
  activity.capturing implies holdsUpdates(activity)
pure val activityValues: Set[TabletActivity] = {
  val quiet = Set(true, false).map(speaking => { speaking: speaking, paying: false, capturing: false, inCall: false })
  val bills = quiet.union(quiet.map(activity => { ...activity, paying: true }))
  val photos = bills.union(bills.map(activity => { ...activity, capturing: true }))
  photos.union(photos.map(activity => { ...activity, inCall: true }))
}

pure def mayApplyUpdate(u: UpdateState): bool =
  not(u.busy) and u.status == ReadyToInstall and u.candidateVersion > u.installedVersion

pure def showsOsUpdates(osImage: bool): bool = osImage

pure def lawBusyDefersInstall(u: UpdateState): bool =
  u.busy implies not(mayApplyUpdate(u))

pure def lawOsUpdatesOnlyOnGraceOs(osImage: bool): bool =
  showsOsUpdates(osImage) iff osImage
```

### Grace says up to date only after a check that finished

Until a check has finished, About this tablet says Grace has not checked yet.
Opening Grace, coming back to her, restarting the tablet and a check that
failed are not checks: none of them says up to date, and none changes the time
shown, which is the time the tablet recorded when its last check finished. A
check that fails stays failed until the next one.

Up to date means Grace read the release signed by the pinned certificate and it
is not newer than hers. Everything else is a failed check: a reply that is
missing or cannot be read, a list with no release for this tablet or with two
that could be hers, a release signed only by someone else, and a release whose
version, address, size or checksum is missing or makes no sense.

A build that was given no address for updates says "Updates are not set up on
this tablet." and offers no check. On Grace OS the system's own updater keeps
its result to itself, so Grace shows the installed version and opens that
updater. She says the system is up to date only when its status was reported,
and says system updates are not set up when the image has no working updater.

```quint
pure def alwaysUpToDateWasChecked(u: UpdateState): bool =
  (u.status == UpToDate or u.candidateVersion > 0) implies u.checked
pure def alwaysNotSetUpOffersNoUpdate(u: UpdateState): bool = u.status == NotSetUp implies u.candidateVersion == 0
pure def stepOnlyAFinishedCheckSaysUpToDate(before: UpdateState, via: str, after: UpdateState): bool =
  (after.status == UpToDate and before.status != UpToDate) implies (via == "reportCheckResult" or via == "completeInstall")
pure def stepOnlyAReportSaysTheSystemIsUpToDate(before: UpdateState, via: str, after: UpdateState): bool =
  (after.osStatus == OsUpToDate and before.osStatus != OsUpToDate) implies via == "reportOsUpdate"
pure def lawAReleaseSignedByAnotherIsAFailedCheck(u: UpdateState, candidate: UpdateCandidate): bool =
  candidate.signerSha256 != u.expectedSignerSha256 implies
    reportCheckResult(u, u.generation, true, candidate, UpdateHost).status == Failed
pure def sometimesNotSetUp(u: UpdateState): bool = u.status == NotSetUp
pure def sometimesUpToDate(u: UpdateState): bool = u.status == UpToDate
pure def sometimesSystemUpdatesNotSetUp(u: UpdateState): bool = u.osStatus == OsNotSetUp
```

### Update lifecycle enforces verification, authority, busy deferral and OS isolation

The host synchronizes whether updates are set up, the runtime authority, OS-image capability, install
permission, installed version, signer pin and busy flag. Checking, downloading,
installing and reporting failures advance through guarded transitions bound to
the current `generation` so stale host callbacks cannot overwrite a newer check.

```quint
pure def canSyncEnvironment(
  u: UpdateState,
  setUp: bool,
  authority: UpdateAuthority,
  osImage: bool,
  installPermissionGranted: bool,
  installedVersion: int,
  expectedSignerSha256: str,
  by: UpdateActor
): bool =
  by == UpdateHost and
  installedVersion > 0 and
  expectedSignerSha256 != "" and
  (authority == OsPrivileged implies osImage) and
  u.status != Installing

pure def syncEnvironment(
  u: UpdateState,
  setUp: bool,
  authority: UpdateAuthority,
  osImage: bool,
  installPermissionGranted: bool,
  installedVersion: int,
  expectedSignerSha256: str,
  by: UpdateActor
): UpdateState = {
  val keepCandidate = setUp and u.candidateVersion > installedVersion and expectedSignerSha256 == u.expectedSignerSha256
  val sameBuild = u.candidateVersion == 0 and installedVersion == u.installedVersion and expectedSignerSha256 == u.expectedSignerSha256
  val nextStatus =
    if (not(setUp)) NotSetUp
    else if (keepCandidate or u.status == Checking or (sameBuild and u.status != NotSetUp)) u.status
    else NotChecked
  val nextOsStatus = if (not(osImage)) OsUpdateUnavailable else if (u.osStatus == OsUpdateUnavailable) OsNotChecked else u.osStatus
  {
    ...u,
    authority: authority,
    osImage: osImage,
    installPermissionGranted: installPermissionGranted,
    installedVersion: installedVersion,
    expectedSignerSha256: expectedSignerSha256,
    status: nextStatus,
    candidateVersion: if (keepCandidate) u.candidateVersion else 0,
    osStatus: nextOsStatus
  }
}

pure def canSetBusy(u: UpdateState, busy: bool, by: UpdateActor): bool =
  by == UpdateHost and u.busy != busy

pure def setBusy(u: UpdateState, busy: bool, by: UpdateActor): UpdateState =
  { ...u, busy: busy }

pure def canCheckForUpdate(u: UpdateState, by: UpdateActor): bool =
  (by == UpdatePerson or by == UpdateHost) and
  u.status != NotSetUp and u.status != Checking and u.status != Downloading and u.status != Installing

pure def checkForUpdate(u: UpdateState, by: UpdateActor): UpdateState =
  { ...u, status: Checking, candidateVersion: 0, generation: u.generation + 1 }

pure def canReportCheckResult(
  u: UpdateState,
  generation: int,
  hasCandidate: bool,
  candidate: UpdateCandidate,
  by: UpdateActor
): bool =
  by == UpdateHost and generation == u.generation and u.status == Checking

pure def reportCheckResult(
  u: UpdateState,
  generation: int,
  hasCandidate: bool,
  candidate: UpdateCandidate,
  by: UpdateActor
): UpdateState =
  if (hasCandidate and validCandidate(u.installedVersion, u.expectedSignerSha256, candidate))
    { ...u, status: Available, candidateVersion: candidate.versionCode, checked: true }
  else if (hasCandidate and candidate.signerSha256 != u.expectedSignerSha256)
    { ...u, status: Failed, candidateVersion: 0 }
  else
    { ...u, status: UpToDate, candidateVersion: 0, checked: true }

pure def canReportDownload(u: UpdateState, generation: int, ready: bool, by: UpdateActor): bool =
  by == UpdateHost and
  generation == u.generation and
  (u.status == Available or u.status == Downloading) and
  u.candidateVersion > u.installedVersion

pure def reportDownload(u: UpdateState, generation: int, ready: bool, by: UpdateActor): UpdateState =
  { ...u, status: if (ready) ReadyToInstall else Downloading }

pure def canRequestInstall(u: UpdateState, by: UpdateActor): bool =
  (by == UpdatePerson or by == UpdateHost) and
  mayApplyUpdate(u)

pure def requestInstall(u: UpdateState, by: UpdateActor): UpdateState =
  if (allowsSilentInstall(u.authority, u.installPermissionGranted))
    { ...u, status: Installing }
  else
    { ...u, status: PermissionNeeded }

pure def canResumeAfterPermission(u: UpdateState, by: UpdateActor): bool =
  (by == UpdatePerson or by == UpdateHost) and
  u.status == PermissionNeeded and
  u.candidateVersion > u.installedVersion and
  not(u.busy) and
  allowsSilentInstall(u.authority, u.installPermissionGranted)

pure def resumeAfterPermission(u: UpdateState, by: UpdateActor): UpdateState =
  { ...u, status: Installing }

pure def canCompleteInstall(u: UpdateState, generation: int, succeeded: bool, by: UpdateActor): bool =
  by == UpdateHost and generation == u.generation and u.status == Installing and u.candidateVersion > u.installedVersion

pure def completeInstall(u: UpdateState, generation: int, succeeded: bool, by: UpdateActor): UpdateState =
  if (succeeded)
    { ...u, installedVersion: u.candidateVersion, candidateVersion: 0, status: UpToDate }
  else
    { ...u, status: Failed, candidateVersion: 0 }

pure def canReportUpdateFailed(u: UpdateState, generation: int, by: UpdateActor): bool =
  by == UpdateHost and
  generation == u.generation and
  (u.status == Checking or u.status == Available or u.status == Downloading or u.status == ReadyToInstall)

pure def reportUpdateFailed(u: UpdateState, generation: int, by: UpdateActor): UpdateState =
  { ...u, status: Failed, candidateVersion: 0 }

pure def canCheckOsUpdate(u: UpdateState, by: UpdateActor): bool =
  (by == UpdatePerson or by == UpdateHost) and
  showsOsUpdates(u.osImage) and
  u.osStatus != OsNotSetUp and u.osStatus != OsChecking and u.osStatus != OsDownloading

pure def checkOsUpdate(u: UpdateState, by: UpdateActor): UpdateState =
  { ...u, osStatus: OsChecking }

pure def canReportOsUpdate(u: UpdateState, osStatus: OsUpdateStatus, by: UpdateActor): bool =
  by == UpdateHost and showsOsUpdates(u.osImage) and osStatus != OsUpdateUnavailable

pure def reportOsUpdate(u: UpdateState, osStatus: OsUpdateStatus, by: UpdateActor): UpdateState =
  { ...u, osStatus: osStatus }

pure def alwaysInstalledVersionPositive(u: UpdateState): bool = u.installedVersion > 0
pure def alwaysGenerationNonnegative(u: UpdateState): bool = u.generation >= 0
pure def alwaysCandidateMonotonic(u: UpdateState): bool =
  u.candidateVersion == 0 or u.candidateVersion > u.installedVersion
pure def alwaysActiveUpdateHasNewerCandidate(u: UpdateState): bool =
  (u.status == Available or u.status == Downloading or u.status == ReadyToInstall or u.status == Installing or u.status == PermissionNeeded)
    implies u.candidateVersion > u.installedVersion
pure def alwaysOsUpdateHiddenOffGraceOs(u: UpdateState): bool =
  not(u.osImage) implies u.osStatus == OsUpdateUnavailable
pure def alwaysOsPrivilegedRequiresOsImage(u: UpdateState): bool =
  u.authority == OsPrivileged implies u.osImage

pure def stepInstallNeverStartsWhileBusy(before: UpdateState, via: str, after: UpdateState): bool =
  (via == "requestInstall" or via == "resumeAfterPermission") implies not(before.busy)

pure def stepGenerationNeverRegresses(before: UpdateState, after: UpdateState): bool =
  after.generation >= before.generation

pure def sometimesUpdateAvailable(u: UpdateState): bool = u.status == Available
pure def sometimesReadyToInstall(u: UpdateState): bool = u.status == ReadyToInstall
pure def sometimesInstalling(u: UpdateState): bool = u.status == Installing
pure def sometimesPermissionNeeded(u: UpdateState): bool = u.status == PermissionNeeded
pure val eval_witness_sometimesInstalling = (
  ("syncEnvironment", true, ManagedDeviceOwner, false, false, 1000, "grace-release-pin", UpdateHost),
  ("checkForUpdate", UpdatePerson),
  ("reportCheckResult", 1, true, { versionCode: 1001, signerSha256: "grace-release-pin" }, UpdateHost),
  ("reportDownload", 1, true, UpdateHost),
  ("requestInstall", UpdatePerson))
pure val eval_witness_canCompleteInstall = (
  ("syncEnvironment", true, ManagedDeviceOwner, false, false, 1000, "grace-release-pin", UpdateHost),
  ("checkForUpdate", UpdatePerson),
  ("reportCheckResult", 1, true, { versionCode: 1001, signerSha256: "grace-release-pin" }, UpdateHost),
  ("reportDownload", 1, true, UpdateHost),
  ("requestInstall", UpdatePerson),
  ("completeInstall", 1, true, UpdateHost))
pure val eval_witness_sometimesPermissionNeeded = (
  ("checkForUpdate", UpdatePerson),
  ("reportCheckResult", 1, true, { versionCode: 1001, signerSha256: "grace-release-pin" }, UpdateHost),
  ("reportDownload", 1, true, UpdateHost),
  ("requestInstall", UpdatePerson))
pure val eval_witness_canResumeAfterPermission = (
  ("checkForUpdate", UpdatePerson),
  ("reportCheckResult", 1, true, { versionCode: 1001, signerSha256: "grace-release-pin" }, UpdateHost),
  ("reportDownload", 1, true, UpdateHost),
  ("requestInstall", UpdatePerson),
  ("syncEnvironment", true, StandardApk, false, true, 1000, "grace-release-pin", UpdateHost),
  ("resumeAfterPermission", UpdatePerson))
pure def sometimesOsUpdateAvailable(u: UpdateState): bool = u.osImage and u.osStatus == OsUpdateAvailable
pure def sometimesOsReadyToReboot(u: UpdateState): bool = u.osImage and u.osStatus == OsReadyToReboot
```

### Examples cover Grace OS, managed device owner, standalone APK, downgrades and bad signers

```quint
pure val installedVersionValues = Set(1000, 1001)
pure val expectedSignerValues = Set("grace-release-pin")
pure val expectedSignerSha256Values = Set("grace-release-pin")
pure val candidateValues = Set(
  { versionCode: 1001, signerSha256: "grace-release-pin" },
  { versionCode: 1000, signerSha256: "grace-release-pin" },
  { versionCode: 999, signerSha256: "grace-release-pin" },
  { versionCode: 1001, signerSha256: "wrong-signer" }
)
pure val generationValues = Set(0, 1, 2)
```

### Updater native bridge calls use only GraceUpdater and admitted update steps

`GraceUpdaterPlugin` (`GraceUpdater`) exposes all six active launcher and Grace OS update methods through checked `NativeCall` declarations.

```quint
import nativeBridge as NB from "../kinds/nativeBridge"

pure val graceUpdaterGetStatusCall: NB::NativeCall = { plugin: "GraceUpdater", method: "getStatus", does: "syncEnvironment", as: senderName(UpdateHost), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceUpdaterCheckNowCall: NB::NativeCall = { plugin: "GraceUpdater", method: "checkNow", does: "checkForUpdate", as: senderName(UpdatePerson), platforms: Set(NB::Android), permissions: Set(NB::Network), machine: reflected }
pure val graceUpdaterInstallNowCall: NB::NativeCall = { plugin: "GraceUpdater", method: "installNow", does: "requestInstall", as: senderName(UpdatePerson), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceUpdaterOpenPermissionCall: NB::NativeCall = { plugin: "GraceUpdater", method: "openInstallPermissionSettings", does: "", as: "", platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
pure val graceUpdaterCheckOsCall: NB::NativeCall = { plugin: "GraceUpdater", method: "checkOsUpdate", does: "checkOsUpdate", as: senderName(UpdatePerson), platforms: Set(NB::Android), permissions: Set(NB::Network), machine: reflected }
pure val graceUpdaterSetBusyCall: NB::NativeCall = { plugin: "GraceUpdater", method: "setBusy", does: "setBusy", as: senderName(UpdateHost), platforms: Set(NB::Android), permissions: Set(NB::None), machine: reflected }
```
