// spec/shared/calling.md, "Story: Call someone from the tablet"; spec/shared/calling.md, "Story: Answer a call"; spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Keep the call while using the tablet"; spec/shared/calling.md, "Story: Someone asks to join"; spec/shared/calling.md, "Story: Get help from Grace Help"
import { personOf } from "@repo/shared";
import { Alert, AppWindow, Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle, EmptyState, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { Mic, MicOff, MonitorUp, PhoneOff, UserPlus, Video, VideoOff } from "lucide-react";
import { useCallback, useState } from "react";
import { type CarePlatformSnapshot, isRemoteStopPillVisible } from "./carePlatform.vibe";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { OverPage } from "./PageLayer.tsx";
import { type Covered, useCarePlatform, useCarePlatformActions, useCareSurface, useWorkspaceActions } from "./useApp.ts";

function personLabel(snapshot: CarePlatformSnapshot, id: string): string {
  if (id === "graceHelp") return "Grace Help";
  if (id === "senior") return "You";
  const found = personOf(snapshot.circle, id).name;
  return found !== "" ? found : id.charAt(0).toUpperCase() + id.slice(1);
}

function accessCaption(snapshot: CarePlatformSnapshot, id: string): string {
  if (id === "graceHelp") return "Support desk";
  if (!snapshot.remoteControlEnabled) return "Video calls only";
  const person = personOf(snapshot.circle, id);
  const canControl = person.canControlScreen;
  if (person.canViewScreen && canControl) return "Can see and control your screen";
  if (canControl) return "Can control your screen";
  if (person.canViewScreen) return "Can see your screen";
  return "Video calls only";
}

function attachMedia(el: HTMLMediaElement | null, stream: MediaStream | null) {
  if (!el) return;
  if (el.srcObject !== stream) el.srcObject = stream;
  if (stream !== null) {
    const playPromise = el.play();
    if (playPromise !== undefined) void playPromise.catch(() => undefined);
  }
}

function RemoteParticipantTile({
  identity,
  name,
  video,
  audio,
  muted,
  videoDisabled,
  roomName,
  url,
}: {
  identity: string;
  name: string;
  video: MediaStream | null;
  audio: MediaStream | null;
  muted: boolean;
  videoDisabled: boolean;
  roomName?: string;
  url?: string;
}) {
  const bindVideo = useCallback((el: HTMLVideoElement | null) => {
    attachMedia(el, video);
  }, [video]);
  const bindAudio = useCallback((el: HTMLAudioElement | null) => {
    attachMedia(el, audio);
  }, [audio]);

  return (
    <div
      data-participant-tile={identity}
      className="relative overflow-hidden rounded-row border border-border bg-card shadow-tile"
    >
      <video
        ref={bindVideo}
        autoPlay
        playsInline
        aria-label={`Video from ${name}`}
        data-livekit-room={roomName}
        data-livekit-url={url}
        className="h-[240px] w-full bg-surface-subtle object-cover"
      />
      <audio ref={bindAudio} autoPlay aria-label={`Audio from ${name}`} />
      {video === null ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
          <Avatar name={name} size={64} />
          <div className="text-body-lg font-bold text-foreground">{name}</div>
        </div>
      ) : null}
      <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-card/90 px-3 py-1 text-caption font-bold text-foreground shadow-tile">
          {name}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {muted ? <SignalBadge tone="neutral" size="sm">Muted</SignalBadge> : null}
          {videoDisabled ? <SignalBadge tone="neutral" size="sm">Camera off</SignalBadge> : null}
        </div>
      </div>
    </div>
  );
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
  const { remote, livekit, liveCall } = snapshot;
  const micMuted = remote.micOff.includes("senior");
  const camOff = remote.camOff.includes("senior");
  const sharing = isRemoteStopPillVisible(remote.sharePhase);
  const shareViewers = remote.joined.filter((id) => id !== "senior" && (remote.seeScreen.includes(id) || id === "graceHelp"));
  const graceHelpInCall = remote.joined.includes("graceHelp");
  const remoteIds = remote.joined.filter((id) => id !== "senior").slice(0, 3);
  const extraTileIds = liveCall.tiles
    .map((tile) => tile.identity)
    .filter((identity) => !remoteIds.includes(identity))
    .slice(0, Math.max(0, 3 - remoteIds.length));
  const participantIds = [...remoteIds, ...extraTileIds];
  const displayParticipants = participantIds.length > 0 ? participantIds : [remote.withWhom || "primary"];

  const bindSelfVideo = useCallback((el: HTMLVideoElement | null) => {
    attachMedia(el, camOff ? null : liveCall.local);
  }, [camOff, liveCall.local]);

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col gap-5 bg-surface-subtle p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SignalBadge tone="ok" size="sm">On call</SignalBadge>
            <PageHeading level="title">
              {remoteIds.map((id) => personLabel(snapshot, id)).join(", ") || activeWithName}
            </PageHeading>
          </div>
          {livekit ? <SignalBadge tone="info" size="sm">Encrypted video</SignalBadge> : null}
        </div>

        {micMuted ? (
          <Alert variant="info">
            {activeWithName} can’t hear you while your microphone is muted.
          </Alert>
        ) : null}

        <div className="relative overflow-hidden rounded-row bg-card p-4 shadow-tile">
          <div className={displayParticipants.length > 1 ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "grid grid-cols-1 gap-3"}>
            {displayParticipants.map((id, index) => {
              const tile = liveCall.tiles.find((entry) => entry.identity === id) ?? (index === 0 ? liveCall.tiles[0] : undefined);
              return (
                <RemoteParticipantTile
                  key={id}
                  identity={id}
                  name={personLabel(snapshot, id)}
                  video={tile?.video ?? null}
                  audio={tile?.audio ?? null}
                  muted={remote.micOff.includes(id)}
                  videoDisabled={remote.camOff.includes(id)}
                  roomName={index === 0 ? livekit?.roomName : undefined}
                  url={index === 0 ? livekit?.url : undefined}
                />
              );
            })}
          </div>
          <div className="absolute right-6 bottom-6 w-[160px] overflow-hidden rounded-row border border-border bg-card shadow-tile">
            {camOff ? (
              <div className="flex h-[108px] flex-col items-center justify-center gap-1 p-2 text-center">
                <VideoOff size={22} className="text-muted-foreground" aria-hidden />
                <span className="text-caption font-semibold text-muted-foreground">Camera off</span>
              </div>
            ) : (
              <video
                ref={bindSelfVideo}
                autoPlay
                muted
                playsInline
                aria-label="Your camera preview"
                className="h-[108px] w-full bg-surface-subtle object-cover"
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {remote.joined.slice(0, 4).map((id) => {
            const name = personLabel(snapshot, id);
            const muted = remote.micOff.includes(id);
            const videoDisabled = remote.camOff.includes(id);
            return (
              <Panel key={id} variant="white" className="flex flex-col items-center gap-3 py-5 text-center">
                <Avatar name={name} size={64} />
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
          <div className="flex flex-col gap-2" data-tablet-only="true">
            {remote.joinAsked.map((person) => (
              <ListRow
                key={person}
                title={`${personLabel(snapshot, person)} wants to join`}
                trailing={
                  <div className="flex gap-2">
                    <Button
                      variant="tinted"
                      size="pill"
                      data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
                      data-quint="invitePerson"
                      onClick={() => void run((care) => care.inviteToCall(person))}
                    >
                      Let in
                    </Button>
                    <Button
                      variant="plain"
                      size="pill"
                      data-story='spec/shared/calling.md, "Story: Someone asks to join"'
                      data-quint="turnDownJoin"
                      onClick={() => void run((care) => care.turnDownJoin(person))}
                    >
                      Not now
                    </Button>
                  </div>
                }
              />
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2" data-tablet-only="true">
          <Button
            variant="tinted"
            size="pill"
            aria-pressed={micMuted}
            className={micMuted ? "ring-2 ring-primary" : undefined}
            data-story='spec/shared/calling.md, "Story: Answer a call"'
            data-quint="setMic"
            onClick={() => void run((care) => care.setCallMic(micMuted))}
          >
            {micMuted ? <MicOff size={22} aria-hidden /> : <Mic size={22} aria-hidden />}
            {micMuted ? "Unmute" : "Mute"}
          </Button>
          <Button
            variant="tinted"
            size="pill"
            aria-pressed={camOff}
            className={camOff ? "ring-2 ring-primary" : undefined}
            data-story='spec/shared/calling.md, "Story: Answer a call"'
            data-quint="setCamera"
            onClick={() => void run((care) => care.setCallCamera(camOff))}
          >
            {camOff ? <VideoOff size={22} aria-hidden /> : <Video size={22} aria-hidden />}
            {camOff ? "Camera on" : "Camera off"}
          </Button>
          {snapshot.remoteControlEnabled && !sharing && shareViewers.length > 0 ? (
            <Button
              variant="tinted"
              size="pill"
              data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
              data-quint="startSharing"
              onClick={() => void run((care) => care.startScreenSharing(shareViewers))}
            >
              <MonitorUp size={22} aria-hidden />
              Share my screen
            </Button>
          ) : null}
          {snapshot.remoteControlEnabled && graceHelpInCall && sharing && !remote.graceHelpMayTap ? (
            <Button
              variant="tinted"
              size="pill"
              data-story='spec/shared/calling.md, "Story: Get help from Grace Help"'
              data-quint="letGraceHelpTap"
              onClick={() => void run((care) => care.letGraceHelpTap())}
            >
              Let Grace Help tap
            </Button>
          ) : null}
          {addable.length > 0 && remote.people.length < 4 ? (
            <Button
              variant="tinted"
              size="pill"
              data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
              data-quint="invitePerson"
              onClick={onOpenInvite}
            >
              <UserPlus size={22} aria-hidden />
              Add someone
            </Button>
          ) : null}
          <Button
            variant="destructive"
            size="pill"
            className="ml-auto"
            data-story='spec/shared/calling.md, "Story: Answer a call"'
            data-quint="leaveCall"
            onClick={() => void run((care) => care.hangUp())}
          >
            <PhoneOff size={22} aria-hidden />
            End call
          </Button>
        </div>
      </Panel>
    </div>
  );
}

export function VideoCalling({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online } = useCareSurface();
  const [inviteOpen, setInviteOpen] = useState(false);

  const { remote } = snapshot;
  if (!remote.videoCallingEnabled) return null;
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
        <OfflineSurfaceBanner line="Video calls need the internet." />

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
              <Button
                variant="destructive"
                size="pill"
                data-story='spec/shared/calling.md, "Story: Answer a call"'
                data-quint="leaveCall"
                onClick={() => void run((care) => care.cancelCall())}
              >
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

            {!remote.configured || callable.length === 0 ? (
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
                      <Button
                        variant="tinted"
                        size="pill"
                        className="mt-auto w-full"
                        disabled={!online}
                        data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
                        data-quint="placeCall"
                        onClick={() => void run((care) => care.placeCall(id))}
                      >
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
                    <Button
                      variant="tinted"
                      size="pill"
                      className="mt-auto w-full"
                      disabled={!online}
                      data-story='spec/shared/calling.md, "Story: Call someone from the tablet"'
                      data-quint="placeCall"
                      onClick={() => void run((care) => care.placeCall("graceHelp"))}
                    >
                      <Video size={22} aria-hidden />
                      Call Grace Help
                    </Button>
                  </Panel>
                ) : null}
              </div>
            )}

            <Panel>
              <SettingsSwitchRow
                title="Quiet hours"
                subtitle="Silence incoming rings at night while keeping calls from family available if they ring anyway."
                checked={remote.quietHours}
                data-story='spec/shared/calling.md, "Story: Keep calls quiet at night"'
                data-quint="setQuietHours"
                onCheckedChange={(checked) => void run((care) => care.setQuietHours(checked))}
              />
            </Panel>
          </>
        )}

        <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
          <DialogContent className="gap-4" data-tablet-only="true">
            <DialogTitle>Add someone to the call</DialogTitle>
            <div className="flex flex-col gap-2.5">
              {addable.map((id) => (
                <ListRow
                  key={id}
                  title={personLabel(snapshot, id)}
                  subtitle={accessCaption(snapshot, id)}
                  trailing={
                    <Button
                      variant="tinted"
                      size="pill"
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
  const { remote, circle } = snapshot;
  if (!remote.videoCallingEnabled) return null;
  const incoming = remote.phase === "Ringing" && remote.caller !== "" && remote.caller !== "senior";
  const callerName = incoming ? personLabel(snapshot, remote.caller) : "";
  const callerPerson = incoming ? personOf(circle, remote.caller) : undefined;
  const canShare = snapshot.remoteControlEnabled && callerPerson?.canViewScreen === true;
  const canHelp = snapshot.remoteControlEnabled && callerPerson?.canControlScreen === true;

  const accept = (mode: "talk" | "see" | "help") => {
    void run((care) => care.answerCall(mode));
    void send({ type: "visit", destination: "VideoCalling" });
  };

  return (
    <Dialog open={incoming} onOpenChange={(next) => { if (!next) void run((care) => care.declineCall()); }}>
      {incoming && <OverPage aria-hidden className="fixed inset-0 z-[49] pointer-events-none" />}
      <DialogContent className="gap-5 text-center" data-tablet-only="true">
        <div className="flex flex-col items-center gap-3">
          <Avatar name={callerName || "Family"} size={96} />
          <DialogTitle>{callerName}</DialogTitle>
          <PageText tone="secondary">
            {remote.quietHours ? "Video call · quiet hours" : "Video call"}
          </PageText>
        </div>
        <div className="mt-2 flex flex-col gap-3">
          <Button
            variant="prominent"
            size="pill"
            data-story='spec/shared/calling.md, "Story: Answer a call"'
            data-quint="answerCall"
            onClick={() => accept("talk")}
          >
            <Video size={22} aria-hidden />
            Just talk
          </Button>
          {canShare ? (
            <Button
              variant="tinted"
              size="pill"
              data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
              data-quint="startSharing"
              onClick={() => accept("see")}
            >
              <MonitorUp size={22} aria-hidden />
              Share my screen
            </Button>
          ) : null}
          {canHelp ? (
            <Button
              variant="tinted"
              size="pill"
              data-story='spec/shared/calling.md, "Story: Help on the screen during a call"'
              data-quint="startSharing"
              onClick={() => accept("help")}
            >
              <MonitorUp size={22} aria-hidden />
              Let {callerName} help
            </Button>
          ) : null}
          <Button
            variant="tinted-warn"
            size="pill"
            data-story='spec/shared/calling.md, "Story: Answer a call"'
            data-quint="declineCall"
            onClick={() => void run((care) => care.declineCall())}
          >
            <PhoneOff size={22} aria-hidden />
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
