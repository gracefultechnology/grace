// spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Captions are on unless she turns them off"; spec/app/videos.md, "The end screen's Next names the video that comes next, and there is none after the last"
import { personOf } from "@repo/shared";
import { Alert, AppWindow, Button, EmptyState, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { Clapperboard, Pause, Play, RotateCcw, Subtitles, Video, WifiOff, X } from "lucide-react";
import { useMemo } from "react";
import { type Covered, selectOnline, useCarePlatform, useCarePlatformActions, useFileLibrarySnapshot, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

type ClipInfo = {
  readonly title: string;
  readonly sender: string;
  readonly senderId: string;
  readonly duration: string;
  readonly src?: string;
};

const rawMediaOrigin: unknown = import.meta.env.VITE_MEDIA_ORIGIN;
const mediaOrigin = typeof rawMediaOrigin === "string" ? rawMediaOrigin.trim().replace(/\/+$/, "") : "";

function clipStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/clips/${encodeURIComponent(id)}.mp4` : undefined;
}

const fallbackClips: Readonly<Record<string, ClipInfo>> = {
  "clip-leo-recital": { title: "Leo’s piano recital", sender: "Susan", senderId: "primary", duration: "2 min", src: clipStreamUrl("clip-leo-recital") },
  "clip-garden-tour": { title: "Backyard roses", sender: "David", senderId: "david", duration: "1 min", src: clipStreamUrl("clip-garden-tour") },
};

function showStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/shows/${encodeURIComponent(id)}.mp4` : undefined;
}

function VideoPlaybackView({
  title,
  src,
  videos,
  nextId,
  nextTitle,
  currentClip,
  canCallSender,
  online,
  onClose,
  run,
  send,
  ...cover
}: Covered & {
  title: string;
  src?: string;
  videos: ReturnType<typeof useCarePlatform>["videos"];
  nextId?: string;
  nextTitle?: string;
  currentClip?: ClipInfo;
  canCallSender: boolean;
  online: boolean;
  onClose: () => void;
  run: ReturnType<typeof useCarePlatformActions>["run"];
  send: ReturnType<typeof useWorkspaceActions>["send"];
}) {
  const ended = videos.playback === "VideoEnded";
  const playing = videos.playback === "VideoPlaying";
  return (
    <AppWindow
      {...cover}
      title={title}
      backLabel="Videos"
      onBack={() => void run((care) => care.closeVideo())}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        {ended ? (
          <Panel className="flex flex-col items-center gap-5 py-10 text-center">
            <PageHeading level="title">Finished watching {title}</PageHeading>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="prominent" size="pill" onClick={() => void run((care) => care.resumeVideo())}>
                <RotateCcw size={22} aria-hidden />
                Watch again
              </Button>
              {nextId && nextTitle ? (
                <Button variant="tinted" size="pill" onClick={() => void run((care) => care.playVideo(nextId))}>
                  <Play size={22} aria-hidden />
                  Next: {nextTitle}
                </Button>
              ) : null}
              {canCallSender && currentClip ? (
                <Button
                  variant="tinted"
                  size="pill"
                  disabled={!online}
                  onClick={() => {
                    void run((care) => care.closeVideo());
                    void run((care) => care.placeCall(currentClip.senderId));
                    void send({ type: "visit", destination: "VideoCalling" });
                  }}
                >
                  <Video size={22} aria-hidden />
                  Video call {currentClip.sender}
                </Button>
              ) : null}
            </div>
          </Panel>
        ) : (
          <Panel className="flex flex-col gap-5 p-6">
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-row bg-surface-subtle p-6 text-center">
              <video
                key={videos.current}
                aria-label={title}
                data-video-id={videos.current}
                src={src}
                controls
                autoPlay={videos.playback === "VideoLoading" || videos.playback === "VideoPlaying"}
                playsInline
                preload="metadata"
                className="max-h-[340px] w-full rounded-row bg-shade"
                onPlaying={() => {
                  if (videos.playback === "VideoLoading") void run((care) => care.reportVideoPlaying());
                }}
                onEnded={() => {
                  if (videos.playback === "VideoPlaying") void run((care) => care.endVideo());
                }}
                onError={() => {
                  if (videos.playback === "VideoLoading" || videos.playback === "VideoPlaying") {
                    void run((care) => care.reportVideoFailed());
                  }
                }}
              >
                <track kind="captions" label="English" default={videos.captions} />
              </video>
              <PageHeading level="title">{title}</PageHeading>
              <PageText tone="secondary">
                {videos.playback === "VideoLoading"
                  ? "Loading video…"
                  : videos.playback === "VideoPaused"
                    ? videos.inCall
                      ? "Paused for a call"
                      : "Paused"
                    : videos.playback === "VideoFailed"
                      ? "This video couldn’t play."
                      : "Playing now"}
              </PageText>
              {videos.captions ? (
                <div className="mt-1 rounded-row bg-card px-4 py-2 text-body font-semibold text-foreground shadow-tile">
                  Captions on
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {playing ? (
                <Button variant="tinted" size="pill" onClick={() => void run((care) => care.pauseVideo())}>
                  <Pause size={22} aria-hidden />
                  Pause
                </Button>
              ) : videos.playback === "VideoPaused" ? (
                <Button variant="prominent" size="pill" disabled={videos.inCall} onClick={() => void run((care) => care.resumeVideo())}>
                  <Play size={22} aria-hidden />
                  Play
                </Button>
              ) : videos.playback === "VideoFailed" ? (
                <Button variant="prominent" size="pill" disabled={videos.inCall} onClick={() => void run((care) => care.playVideo(videos.current))}>
                  <RotateCcw size={22} aria-hidden />
                  Try again
                </Button>
              ) : null}
              <Button
                variant="tinted"
                size="pill"
                onClick={() => void run((care) => care.setVideoCaptions(!videos.captions))}
              >
                <Subtitles size={22} aria-hidden />
                {videos.captions ? "Captions on" : "Captions off"}
              </Button>
              <Button variant="plain" size="pill" className="ml-auto" onClick={() => void run((care) => care.closeVideo())}>
                <X size={22} aria-hidden />
                Close video
              </Button>
            </div>
          </Panel>
        )}
      </div>
    </AppWindow>
  );
}

export function Videos({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const online = useWorkspaceSelector(selectOnline);
  const fileSnapshot = useFileLibrarySnapshot();

  const { videos, circle, remote } = snapshot;

  const clipMeta = useMemo<Readonly<Record<string, ClipInfo>>>(() => {
    const merged: Record<string, ClipInfo> = { ...fallbackClips };
    if (fileSnapshot.kind === "ready") {
      for (const entry of fileSnapshot.model.entries) {
        if (entry.kind !== "Video") continue;
        const senderId = entry.origin === "companion" ? entry.account : "";
        const senderName = senderId ? (personOf(circle, senderId).name || fileSnapshot.origins[entry.id]?.from || senderId) : (fileSnapshot.origins[entry.id]?.from || "Family");
        merged[entry.id] = {
          title: entry.name.replace(/\.\w+$/, ""),
          sender: senderName,
          senderId,
          duration: "Family clip",
          src: clipStreamUrl(entry.contentRef || entry.id),
        };
      }
    }
    return merged;
  }, [fileSnapshot, circle]);

  const videoTitle = (id: string) => clipMeta[id]?.title ?? videos.shows.find((s) => s.id === id)?.title ?? id;

  const orderedIds = [...videos.clips, ...videos.shows.map((s) => s.id)];
  const currentIndex = orderedIds.indexOf(videos.current);
  const nextId = currentIndex >= 0 && currentIndex + 1 < orderedIds.length ? orderedIds[currentIndex + 1] : undefined;
  const currentClip = videos.current ? clipMeta[videos.current] : undefined;
  const canCallSender = currentClip !== undefined && currentClip.senderId !== "" && remote.callable.includes(currentClip.senderId);

  if (videos.playback !== "VideoIdle" && videos.current !== "") {
    return (
      <VideoPlaybackView
        {...cover}
        title={videoTitle(videos.current)}
        src={currentClip?.src ?? showStreamUrl(videos.current)}
        videos={videos}
        nextId={nextId}
        nextTitle={nextId ? videoTitle(nextId) : undefined}
        currentClip={currentClip}
        canCallSender={canCallSender}
        online={online}
        onClose={onClose}
        run={run}
        send={send}
      />
    );
  }

  return (
    <AppWindow
      {...cover}
      title="Videos"
      icon={<Clapperboard size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Videos"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        {!online ? (
          <Alert variant="caution" icon={<WifiOff size={24} aria-hidden />}>
            Shows need the internet. Saved family clips can still play on this tablet.
          </Alert>
        ) : null}

        {!videos.configured ? (
          <EmptyState title="Videos isn’t set up yet">
            <PageText tone="secondary">Videos your family sends will appear here.</PageText>
          </EmptyState>
        ) : videos.clips.length === 0 && videos.shows.length === 0 ? (
          <EmptyState title="No videos yet">
            <PageText tone="secondary">Videos your family sends will appear here.</PageText>
          </EmptyState>
        ) : (
          <>
            {videos.clips.length > 0 ? (
              <section aria-label="From family" className="flex flex-col gap-3">
                <PageHeading level="title">From family</PageHeading>
                <div className="flex flex-col gap-2.5">
                  {videos.clips.map((id) => {
                    const meta = clipMeta[id];
                    const watched = videos.watched.includes(id);
                    return (
                      <ListRow
                        key={id}
                        title={meta?.title ?? id}
                        subtitle={meta ? `From ${meta.sender} · ${meta.duration}` : "Family clip"}
                        trailing={
                          <div className="flex items-center gap-2">
                            {!watched ? <SignalBadge tone="info" size="sm">New</SignalBadge> : null}
                            <Button
                              variant="prominent"
                              size="compact"
                              disabled={videos.inCall}
                              onClick={() => void run((care) => care.playVideo(id))}
                            >
                              <Play size={20} aria-hidden />
                              Watch
                            </Button>
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ) : null}

            {videos.shows.length > 0 ? (
              <section aria-label="Saved shows" className="flex flex-col gap-3">
                <PageHeading level="title">Saved shows</PageHeading>
                <div className="flex flex-col gap-2.5">
                  {videos.shows.map((show) => (
                    <ListRow
                      key={show.id}
                      title={show.title}
                      subtitle={`Added by ${show.addedBy}`}
                      trailing={
                        <Button
                          variant="tinted"
                          size="compact"
                          disabled={!online || videos.inCall}
                          onClick={() => void run((care) => care.playVideo(show.id))}
                        >
                          <Play size={20} aria-hidden />
                          Watch
                        </Button>
                      }
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <Panel>
              <SettingsSwitchRow
                title="Captions"
                subtitle="Show spoken words on screen while videos play."
                checked={videos.captions}
                onCheckedChange={(checked) => void run((care) => care.setVideoCaptions(checked))}
              />
            </Panel>
          </>
        )}
      </div>
    </AppWindow>
  );
}
