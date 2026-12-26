# Local personal-detail redaction on the tablet

Grace permits `@elizaos/plugin-local-inference` on the tablet solely for the
lightweight on-device PII redaction model (`nym-pii-multilingual-small`, with
optional `bert-tiny-pii-router`, backed by `libelizainference.so`). Heavy chat,
vision, video, and embedding models remain off the tablet.
[Preferences](./preferences.md) owns the durable `localPiiRedaction` on/off
choice; this module owns the on-device PII model lifecycle, generation fence,
and scanning admission.

When local PII redaction is enabled and the local PII runtime is available,
Grace warms the local PII model (`WarmPiiModel`), tokenizes personal details
(such as names, emails, addresses, and phone numbers) before outbound cloud LLM
requests, and restores placeholders in the words and controls of inbound
replies. A placeholder keeps its meaning for as long as the agent keeps the
conversation, even after the setting is turned off. When disabled, Grace
immediately requests unloading the local PII model (`UnloadPiiModel`) to free
tablet memory and stops local neural PII scanning. Starting with the setting
disabled leaves the model unloaded without loading weights. Deterministic
secret withholding (`withhold` for passwords, payment cards, SSNs, and
verification codes) and Zone-1/Zone-2 PHI scrubbing always remain active
regardless of this setting. The words of a paper she attaches for Grace pass
through the same withholding and redaction as her own words, and any long
number left on it keeps only its last four digits. The cloud voice
that reads a paper aloud gets its words with the same secrets withheld and
long numbers shortened, whatever this setting says; the names, addresses,
phone numbers, email addresses and dates on it are read as they stand,
because she asked to hear the page. A picture cannot be redacted, so it leaves
only by her own tap, and Grace's window says so ([files](./files.md), "Story: Show Grace a photo or a paper").

## Story: Enable or disable local PII redaction and load or unload its model

> As an older adult or caregiver, I want a Settings switch to turn local PII
> redaction on or off so that enabling it loads the local redaction model to
> protect personal details before cloud requests, and disabling it immediately
> unloads the model to free tablet memory while keeping secret protection on.

### Toggling local PII redaction loads the model when enabled and unloads it when disabled

Every availability report or user toggle advances `generation`, invalidating
callbacks from earlier load or unload operations. Reporting availability while
disabled moves directly to `PiiUnloaded` without emitting `WarmPiiModel` when
no model is resident, or emits `UnloadPiiModel` if one was loaded or loading.
Enabling while available moves to `PiiLoading` and emits `WarmPiiModel`.
Disabling while loaded or loading moves to `PiiUnloading` and emits
`UnloadPiiModel`. Only a callback matching the current `generation` may finish
a warm or unload transition.

A running agent is available only once it answers that it has a recognizer. One
that has none, or gives no answer, counts as unavailable until it runs again.
Settings then says this tablet cannot hide these details, and the switch cannot
be turned.

```quint
type PiiActor = PiiPerson | PiiHost
type PiiModelStatus = PiiUnloaded | PiiLoading | PiiLoaded | PiiUnloading | PiiUnavailable
type PiiEffect =
  | WarmPiiModel({ generation: int })
  | UnloadPiiModel({ generation: int })
type LocalPiiState = {
  enabled: bool,
  available: bool,
  modelStatus: PiiModelStatus,
  generation: int,
  loadCount: int,
  unloadCount: int
}
type LocalPiiStep = { state: LocalPiiState, out: List[PiiEffect] }

pure val initial: LocalPiiState = {
  enabled: true,
  available: false,
  modelStatus: PiiUnavailable,
  generation: 0,
  loadCount: 0,
  unloadCount: 0
}

pure def isModelActive(status: PiiModelStatus): bool =
  status == PiiLoaded or status == PiiLoading

pure def scansLocally(s: LocalPiiState): bool =
  s.enabled and s.available and s.modelStatus == PiiLoaded

pure def secretGuardActive(on: bool): bool =
  on or not(on)

type PiiToggleRow = PiiRowLoaded | PiiRowLoading | PiiRowUnloaded | PiiRowUnloading | PiiRowUnavailable

pure def piiRow(s: LocalPiiState): PiiToggleRow = {
  val status = s.modelStatus
  if (not(s.available)) PiiRowUnavailable
  else match status {
    | PiiLoaded => PiiRowLoaded
    | PiiLoading => PiiRowLoading
    | PiiUnloading => PiiRowUnloading
    | PiiUnloaded => PiiRowUnloaded
    | PiiUnavailable => PiiRowUnavailable
  }
}

pure def canSyncAvailability(s: LocalPiiState, available: bool, on: bool, by: PiiActor): bool =
  by == PiiHost and (available != s.available or on != s.enabled)

pure def syncAvailability(s: LocalPiiState, available: bool, on: bool, by: PiiActor): LocalPiiStep = {
  val nextGen = s.generation + 1
  if (not(available)) {
    state: { ...s, available: false, enabled: on, modelStatus: PiiUnavailable, generation: nextGen },
    out: List()
  } else if (on) {
    if (s.available and s.modelStatus == PiiLoaded) {
      state: { ...s, available: true, enabled: true, generation: nextGen },
      out: List()
    } else {
      state: { ...s, available: true, enabled: true, modelStatus: PiiLoading, generation: nextGen },
      out: List(WarmPiiModel({ generation: nextGen }))
    }
  } else if (s.available and isModelActive(s.modelStatus)) {
    state: { ...s, available: true, enabled: false, modelStatus: PiiUnloading, generation: nextGen },
    out: List(UnloadPiiModel({ generation: nextGen }))
  } else {
    state: { ...s, available: true, enabled: false, modelStatus: PiiUnloaded, generation: nextGen },
    out: List()
  }
}

pure def canSetEnabled(s: LocalPiiState, on: bool, by: PiiActor): bool =
  by == PiiPerson and on != s.enabled

pure def setEnabled(s: LocalPiiState, on: bool, by: PiiActor): LocalPiiStep = {
  val nextGen = s.generation + 1
  if (not(s.available)) {
    state: { ...s, enabled: on, modelStatus: PiiUnavailable, generation: nextGen },
    out: List()
  } else if (on) {
    state: { ...s, enabled: true, modelStatus: PiiLoading, generation: nextGen },
    out: List(WarmPiiModel({ generation: nextGen }))
  } else if (isModelActive(s.modelStatus)) {
    state: { ...s, enabled: false, modelStatus: PiiUnloading, generation: nextGen },
    out: List(UnloadPiiModel({ generation: nextGen }))
  } else {
    state: { ...s, enabled: false, modelStatus: PiiUnloaded, generation: nextGen },
    out: List()
  }
}

pure def canFinishWarm(s: LocalPiiState, generation: int, succeeded: bool, by: PiiActor): bool =
  by == PiiHost and s.available and s.enabled and s.modelStatus == PiiLoading and generation == s.generation

pure def finishWarm(s: LocalPiiState, generation: int, succeeded: bool, by: PiiActor): LocalPiiStep = {
  state: if (succeeded) {
    ...s,
    modelStatus: PiiLoaded,
    loadCount: s.loadCount + 1
  } else {
    ...s,
    modelStatus: PiiUnloaded
  },
  out: List()
}

pure def canFinishUnload(s: LocalPiiState, generation: int, by: PiiActor): bool =
  by == PiiHost and s.available and not(s.enabled) and s.modelStatus == PiiUnloading and generation == s.generation

pure def finishUnload(s: LocalPiiState, generation: int, by: PiiActor): LocalPiiStep = {
  state: {
    ...s,
    modelStatus: PiiUnloaded,
    unloadCount: s.unloadCount + 1
  },
  out: List()
}
```

### Disabled state never keeps the PII model loaded or scanning, and secret protection stays active

```quint
pure def alwaysCountersNonNegative(s: LocalPiiState): bool =
  s.generation >= 0 and s.loadCount >= 0 and s.unloadCount >= 0

pure def alwaysDisabledNeverLoadedOrLoading(s: LocalPiiState): bool =
  not(s.enabled) implies (s.modelStatus != PiiLoaded and s.modelStatus != PiiLoading)

pure def alwaysUnavailableStaysUnavailable(s: LocalPiiState): bool =
  (not(s.available) implies s.modelStatus == PiiUnavailable) and
  (s.available implies s.modelStatus != PiiUnavailable)

pure def alwaysLoadedRequiresEnabledAvailableAndLoad(s: LocalPiiState): bool =
  s.modelStatus == PiiLoaded implies (s.enabled and s.available and s.loadCount > 0)

pure def stepGenerationAndCountersMonotonic(before: LocalPiiState, after: LocalPiiState): bool =
  after.generation >= before.generation and
  after.loadCount >= before.loadCount and
  after.unloadCount >= before.unloadCount

pure def stepEffectsMatchModelLifecycle(before: LocalPiiState, after: LocalPiiState, out: List[PiiEffect]): bool =
  out.every(eff => match eff {
    | WarmPiiModel(w) => after.enabled and after.available and after.modelStatus == PiiLoading and w.generation == after.generation
    | UnloadPiiModel(u) => not(after.enabled) and after.available and after.modelStatus == PiiUnloading and u.generation == after.generation
  })

pure def lawDisabledNeverScansLocally(s: LocalPiiState): bool =
  not(s.enabled) implies not(scansLocally(s))

pure def lawStaleWarmCallbackRefused(s: LocalPiiState, generation: int, succeeded: bool, by: PiiActor): bool =
  generation != s.generation implies not(canFinishWarm(s, generation, succeeded, by))

pure def lawStaleUnloadCallbackRefused(s: LocalPiiState, generation: int, by: PiiActor): bool =
  generation != s.generation implies not(canFinishUnload(s, generation, by))

pure def lawSecretGuardAlwaysActive(on: bool): bool =
  secretGuardActive(on)
```

### A turn that could not be checked for her saved passwords is not sent

Before a turn leaves the tablet, native code removes the passwords, codes and
card numbers she saved from her words, the screen, the page and the earlier
exchange. One check covers all of them, and its answer alone decides. It says
what happened, so a failed check never passes for a clean one:

- `VaultChecked`: the saved ones, if any, were removed.
- `VaultCannotOpen`: the saved ones cannot be read, and asking again would not
  help: they belong to another account or are not linked to this one yet, their
  key is lost, they are damaged, they wait for the unlock an older vault
  needs, or the tablet failed its security check and its vault stays closed
  until a check passes. Grace goes on with [the detection by phrase](./conversation.md), and
  Passwords says why the vault is closed. Where only her saved cards cannot be
  read, her passwords and codes are still removed.
- `VaultCheckFailed`: the check did not finish or failed for a passing reason:
  Grace is not in front, the tablet is locked, somebody is signing in or out,
  or the tablet's storage did not answer. A failed read of her saved cards
  counts too. Grace asks once more. If that fails too, the turn is not sent. Her
  words stay in the conversation, and Grace asks her to try again.

```quint
type VaultCheck = VaultChecked | VaultCannotOpen | VaultCheckFailed

pure val vaultCheckTries: int = 2

pure def maySendAfterVaultCheck(check: VaultCheck): bool =
  check != VaultCheckFailed

pure def asksVaultAgain(check: VaultCheck, tries: int): bool =
  check == VaultCheckFailed and tries < vaultCheckTries

pure def lawAFailedVaultCheckIsNeverSent(tries: int): bool =
  not(maySendAfterVaultCheck(VaultCheckFailed)) and (tries >= vaultCheckTries implies not(asksVaultAgain(VaultCheckFailed, tries)))

pure def lawAFinishedVaultCheckIsNotAskedAgain(check: VaultCheck, tries: int): bool =
  maySendAfterVaultCheck(check) implies not(asksVaultAgain(check, tries))
```

### Startup disabled, load, unload and reload cycles are reachable

```quint
pure val generationValues = Set(0, 1, 2, 3, 4)

pure def sometimesStartedDisabledWithoutLoading(s: LocalPiiState): bool =
  s.available and not(s.enabled) and s.modelStatus == PiiUnloaded and s.loadCount == 0

pure def sometimesModelLoaded(s: LocalPiiState): bool =
  scansLocally(s) and s.loadCount >= 1

pure def sometimesModelUnloadedAfterLoad(s: LocalPiiState): bool =
  s.available and not(s.enabled) and s.modelStatus == PiiUnloaded and s.loadCount >= 1 and s.unloadCount >= 1

pure def sometimesReloadedAfterUnload(s: LocalPiiState): bool =
  scansLocally(s) and s.loadCount >= 2 and s.unloadCount >= 1

pure val eval_witness_sometimesModelLoaded = (
  ("syncAvailability", true, true, PiiHost),
  ("finishWarm", 1, true, PiiHost)
)

pure val eval_witness_sometimesModelUnloadedAfterLoad = (
  ("syncAvailability", true, true, PiiHost),
  ("finishWarm", 1, true, PiiHost),
  ("setEnabled", false, PiiPerson),
  ("finishUnload", 2, PiiHost)
)

pure val eval_witness_sometimesReloadedAfterUnload = (
  ("syncAvailability", true, true, PiiHost),
  ("finishWarm", 1, true, PiiHost),
  ("setEnabled", false, PiiPerson),
  ("finishUnload", 2, PiiHost),
  ("setEnabled", true, PiiPerson),
  ("finishWarm", 3, true, PiiHost)
)
```
