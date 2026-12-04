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
import { Hand, Mic, MicOff, Monitor, PhoneOff, Video, VideoOff } from "lucide-react";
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
  canLeaveCall,
  canRingAnyway,
  canStopSeeing,
  outgoingRingWords,
  type Call,
} from "../../gen/shared__calling.ts";
import { callerIdForRole } from "../companionTypes.ts";
import { useActionFeedback, useCallingSelector, useSeniorLabel, useSession } from "../useCompanion.ts";

const selectCall = (call: Call) => call;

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

export function CallOverlay() {
  const session = useSession();
  const call = useCallingSelector(selectCall);
  const seniorLabel = useSeniorLabel();
  const { error, run } = useActionFeedback();
  const [minimized, setMinimized] = useState(false);
  const [viewMode, setViewMode] = useState<"faces" | "screen">("faces");
  const [pointer, setPointer] = useState<RemotePointerCoord | undefined>(undefined);

  if (session.kind !== "Connected") return null;
  if (call.phase !== "Ringing" && call.phase !== "Live") return null;

  const me = callerIdForRole(session.role);
  const nameForHer = seniorLabel || "Her";
  const showSwitch = showsFacesScreenSwitch(call, me);
  const activeView = showSwitch ? viewMode : "faces";
  const pillWords = controlPillWords(call, me);
  const isPrivate = mirrorSaysPrivate(call);
  const micMuted = call.micOff.includes(me);
  const camOff = call.camOff.includes(me);
  const endWords = callButtonWords(call, me);
  const mirrorMode: RemoteMirrorMode =
    call.controller === me ? "ActiveTakeover" : showSwitch ? "CoPilotPointer" : "ViewOnly";

  if (minimized) {
    return (
      <div
        role="region"
        aria-label="Active call bar"
        className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3 shadow-float"
      >
        <button
          type="button"
          className="flex min-h-11 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent text-left text-control font-bold text-foreground"
          onClick={() => setMinimized(false)}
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
            onClick={() => void run((shell) => shell.leaveOrEndCall())}
          >
            {endWords}
          </Button>
        ) : null}
      </div>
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
            if (next === "faces" || next === "screen") setViewMode(next);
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
            pointer={pointer}
            sidebandSummary={
              call.controller === me
                ? "You have control of her screen"
                : "Tap anywhere to point for her"
            }
            onPointerPlace={(coord) => {
              setPointer(coord);
              void run((shell) => shell.sendScreenCommand({ kind: "Point" }));
            }}
            onTakeoverTap={(coord) => {
              setPointer(coord);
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
                    onClick={() => void run((shell) => shell.stopSeeingScreen())}
                  />
                ) : null}
              </div>
            }
          />
        </div>
      ) : (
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
              onClick={() => void run((shell) => shell.askToSeeScreen())}
            >
              <Monitor aria-hidden size={18} />
              Ask to see screen
            </Button>
          ) : null}
          {call.sharePhase === "ShareAsked" || call.sharePhase === "ShareCountdown" ? (
            <Alert variant="info">
              {call.sharePhase === "ShareCountdown"
                ? `Screen sharing starts in ${call.countdownLeft} s`
                : `Waiting for ${nameForHer} to share her screen`}
            </Alert>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="outline"
          size="md"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.setCallMic(micMuted))}
        >
          {micMuted ? <MicOff aria-hidden size={18} /> : <Mic aria-hidden size={18} />}
          {micMuted ? "Unmute" : "Mute"}
        </Button>
        <Button
          variant="outline"
          size="md"
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void run((shell) => shell.setCallCamera(camOff))}
        >
          {camOff ? <VideoOff aria-hidden size={18} /> : <Video aria-hidden size={18} />}
          {camOff ? "Camera on" : "Camera off"}
        </Button>
        {canLeaveCall(call, me, "Phone") ? (
          <Button
            variant="destructive"
            size="md"
            className="min-h-12 rounded-full px-6 text-control font-bold"
            onClick={() => void run((shell) => shell.leaveOrEndCall())}
          >
            <PhoneOff aria-hidden size={18} />
            {endWords}
          </Button>
        ) : canCancelCall(call, me, "Phone") ? (
          <Button
            variant="destructive"
            size="md"
            className="min-h-12 rounded-full px-6 text-control font-bold"
            onClick={() => void run((shell) => shell.cancelOutgoingCall())}
          >
            <PhoneOff aria-hidden size={18} />
            End
          </Button>
        ) : canDeclineCall(call, me, "Phone") ? (
          <Button
            variant="destructive"
            size="md"
            className="min-h-12 rounded-full px-6 text-control font-bold"
            onClick={() => void run((shell) => shell.declineIncomingCall())}
          >
            <PhoneOff aria-hidden size={18} />
            Decline
          </Button>
        ) : null}
      </div>
    </section>
  );
}
