// spec/companion/remoteHelp.md, "Trusted calls connect circle members and emergency break-glass stays bounded to 15 minutes during SOS"
import { Alert, Button, SignalBadge } from "@repo/ui";
import { ShieldAlert } from "lucide-react";
import type { CompanionRemoteHelp } from "../../gen/companion__remoteHelp.ts";
import { PRIMARY_ROLES, areaConnected, roleIn } from "../companionTypes.ts";
import { useActionFeedback, useRemoteHelpSelector, useSession } from "../useCompanion.ts";

const selectEmergencyState = (help: CompanionRemoteHelp) => help.emergencyState;

export function EmergencySection() {
  const session = useSession();
  const emergencyState = useRemoteHelpSelector(selectEmergencyState);
  const { error, run } = useActionFeedback();
  const connected = areaConnected(session, "emergency");
  const responder = roleIn(session, "emergency", PRIMARY_ROLES);

  return (
    <section aria-label="Emergency help" className="flex flex-col gap-3 rounded-card border border-border bg-card p-5 shadow-float">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-body font-bold text-foreground">Emergency</h2>
        {connected ? (
          <SignalBadge
            tone={emergencyState === "SosIdle" ? "ok" : "destructive"}
            size="sm"
            icon={<ShieldAlert size={14} />}
          >
            {emergencyState === "SosIdle" ? "Standby" : "Emergency Active"}
          </SignalBadge>
        ) : null}
      </div>

      {error ? <Alert variant="caution">{error}</Alert> : null}

      <p className="m-0 text-detail text-muted-foreground">For life-threatening emergencies, call 911 directly.</p>

      {emergencyState === "SosTriggered" && responder !== undefined ? (
        <Button
          variant="prominent"
          size="md"
          className="min-h-12 self-start rounded-full"
          onClick={() => void run((shell) => shell.openEmergencyBreakGlass())}
        >
          View Medical Info (15 min)
        </Button>
      ) : null}

      {emergencyState === "SosBreakGlassViewing" ? (
        <p className="m-0 text-detail text-foreground">Medical info only — passwords and billing stay locked.</p>
      ) : null}
    </section>
  );
}
