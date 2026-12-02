// spec/companion/remoteHelp.md, "Story: Help on her screen from my phone only as far as I am allowed"
import { Alert, Button, RemoteMirrorFrame, type RemoteMirrorMode, type RemoteMirrorPhase } from "@repo/ui";
import { modeAllowed, type CompanionRemoteHelp } from "../../gen/companion__remoteHelp.ts";
import { FAMILY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import type { ActiveViewerMode } from "../nativePlugins.ts";
import { useActionFeedback, useRemoteHelpSelector, useSession } from "../useCompanion.ts";

const selectHelp = (help: CompanionRemoteHelp) => help;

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

function mirrorModeOf(helpMode: CompanionRemoteHelp["helpMode"]): RemoteMirrorMode {
  return helpMode === "NoRemoteMode" ? "ViewOnly" : helpMode;
}


export function RemoteSection({ seniorLabel }: { readonly seniorLabel: string }) {
  const session = useSession();
  const help = useRemoteHelpSelector(selectHelp);
  const { error, run } = useActionFeedback();
  const role = roleIn(session, "remote", FAMILY_ROLES);

  if (!areaConnected(session, "remote")) return null;

  return (
    <>
      {error ? <Alert variant="caution">{error}</Alert> : null}

      <RemoteMirrorFrame
        mode={mirrorModeOf(help.helpMode)}
        phase={mirrorPhaseOf(help.remotePhase)}
        seniorName={seniorLabel}
        countdownSec={help.managedCountdownSec}
        footer={
          help.remotePhase === "LiveScreenSession" && role !== undefined ? (
            <div className="flex w-full flex-wrap items-center gap-2">
              {REMOTE_MODE_CONTROLS.filter(({ mode }) => mode !== help.helpMode && modeAllowed(help.myRole, help.myAccess, mode)).map(({ mode, label }) => (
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
