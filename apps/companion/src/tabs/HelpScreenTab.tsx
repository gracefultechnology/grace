// spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"; spec/companion/remoteHelp.md, "Story: Place trusted family calls and coordinate emergency response"
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Input,
  Panel,
  RemoteMirrorFrame,
  SignalBadge,
  StopSafeZonePill,
  Switch,
  type RemoteMirrorMode,
  type RemoteMirrorPhase,
  type RemotePointerCoord,
} from "@repo/ui";
import {
  EyeOff,
  Fingerprint,
  MessageSquare,
  Phone,
  PhoneOff,
  Radio,
  ShieldAlert,
  Video,
} from "lucide-react";
import { useState } from "react";
import { biometricFresh, type SidebandTask } from "../../gen/companion__remoteHelp.ts";
import {
  resolvedSeniorLabel,
  type CompanionRemoteHelp,
} from "../companion.vibe";
import type { ActiveViewerMode } from "../nativePlugins.ts";
import {
  useCompanionAction,
  useCompanionSnapshot,
  useRemoteHelp,
  useTodayDigest,
} from "../useCompanion.ts";

type PendingBiometricIntent =
  | { readonly kind: "remote"; readonly mode: ActiveViewerMode; readonly upgrade: boolean }
  | { readonly kind: "break-glass" };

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

function mirrorModeOf(help: CompanionRemoteHelp): RemoteMirrorMode {
  const mode = help.activeMode !== "NoRemoteMode" ? help.activeMode : help.requestedMode;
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
      return "Protected screen (FLAG_SECURE)";
    case "SidebandIdle":
      return "Viewer-only client ready";
  }
}

function TrustedCallingSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const { state: help, can } = useRemoteHelp();
  const snapshot = useCompanionSnapshot();
  const runAction = useCompanionAction();
  const [rttDraft, setRttDraft] = useState("");

  const canStartCall = can({ type: "startFamilyCall" }, "PrimaryCaregiver");
  const canAnswerCall = can({ type: "answerFamilyCall" }, "SeniorTablet");
  const canEndCall = can({ type: "endFamilyCall" }, "PrimaryCaregiver");
  const dropInConsented = snapshot.calling.dropInConsentedIds.includes("primary");
  const callActive = help.callState !== "CallIdle" || snapshot.calling.phase === "DropInCountdown";

  return (
    <section aria-label="Trusted circle calling" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Trusted-Circle Calling &amp; RTT</h2>
        <SignalBadge tone={help.callState === "CallActive" ? "signal" : "info"} size="sm" dot={help.callState === "CallActive"}>
          {snapshot.calling.phase === "DropInCountdown" ? "Drop-In 10s" : help.callState}
        </SignalBadge>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="prominent"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.startTrustedCall("VideoCall"))}
        >
          <Video aria-hidden size={17} />
          Video Call {seniorLabel}
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canStartCall}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.startTrustedCall("VoiceOnly"))}
        >
          <Phone aria-hidden size={17} />
          Voice Call
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canAnswerCall}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.answerTrustedCall())}
        >
          Answer on Tablet
        </Button>
        <Button
          variant="outline"
          size="md"
          disabled={!canEndCall}
          className="min-h-11 rounded-full border-destructive/35 text-destructive"
          onClick={() => void runAction((shell) => shell.endTrustedCall())}
        >
          <PhoneOff aria-hidden size={17} />
          End Call
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-tile bg-surface-subtle px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <Switch
            size="sm"
            aria-label="Trusted Drop-In consent"
            checked={dropInConsented}
            onCheckedChange={(checked) => void runAction((shell) => shell.setDropInConsent(checked))}
          />
          <span className="text-detail font-semibold text-foreground">Consented Drop-In</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!dropInConsented || callActive}
          className="min-h-11 rounded-full"
          onClick={() => void runAction((shell) => shell.startTrustedDropIn())}
        >
          <Radio aria-hidden size={15} />
          Start Drop-In
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Input
          aria-label="Real-time text message"
          placeholder="Send Real-Time Text (RTT) caption"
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
            setRttDraft("");
            void runAction((shell) => shell.sendRttMessage(text));
          }}
        >
          <MessageSquare aria-hidden size={16} />
          Send RTT
        </Button>
      </div>

      {snapshot.rttMessages.length > 0 ? (
        <Panel variant="tinted" className="flex flex-col gap-1.5 rounded-tile px-4 py-3">
          {snapshot.rttMessages.map((msg) => (
            <div key={msg.seq} className="text-detail text-foreground">
              <span className="font-bold">{msg.sender}:</span> {msg.text}
            </div>
          ))}
        </Panel>
      ) : null}
    </section>
  );
}

function EmergencySection({
  onRequestBreakGlass,
}: {
  readonly onRequestBreakGlass: () => void;
}) {
  const { state: help, can } = useRemoteHelp();
  const snapshot = useCompanionSnapshot();
  const runAction = useCompanionAction();

  const canTrigger = can({ type: "triggerEmergencyResponse" }, "SeniorTablet");
  const canResolve = can({ type: "resolveEmergencyResponse" }, "PrimaryCaregiver");
  const breakGlassOpen = help.emergencyState === "SosBreakGlassViewing";

  return (
    <section aria-label="Emergency SOS and Break-Glass" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Emergency SOS &amp; Medical Break-Glass</h2>
        <SignalBadge
          tone={help.emergencyState === "SosIdle" ? "ok" : "destructive"}
          size="sm"
          icon={<ShieldAlert size={14} />}
        >
          {help.emergencyState}
        </SignalBadge>
      </div>

      {help.emergencyState === "SosIdle" ? (
        <Button
          variant="destructive"
          size="md"
          disabled={!canTrigger}
          className="min-h-12 rounded-full text-control font-bold"
          onClick={() => void runAction((shell) => shell.triggerEmergencySos())}
        >
          Trigger Emergency SOS
        </Button>
      ) : (
        <div className="flex flex-col gap-3">
          <Alert variant="caution">
            Active Emergency SOS · Critical alert routed with 15-minute read-only Medical Break-Glass.
          </Alert>

          <div className="flex flex-wrap items-center gap-2.5">
            {!breakGlassOpen ? (
              <Button
                variant="prominent"
                size="md"
                className="min-h-12 rounded-full"
                onClick={onRequestBreakGlass}
              >
                Open 15m Medical Break-Glass
              </Button>
            ) : null}
            <StopSafeZonePill
              kind="emergency-cancel"
              size="compact"
              disabled={!canResolve}
              onClick={() => void runAction((shell) => shell.resolveEmergencySos())}
            />
          </div>

          {breakGlassOpen ? (
            <Panel variant="tinted" className="flex flex-col gap-2 rounded-tile px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-control font-bold text-foreground">Emergency Medical Profile (Read-Only)</span>
                <SignalBadge tone="warn" size="sm">
                  {help.emergencyBreakGlassRemainingMin}m remaining
                </SignalBadge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-detail">
                <SignalBadge tone={snapshot.breakGlass.readEmergencyMedical ? "ok" : "neutral"} size="sm">
                  Medical Summary: Allowed
                </SignalBadge>
                <SignalBadge tone={snapshot.breakGlass.readDnrAndInsurance ? "ok" : "neutral"} size="sm">
                  DNR &amp; Insurance: Allowed
                </SignalBadge>
                <SignalBadge tone="destructive" size="sm">
                  Password Vault: {snapshot.breakGlass.accessPasswordVault ? "Allowed" : "HARD DENIED"}
                </SignalBadge>
                <SignalBadge tone="destructive" size="sm">
                  Bill Pay / Finance: {snapshot.breakGlass.executeBillPay ? "Allowed" : "HARD DENIED"}
                </SignalBadge>
              </div>
            </Panel>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function HelpScreenTab() {
  const { state: help, can } = useRemoteHelp();
  const { state: today } = useTodayDigest();
  const snapshot = useCompanionSnapshot();
  const runAction = useCompanionAction();

  const seniorLabel = resolvedSeniorLabel(today.seniorName);
  const [pointer, setPointer] = useState<RemotePointerCoord>({ x: 50, y: 50 });
  const [bioIntent, setBioIntent] = useState<PendingBiometricIntent | null>(null);

  const freshBiometric = biometricFresh(help);
  const preAuthorized = today.careMode === "ManagedMemorySupport";
  const canAccept = can({ type: "acceptScreenSession" }, "SeniorTablet");
  const canStop = can({ type: "stopScreenSession" }, "SeniorTablet");
  const canToggleRedaction = can(
    {
      type: "receiveSidebandUpdate",
      taskStatus: help.sidebandProtectedRedacted ? "SidebandViewingHome" : "SidebandProtectedRedacted",
    },
    "SeniorTablet",
  );

  const launchOrUpgrade = (mode: ActiveViewerMode) => {
    const upgrade = help.remotePhase === "LiveScreenSession";
    if (!freshBiometric) {
      setBioIntent({ kind: "remote", mode, upgrade });
      return;
    }
    if (upgrade) {
      if (can({ type: "upgradeRemoteMode", mode }, "PrimaryCaregiver")) {
        void runAction((shell) => shell.upgradeRemoteMode(mode, "PrimaryCaregiver"));
      }
      return;
    }
    if (can({ type: "requestScreenSession", mode, preAuthorizedManaged: preAuthorized }, "PrimaryCaregiver")) {
      void runAction((shell) => shell.requestRemoteScreen(mode, preAuthorized, "PrimaryCaregiver"));
    }
  };

  const handleBreakGlassClick = () => {
    if (!freshBiometric) {
      setBioIntent({ kind: "break-glass" });
      return;
    }
    if (can({ type: "openEmergencyMedicalProfile" }, "PrimaryCaregiver")) {
      void runAction((shell) => shell.openEmergencyBreakGlass());
    }
  };

  const confirmBiometricStepUp = () => {
    const pending = bioIntent;
    setBioIntent(null);
    void runAction((shell) => shell.completeHelpBiometric("PrimaryCaregiver")).then(() => {
      if (!pending) return;
      if (pending.kind === "break-glass") {
        void runAction((shell) => shell.openEmergencyBreakGlass());
        return;
      }
      if (pending.upgrade) {
        void runAction((shell) => shell.upgradeRemoteMode(pending.mode, "PrimaryCaregiver"));
      } else {
        void runAction((shell) => shell.requestRemoteScreen(pending.mode, preAuthorized, "PrimaryCaregiver"));
      }
    });
  };

  return (
    <div data-companion-tab="help-screen" className="flex flex-col gap-4">
      <RemoteMirrorFrame
        mode={mirrorModeOf(help)}
        phase={mirrorPhaseOf(help.remotePhase)}
        protectedSurface={help.sidebandProtectedRedacted}
        viewportEpoch={snapshot.remoteSession.viewportEpoch}
        sidebandSummary={sidebandSummaryOf(help.sidebandTask)}
        seniorName={seniorLabel}
        countdownSec={help.managedCountdownSec || 10}
        pointer={pointer}
        onPointerPlace={(coord) => {
          setPointer(coord);
          void runAction((shell) => shell.sendCoPilotPointer(coord.x, coord.y));
        }}
        onTakeoverTap={(coord) => {
          setPointer(coord);
          void runAction((shell) => shell.sendTakeoverTap(coord.x, coord.y));
        }}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(["ViewOnly", "CoPilotPointer", "ActiveTakeover"] as const).map((mode) => {
                const active = help.activeMode === mode;
                const locked =
                  help.remotePhase === "RequestedScreen" ||
                  help.remotePhase === "CountdownManaged" ||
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
                    {mode === "ViewOnly"
                      ? "View Only"
                      : mode === "CoPilotPointer"
                        ? "Co-Pilot Pointer"
                        : "Active Takeover"}
                  </Button>
                );
              })}
              {canAccept ? (
                <Button
                  variant="prominent"
                  size="sm"
                  className="min-h-11 rounded-full"
                  onClick={() => void runAction((shell) => shell.acceptRemoteScreen())}
                >
                  Approve on {seniorLabel}&rsquo;s Tablet
                </Button>
              ) : null}
              {canToggleRedaction ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 rounded-full"
                  onClick={() =>
                    void runAction((shell) => shell.toggleProtectedSurface(!help.sidebandProtectedRedacted))
                  }
                >
                  <EyeOff aria-hidden size={15} />
                  {help.sidebandProtectedRedacted ? "Exit FLAG_SECURE" : "Simulate FLAG_SECURE"}
                </Button>
              ) : null}
            </div>
            {canStop ? (
              <StopSafeZonePill
                kind="stop-sharing"
                size="compact"
                onClick={() => void runAction((shell) => shell.stopRemoteScreen("SeniorTablet"))}
              />
            ) : null}
          </div>
        }
      />

      <TrustedCallingSection seniorLabel={seniorLabel} />
      <EmergencySection onRequestBreakGlass={handleBreakGlassClick} />

      <Dialog open={bioIntent !== null} onOpenChange={(open) => { if (!open) setBioIntent(null); }}>
        <DialogContent closeLabel="Close biometric step-up">
          <DialogTitle>Biometric Step-Up Required</DialogTitle>
          <Panel variant="tinted" className="flex items-center gap-3 rounded-tile px-4 py-3">
            <Fingerprint aria-hidden size={26} className="shrink-0 text-primary" />
            <span className="text-detail font-medium text-foreground">
              Verify with Face ID, Touch ID, or device biometrics to authorize{" "}
              {bioIntent?.kind === "break-glass"
                ? "15-minute Emergency Medical Break-Glass"
                : bioIntent?.mode ?? "remote assistance"}
              .
            </span>
          </Panel>
          <DialogActions>
            <Button
              variant="prominent"
              size="md"
              className="min-h-12 rounded-full text-control font-bold"
              onClick={confirmBiometricStepUp}
            >
              Verify Biometrics &amp; Continue
            </Button>
            <Button
              variant="outline"
              size="md"
              className="min-h-12 rounded-full"
              onClick={() => setBioIntent(null)}
            >
              Cancel
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}
