// spec/companion/remoteHelp.md, "Story: Launch biometric-gated remote screen sharing with live task-state sideband"
import { Alert, Button, RemoteMirrorFrame, type RemoteMirrorMode, type RemoteMirrorPhase } from "@repo/ui";
import { roleMayUseMode, type CompanionRemoteHelp, type SidebandTask } from "../../gen/companion__remoteHelp.ts";
import { FAMILY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import type { ActiveViewerMode } from "../nativePlugins.ts";
import { shallowEqual, useActionFeedback, useRemoteHelpSelector, useSession } from "../useCompanion.ts";

const selectMirrorState = (help: CompanionRemoteHelp) => ({
  remotePhase: help.remotePhase,
  activeMode: help.activeMode,
  requestedMode: help.requestedMode,
  sidebandTask: help.sidebandTask,
  sidebandProtectedRedacted: help.sidebandProtectedRedacted,
  managedCountdownSec: help.managedCountdownSec,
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

export function RemoteSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const { remotePhase, activeMode, requestedMode, sidebandTask, sidebandProtectedRedacted, managedCountdownSec } =
    useRemoteHelpSelector(selectMirrorState, shallowEqual);
  const { error, run } = useActionFeedback();
  const role = roleIn(session, "remote", FAMILY_ROLES);

  if (!areaConnected(session, "remote")) return null;

  return (
    <>
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <RemoteMirrorFrame
        mode={mirrorModeOf(activeMode, requestedMode)}
        phase={mirrorPhaseOf(remotePhase)}
        protectedSurface={sidebandProtectedRedacted}
        sidebandSummary={sidebandSummaryOf(sidebandTask)}
        seniorName={seniorLabel}
        countdownSec={managedCountdownSec}
        footer={
          remotePhase === "IdleHelp" && role !== undefined ? (
            <div className="flex w-full flex-wrap items-center gap-2">
              {REMOTE_MODE_CONTROLS.filter(({ mode }) => roleMayUseMode(role, mode)).map(({ mode, label }) => (
                <Button
                  key={mode}
                  variant="outline"
                  size="sm"
                  className="min-h-11 rounded-full"
                  onClick={() => void run((shell) => shell.requestRemoteScreen(mode))}
                >
                  {label}
                </Button>
              ))}
            </div>
          ) : undefined
        }
      />
    </>
  );
}
