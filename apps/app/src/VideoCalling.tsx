// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Someone asks to join"; spec/shared/calling.md, "Story: Get help from Grace Help"
import { Alert, AppWindow, Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge, StopSafeZonePill } from "@repo/ui";
import { HeadphoneOff, Mic, MicOff, MonitorUp, PhoneOff, UserPlus, Video, VideoOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { type CarePlatformSnapshot, isRemoteStopPillVisible } from "./carePlatform.vibe";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

function personLabel(snapshot: CarePlatformSnapshot, id: string): string {
  if (id === "graceHelp") return "Grace Help";
  if (id === "senior") return "You";
  const found = snapshot.circle.people[id]?.name;
  return found && found !== "" ? found : id.charAt(0).toUpperCase() + id.slice(1);
}

function accessCaption(snapshot: CarePlatformSnapshot, id: string): string {
  if (id === "graceHelp") return "Support desk";
  const access = snapshot.circle.people[id]?.access;
  if (access === "HelpOnScreen") return "Can help on your screen";
  if (access === "SeeScreen") return "Can see your screen";
  return "Video calls only";
}

function LiveCallStage({
  snapshot,
  activeWithName,
  addable,
  onOpenInvite,
}: {
  snapshot: CarePlatformSnapshot;
  activeWithName: string;
  addable: readonly string[];
  onOpenInvite: () => void;
}) {
  const { run } = useCarePlatformActions();
  const { remote } = snapshot;
  const micMuted = remote.micOff.includes("senior");
  const camOff = remote.camOff.includes("senior");
  const sharing = isRemoteStopPillVisible(remote.sharePhase);
  const shareViewers = remote.joined.filter((id) => id !== "senior" && (remote.seeScreen.includes(id) || id === "graceHelp"));
  const graceHelpInCall = remote.joined.includes("graceHelp");

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col gap-5 bg-surface-soft p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SignalBadge tone="ok" size="sm">On call</SignalBadge>
            <PageHeading level="title">
              {remote.joined.filter((id) => id !== "senior").map((id) => personLabel(snapshot, id)).join(", ") || activeWithName}
            </PageHeading>
          </div>
          {sharing ? (
            <StopSafeZonePill
              kind="stop-sharing"
              countdown={remote.sharePhase === "ShareCountdown" ? `${remote.countdownLeft}s` : undefined}
              onClick={() => void run((care) => care.killRemoteSession("StopSafeZonePill"))}
            />
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {remote.joined.map((id) => {
            const name = personLabel(snapshot, id);
            const muted = remote.micOff.includes(id);
            const videoDisabled = remote.camOff.includes(id);
            return (
              <Panel key={id} variant="white" className="flex flex-col items-center gap-3 py-6 text-center">
                <Avatar name={name} size={72} />
                <div className="text-body-lg font-bold text-foreground">{name}</div>
                <div className="flex flex-wrap justify-center gap-2">
                  {muted ? <SignalBadge tone="neutral" size="sm">Muted</SignalBadge> : null}
                  {videoDisabled ? <SignalBadge tone="neutral" size="sm">Camera off</SignalBadge> : null}
                </div>
              </Panel>
            );
          })}
        </div>

        {remote.joinAsked.length > 0 ? (
          <div className="flex flex-col gap-2">
            {remote.joinAsked.map((person) => (
              <ListRow
                key={person}
                title={`${personLabel(snapshot, person)} wants to join`}
                trailing={
                  <div className="flex gap-2">
                    <Button variant="prominent" size="compact" onClick={() => void run((care) => care.inviteToCall(person))}>
                      Let in
                    </Button>
                    <Button variant="tinted" size="compact" onClick={() => void run((care) => care.turnDownJoin(person))}>
                      Not now
                    </Button>
                  </div>
                }
              />
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button variant={micMuted ? "prominent" : "tinted"} size="pill" onClick={() => void run((care) => care.setCallMic(micMuted))}>
            {micMuted ? <MicOff size={22} aria-hidden /> : <Mic size={22} aria-hidden />}
            {micMuted ? "Unmute" : "Mute"}
          </Button>
          <Button variant={camOff ? "prominent" : "tinted"} size="pill" onClick={() => void run((care) => care.setCallCamera(camOff))}>
            {camOff ? <VideoOff size={22} aria-hidden /> : <Video size={22} aria-hidden />}
            {camOff ? "Camera on" : "Camera off"}
          </Button>
          {!sharing && shareViewers.length > 0 ? (
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.startScreenSharing(shareViewers))}>
              <MonitorUp size={22} aria-hidden />
              Share my screen
            </Button>
          ) : null}
          {graceHelpInCall && sharing && !remote.graceHelpMayTap ? (
            <Button variant="tinted" size="pill" onClick={() => void run((care) => care.letGraceHelpTap())}>
              Let Grace Help tap
            </Button>
          ) : null}
          {addable.length > 0 && remote.people.length < 4 ? (
            <Button variant="tinted" size="pill" onClick={onOpenInvite}>
              <UserPlus size={22} aria-hidden />
              Add someone
            </Button>
          ) : null}
          <Button variant="destructive" size="pill" className="ml-auto" onClick={() => void run((care) => care.hangUp())}>
            <PhoneOff size={22} aria-hidden />
            End call
          </Button>
        </div>
      </Panel>
    </div>
  );
}

export function VideoCalling({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline);
  const [inviteOpen, setInviteOpen] = useState(false);

  const { remote } = snapshot;
  const callable = remote.callable;
  const inLiveCall = remote.phase === "Live";
  const isRinging = remote.phase === "Ringing";
  const activeWithName = remote.withWhom ? personLabel(snapshot, remote.withWhom) : "Your family";
  const addable = callable.filter((id) => !remote.people.includes(id));

  return (
    <AppWindow
      {...cover}
      title="Video calling"
      icon={<Video size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Video calling"
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        {!online && (
          <Alert variant="caution" icon={<HeadphoneOff size={24} aria-hidden />}>
            Video calls need the internet.
          </Alert>
        )}

        {snapshot.lastNotice ? <Alert variant="caution">{snapshot.lastNotice}</Alert> : null}

        {isRinging && remote.caller === "senior" ? (
          <Panel className="flex flex-col items-center gap-5 py-8 text-center">
            <Avatar name={activeWithName} size={96} />
            <div className="flex flex-col gap-1">
              <PageHeading level="title">
                {remote.ringDelivered ? `Ringing ${activeWithName}…` : `Calling ${activeWithName}…`}
              </PageHeading>
              <PageText tone="secondary">Your camera will turn on as soon as they answer.</PageText>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="prominent" size="pill" onClick={() => void run((care) => care.connectCurrentCall())}>
                Answer preview
              </Button>
              <Button variant="destructive" size="pill" onClick={() => void run((care) => care.cancelCall())}>
                <PhoneOff size={22} aria-hidden />
                Cancel call
              </Button>
            </div>
          </Panel>
        ) : inLiveCall ? (
          <LiveCallStage snapshot={snapshot} activeWithName={activeWithName} addable={addable} onOpenInvite={() => setInviteOpen(true)} />
        ) : (
          <>
            {remote.phase === "Ended" && remote.endReason !== "NotEnded" ? (
              <Panel className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-body-lg font-bold text-foreground">
                    {remote.endReason === "Missed"
                      ? `${activeWithName} didn’t answer`
                      : remote.endReason === "Dropped"
                        ? "The call dropped"
                        : "Call ended"}
                  </div>
                  {remote.missedNotified ? (
                    <PageText tone="secondary">Grace let {activeWithName} know you called.</PageText>
                  ) : null}
                </div>
                {remote.withWhom ? (
                  <Button variant="prominent" size="pill" disabled={!online} onClick={() => void run((care) => care.placeCall(remote.withWhom))}>
                    Call again
                  </Button>
                ) : null}
              </Panel>
            ) : null}

            {!remote.configured ? (
              <EmptyState title="Video calling isn’t set up yet">
                <PageText tone="secondary">Ask a family member to pair the Companion app so you can tap their face to call.</PageText>
              </EmptyState>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {callable.map((id) => {
                  const name = personLabel(snapshot, id);
                  const missed = remote.missedFrom === id;
                  return (
                    <Panel key={id} variant="white" className="flex flex-col items-center gap-4 p-6 text-center shadow-tile">
                      <Avatar name={name} size={84} />
                      <div className="flex flex-col items-center gap-1">
                        <div className="text-title-sm font-bold text-foreground">{name}</div>
                        <div className="text-body text-muted-foreground">{accessCaption(snapshot, id)}</div>
                        {missed ? <SignalBadge tone="signal" size="sm">Missed call</SignalBadge> : null}
                      </div>
                      <Button variant="prominent" size="pill" className="mt-auto w-full" disabled={!online} onClick={() => void run((care) => care.placeCall(id))}>
                        <Video size={22} aria-hidden />
                        Call {name}
                      </Button>
                    </Panel>
                  );
                })}
                {remote.supportStaffed ? (
                  <Panel variant="white" className="flex flex-col items-center gap-4 p-6 text-center shadow-tile">
                    <Avatar name="Grace Help" size={84} />
                    <div className="flex flex-col items-center gap-1">
                      <div className="text-title-sm font-bold text-foreground">Grace Help</div>
                      <div className="text-body text-muted-foreground">Live tablet help desk</div>
                    </div>
                    <Button variant="tinted" size="pill" className="mt-auto w-full" disabled={!online} onClick={() => void run((care) => care.placeCall("graceHelp"))}>
                      <Video size={22} aria-hidden />
                      Call Grace Help
                    </Button>
                  </Panel>
                ) : null}
              </div>
            )}

            <Panel>
              <SettingsSwitchRow
                label="Quiet hours"
                description="Silence incoming rings at night while keeping calls from family available if they ring anyway."
                checked={remote.quietHours}
                onCheckedChange={(checked) => void run((care) => care.setQuietHours(checked))}
              />
            </Panel>
          </>
        )}

        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogContent className="gap-4">
            <DialogTitle>Add someone to the call</DialogTitle>
            <div className="flex flex-col gap-2.5">
              {addable.map((id) => (
                <ListRow
                  key={id}
                  title={personLabel(snapshot, id)}
                  subtitle={accessCaption(snapshot, id)}
                  trailing={
                    <Button
                      variant="prominent"
                      size="compact"
                      onClick={() => {
                        setInviteOpen(false);
                        void run((care) => care.inviteToCall(id));
                      }}
                    >
                      Add
                    </Button>
                  }
                />
              ))}
            </div>
            <DialogActions>
              <Button variant="tinted" size="pill" onClick={() => setInviteOpen(false)}>Close</Button>
            </DialogActions>
          </DialogContent>
        </Dialog>
      </div>
    </AppWindow>
  );
}

export function IncomingCallOverlay() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const { remote } = snapshot;
  const incoming = remote.phase === "Ringing" && remote.caller !== "" && remote.caller !== "senior";
  const callerName = incoming ? personLabel(snapshot, remote.caller) : "";
  return (
    <Dialog open={incoming} onOpenChange={() => {}}>
      <DialogContent className="gap-5 text-center">
        <div className="flex flex-col items-center gap-3">
          <Avatar name={callerName || "Family"} size={88} />
          <DialogTitle>{callerName}</DialogTitle>
          <PageText tone="secondary">Video call</PageText>
        </div>
        <div className="mt-4 flex items-center justify-between gap-6">
          <Button variant="destructive" size="pill" onClick={() => void run((care) => care.declineCall())}>
            <PhoneOff size={22} aria-hidden />
            Decline
          </Button>
          <Button
            variant="prominent"
            size="pill"
            onClick={() => {
              void run((care) => care.answerCall());
              void send({ type: "visit", destination: "VideoCalling" });
            }}
          >
            <Video size={22} aria-hidden />
            Answer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
