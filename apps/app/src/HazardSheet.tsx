// spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "A fall or a call for help alerts Susan's phone the same way"
import { type HazardKind, alertLine, alertOf, homePaused, roleOf } from "@repo/shared";
import { caregiverCallButtonLabel } from "@repo/platform";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, PageHeading, PageText, Panel } from "@repo/ui";
import { Droplets, Flame, ShieldAlert, Video, Wind, Wrench } from "lucide-react";
import { useState } from "react";
import { primaryHelperNameOf } from "./carePlatform.vibe";
import { OverPage } from "./PageLayer.tsx";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";
const selectGraceClosed = (w: { assistant: { presentation: string } } | undefined) => w?.assistant.presentation === "Closed";

const hazardOptions: readonly {
  readonly kind: HazardKind;
  readonly label: string;
  readonly guidance: string;
  readonly icon: typeof Wind;
}[] = [
  {
    kind: "GasSmell",
    label: "Gas smell",
    guidance: "Leave the house now and go to a safe place outside. Do not turn lights or switches on or off.",
    icon: Wind,
  },
  {
    kind: "WaterWontStop",
    label: "Water won’t stop",
    guidance: "Step away from wet floors and turn off the water shutoff valve only if you can reach it safely.",
    icon: Droplets,
  },
  {
    kind: "SmokeOrSparks",
    label: "Smoke or sparks",
    guidance: "Leave the house now and move to fresh air away from smoke or electrical sparks.",
    icon: Flame,
  },
];

function deliveryText(line: ReturnType<typeof alertLine>, helperName: string): string {
  switch (line) {
    case "NoAlertLine":
      return "";
    case "LeaveNowTellingSusan":
      return `Leave now — letting ${helperName} know…`;
    case "UseYourPhoneTellingSusan":
      return `Use your phone — letting ${helperName} know…`;
    case "SusanHasYourMessage":
      return `${helperName}’s phone got your message.`;
    case "CouldNotReachSusan":
      return `I couldn’t reach ${helperName}. Try calling from your phone or asking a neighbor.`;
    case "NoInternetCallSusan":
      return `No internet right now. Call ${helperName} from your phone.`;
  }
}

export function HazardChooserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (next: boolean) => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline) ?? false;
  const helperName = primaryHelperNameOf(snapshot.circle);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-4">
        <DialogTitle>What’s happening at home?</DialogTitle>
        {online ? (
          <PageText tone="secondary">
            Grace will show immediate safety steps and let {helperName} know right away.
          </PageText>
        ) : (
          <Alert variant="destructive" icon={<ShieldAlert size={22} aria-hidden />}>
            If you smell gas or smoke, leave the house now. There’s no internet, so Grace can’t reach {helperName}. Call {helperName} from your phone.
          </Alert>
        )}
        <div className="flex flex-col gap-3">
          {hazardOptions.map(({ kind, label, icon: Icon }) => (
            <Button
              key={kind}
              variant="tinted-warn"
              size="pill"
              className="w-full justify-start"
              data-story='spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"'
              data-quint="reportHomeHazard"
              onClick={() => {
                onOpenChange(false);
                void run((care) => care.reportHomeHazard(kind, online));
              }}
            >
              <Icon size={22} aria-hidden />
              {label}
            </Button>
          ))}
        </div>
        <DialogActions>
          <Button variant="tinted" size="pill" onClick={() => onOpenChange(false)}>Cancel</Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export function ActiveHazardSheet() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const online = useWorkspaceSelector(selectOnline) ?? false;
  const graceClosed = useWorkspaceSelector(selectGraceClosed) ?? true;
  const { circle, remote } = snapshot;
  const primaryId = circle.knownIds.find((id) => roleOf(circle, id) === "PrimaryCaregiver") ?? "primary";
  const helperName = primaryHelperNameOf(circle);

  const hasHazard = homePaused(circle);
  const helpAlert = alertOf(circle, "HelpAsked");
  const hasHelp = helpAlert.tag !== "NoAlert";
  const incomingCall = remote.phase === "Ringing" && remote.caller !== "" && remote.caller !== "senior";
  const remoteAsk = remote.sharePhase === "ShareAsked";
  const activeKinds = circle.openProblems;
  const eventKey = `${circle.alertsSent}:${activeKinds.join(",")}:${hasHelp}`;
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const open = (hasHazard || (hasHelp && graceClosed)) && !incomingCall && !remoteAsk && dismissedKey !== eventKey;
  const activeDetails = hazardOptions.filter((h) => activeKinds.includes(h.kind));
  const hasWater = activeKinds.includes("WaterWontStop");
  const statusLine = hasHazard
    ? deliveryText(alertLine("HomeProblem", alertOf(circle, "HomeProblem")), helperName)
    : hasHelp
      ? deliveryText(alertLine("HelpAsked", helpAlert), helperName)
      : "";

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setDismissedKey(eventKey); }}>
      {open && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-5" data-active-hazard-sheet={hasHazard ? "hazard" : "help"} data-tablet-only="true">
        <div className="flex items-center gap-3 text-alert">
          <ShieldAlert size={30} strokeWidth={2.2} aria-hidden />
          <DialogTitle>{hasHazard ? "Safety steps" : `Message for ${helperName}`}</DialogTitle>
        </div>

        {activeDetails.map((item) => (
          <Panel key={item.kind} className="flex flex-col gap-1.5">
            <PageHeading level="section">{item.label}</PageHeading>
            <PageText>{item.guidance}</PageText>
          </Panel>
        ))}

        {!hasHazard && hasHelp ? (
          <Panel>
            <PageText>
              {online
                ? `I can’t call for help from this tablet. Please use your phone now. I’m letting ${helperName} know.`
                : `There’s no internet, so Grace can’t reach ${helperName}. Call ${helperName} from your phone.`}
            </PageText>
          </Panel>
        ) : null}

        {statusLine ? (
          <Alert variant={online ? "info" : "destructive"}>{statusLine}</Alert>
        ) : null}

        {hasHazard ? (
          <PageText tone="secondary">Other home visits are paused until you say everything is okay.</PageText>
        ) : null}

        <DialogActions className="flex-wrap">
          {hasHazard ? (
            <>
              {hasWater ? (
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={!online}
                  onClick={() => {
                    setDismissedKey(eventKey);
                    void send({ type: "visit", destination: "Services" });
                  }}
                >
                  <Wrench size={22} aria-hidden />
                  Find a plumber now
                </Button>
              ) : null}
              <Button
                variant={hasWater ? "tinted" : "prominent"}
                size="pill"
                data-story='spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"'
                data-quint="closeHomeHazard"
                onClick={() => void run((care) => care.closeHomeHazard())}
              >
                Everything is okay now
              </Button>
              <Button variant="tinted" size="pill" onClick={() => setDismissedKey(eventKey)}>
                Close
              </Button>
            </>
          ) : (
            <>
              {remote.videoCallingEnabled ? (
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={!online}
                  data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
                  data-quint="placeCall"
                  onClick={() => {
                    void run((care) => care.closeHelpAlert());
                    void run((care) => care.placeCall(primaryId));
                    void send({ type: "visit", destination: "VideoCalling" });
                  }}
                >
                  <Video size={22} aria-hidden />
                  {caregiverCallButtonLabel(helperName)}
                </Button>
              ) : null}
              <Button
                variant={remote.videoCallingEnabled ? "tinted" : "prominent"}
                size="pill"
                data-story='spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"'
                data-quint="closeHelpAlert"
                onClick={() => void run((care) => care.closeHelpAlert())}
              >
                Close
              </Button>
            </>
          )}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
