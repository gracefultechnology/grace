// spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"; spec/shared/careCircle.md, "A fall or a call for help alerts Susan's phone the same way"
import { type HazardKind, alertLine, alertOf, homePaused, personOf, roleOf } from "@repo/shared";
import { caregiverCallButtonLabel } from "@repo/platform";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, PageHeading, PageText, Panel } from "@repo/ui";
import { Droplets, Flame, ShieldAlert, Video, Wind } from "lucide-react";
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

function deliveryText(line: ReturnType<typeof alertLine>): string {
  switch (line) {
    case "NoAlertLine":
      return "";
    case "LeaveNowTellingSusan":
      return "Leave now — letting Susan know…";
    case "UseYourPhoneTellingSusan":
      return "Use your phone — letting Susan know…";
    case "SusanHasYourMessage":
      return "Susan’s phone got your message.";
    case "CouldNotReachSusan":
      return "I couldn’t reach Susan. Try calling her or a neighbor.";
    case "NoInternetCallSusan":
      return "No internet right now. Try calling Susan on your phone.";
  }
}

export function HazardChooserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (next: boolean) => void }) {
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline) ?? false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4">
        <DialogTitle>What’s happening at home?</DialogTitle>
        <PageText tone="secondary">Grace will show immediate safety steps and let Susan know right away.</PageText>
        <div className="flex flex-col gap-3">
          {hazardOptions.map(({ kind, label, icon: Icon }) => (
            <Button
              key={kind}
              variant="tinted-warn"
              size="pill"
              className="w-full justify-start"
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

  const hasHazard = homePaused(circle);
  const helpAlert = alertOf(circle, "HelpAsked");
  const hasHelp = helpAlert.tag !== "NoAlert";
  const incomingCall = remote.phase === "Ringing" && remote.caller !== "" && remote.caller !== "senior";
  const remoteAsk = remote.sharePhase === "ShareAsked";
  const open = (hasHazard || (hasHelp && graceClosed)) && !incomingCall && !remoteAsk;
  const primaryId = circle.knownIds.find((id) => roleOf(circle, id) === "PrimaryCaregiver") ?? "primary";
  const caregiverName = personOf(circle, primaryId).name || "Susan";
  const activeKinds = circle.openProblems;
  const activeDetails = hazardOptions.filter((h) => activeKinds.includes(h.kind));
  const statusLine = hasHazard
    ? deliveryText(alertLine("HomeProblem", alertOf(circle, "HomeProblem")))
    : hasHelp
      ? deliveryText(alertLine("HelpAsked", helpAlert))
      : "";

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="gap-5" data-active-hazard-sheet={hasHazard ? "hazard" : "help"}>
        <div className="flex items-center gap-3 text-alert">
          <ShieldAlert size={30} strokeWidth={2.2} aria-hidden />
          <DialogTitle>{hasHazard ? "Safety steps" : `Message sent to ${caregiverName}`}</DialogTitle>
        </div>

        {activeDetails.map((item) => (
          <Panel key={item.kind} className="flex flex-col gap-1.5">
            <PageHeading level="section">{item.label}</PageHeading>
            <PageText>{item.guidance}</PageText>
          </Panel>
        ))}

        {!hasHazard && hasHelp ? (
          <Panel>
            <PageText>I can&apos;t call for help from this tablet. Please use your phone now. I&apos;m letting {caregiverName} know.</PageText>
          </Panel>
        ) : null}

        {statusLine ? (
          <Alert variant="info">{statusLine}</Alert>
        ) : null}

        {hasHazard ? (
          <PageText tone="secondary">Other home visits are paused until you say everything is okay.</PageText>
        ) : null}

        <DialogActions>
          {hasHazard ? (
            <Button variant="prominent" size="pill" onClick={() => void run((care) => care.closeHomeHazard())}>
              Everything is okay now
            </Button>
          ) : (
            <>
              <Button
                variant="prominent"
                size="pill"
                disabled={!online}
                onClick={() => {
                  void run((care) => care.closeHelpAlert());
                  void run((care) => care.placeCall(primaryId));
                  void send({ type: "visit", destination: "VideoCalling" });
                }}
              >
                <Video size={22} aria-hidden />
                {caregiverCallButtonLabel(caregiverName)}
              </Button>
              <Button variant="tinted" size="pill" onClick={() => void run((care) => care.closeHelpAlert())}>
                Close
              </Button>
            </>
          )}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
