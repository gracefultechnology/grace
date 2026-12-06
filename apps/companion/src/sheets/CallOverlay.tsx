// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
import {
  Alert,
  Button,
  RemoteMirrorFrame,
  SegmentedControl,
  SignalBadge,
  StopSafeZonePill,
  type RemoteMirrorMode,
  type RemoteMirrorPhase,
  type RemotePointerCoord,
  type SegmentedOption,
} from "@repo/ui";
import { Hand, Mic, MicOff, Monitor, PhoneOff, UserPlus, Video, VideoOff } from "lucide-react";
import { useState } from "react";
import {
  callButtonWords,
  controlPillWords,
  mirrorSaysPrivate,
  showsFacesScreenSwitch,
} from "../../gen/companion.ts";
import {
  canAskScreen,
  canCancelCall,
  canDeclineCall,
  canInvitePerson,
  canLeaveCall,
  canRingAnyway,
  canStopSeeing,
  canWithdrawAsk,
  outgoingRingWords,
  type Call,
} from "../../gen/shared__calling.ts";
import { personOf, type CareCircle } from "../../gen/shared__careCircle.ts";
import { callerIdForRole } from "../companionTypes.ts";
import {
  useActionFeedback,
  useCallingSelector,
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

function CallControlRow({
  call,
  me,
  micMuted,
  camOff,
  endWords,
  onToggleMic,
  onToggleCamera,
  onEndOrLeave,
  onCancel,
  onDecline,
}: {
  readonly call: Call;
  readonly me: string;
  readonly micMuted: boolean;
  readonly camOff: boolean;
  readonly endWords: string;
  readonly onToggleMic: () => void;
  readonly onToggleCamera: () => void;
  readonly onEndOrLeave: () => void;
  readonly onCancel: () => void;
  readonly onDecline: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        variant="outline"
        size="md"
        className="min-h-12 rounded-full text-control font-bold"
        onClick={onToggleMic}
      >
        {micMuted ? <MicOff aria-hidden size={18} /> : <Mic aria-hidden size={18} />}
        {micMuted ? "Unmute" : "Mute"}
      </Button>
      <Button
        variant="outline"
        size="md"
        className="min-h-12 rounded-full text-control font-bold"
        onClick={onToggleCamera}
      >
        {camOff ? <VideoOff aria-hidden size={18} /> : <Video aria-hidden size={18} />}
        {camOff ? "Camera on" : "Camera off"}
      </Button>
      {canLeaveCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="md"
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
  endWords,
  onExpand,
  onEndOrLeave,
}: {
  readonly call: Call;
  readonly me: string;
  readonly nameForHer: string;
  readonly endWords: string;
  readonly onExpand: () => void;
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
      {canLeaveCall(call, me, "Phone") ? (
        <Button
          variant="destructive"
          size="sm"
          className="min-h-11 rounded-full font-bold"
          onClick={onEndOrLeave}
        >
          {endWords}
        </Button>
      ) : null}
    </div>
  );
}

function CallFacesPanel({
  call,
  circle,
  me,
  nameForHer,
  micMuted,
  camOff,
  inviteCandidates,
  onAskScreen,
  onWithdrawAsk,
  onInvite,
}: {
  readonly call: Call;
  readonly circle: CareCircle;
  readonly me: string;
  readonly nameForHer: string;
  readonly micMuted: boolean;
  readonly camOff: boolean;
  readonly inviteCandidates: readonly string[];
  readonly onAskScreen: () => void;
  readonly onWithdrawAsk: () => void;
  readonly onInvite: (personId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-tile border border-border bg-panel p-5">
      <p className="m-0 text-control font-bold text-foreground">
        {call.phase === "Live" ? `On a video call with ${nameForHer}` : `${outgoingRingWords(call)} ${nameForHer}`}
      </p>
      <p className="m-0 text-detail text-muted-foreground">
        {call.joined.length} in call{micMuted ? " · Muted" : ""}{camOff ? " · Camera off" : ""}
      </p>
      {call.phase === "Live" && call.sharePhase === "NotSharing" && canAskScreen(call, me, "Phone") ? (
        <Button
          variant="outline"
          size="md"
          className="min-h-12 self-start rounded-full text-control font-bold"
          onClick={onAskScreen}
        >
          <Monitor aria-hidden size={18} />
          Ask to see screen
        </Button>
      ) : null}
      {call.sharePhase === "ShareAsked" || call.sharePhase === "ShareCountdown" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Alert variant="info">
            {call.sharePhase === "ShareCountdown"
              ? `Screen sharing starts in ${call.countdownLeft} s`
              : `Waiting for ${nameForHer} to share her screen`}
          </Alert>
          {call.sharePhase === "ShareAsked" && canWithdrawAsk(call, me, "Phone") ? (
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 rounded-full"
              onClick={onWithdrawAsk}
            >
              Cancel request
            </Button>
          ) : null}
        </div>
      ) : null}
      {inviteCandidates.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {inviteCandidates.map((personId) => {
            const label = personOf(circle, personId).name || personId;
            return (
              <Button
                key={personId}
                variant="outline"
                size="sm"
                className="min-h-11 rounded-full"
                onClick={() => onInvite(personId)}
              >
                <UserPlus aria-hidden size={15} />
                Add {label}
              </Button>
            );
          })}
        </div>
      ) : null}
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
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();
  const [localMinimized, setLocalMinimized] = useState(false);
  const [viewModeState, setViewModeState] = useState<{ readonly callId: number; readonly mode: "faces" | "screen" }>({
    callId: 0,
    mode: "faces",
  });
  const [pointerState, setPointerState] = useState<{ readonly callId: number; readonly coord: RemotePointerCoord | undefined }>({
    callId: 0,
    coord: undefined,
  });

  if (session.kind !== "Connected") return null;
  if (call.phase !== "Ringing" && call.phase !== "Live") return null;

  const minimized = externalMinimized ?? localMinimized;
  const setMinimized = (next: boolean) => {
    setLocalMinimized(next);
    onMinimizedChange?.(next);
  };

  const me = callerIdForRole(session.role);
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
  const mirrorMode: RemoteMirrorMode =
    call.controller === me ? "ActiveTakeover" : showSwitch ? "CoPilotPointer" : "ViewOnly";
  const inviteCandidates =
    call.phase === "Live"
      ? call.callable.filter((personId) => !call.joined.includes(personId) && canInvitePerson(call, me, personId, "Phone"))
      : [];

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

  if (minimized) {
    return (
      <MinimizedCallBar
        call={call}
        me={me}
        nameForHer={nameForHer}
        endWords={endWords}
        onExpand={() => setMinimized(false)}
        onEndOrLeave={handleEndOrLeave}
      />
    );
  }

  return (
    <section
      aria-label={`Video call with ${nameForHer}`}
      className="flex flex-col gap-4 rounded-card border border-border bg-card p-5 shadow-float"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="m-0 text-body font-bold text-foreground">{nameForHer}</h2>
          <SignalBadge tone={call.phase === "Live" ? "signal" : "info"} size="sm" dot={call.phase === "Live"}>
            {call.phase === "Live" ? "Live" : outgoingRingWords(call)}
          </SignalBadge>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 rounded-full"
          onClick={() => setMinimized(true)}
        >
          Back to tabs
        </Button>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {call.phase === "Ringing" && call.ringSilent && canRingAnyway(call, me, "Phone") ? (
        <Button
          variant="outline"
          size="md"
          className="min-h-12 self-start rounded-full text-control font-bold"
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
          onValueChange={(next) => {
            if (next === "faces" || next === "screen") {
              setViewModeState({ callId: call.callId, mode: next });
            }
          }}
          options={CALL_VIEW_OPTIONS}
        />
      ) : null}

      {activeView === "screen" && showSwitch ? (
        <div className="flex flex-col gap-3">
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
            sidebandSummary={
              call.controller === me
                ? "You have control of her screen"
                : "Tap anywhere to point for her"
            }
            onPointerPlace={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Point" }));
            }}
            onTakeoverTap={(coord) => {
              setPointerState({ callId: call.callId, coord });
              void run((shell) => shell.sendScreenCommand({ kind: "Tap" }));
            }}
            footer={
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                {pillWords !== "" ? (
                  <Button
                    variant={pillWords === "Give back control" ? "outline" : "prominent"}
                    size="sm"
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
                {canStopSeeing(call, me, "Phone") ? (
                  <StopSafeZonePill
                    size="compact"
                    kind="stop-sharing"
                    label="Stop sharing"
                    onClick={() => {
                      setViewModeState({ callId: call.callId, mode: "faces" });
                      setPointerState({ callId: call.callId, coord: undefined });
                      void run((shell) => shell.stopSeeingScreen());
                    }}
                  />
                ) : null}
              </div>
            }
          />
        </div>
      ) : (
        <CallFacesPanel
          call={call}
          circle={circle}
          me={me}
          nameForHer={nameForHer}
          micMuted={micMuted}
          camOff={camOff}
          inviteCandidates={inviteCandidates}
          onAskScreen={() => void run((shell) => shell.askToSeeScreen())}
          onWithdrawAsk={() => void run((shell) => shell.withdrawScreenAsk())}
          onInvite={(personId) => void run((shell) => shell.invitePersonToCall(personId))}
        />
      )}

      <CallControlRow
        call={call}
        me={me}
        micMuted={micMuted}
        camOff={camOff}
        endWords={endWords}
        onToggleMic={() => void run((shell) => shell.setCallMic(micMuted))}
        onToggleCamera={() => void run((shell) => shell.setCallCamera(camOff))}
        onEndOrLeave={handleEndOrLeave}
        onCancel={handleCancel}
        onDecline={handleDecline}
      />
    </section>
  );
}
