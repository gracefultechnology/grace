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
import {
  ArrowLeft,
  Delete,
  Hand,
  Home,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  PhoneIncoming,
  PhoneOff,
  UserPlus,
  Video,
  VideoOff,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type TouchEvent,
  type WheelEvent,
} from "react";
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
  type CallMediaSnapshot,
  type RemoteCallParticipant,
  type RemoteKeyName,
  type RemoteNavigateAction,
  type ScreenAckMessage,
  type ViewportSyncMessage,
} from "../livekitMedia.ts";
import {
  useActionFeedback,
  useCallingSelector,
  useCallMediaSnapshot,
  useCallMediaState,
  useCareCircleSelector,
  useRemoteControlEnabled,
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
  remoteControlEnabled,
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
  readonly remoteControlEnabled: boolean;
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
        {remoteControlEnabled && call.phase === "Live" && call.sharePhase === "NotSharing" && canAskScreen(call, me, "Phone") ? (
          <Button
            variant="outline"
            size="md"
            disabled={busy}
            data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
            data-quint="askScreen"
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
            data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
            data-quint="invitePerson"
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
      {remoteControlEnabled && (call.sharePhase === "ShareAsked" || call.sharePhase === "ShareCountdown") ? (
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
              data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
              data-quint="withdrawAsk"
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
          data-story='spec/shared/calling.md, "Story: Answer a call"'
          data-quint="answerCall"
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
        data-story='spec/shared/calling.md, "Story: Answer a call"'
        data-quint="setMic"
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
        data-story='spec/shared/calling.md, "Story: Answer a call"'
        data-quint="setCamera"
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
          data-story='spec/shared/calling.md, "Story: Answer a call"'
          data-quint="leaveCall"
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
          data-story='spec/shared/calling.md, "Story: See video calling on Home"'
          data-quint="cancelCall"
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
          data-story='spec/shared/calling.md, "Story: Answer a call"'
          data-quint="declineCall"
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

type GestureMode = "tap" | "point" | "longpress" | "drag";

const GESTURE_MODE_OPTIONS: SegmentedOption[] = [
  { value: "tap", label: "Tap" },
  { value: "point", label: "Point" },
  { value: "longpress", label: "Long press" },
  { value: "drag", label: "Drag" },
];

const SPECIAL_KEYS: ReadonlySet<string> = new Set<RemoteKeyName>([
  "Backspace",
  "Delete",
  "Enter",
  "Tab",
  "Escape",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
]);

function isRemoteKeyName(value: string): value is RemoteKeyName {
  return SPECIAL_KEYS.has(value);
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

function resolveInputMode(raw: string | null | undefined): "text" | "email" | "numeric" | "tel" | "url" | "search" {
  if (raw === "email" || raw === "numeric" || raw === "tel" || raw === "url" || raw === "search") {
    return raw;
  }
  return "text";
}

function ackSummary(ack: ScreenAckMessage | null): string {
  if (ack === null) return "";
  const latency = ack.latencyMs !== undefined ? ` (${Math.round(ack.latencyMs)}ms)` : "";
  switch (ack.status) {
    case "Applied":
      return `${ack.kind} applied${latency}`;
    case "ProtectedPaused":
      return "Paused on protected screen";
    case "SafeZoneBlocked":
      return "Blocked inside Stop safe zone";
    case "StaleViewport":
      return "Screen updated — try again";
    case "Rejected":
      return ack.error ? `Not applied: ${ack.error}` : "Action not applied";
  }
}

function RemoteMirrorHeaderBar({
  lastAck,
  ackLine,
  viewport,
  zoom,
  onZoomChange,
}: {
  readonly lastAck: ScreenAckMessage | null;
  readonly ackLine: string;
  readonly viewport: ViewportSyncMessage | null;
  readonly zoom: number;
  readonly onZoomChange: (next: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {lastAck ? (
          <SignalBadge
            tone={lastAck.status === "Applied" ? "signal" : "warn"}
            size="sm"
            data-screen-ack-status={lastAck.status}
          >
            {ackLine}
          </SignalBadge>
        ) : null}
        {viewport ? (
          <span className="text-detail text-sleep-date" data-viewport-epoch={viewport.viewportEpoch}>
            {Math.round(viewport.width)}×{Math.round(viewport.height)}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          className="min-h-11 rounded-full bg-card text-foreground"
          onClick={() => onZoomChange(Math.max(1, Math.round((zoom - 0.5) * 10) / 10))}
        >
          <ZoomOut aria-hidden size={16} />
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-label="Zoom in"
          disabled={zoom >= 3}
          className="min-h-11 rounded-full bg-card text-foreground"
          onClick={() => onZoomChange(Math.min(3, Math.round((zoom + 0.5) * 10) / 10))}
        >
          <ZoomIn aria-hidden size={16} />
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-zoom-fit="true"
          className="min-h-11 rounded-full bg-card text-foreground"
          onClick={() => onZoomChange(1)}
        >
          <Maximize2 aria-hidden size={15} />
          Fit
        </Button>
      </div>
    </div>
  );
}

function RemoteMirrorControlToolbar({
  nameForHer,
  busy,
  gestureMode,
  draftText,
  viewport,
  onGestureModeChange,
  onDraftTextChange,
  onSubmitDraftText,
  onNavigate,
  onScroll,
  onPressKey,
}: {
  readonly nameForHer: string;
  readonly busy: boolean;
  readonly gestureMode: GestureMode;
  readonly draftText: string;
  readonly viewport: ViewportSyncMessage | null;
  readonly onGestureModeChange: (next: GestureMode) => void;
  readonly onDraftTextChange: (next: string) => void;
  readonly onSubmitDraftText: () => void;
  readonly onNavigate: (nav: "Back" | "Home") => void;
  readonly onScroll: (dx: number, dy: number) => void;
  readonly onPressKey: (key: RemoteKeyName) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl
        aria-label="Touch mode"
        size="sm"
        value={gestureMode}
        onValueChange={(next) => {
          if (next === "tap" || next === "point" || next === "longpress" || next === "drag") {
            onGestureModeChange(next);
          }
        }}
        options={GESTURE_MODE_OPTIONS}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
          data-quint="sendScreenMsg"
          className="min-h-11 rounded-full"
          onClick={() => onNavigate("Back")}
        >
          <ArrowLeft aria-hidden size={15} />
          Back
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
          data-quint="sendScreenMsg"
          className="min-h-11 rounded-full"
          onClick={() => onNavigate("Home")}
        >
          <Home aria-hidden size={15} />
          Home
        </Button>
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
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form
          className="flex flex-1 items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmitDraftText();
          }}
        >
          <Input
            type="text"
            inputMode={resolveInputMode(viewport?.focusedInputMode)}
            aria-label={`Type on ${nameForHer}'s screen`}
            value={draftText}
            disabled={busy}
            placeholder="Type for her"
            className="min-h-11 rounded-full text-detail"
            onChange={(event) => onDraftTextChange(event.currentTarget.value)}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={busy || draftText === ""}
            data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
            data-quint="sendScreenMsg"
            className="min-h-11 rounded-full"
          >
            Send
          </Button>
        </form>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={() => onPressKey("Backspace")}
        >
          <Delete aria-hidden size={15} />
          Backspace
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={() => onPressKey("Enter")}
        >
          Enter
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={() => onPressKey("Tab")}
        >
          Tab
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          className="min-h-11 rounded-full"
          onClick={() => onPressKey("Escape")}
        >
          Escape
        </Button>
      </div>
    </div>
  );
}

function percentCoordFor(canvas: Element, clientX: number, clientY: number): RemotePointerCoord {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 50, y: 50 };
  return {
    x: clampPercent(((clientX - rect.left) / rect.width) * 100),
    y: clampPercent(((clientY - rect.top) / rect.height) * 100),
  };
}

const magnified = (coord: RemotePointerCoord, scale: number): RemotePointerCoord => ({
  x: clampPercent(50 + (coord.x - 50) * scale),
  y: clampPercent(50 + (coord.y - 50) * scale),
});

interface CallScreenMirrorStageProps {
  readonly call: Call;
  readonly nameForHer: string;
  readonly isPrivate: boolean;
  readonly mirrorMode: RemoteMirrorMode;
  readonly activePointer: RemotePointerCoord | undefined;
  readonly pillWords: string;
  readonly busy: boolean;
  readonly screenShare: MediaStream | null;
  readonly lastAck: ScreenAckMessage | null;
  readonly viewport: ViewportSyncMessage | null;
  readonly onPointerPlace: (coord: RemotePointerCoord) => void;
  readonly onTakeoverTap: (coord: RemotePointerCoord) => void;
  readonly onLongPress: (coord: RemotePointerCoord) => void;
  readonly onDrag: (from: RemotePointerCoord, to: RemotePointerCoord) => void;
  readonly onScroll: (dx: number, dy: number) => void;
  readonly onType: (text: string) => void;
  readonly onPressKey: (key: RemoteKeyName) => void;
  readonly onNavigate: (nav: RemoteNavigateAction) => void;
  readonly onStopSharing: () => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}

function RemoteMirrorActionRow({
  pillWords,
  busy,
  protectedPaused,
  onStopSharing,
  run,
}: {
  readonly pillWords: string;
  readonly busy: boolean;
  readonly protectedPaused: boolean;
  readonly onStopSharing: () => void;
  readonly run: ReturnType<typeof useActionFeedback>["run"];
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      {pillWords === "Give back control" ? (
        <Button
          variant="outline"
          size="sm"
          disabled={busy || protectedPaused}
          data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
          data-quint="giveBackControl"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.giveBackScreenControl())}
        >
          <Hand aria-hidden size={18} />
          {pillWords}
        </Button>
      ) : pillWords !== "" ? (
        <Button
          variant="prominent"
          size="sm"
          disabled={busy || protectedPaused}
          data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
          data-quint="takeControl"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.takeScreenControl())}
        >
          <Hand aria-hidden size={18} />
          {pillWords}
        </Button>
      ) : (
        <span />
      )}
      <StopSafeZonePill
        size="compact"
        kind="stop-sharing"
        label="Stop"
        data-story='spec/shared/calling.md, "Story: Stop sharing at once and keep talking"'
        data-quint="stopSeeing"
        onClick={onStopSharing}
      />
    </div>
  );
}

function CallScreenMirrorStage({
  call,
  nameForHer,
  isPrivate,
  mirrorMode,
  activePointer,
  pillWords,
  busy,
  screenShare,
  lastAck,
  viewport,
  onPointerPlace,
  onTakeoverTap,
  onLongPress,
  onDrag,
  onScroll,
  onType,
  onPressKey,
  onNavigate,
  onStopSharing,
  run,
}: CallScreenMirrorStageProps) {
  const [draftText, setDraftText] = useState("");
  const [gestureMode, setGestureMode] = useState<GestureMode>("tap");
  const [zoom, setZoom] = useState(1);
  const pointerDownRef = useRef<{ readonly x: number; readonly y: number; readonly at: number; readonly canvas: Element } | null>(null);
  const suppressNextClickRef = useRef(false);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);

  const protectedPaused = isPrivate || viewport?.protectedScreen === true;
  const controlling = mirrorMode === "ActiveTakeover" && !protectedPaused;
  const onHerScreen = (coord: RemotePointerCoord) => magnified(coord, 1 / zoom);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (protectedPaused || busy || event.button > 0) return;
    const canvas = event.target instanceof Element ? event.target.closest("[data-mirror-state]") : null;
    if (canvas === null) return;
    const coord = percentCoordFor(canvas, event.clientX, event.clientY);
    pointerDownRef.current = { x: coord.x, y: coord.y, at: performance.now(), canvas };
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start || protectedPaused || busy) return;
    const end = percentCoordFor(start.canvas, event.clientX, event.clientY);
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    const heldMs = performance.now() - start.at;

    if (controlling && dist >= 4) {
      suppressNextClickRef.current = true;
      onDrag(onHerScreen(start), onHerScreen(end));
      return;
    }
    if (controlling && heldMs >= 450) {
      suppressNextClickRef.current = true;
      onLongPress(onHerScreen(end));
    }
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
      const a = event.touches[0];
      const b = event.touches[1];
      if (a && b) {
        pinchStartDistRef.current = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        pinchStartZoomRef.current = zoom;
      }
    }
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2 && pinchStartDistRef.current !== null && pinchStartDistRef.current > 0) {
      const a = event.touches[0];
      const b = event.touches[1];
      if (a && b) {
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const nextZoom = Math.max(1, Math.min(3, Math.round((pinchStartZoomRef.current * (dist / pinchStartDistRef.current)) * 10) / 10));
        setZoom(nextZoom);
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!controlling || busy || (event.deltaX === 0 && event.deltaY === 0)) return;
    onScroll(Math.round(event.deltaX), Math.round(event.deltaY));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (!controlling || busy || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isRemoteKeyName(event.key)) {
      event.preventDefault();
      onPressKey(event.key);
      return;
    }
    if (event.key.length === 1) {
      event.preventDefault();
      onType(event.key);
    }
  };

  const submitDraftText = () => {
    if (!controlling || busy || draftText === "") return;
    onType(draftText);
    setDraftText("");
  };

  const ackLine = ackSummary(lastAck);

  return (
    <div
      className="flex flex-col gap-3"
      data-screen-control={controlling ? "takeover" : "view"}
      data-protected-paused={protectedPaused ? "true" : "false"}
      data-zoom-scale={String(zoom)}
      data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
    >
      {protectedPaused ? (
        <Alert variant="info" data-protected-screen-indicator="true">
          {nameForHer} is on a private screen — remote control paused
        </Alert>
      ) : null}

      <RemoteMirrorHeaderBar
        lastAck={lastAck}
        ackLine={ackLine}
        viewport={viewport}
        zoom={zoom}
        onZoomChange={setZoom}
      />

      <div
        className="overflow-hidden rounded-card"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <RemoteMirrorFrame
          mode={mirrorMode}
          phase={mirrorPhaseOf(call)}
          protectedSurface={protectedPaused}
          seniorName={nameForHer}
          countdownSec={call.countdownLeft}
          pointer={activePointer && magnified(activePointer, zoom)}
          preview={
            screenShare ? (
              <video
                aria-label={`${nameForHer}'s shared screen`}
                autoPlay
                muted
                playsInline
                style={{ transform: `scale(${String(zoom)})`, transformOrigin: "center center" }}
                className="block aspect-[auto_16/10] h-auto w-full"
                ref={mediaStreamRef(screenShare)}
              />
            ) : undefined
          }
          sidebandSummary={
            controlling
              ? "You have control of her screen"
              : protectedPaused
                ? "Control paused on private screen"
                : "Tap or long-press anywhere to point for her"
          }
          onPointerPlace={(coord) => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            if (!protectedPaused) onPointerPlace(onHerScreen(coord));
          }}
          onTakeoverTap={(coord) => {
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            if (!controlling) return;
            const spot = onHerScreen(coord);
            if (gestureMode === "point") onPointerPlace(spot);
            else if (gestureMode === "longpress") onLongPress(spot);
            else onTakeoverTap(spot);
          }}
          footer={
            <div className="flex w-full flex-col gap-3">
              <RemoteMirrorActionRow
                pillWords={pillWords}
                busy={busy}
                protectedPaused={protectedPaused}
                onStopSharing={onStopSharing}
                run={run}
              />

              {controlling ? (
                <RemoteMirrorControlToolbar
                  nameForHer={nameForHer}
                  busy={busy}
                  gestureMode={gestureMode}
                  draftText={draftText}
                  viewport={viewport}
                  onGestureModeChange={setGestureMode}
                  onDraftTextChange={setDraftText}
                  onSubmitDraftText={submitDraftText}
                  onNavigate={onNavigate}
                  onScroll={onScroll}
                  onPressKey={onPressKey}
                />
              ) : null}
            </div>
          }
        />
      </div>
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
  const remoteControlEnabled = useRemoteControlEnabled();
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
  const media = useCallMediaSnapshot();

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
  const showSwitch = remoteControlEnabled && showsFacesScreenSwitch(call, me);
  const isPrivate = mirrorSaysPrivate(call);
  const activeView = showSwitch && viewModeState.callId === call.callId ? viewModeState.mode : "faces";
  const activePointer =
    showSwitch && !isPrivate && pointerState.callId === call.callId ? pointerState.coord : undefined;
  const pillWords = remoteControlEnabled ? controlPillWords(call, me) : "";
  const micMuted = call.micOff.includes(me);
  const camOff = call.camOff.includes(me);
  const endWords = callButtonWords(call, me);
  const canStopShare = remoteControlEnabled && canStopSeeing(call, me, "Phone");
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
      data-story='spec/companion/index.md, "Story: Be in a call with Margaret from my phone"'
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
            nameForHer={nameForHer}
            isPrivate={isPrivate}
            mirrorMode={mirrorMode}
            activePointer={activePointer}
            pillWords={pillWords}
            busy={busy}
            screenShare={media.screenShare}
            lastAck={media.lastAck}
            viewport={media.viewport}
            onPointerPlace={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Point", x: coord.x, y: coord.y }));
            }}
            onTakeoverTap={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Tap", x: coord.x, y: coord.y }));
            }}
            onLongPress={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "LongPress", x: coord.x, y: coord.y }));
            }}
            onDrag={(from, to) => {
              setPointerState({ callId: call.callId, coord: to });
              void run((shell) =>
                shell.sendScreenCommand({ kind: "Drag", x: from.x, y: from.y, toX: to.x, toY: to.y }),
              );
            }}
            onScroll={(dx, dy) => {
              void run((shell) =>
                shell.sendScreenCommand({ kind: "Scroll", dx, dy, ...(activePointer ?? {}) }),
              );
            }}
            onType={(text) => {
              void run((shell) => shell.sendScreenCommand({ kind: "TypeText", text }));
            }}
            onPressKey={(key) => {
              void run((shell) => shell.sendScreenCommand({ kind: "PressKey", key }));
            }}
            onNavigate={(nav) => {
              void run((shell) => shell.sendScreenCommand({ kind: "Navigate", nav }));
            }}
            onStopSharing={handleStopSharing}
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
            remoteControlEnabled={remoteControlEnabled}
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
