// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import {
  Alert,
  Avatar,
  Button,
  Input,
  RemoteMirrorFrame,
  SegmentedControl,
  SignalBadge,
  StopSafeZonePill,
  type RemoteMirrorMode,
  type RemoteMirrorPhase,
  type RemotePointerCoord,
  type SegmentedOption,
} from "@repo/ui";
import { Hand, Mic, MicOff, Monitor, PhoneIncoming, PhoneOff, UserPlus, Video, VideoOff, X } from "lucide-react";
import { useState, useSyncExternalStore, type KeyboardEvent, type WheelEvent } from "react";
import {
  callButtonWords,
  controlPillWords,
  mirrorSaysPrivate,
  showsCallAndScreenControlUi,
  showsFacesScreenSwitch,
} from "../../gen/companion.ts";
import {
  addButtonShows,
  canAskScreen,
  canCancelCall,
  canDeclineCall,
  canInvitePerson,
  canLeaveCall,
  canRingAnyway,
  canStopSeeing,
  canWithdrawAsk,
  outgoingRingWords,
  seniorId,
  type Call,
} from "../../gen/shared__calling.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import { resolveMemberId } from "../companionTypes.ts";
import {
  mediaStreamRef,
  readCallMedia,
  subscribeCallMedia,
  type CallMediaSnapshot,
  type RemoteCallParticipant,
} from "../livekitMedia.ts";
import {
  useActionFeedback,
  useCallingSelector,
  useCallMediaState,
  useCareCircleSelector,
  useSeniorLabel,
  useSession,
} from "../useCompanion.ts";

const selectCall = (call: Call) => call;
const selectCircle = (circle: CareCircle) => circle;

const CALL_VIEW_OPTIONS: SegmentedOption[] = [
  { value: "faces", label: "Faces" },
  { value: "screen", label: "Screen" },
];

function mirrorPhaseOf(call: Call): RemoteMirrorPhase {
  switch (call.sharePhase) {
    case "Sharing":
      return "Live";
    case "ShareCountdown":
      return "Countdown";
    case "ShareAsked":
      return "Requested";
    case "NotSharing":
      return "Idle";
  }
}

function participantName(identity: string, circle: CareCircle, nameForHer: string): string {
  return identity === seniorId ? nameForHer : personOf(circle, identity).name || identity;
}

function participantPhoto(identity: string, circle: CareCircle): string | undefined {
  const { photo } = personOf(circle, identity);
  return photo.tag === "PhotoRef" && photo.hash.startsWith("http") ? photo.hash : undefined;
}

function RemoteTile({
  participant,
  name,
  photo,
}: {
  readonly participant: RemoteCallParticipant;
  readonly name: string;
  readonly photo: string | undefined;
}) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-tile bg-sleep" data-call-tile={participant.identity}>
      {participant.video ? (
        <video
          aria-label={`${name}'s video`}
          autoPlay
          muted
          playsInline
          className="size-full object-cover"
          ref={mediaStreamRef(participant.video)}
        />
      ) : (
        <div className="flex size-full items-center justify-center">
          <Avatar name={name} src={photo} aria-label={`${name}'s camera is off`} />
        </div>
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-sleep/80 px-2.5 py-0.5 text-detail font-bold text-sleep-ink">
        {name}
      </span>
    </div>
  );
}

function CallFacesStage({
  call,
  circle,
  me,
  nameForHer,
  isIncomingForMe,
  micMuted,
  camOff,
  busy,
  livekit,
  media,
  addablePeople,
  addPickerOpen,
  onToggleAddPicker,
  run,
}: {
  readonly call: Call;
  readonly circle: CareCircle;
  readonly me: string;
  readonly nameForHer: string;
  readonly isIncomingForMe: boolean;
  readonly micMuted: boolean;
  readonly camOff: boolean;
  readonly busy: boolean;
  readonly livekit: ReturnType<typeof useCallMediaState>["livekit"];
  readonly media: CallMediaSnapshot;
  readonly addablePeople: readonly string[];
  readonly addPickerOpen: boolean;
  readonly onToggleAddPicker: () => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const tiles = media.participants;
  return (
    <div className="flex flex-1 flex-col gap-3 rounded-card border border-border/30 bg-card p-5 text-foreground shadow-float">
      <div className="relative w-full">
        <div className={tiles.length > 1 ? "grid grid-cols-2 gap-2" : "grid grid-cols-1 gap-2"} data-call-tiles={tiles.length}>
          {tiles.length === 0 ? (
            <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-tile bg-sleep">
              <Avatar name={nameForHer} src={participantPhoto(seniorId, circle)} />
            </div>
          ) : (
            tiles.map((participant) => (
              <RemoteTile
                key={participant.identity}
                participant={participant}
                name={participantName(participant.identity, circle, nameForHer)}
                photo={participantPhoto(participant.identity, circle)}
              />
            ))
          )}
        </div>
        <video
          aria-label="Your video preview"
          autoPlay
          muted
          playsInline
          hidden={camOff}
          className="absolute right-3 bottom-3 h-24 w-32 rounded-tile border border-border/40 bg-panel object-cover shadow-float"
          ref={media.localVideo ? mediaStreamRef(media.localVideo) : undefined}
        />
      </div>
      <p className="m-0 text-control font-bold text-foreground">
        {call.phase === "Live"
          ? `On a video call with ${nameForHer}`
          : isIncomingForMe
            ? `${nameForHer} is calling`
            : `${outgoingRingWords(call)} ${nameForHer}`}
      </p>
      <p className="m-0 text-detail text-muted-foreground">
        {call.joined.length} in call{micMuted ? " · Muted" : ""}{camOff ? " · Camera off" : ""}
        {livekit ? ` · Room ${livekit.roomName}` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {call.phase === "Live" && call.sharePhase === "NotSharing" && canAskScreen(call, me, "Phone") ? (
          <Button
            variant="outline"
            size="md"
            disabled={busy}
            className="min-h-12 rounded-full text-control font-bold"
            onClick={() => void run((shell) => shell.askToSeeScreen())}
          >
            <Monitor aria-hidden size={18} />
            Ask to see screen
          </Button>
        ) : null}
        {addButtonShows(call) && addablePeople.length > 0 ? (
          <Button
            variant="outline"
            size="md"
            disabled={busy}
            className="min-h-12 rounded-full text-control font-bold"
            onClick={onToggleAddPicker}
          >
            <UserPlus aria-hidden size={18} />
            Add someone
          </Button>
        ) : null}
      </div>
      {addPickerOpen && addablePeople.length > 0 ? (
        <div className="flex flex-wrap gap-2 rounded-tile bg-surface-subtle p-3">
          {addablePeople.map((personId) => {
            const displayName = personOf(circle, personId).name || personId;
            return (
              <Button
                key={personId}
                variant="outline"
                size="sm"
                disabled={busy}
                className="min-h-11 rounded-full"
                onClick={() => {
                  onToggleAddPicker();
                  void run((shell) => shell.invitePersonToCall(personId));
                }}
              >
                Add {displayName}
              </Button>
            );
          })}
        </div>
      ) : null}
      {call.sharePhase === "ShareAsked" || call.sharePhase === "ShareCountdown" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-info-soft px-4 py-3 text-detail text-info">
          <span>
            {call.sharePhase === "ShareCountdown"
              ? `Screen sharing starts in ${call.countdownLeft} s`
              : `Waiting for ${nameForHer} to share her screen`}
          </span>
          {call.sharePhase === "ShareAsked" && canWithdrawAsk(call, me, "Phone") ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              className="min-h-11 rounded-full bg-card text-foreground"
              onClick={() => void run((shell) => shell.withdrawScreenAsk())}
            >
              <X aria-hidden size={16} />
              Withdraw
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CallControlsBar({
  call,
  me,
  isIncomingForMe,
  micMuted,
  camOff,
  endWords,
  busy,
  onEndOrLeave,
  onCancel,
  onDecline,
  run,
}: {
  readonly call: Call;
  readonly me: string;
  readonly isIncomingForMe: boolean;
  readonly micMuted: boolean;
  readonly camOff: boolean;
  readonly endWords: string;
  readonly busy: boolean;
  readonly onEndOrLeave: () => void;
  readonly onCancel: () => void;
  readonly onDecline: () => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
      {isIncomingForMe ? (
        <Button
          variant="prominent"
          size="md"
          disabled={busy}
          className="min-h-12 rounded-full px-6 text-control font-bold"
          onClick={() => void run((shell) => shell.answerIncomingCall())}
        >
          <PhoneIncoming aria-hidden size={18} />
          Answer
        </Button>
      ) : null}
      <Button
        variant="outline"
        size="md"
        disabled={busy}
        className="min-h-12 rounded-full bg-card text-control font-bold text-foreground"
        onClick={() => void run((shell) => shell.setCallMic(micMuted))}
      >
        {micMuted ? <MicOff aria-hidden size={18} /> : <Mic aria-hidden size={18} />}
        {micMuted ? "Unmute" : "Mute"}
      </Button>
      <Button
        variant="outline"
        size="md"
        disabled={busy}
        className="min-h-12 rounded-full bg-card text-control font-bold text-foreground"
        onClick={() => void run((shell) => shell.setCallCamera(camOff))}
      >
        {camOff ? <VideoOff aria-hidden size={18} /> : <Video aria-hidden size={18} />}
        {camOff ? "Camera on" : "Camera off"}
      </Button>
      {canLeaveCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="md"
          disabled={busy}
          className="min-h-12 rounded-full px-6 text-control font-bold"
          onClick={onEndOrLeave}
        >
          <PhoneOff aria-hidden size={18} />
          {endWords}
        </Button>
      ) : canCancelCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="md"
          disabled={busy}
          className="min-h-12 rounded-full px-6 text-control font-bold"
          onClick={onCancel}
        >
          <PhoneOff aria-hidden size={18} />
          End
        </Button>
      ) : canDeclineCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="md"
          disabled={busy}
          className="min-h-12 rounded-full px-6 text-control font-bold"
          onClick={onDecline}
        >
          <PhoneOff aria-hidden size={18} />
          Decline
        </Button>
      ) : null}
    </div>
  );
}

function MinimizedCallBar({
  call,
  me,
  nameForHer,
  canStopShare,
  busy,
  endWords,
  onExpand,
  onStopSharing,
  onEndOrLeave,
}: {
  readonly call: Call;
  readonly me: string;
  readonly nameForHer: string;
  readonly canStopShare: boolean;
  readonly busy: boolean;
  readonly endWords: string;
  readonly onExpand: () => void;
  readonly onStopSharing: () => void;
  readonly onEndOrLeave: () => void;
}) {
  return (
    <div
      role="region"
      aria-label="Active call bar"
      className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 shadow-float"
    >
      <button
        type="button"
        className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent text-left text-control font-bold text-foreground"
        onClick={onExpand}
      >
        <SignalBadge tone="signal" size="sm" dot>
          {call.phase === "Live" ? "Live" : outgoingRingWords(call)}
        </SignalBadge>
        <span>Call with {nameForHer}</span>
      </button>
      {canStopShare ? (
        <StopSafeZonePill
          size="compact"
          kind="stop-sharing"
          label="Stop sharing"
          onClick={onStopSharing}
        />
      ) : null}
      {canLeaveCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full font-bold"
          onClick={onEndOrLeave}
        >
          {endWords}
        </Button>
      ) : null}
    </div>
  );
}

function RemoteCallAudio({
  participants,
  circle,
  nameForHer,
}: {
  readonly participants: readonly RemoteCallParticipant[];
  readonly circle: CareCircle;
  readonly nameForHer: string;
}) {
  return (
    <>
      {participants.map((participant) =>
        participant.audio ? (
          <audio
            key={participant.identity}
            aria-label={`Audio from ${participantName(participant.identity, circle, nameForHer)}`}
            autoPlay
            ref={mediaStreamRef(participant.audio)}
          />
        ) : null,
      )}
    </>
  );
}

function CallScreenMirrorStage({
  call,
  me,
  nameForHer,
  isPrivate,
  mirrorMode,
  activePointer,
  pillWords,
  busy,
  screenShare,
  onPointerPlace,
  onTakeoverTap,
  onScroll,
  onType,
  run,
}: {
  readonly call: Call;
  readonly me: string;
  readonly nameForHer: string;
  readonly isPrivate: boolean;
  readonly mirrorMode: RemoteMirrorMode;
  readonly activePointer: RemotePointerCoord | undefined;
  readonly pillWords: string;
  readonly busy: boolean;
  readonly screenShare: MediaStream | null;
  readonly onPointerPlace: (coord: RemotePointerCoord) => void;
  readonly onTakeoverTap: (coord: RemotePointerCoord) => void;
  readonly onScroll: (dx: number, dy: number) => void;
  readonly onType: (text: string) => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  const [draftText, setDraftText] = useState("");
  const controlling = mirrorMode === "ActiveTakeover" && !isPrivate;
  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!controlling || busy || (event.deltaX === 0 && event.deltaY === 0)) return;
    onScroll(Math.round(event.deltaX), Math.round(event.deltaY));
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (!controlling || event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    onType(event.key);
  };
  const submitDraftText = () => {
    if (!controlling || busy || draftText === "") return;
    onType(draftText);
    setDraftText("");
  };
  return (
    <div className="flex flex-col gap-3" data-screen-control={controlling ? "takeover" : "view"} onWheel={handleWheel} onKeyDown={handleKeyDown}>
      {isPrivate ? (
        <Alert variant="info">{nameForHer} is on a private screen</Alert>
      ) : null}
      <RemoteMirrorFrame
        mode={mirrorMode}
        phase={mirrorPhaseOf(call)}
        protectedSurface={isPrivate}
        seniorName={nameForHer}
        countdownSec={call.countdownLeft}
        pointer={activePointer}
        preview={
          screenShare ? (
            <video
              aria-label={`${nameForHer}'s shared screen`}
              autoPlay
              muted
              playsInline
              className="block aspect-[auto_16/10] h-auto w-full"
              ref={mediaStreamRef(screenShare)}
            />
          ) : undefined
        }
        sidebandSummary={
          call.controller === me
            ? "You have control of her screen"
            : "Tap anywhere to point for her"
        }
        onPointerPlace={onPointerPlace}
        onTakeoverTap={onTakeoverTap}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {pillWords !== "" ? (
              <Button
                variant={pillWords === "Give back control" ? "outline" : "prominent"}
                size="sm"
                disabled={busy}
                className="min-h-12 rounded-full text-control font-bold"
                onClick={() => {
                  if (pillWords === "Give back control") {
                    void run((shell) => shell.giveBackScreenControl());
                  } else {
                    void run((shell) => shell.takeScreenControl());
                  }
                }}
              >
                <Hand aria-hidden size={18} />
                {pillWords}
              </Button>
            ) : (
              <span />
            )}
            {controlling ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full"
                  onClick={() => onScroll(0, -180)}
                >
                  Scroll up
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  className="min-h-11 rounded-full"
                  onClick={() => onScroll(0, 180)}
                >
                  Scroll down
                </Button>
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitDraftText();
                  }}
                >
                  <Input
                    type="text"
                    aria-label={`Type on ${nameForHer}'s screen`}
                    value={draftText}
                    disabled={busy}
                    placeholder="Type for her"
                    className="min-h-11 rounded-full text-detail"
                    onChange={(event) => setDraftText(event.currentTarget.value)}
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={busy || draftText === ""}
                    className="min-h-11 rounded-full"
                  >
                    Send
                  </Button>
                </form>
              </div>
            ) : null}
          </div>
        }
      />
    </div>
  );
}

export function CallOverlay({
  minimized: externalMinimized,
  onMinimizedChange,
}: {
  readonly minimized?: boolean;
  readonly onMinimizedChange?: (minimized: boolean) => void;
} = {}) {
  const session = useSession();
  const call = useCallingSelector(selectCall);
  const circle = useCareCircleSelector(selectCircle);
  const callMedia = useCallMediaState();
  const seniorLabel = useSeniorLabel();
  const { error, busy, run } = useActionFeedback();
  const [localMinimized, setLocalMinimized] = useState(false);
  const [viewModeState, setViewModeState] = useState<{ readonly callId: number; readonly mode: "faces" | "screen" }>({
    callId: 0,
    mode: "faces",
  });
  const [pointerState, setPointerState] = useState<{ readonly callId: number; readonly coord: RemotePointerCoord | undefined }>({
    callId: 0,
    coord: undefined,
  });
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const media = useSyncExternalStore(subscribeCallMedia, readCallMedia, readCallMedia);

  if (session.kind !== "Connected") return null;
  if (!showsCallAndScreenControlUi(call)) return null;
  if (call.phase !== "Ringing" && call.phase !== "Live") return null;

  const minimized = externalMinimized ?? localMinimized;
  const setMinimized = (next: boolean) => {
    setLocalMinimized(next);
    onMinimizedChange?.(next);
  };

  const me = resolveMemberId(session, circle);
  const nameForHer = seniorLabel || "Her";
  const showSwitch = showsFacesScreenSwitch(call, me);
  const isPrivate = mirrorSaysPrivate(call);
  const activeView = showSwitch && viewModeState.callId === call.callId ? viewModeState.mode : "faces";
  const activePointer =
    showSwitch && !isPrivate && pointerState.callId === call.callId ? pointerState.coord : undefined;
  const pillWords = controlPillWords(call, me);
  const micMuted = call.micOff.includes(me);
  const camOff = call.camOff.includes(me);
  const endWords = callButtonWords(call, me);
  const canStopShare = canStopSeeing(call, me, "Phone");
  const isIncomingForMe =
    (call.phase === "Ringing" || call.phase === "Live") &&
    call.people.includes(me) &&
    !call.joined.includes(me) &&
    call.caller !== me;
  const mirrorMode: RemoteMirrorMode =
    call.controller === me ? "ActiveTakeover" : showSwitch ? "CoPilotPointer" : "ViewOnly";

  const handleEndOrLeave = () => {
    setViewModeState({ callId: 0, mode: "faces" });
    setPointerState({ callId: 0, coord: undefined });
    setMinimized(false);
    void run((shell) => shell.leaveOrEndCall());
  };

  const handleCancel = () => {
    setViewModeState({ callId: 0, mode: "faces" });
    setPointerState({ callId: 0, coord: undefined });
    setMinimized(false);
    void run((shell) => shell.cancelOutgoingCall());
  };

  const handleDecline = () => {
    setViewModeState({ callId: 0, mode: "faces" });
    setPointerState({ callId: 0, coord: undefined });
    setMinimized(false);
    void run((shell) => shell.declineIncomingCall());
  };

  const addablePeople = call.callable.filter(
    (personId) => !call.people.includes(personId) && canInvitePerson(call, me, personId, "Phone"),
  );

  const releaseControlIfHeld = () => {
    if (call.controller === me) {
      void run((shell) => shell.giveBackScreenControl());
    }
  };

  const handleMinimize = () => {
    releaseControlIfHeld();
    setMinimized(true);
  };

  const handleViewChange = (next: string) => {
    if (next !== "faces" && next !== "screen") return;
    if (next === "faces") releaseControlIfHeld();
    setViewModeState({ callId: call.callId, mode: next });
  };

  const handleStopSharing = () => {
    setViewModeState({ callId: call.callId, mode: "faces" });
    setPointerState({ callId: call.callId, coord: undefined });
    void run((shell) => shell.stopSeeingScreen());
  };

  if (minimized) {
    return (
      <>
        <RemoteCallAudio participants={media.participants} circle={circle} nameForHer={nameForHer} />
        <MinimizedCallBar
          call={call}
          me={me}
          nameForHer={nameForHer}
          canStopShare={canStopShare}
          busy={busy}
          endWords={endWords}
          onExpand={() => setMinimized(false)}
          onStopSharing={handleStopSharing}
          onEndOrLeave={handleEndOrLeave}
        />
      </>
    );
  }

  return (
    <section
      aria-label={`Video call with ${nameForHer}`}
      data-call-overlay="fullscreen"
      className="fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-sleep px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sleep-ink"
    >
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-title-sm font-bold text-sleep-ink">{nameForHer}</h2>
            <SignalBadge tone={call.phase === "Live" ? "signal" : "info"} size="sm" dot={call.phase === "Live"}>
              {call.phase === "Live" ? "Live" : isIncomingForMe ? "Incoming call" : outgoingRingWords(call)}
            </SignalBadge>
          </div>
          <div className="flex items-center gap-2">
            {canStopShare ? (
              <StopSafeZonePill
                size="compact"
                kind="stop-sharing"
                label="Stop sharing"
                onClick={handleStopSharing}
              />
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full bg-card text-foreground"
              onClick={handleMinimize}
            >
              Back to tabs
            </Button>
          </div>
        </div>

        {error ? <Alert variant="caution">{error}</Alert> : null}

        {call.phase === "Ringing" && call.ringSilent && canRingAnyway(call, me, "Phone") ? (
          <Button
            variant="outline"
            size="md"
            disabled={busy}
            className="min-h-12 self-start rounded-full bg-card text-control font-bold text-foreground"
            onClick={() => void run((shell) => shell.ringAnyway())}
          >
            Ring anyway
          </Button>
        ) : null}

        {showSwitch ? (
          <SegmentedControl
            aria-label="Call view"
            size="sm"
            value={activeView}
            onValueChange={handleViewChange}
            options={CALL_VIEW_OPTIONS}
          />
        ) : null}

        <RemoteCallAudio participants={media.participants} circle={circle} nameForHer={nameForHer} />

        {activeView === "screen" && showSwitch ? (
          <CallScreenMirrorStage
            call={call}
            me={me}
            nameForHer={nameForHer}
            isPrivate={isPrivate}
            mirrorMode={mirrorMode}
            activePointer={activePointer}
            pillWords={pillWords}
            busy={busy}
            screenShare={media.screenShare}
            onPointerPlace={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Point", x: coord.x, y: coord.y }));
            }}
            onTakeoverTap={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Tap", x: coord.x, y: coord.y }));
            }}
            onScroll={(dx, dy) => {
              void run((shell) =>
                shell.sendScreenCommand({ kind: "Scroll", dx, dy, ...(activePointer ?? {}) }),
              );
            }}
            onType={(text) => {
              void run((shell) => shell.sendScreenCommand({ kind: "TypeText", text }));
            }}
            run={run}
          />
        ) : (
          <CallFacesStage
            call={call}
            circle={circle}
            me={me}
            nameForHer={nameForHer}
            isIncomingForMe={isIncomingForMe}
            micMuted={micMuted}
            camOff={camOff}
            busy={busy}
            livekit={callMedia.livekit}
            media={media}
            addablePeople={addablePeople}
            addPickerOpen={addPickerOpen}
            onToggleAddPicker={() => setAddPickerOpen((open) => !open)}
            run={run}
          />
        )}

        <CallControlsBar
          call={call}
          me={me}
          isIncomingForMe={isIncomingForMe}
          micMuted={micMuted}
          camOff={camOff}
          endWords={endWords}
          busy={busy}
          onEndOrLeave={handleEndOrLeave}
          onCancel={handleCancel}
          onDecline={handleDecline}
          run={run}
        />
      </div>
    </section>
  );
}
