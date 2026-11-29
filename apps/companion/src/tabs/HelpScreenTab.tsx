// spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/remoteHelp.md, "Story: Place trusted family calls and coordinate emergency response"
import {
  Alert,
  Button,
  Input,
  Panel,
  RemoteMirrorFrame,
  SignalBadge,
  Switch,
  type RemoteMirrorMode,
  type RemoteMirrorPhase,
  type RemotePointerCoord,
} from "@repo/ui";
import { Exit } from "effect";
import {
  MessageSquare,
  Phone,
  PhoneOff,
  Radio,
  ShieldAlert,
  Video,
} from "lucide-react";
import { useState } from "react";
import {
  biometricFresh,
  canEndFamilyCall,
  canStartFamilyCall,
  type SidebandTask,
} from "../../gen/companion__remoteHelp.ts";
import {
  resolvedSeniorLabel,
  type CompanionRemoteHelp,
  type CompanionSnapshot,
  type TodayDigest,
} from "../companion.vibe";
import type { ActiveViewerMode } from "../nativePlugins.ts";
import {
  shallowEqual,
  useActionFeedback,
  useCompanionSelector,
  useRemoteHelpSelector,
  useTodayDigestSelector,
} from "../useCompanion.ts";

const selectCalling = (snapshot: CompanionSnapshot) => snapshot.calling;
const selectRttMessages = (snapshot: CompanionSnapshot) => snapshot.rttMessages;
const selectBreakGlass = (snapshot: CompanionSnapshot) => snapshot.breakGlass;

const selectSeniorCareContext = (today: TodayDigest) => ({
  seniorName: today.seniorName,
  careMode: today.careMode,
});

const selectMirrorState = (help: CompanionRemoteHelp) => ({
  remotePhase: help.remotePhase,
  activeMode: help.activeMode,
  requestedMode: help.requestedMode,
  sidebandTask: help.sidebandTask,
  sidebandProtectedRedacted: help.sidebandProtectedRedacted,
  managedCountdownSec: help.managedCountdownSec,
  freshBiometric: biometricFresh(help),
});

const selectCallView = (help: CompanionRemoteHelp) => ({
  callState: help.callState,
  canStartCall: canStartFamilyCall(help, "PrimaryCaregiver"),
  canEndCall: canEndFamilyCall(help, "PrimaryCaregiver"),
});

const selectEmergencyView = (help: CompanionRemoteHelp) => ({
  emergencyState: help.emergencyState,
  remainingMin: help.emergencyBreakGlassRemainingMin,
  freshBiometric: biometricFresh(help),
});

const REMOTE_MODE_CONTROLS: readonly {
  readonly mode: ActiveViewerMode;
  readonly label: string;
}[] = [
  { mode: "ViewOnly", label: "View Screen" },
  { mode: "CoPilotPointer", label: "Guide Pointer" },
  { mode: "ActiveTakeover", label: "Take Control" },
];

function mirrorPhaseOf(phase: CompanionRemoteHelp["remotePhase"]): RemoteMirrorPhase {
  switch (phase) {
    case "IdleHelp":
      return "Idle";
    case "RequestedScreen":
      return "Requested";
    case "CountdownManaged":
      return "Countdown";
    case "LiveScreenSession":
      return "Live";
  }
}

function mirrorModeOf(activeMode: CompanionRemoteHelp["activeMode"], requestedMode: CompanionRemoteHelp["requestedMode"]): RemoteMirrorMode {
  const mode = activeMode !== "NoRemoteMode" ? activeMode : requestedMode;
  return mode === "NoRemoteMode" ? "ViewOnly" : mode;
}

function sidebandSummaryOf(task: SidebandTask): string {
  switch (task) {
    case "SidebandViewingHome":
      return "Viewing Home screen";
    case "SidebandStuckOnForm":
      return "Paused on web form";
    case "SidebandStuckOnSignIn":
      return "Paused on sign-in prompt";
    case "SidebandProtectedRedacted":
      return "Private screen";
    case "SidebandIdle":
      return "Ready to connect";
  }
}

function callStatusLabel(
  callState: CompanionRemoteHelp["callState"],
  callingPhase: CompanionSnapshot["calling"]["phase"],
): string {
  if (callingPhase === "DropInCountdown") return "Drop-In (10s)";
  switch (callState) {
    case "CallActive":
      return "On call";
    case "CallRinging":
      return "Ringing";
    case "CallIdle":
      return "Ready";
  }
}

function emergencyStatusLabel(state: CompanionRemoteHelp["emergencyState"]): string {
  switch (state) {
    case "SosIdle":
      return "Standby";
    case "SosTriggered":
    case "SosBreakGlassViewing":
      return "Emergency Active";
  }
}

function TrustedCallingSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const { callState, canStartCall, canEndCall } = useRemoteHelpSelector(selectCallView, shallowEqual);
  const calling = useCompanionSelector(selectCalling);
  const rttMessages = useCompanionSelector(selectRttMessages);
  const { error, run } = useActionFeedback();
  const [rttDraft, setRttDraft] = useState("");

  const dropInConsented = calling.dropInConsentedIds.includes("primary");
  const callActive = callState !== "CallIdle" || calling.phase === "DropInCountdown";

  return (
    <section aria-label="Family calling" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Family Calling</h2>
        <SignalBadge tone={callState === "CallActive" ? "signal" : "info"} size="sm" dot={callState === "CallActive"}>
          {callStatusLabel(callState, calling.phase)}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="prominent"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.startTrustedCall("VideoCall"))}
        >
          <Video aria-hidden size={17} />
          Video Call {seniorLabel}
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.startTrustedCall("VoiceOnly"))}
        >
          <Phone aria-hidden size={17} />
          Voice Call
        </Button>
        {callActive ? (
          <Button
            variant="outline"
            size="md"
            disabled={!canEndCall}
            className="min-h-11 rounded-full border-destructive/35 text-destructive"
            onClick={() => void run((shell) => shell.endTrustedCall())}
          >
            <PhoneOff aria-hidden size={17} />
            End Call
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3.5 py-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
          <Switch
            size="sm"
            aria-label="Allow Drop-In"
            checked={dropInConsented}
            onCheckedChange={(checked) => void run((shell) => shell.setDropInConsent(checked))}
          />
          <span className="text-detail font-semibold text-foreground">Allow Drop-In</span>
        </label>
        <Button
          variant="outline"
          size="sm"
          disabled={!dropInConsented || callActive}
          className="min-h-11 rounded-full"
          onClick={() => void run((shell) => shell.startTrustedDropIn())}
        >
          <Radio aria-hidden size={15} />
          Start Drop-In
        </Button>
      </div>

      {callActive ? (
        <div className="flex items-center gap-2">
          <Input
            aria-label="Live typing message"
            placeholder={`Type a live message for ${seniorLabel}`}
            value={rttDraft}
            onChange={(event) => setRttDraft(event.currentTarget.value)}
            className="h-12 flex-1 text-detail"
          />
          <Button
            variant="outline"
            size="md"
            disabled={rttDraft.trim() === ""}
            className="min-h-12 rounded-full"
            onClick={() => {
              const text = rttDraft;
              void run((shell) => shell.sendRttMessage(text)).then((exit) => {
                if (Exit.isSuccess(exit)) setRttDraft("");
              });
            }}
          >
            <MessageSquare aria-hidden size={16} />
            Send
          </Button>
        </div>
      ) : null}

      {rttMessages.length > 0 ? (
        <Panel variant="tinted" className="flex flex-col gap-1.5 rounded-tile px-4 py-3">
          {rttMessages.map((msg) => (
            <div key={msg.seq} className="text-detail text-foreground">
              <span className="font-bold">{msg.sender}:</span> {msg.text}
            </div>
          ))}
        </Panel>
      ) : null}
    </section>
  );
}

function EmergencySection() {
  const { emergencyState, remainingMin, freshBiometric } = useRemoteHelpSelector(selectEmergencyView, shallowEqual);
  const breakGlass = useCompanionSelector(selectBreakGlass);
  const { error, run } = useActionFeedback();

  const breakGlassOpen = emergencyState === "SosBreakGlassViewing";

  const openMedicalInfo = () => {
    if (!freshBiometric) {
      void run((shell) => shell.completeHelpBiometric("PrimaryCaregiver")).then((exit) => {
        if (Exit.isSuccess(exit)) {
          void run((shell) => shell.openEmergencyBreakGlass());
        }
      });
      return;
    }
    void run((shell) => shell.openEmergencyBreakGlass());
  };

  return (
    <section aria-label="Emergency help" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Emergency</h2>
        <SignalBadge
          tone={emergencyState === "SosIdle" ? "ok" : "destructive"}
          size="sm"
          icon={<ShieldAlert size={14} />}
        >
          {emergencyStatusLabel(emergencyState)}
        </SignalBadge>
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      {emergencyState === "SosIdle" ? (
        <p className="m-0 text-detail text-muted-foreground">
          For life-threatening emergencies, call 911 directly.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {!breakGlassOpen ? (
            <Button
              variant="prominent"
              size="md"
              className="min-h-12 self-start rounded-full"
              onClick={openMedicalInfo}
            >
              View Medical Info (15 min)
            </Button>
          ) : (
            <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-control font-bold text-foreground">Emergency Medical Info</span>
                <SignalBadge tone="warn" size="sm">
                  {remainingMin} min left
                </SignalBadge>
              </div>
              <div className="flex flex-wrap gap-2">
                {breakGlass.readEmergencyMedical ? (
                  <SignalBadge tone="ok" size="sm">
                    Medical Summary
                  </SignalBadge>
                ) : null}
                {breakGlass.readDnrAndInsurance ? (
                  <SignalBadge tone="ok" size="sm">
                    DNR &amp; Insurance
                  </SignalBadge>
                ) : null}
              </div>
              <p className="m-0 text-detail text-muted-foreground">
                {!breakGlass.accessPasswordVault && !breakGlass.executeBillPay
                  ? "Medical info only — passwords and billing stay locked."
                  : "Read-only medical summary."}
              </p>
            </Panel>
          )}
        </div>
      )}
    </section>
  );
}

export function HelpScreenTab() {
  const {
    remotePhase,
    activeMode,
    requestedMode,
    sidebandTask,
    sidebandProtectedRedacted,
    managedCountdownSec,
    freshBiometric,
  } = useRemoteHelpSelector(selectMirrorState, shallowEqual);
  const { seniorName, careMode } = useTodayDigestSelector(selectSeniorCareContext, shallowEqual);
  const { error, run } = useActionFeedback();

  const seniorLabel = resolvedSeniorLabel(seniorName);
  const [pointer, setPointer] = useState<RemotePointerCoord>({ x: 50, y: 50 });

  const preAuthorized = careMode === "ManagedMemorySupport";

  const launchOrUpgrade = (mode: ActiveViewerMode) => {
    const upgrade = remotePhase === "LiveScreenSession";
    const proceed = () => {
      if (upgrade) {
        void run((shell) => shell.upgradeRemoteMode(mode, "PrimaryCaregiver"));
      } else {
        void run((shell) => shell.requestRemoteScreen(mode, preAuthorized, "PrimaryCaregiver"));
      }
    };
    if (!freshBiometric) {
      void run((shell) => shell.completeHelpBiometric("PrimaryCaregiver")).then((exit) => {
        if (Exit.isSuccess(exit)) proceed();
      });
      return;
    }
    proceed();
  };

  return (
    <div data-companion-tab="help-screen" className="flex flex-col gap-4">
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <RemoteMirrorFrame
        mode={mirrorModeOf(activeMode, requestedMode)}
        phase={mirrorPhaseOf(remotePhase)}
        protectedSurface={sidebandProtectedRedacted}
        sidebandSummary={sidebandSummaryOf(sidebandTask)}
        seniorName={seniorLabel}
        countdownSec={managedCountdownSec > 0 ? managedCountdownSec : 10}
        pointer={pointer}
        onPointerPlace={(coord) => {
          setPointer(coord);
          void run((shell) => shell.sendCoPilotPointer(coord.x, coord.y));
        }}
        onTakeoverTap={(coord) => {
          setPointer(coord);
          void run((shell) => shell.sendTakeoverTap(coord.x, coord.y));
        }}
        footer={
          <div className="flex w-full flex-wrap items-center gap-2">
            {REMOTE_MODE_CONTROLS.map(({ mode, label }) => {
              const active = activeMode === mode;
              const locked =
                remotePhase === "RequestedScreen" ||
                remotePhase === "CountdownManaged" ||
                active;
              return (
                <Button
                  key={mode}
                  variant={active ? "primary" : "outline"}
                  size="sm"
                  disabled={locked}
                  className="min-h-11 rounded-full"
                  onClick={() => launchOrUpgrade(mode)}
                >
                  {label}
                </Button>
              );
            })}
          </div>
        }
      />

      <TrustedCallingSection seniorLabel={seniorLabel} />
      <EmergencySection />
    </div>
  );
}
