# Wake Grace by voice

The Android tablet recognizes “Hey Grace” locally. It is on out of the box,
with no setup step, once the tablet grants microphone access; a managed tablet
grants it, and Voice Settings asks for it otherwise. [Preferences](./preferences.md)
owns the durable on/off choice. This module owns one wake interaction and its
timers. [Workspace](./workspace.md) joins it to the device and conversation.

The detector runs while Grace is in the foreground, including on Grace’s own
sleep screen, while the tablet has enough charge. It stops when Android
turns off the display, Grace leaves the foreground or the tablet starts
[saving power](./shell.md). Pre-trigger audio stays in the detector's memory and never goes to
Grace Cloud. The host suspends the detector during Grace and device playback,
active conversation capture and private views, checks microphone access and
binds detections to the current interaction. Speech after a wake enters
Grace's cloud speech service, as Talk does. Turning the
setting off stops the detector while preference persistence is pending.

## Story: Call Grace from any app or while the screen sleeps

> As a user, I want to say “Hey Grace” when enabled, see Grace listening, and
> return to what I was doing if I say nothing else.

### Only a current human wake detection can start the interaction

Detection while asleep wakes the screen. On Home, Grace opens expanded; over an
app it opens compact; an already visible window keeps its size. A short chime
uses device volume/mute. The transcript and unsent draft remain intact. Existing
website work is paused and old authorization invalidated before listening.
Touching the sleep screen wakes it without opening Grace or starting a cloud
speech exchange.
The native host reports unavailable detection instead of pretending it works.
When Grace cannot answer, the [workspace](./workspace.md) gives the
`ExplainUnavailable` signal in place of the chime and starts no wake
interaction; this module never emits it.
While set-up shows, the wake detector is not armed: set-up's own on-device
listening hears "Hey Grace" on Working together, and the detector would
take the microphone from it. A wake on a tablet with no Grace account opens
Grace and says plainly that she cannot talk until her account is set up,
and that she can type or finish it in Settings; it never says Grace's voice
service is unreachable.

```quint
type WakeActor = WakeUser | WakeHost
type WakePhase = Dormant | AwaitingSpeech | SilenceNotice
type PriorWindow = WasClosed | WasCompact | WasExpanded
type WakeSource = HumanWake | GracePlayback | OtherPlayback
type WakeContext = { enabled: bool, permitted: bool, available: bool, ready: bool, source: WakeSource }
type WakeDetection = { generation: int, now: int, conversationVersion: int, prior: PriorWindow, context: WakeContext }
type Wake = { phase: WakePhase, generation: int, conversationVersion: int, deadline: int, prior: PriorWindow }
type WakeSignal = WakeChime | ExplainSilence | ExplainUnavailable | ReturnToPriorWindow
type WakeResult = { state: Wake, out: List[WakeSignal] }
pure val initial: Wake = { phase: Dormant, generation: 0, conversationVersion: 0, deadline: 0, prior: WasClosed }
pure def permittedWake(context: WakeContext): bool =
  context.enabled and context.permitted and context.available and context.ready and context.source == HumanWake
pure def canDetect(w: Wake, detection: WakeDetection, by: WakeActor): bool =
  by == WakeHost and detection.generation == w.generation and detection.now >= 0 and
  detection.conversationVersion >= 0 and permittedWake(detection.context)
pure def detect(w: Wake, detection: WakeDetection, by: WakeActor): WakeResult = {
  state: { phase: AwaitingSpeech, generation: w.generation + 1,
    conversationVersion: detection.conversationVersion, deadline: detection.now + 8000, prior: detection.prior },
  out: List(WakeChime)
}
pure def alwaysWakeCounters(w: Wake): bool =
  w.generation >= 0 and w.conversationVersion >= 0 and w.deadline >= 0
pure def alwaysActiveWakeHasDeadline(w: Wake): bool =
  w.phase != Dormant implies w.deadline >= 8000 and w.generation > 0
pure def lawPlaybackNeverWakes(context: WakeContext): bool =
  context.source != HumanWake implies not(permittedWake(context))
pure def lawDisabledNeverWakes(context: WakeContext): bool =
  not(context.enabled) implies not(permittedWake(context))
pure def sometimesAwaitingSpeech(w: Wake): bool = w.phase == AwaitingSpeech
```

### Silence uses the current timer and cannot close a later conversation

The host waits up to twenty seconds for the speech service. Once capture is ready
and the chime finishes, the person has eight seconds to start speaking. After
eight seconds of silence, capture stops and Grace explains that she did not hear anything. That explanation may be spoken only when output is
enabled; it does not restart capture. After another eight seconds, a window
opened by the wake phrase closes; a previously visible window returns to its
prior size. No response, consent or task completion is inferred from silence.
Any new input, Talk, Type, navigation, settings change or lifecycle change
invalidates these timers. A timer never controls a newer conversation version.

```quint
type WakeTimer = { generation: int, conversationVersion: int, startedAt: int, now: int }
pure def canNoSpeech(w: Wake, timer: WakeTimer, by: WakeActor): bool =
  by == WakeHost and w.phase == AwaitingSpeech and timer.generation == w.generation and
  timer.conversationVersion == w.conversationVersion and timer.startedAt + 8000 >= w.deadline and timer.now >= timer.startedAt + 8000
pure def noSpeech(w: Wake, timer: WakeTimer, by: WakeActor): WakeResult = {
  state: { ...w, phase: SilenceNotice, conversationVersion: timer.conversationVersion + 1,
    deadline: timer.now + 8000 }, out: List(ExplainSilence)
}
pure def canReturnAfterSilence(w: Wake, timer: WakeTimer, by: WakeActor): bool =
  by == WakeHost and w.phase == SilenceNotice and timer.generation == w.generation and
  timer.conversationVersion == w.conversationVersion and timer.startedAt + 8000 == w.deadline and timer.now >= w.deadline
pure def returnAfterSilence(w: Wake, timer: WakeTimer, by: WakeActor): WakeResult = {
  state: { ...w, phase: Dormant, generation: w.generation + 1 }, out: List(ReturnToPriorWindow)
}
pure def cancel(w: Wake, by: WakeActor): Wake =
  { ...w, phase: Dormant, generation: w.generation + 1 }
pure def stepGenerationNeverRegresses(before: Wake, after: Wake): bool = after.generation >= before.generation
pure def lawOldTimerCannotClose(w: Wake, timer: WakeTimer, by: WakeActor): bool =
  timer.generation != w.generation implies not(canReturnAfterSilence(w, timer, by))
pure def sometimesSilenceNotice(w: Wake): bool = w.phase == SilenceNotice
pure def sometimesWakeFinished(w: Wake): bool = w.phase == Dormant and w.generation > 1
```

### Settings and the sleep screen say when wake detection is unavailable

The saved choice turns detection on or off. Settings shows unavailable when
the tablet has no detector and offers microphone permission when needed.
While saving power, Settings explains the temporary pause. The switch still
reflects the person's choice. The sleep screen offers the wake phrase only
when armed. Otherwise it says to touch the screen.

On low battery, cancel ordinary wake capture and ignore late detections.
Keep the person's microphone permission, manual Talk and any active
conversation. During screen sharing only the local stop command can be
recognized by the idle microphone. Recovery may arm a fresh detection only
if the current settings and microphone permission allow one.

```quint
type WakeRow = WakeOn | WakeOff | WakeUnavailable
pure def mayArmWake(chosen: bool, available: bool, permitted: bool, saving: bool): bool =
  chosen and available and permitted and not(saving)
pure def lawPowerSavingNeverArmsWake(chosen: bool, available: bool, permitted: bool): bool =
  not(mayArmWake(chosen, available, permitted, true)) and
  (mayArmWake(chosen, available, permitted, false) iff (chosen and available and permitted))
pure def wakeRow(chosen: bool, available: bool): WakeRow =
  if (not(available)) WakeUnavailable else if (chosen) WakeOn else WakeOff
pure def sleepHint(chosen: bool, available: bool): str =
  if (wakeRow(chosen, available) == WakeOn) "Say “Hey Grace”, or touch the screen" else "Touch the screen to wake it"
pure def lawUnavailableNeverWakes(context: WakeContext): bool =
  not(context.available) implies
    not(permittedWake(context)) and wakeRow(context.enabled, context.available) == WakeUnavailable
```

### A busy microphone or a loading detector is temporary, and Grace tries again

The detector takes a moment to load when Grace starts or the battery
recovers. Settings then says it is getting ready, never that the tablet does
not have it. Another app can hold the microphone when Grace starts to listen
for her name. Grace tries again after five seconds and waits five seconds
longer after each failure, twelve times at most. Settings says that she can't
use the microphone right now. Coming back to Grace or a change in power
saving starts the tries over. Only a tablet without a microphone or whose
detector cannot start says it is not available. The switch keeps the person's
choice throughout, and nothing is armed until the detector is available.

```quint
pure val wakeRetryMs: int = 5000
pure val wakeRetryLimit: int = 12
pure def retriesWake(failures: int): bool = failures >= 1 and failures <= wakeRetryLimit
pure def wakeRetryDelayMs(failures: int): int = if (retriesWake(failures)) failures * wakeRetryMs else 0
pure def lawWakeRetriesGrowAndEnd(failures: int): bool =
  (failures > wakeRetryLimit implies not(retriesWake(failures))) and
  ((retriesWake(failures) and retriesWake(failures + 1)) implies
    wakeRetryDelayMs(failures + 1) > wakeRetryDelayMs(failures))
pure val failuresValues = Set(0, 1, 2, 11, 12, 13)
type WakeNotice = NoWakeNotice | WakeLoading | WakeMicrophoneBusy | WakeNotOnThisTablet
pure def wakeNotice(available: bool, loading: bool, busy: bool): WakeNotice =
  if (available) NoWakeNotice else if (loading) WakeLoading else if (busy) WakeMicrophoneBusy else WakeNotOnThisTablet
pure def lawOnlyAMissingDetectorIsNotOnThisTablet(available: bool, loading: bool, busy: bool): bool =
  wakeNotice(available, loading, busy) == WakeNotOnThisTablet iff not(available or loading or busy)
```

### A due reminder, a ringing call or the car at the door wakes the sleeping screen, dimmed at night for a reminder

Besides a touch and the wake phrase, three things wake Grace's sleep screen
by themselves, into their own sheet or call screen
([notices](./notices.md)): a reminder that comes due, an incoming call and
"Your car is here". Between 9 pm and 7 am a reminder wakes the screen at the
dimmed night brightness; a call and the car wake it at the usual brightness,
since each needs her now. Nothing else, no appointment heads-up and no
notice, wakes the screen. Waking this way opens neither Grace nor her
microphone.

When a managed tablet's alarm turns the display on at night
([notices](./notices.md)), Grace's window opens at the night brightness of
her [preferences](./preferences.md), even if she turned night dimming off. Her
first touch brings the usual brightness back. The display itself can come on
at its earlier brightness for a moment, before Grace's window shows. If
Grace had to start from nothing, the tablet's own brightness stays until her
preferences are read.

```quint
type ScreenWaker = TouchToWake | SpokenWake | DueReminderWake | IncomingCallWake | CarHereWake | NoticeWake
type WakeBrightness = UsualBrightness | DimmedBrightness | StaysAsleep
pure val nightStartsHour: int = 21
pure val nightEndsHour: int = 7
pure def atNight(hourOfDay: int): bool = hourOfDay >= nightStartsHour or hourOfDay < nightEndsHour
pure def wakesTo(waker: ScreenWaker, hourOfDay: int): WakeBrightness =
  if (waker == NoticeWake) StaysAsleep
  else if (waker == DueReminderWake and atNight(hourOfDay)) DimmedBrightness
  else UsualBrightness
pure def lawOnlyAReminderIsDimmedAndNoNoticeWakes(waker: ScreenWaker, hourOfDay: int): bool =
  (wakesTo(waker, hourOfDay) == StaysAsleep iff waker == NoticeWake) and
  (wakesTo(waker, hourOfDay) == DimmedBrightness iff (waker == DueReminderWake and atNight(hourOfDay)))
pure val hourOfDayValues = Set(6, 7, 12, 20, 21, 23)
```

### A wake is valid when it meets every rule above

The [workspace](./workspace.md) requires `validWake` of its wake, the conjunction of every `always` rule of this spec, rather than repeating them. Whoever adds an `always` rule here adds it to this conjunction too.

```quint
pure def validWake(w: Wake): bool = alwaysWakeCounters(w) and alwaysActiveWakeHasDeadline(w)
```

### Examples cover enabled, disabled, playback and expired callbacks

```quint
pure val availableContext: WakeContext = { enabled: true, permitted: true, available: true, ready: true, source: HumanWake }
pure val contextValues = Set(availableContext, { ...availableContext, enabled: false },
  { ...availableContext, permitted: false }, { ...availableContext, available: false },
  { ...availableContext, ready: false }, { ...availableContext, source: GracePlayback },
  { ...availableContext, source: OtherPlayback })
pure val exampleDetection: WakeDetection = { generation: 0, now: 0, conversationVersion: 1, prior: WasClosed, context: availableContext }
pure val detectionValues = Set(exampleDetection, { ...exampleDetection, generation: 1, prior: WasExpanded },
  { ...exampleDetection, context: { ...availableContext, enabled: false } })
pure val timerValues = Set({ generation: 1, conversationVersion: 1, startedAt: 0, now: 8000 },
  { generation: 1, conversationVersion: 1, startedAt: 8000, now: 16000 },
  { generation: 1, conversationVersion: 2, startedAt: 8000, now: 16000 },
  { generation: 0, conversationVersion: 1, startedAt: 8000, now: 16000 })
```

### Wake native bridge calls use only GraceWake and admitted wake steps

```quint
import nativeBridge.* from "../kinds/nativeBridge"
pure val graceWakeStatusCall: NativeCall = { plugin: "GraceWake", method: "status", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceWakeRequestPermissionCall: NativeCall = { plugin: "GraceWake", method: "requestPermission", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceWakeConfigureCall: NativeCall = { plugin: "GraceWake", method: "configure", does: "detect", as: senderName(WakeHost), platforms: Set(Android), permissions: Set(None), machine: reflected }
pure val graceWakeChimeCall: NativeCall = { plugin: "GraceWake", method: "chime", does: "", as: "", platforms: Set(Android), permissions: Set(None), machine: reflected }
```
