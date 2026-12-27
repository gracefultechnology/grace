// spec/app/videos.md, "Story: Watch what my family sent"; spec/app/videos.md, "Captions are on unless she turns them off"; spec/app/videos.md, "The end screen's Next names the video that comes next, and there is none after the last"
import { personOf } from "@repo/shared";
import { AppWindow, Button, EmptyState, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { Exit } from "effect";
import { Film, Pause, Play, RotateCcw, Subtitles, Video, X } from "lucide-react";
import { useCallback, useMemo } from "react";
import { resolveCircleMemberId, type VideoClipInfo } from "./carePlatform.vibe";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface, useFileLibrarySnapshot } from "./useApp.ts";

const rawMediaOrigin: unknown = import.meta.env.VITE_MEDIA_ORIGIN;
const mediaOrigin = typeof rawMediaOrigin === "string" ? rawMediaOrigin.trim().replace(/\/+$/, "") : "";

function clipStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/clips/${encodeURIComponent(id)}.mp4` : undefined;
}

function showStreamUrl(id: string): string | undefined {
  return mediaOrigin ? `${mediaOrigin}/shows/${encodeURIComponent(id)}.mp4` : undefined;
}

function videoTitle(
  id: string,
  clipsMeta: Readonly<Record<string, VideoClipInfo>>,
  shows: readonly { id: string; title: string; addedBy: string }[],
): string {
  const clip = clipsMeta[id];
  if (clip) return clip.title;
  return shows.find((s) => s.id === id)?.title ?? id;
}

type CareSurface = ReturnType<typeof useCareSurface>;

function VideoPlayerWindow({
  cover,
  onClose,
  videos,
  clipsMeta,
  currentClip,
  nextId,
  online,
  canCallSender,
  resolvedSenderId,
  bindVideo,
  run,
  send,
  watch,
}: {
  cover: Covered;
  onClose: () => void;
  videos: CareSurface["snapshot"]["videos"];
  clipsMeta: Readonly<Record<string, VideoClipInfo>>;
  currentClip: VideoClipInfo | undefined;
  nextId: string | undefined;
  online: boolean;
  canCallSender: boolean;
  resolvedSenderId: string | undefined;
  bindVideo: (el: HTMLVideoElement | null) => void;
  run: CareSurface["run"];
  send: CareSurface["send"];
  watch: (id: string) => void;
}) {
  const title = videoTitle(videos.current, clipsMeta, videos.shows);
  const ended = videos.playback === "VideoEnded";
  const playing = videos.playback === "VideoPlaying";
  const src = currentClip?.url ?? (currentClip ? clipStreamUrl(videos.current) : showStreamUrl(videos.current));
  return (
    <AppWindow
      {...cover}
      title={title}
      backLabel="Videos"
      closeLabel="Close Videos"
      onBack={() => void run((care) => care.closeVideo())}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        {ended ? (
          <Panel className="flex flex-col items-center gap-5 py-10 text-center">
            <PageHeading level="title">Finished watching {title}</PageHeading>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                variant="prominent"
                size="pill"
                data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                data-quint="resumeVideo"
                onClick={() => void run((care) => care.resumeVideo())}
              >
                <RotateCcw size={22} aria-hidden />
                Watch again
              </Button>
              {nextId ? (
                <Button
                  variant="tinted"
                  size="pill"
                  data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                  data-quint="playVideo"
                  onClick={() => watch(nextId)}
                >
                  <Play size={22} aria-hidden />
                  Next: {videoTitle(nextId, clipsMeta, videos.shows)}
                </Button>
              ) : null}
              {currentClip && canCallSender && resolvedSenderId ? (
                <Button
                  variant="tinted"
                  size="pill"
                  disabled={!online}
                  onClick={() => {
                    void run((care) => care.closeVideo());
                    void run((care) => care.placeCall(resolvedSenderId));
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
            <div className="flex flex-col items-center gap-3 rounded-row bg-surface-subtle p-4 text-center">
              <video
                key={videos.current}
                ref={bindVideo}
                data-video-id={videos.current}
                src={src}
                playsInline
                aria-label={title}
                className="h-[320px] w-full rounded-row bg-card object-contain"
                onPlaying={() => void run((care) => care.reportVideoPlaying())}
                onEnded={() => void run((care) => care.endVideo())}
                onError={() => void run((care) => care.reportVideoFailed())}
              >
                <track kind="captions" src={currentClip?.captionsUrl} label="English" default={videos.captions} />
              </video>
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
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {playing ? (
                <Button
                  variant="prominent"
                  size="pill"
                  data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                  data-quint="pauseVideo"
                  onClick={() => void run((care) => care.pauseVideo())}
                >
                  <Pause size={22} aria-hidden />
                  Pause
                </Button>
              ) : videos.playback === "VideoFailed" ? (
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={videos.inCall}
                  data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                  data-quint="playVideo"
                  onClick={() => void run((care) => care.playVideo(videos.current))}
                >
                  <RotateCcw size={22} aria-hidden />
                  Try again
                </Button>
              ) : (
                <Button
                  variant="prominent"
                  size="pill"
                  disabled={videos.inCall}
                  data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                  data-quint="resumeVideo"
                  onClick={() => void run((care) => care.resumeVideo())}
                >
                  <Play size={22} aria-hidden />
                  Play
                </Button>
              )}
              <Button
                variant="tinted"
                size="pill"
                aria-pressed={videos.captions}
                data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                data-quint="setCaptions"
                onClick={() => void run((care) => care.setVideoCaptions(!videos.captions))}
              >
                <Subtitles size={22} aria-hidden />
                {videos.captions ? "Captions on" : "Captions off"}
              </Button>
              <Button
                variant="plain"
                size="pill"
                className="ml-auto"
                data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                data-quint="closeVideo"
                onClick={() => void run((care) => care.closeVideo())}
              >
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

function VideoList({ videos, clipsMeta, online, run, watch, onClose, ...cover }: Covered & Pick<CareSurface, "online" | "run"> & {
  videos: CareSurface["snapshot"]["videos"];
  clipsMeta: Readonly<Record<string, VideoClipInfo>>;
  watch: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <AppWindow
      {...cover}
      title="Videos"
      icon={<Film size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Videos"
      onClose={onClose}
    >
      <div className="flex flex-col gap-6 pb-6">
        <OfflineSurfaceBanner line="Shows need the internet. Saved family clips can still play on this tablet." />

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
                    const meta = clipsMeta[id];
                    const watched = videos.watched.includes(id);
                    return (
                      <ListRow
                        key={id}
                        title={meta?.title ?? id}
                        subtitle={meta ? `From ${meta.sender}${meta.duration ? ` · ${meta.duration}` : ""}` : "Family clip"}
                        trailing={
                          <div className="flex items-center gap-2">
                            {!watched ? <SignalBadge tone="info" size="sm">New</SignalBadge> : null}
                            <Button
                              variant="tinted"
                              size="pill"
                              disabled={videos.inCall}
                              data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                              data-quint="playVideo"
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
                          size="pill"
                          disabled={!online || videos.inCall}
                          data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                          data-quint="playVideo"
                          onClick={() => watch(show.id)}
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
                data-story='spec/app/videos.md, "Story: Watch what my family sent"'
                data-quint="setCaptions"
                onCheckedChange={(checked) => void run((care) => care.setVideoCaptions(checked))}
              />
            </Panel>
          </>
        )}
      </div>
    </AppWindow>
  );
}

export function Videos({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, send, online } = useCareSurface();
  const fileSnapshot = useFileLibrarySnapshot();

  const { videos, circle, remote } = snapshot;

  const clipsMeta = useMemo<Readonly<Record<string, VideoClipInfo>>>(() => {
    const merged: Record<string, VideoClipInfo> = { ...snapshot.clipsMeta };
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
          url: clipStreamUrl(entry.contentRef || entry.id),
        };
      }
    }
    return merged;
  }, [snapshot.clipsMeta, fileSnapshot, circle]);

  const orderedIds = [...videos.clips, ...videos.shows.map((s) => s.id)];
  const currentIndex = orderedIds.indexOf(videos.current);
  const nextId = currentIndex >= 0 && currentIndex + 1 < orderedIds.length ? orderedIds[currentIndex + 1] : undefined;
  const currentClip = videos.current ? clipsMeta[videos.current] : undefined;

  // spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"
  const watch = (id: string) => {
    const link = snapshot.showLinks[id];
    if (link === undefined) {
      void run((care) => care.playVideo(id));
      return;
    }
    if (videos.playback !== "VideoIdle") void run((care) => care.closeVideo());
    void send({ type: "visit", destination: "Browser" }).then((exit) => {
      if (Exit.isSuccess(exit)) void send({ type: "changePage", browserInput: { tag: "Navigate", url: link } });
    });
  };

  const isPlaying = videos.playback === "VideoPlaying" || videos.playback === "VideoLoading";
  const bindVideo = useCallback((el: HTMLVideoElement | null) => {
    if (!el) return;
    for (const track of Array.from(el.textTracks)) {
      track.mode = videos.captions ? "showing" : "hidden";
    }
    if (isPlaying) {
      if (el.error) el.load();
      void el.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "NotAllowedError") void run((care) => care.reportVideoFailed());
      });
    } else {
      el.pause();
    }
  }, [isPlaying, videos.captions, run]);

  if (videos.playback !== "VideoIdle" && videos.current !== "") {
    const resolvedSenderId = currentClip
      ? (resolveCircleMemberId(circle, currentClip.senderId) ?? resolveCircleMemberId(circle, currentClip.sender) ?? (currentClip.senderId || undefined))
      : undefined;
    const canCallSender = remote.videoCallingEnabled && resolvedSenderId !== undefined && remote.callable.includes(resolvedSenderId);
    return (
      <VideoPlayerWindow
        cover={cover}
        onClose={onClose}
        videos={videos}
        clipsMeta={clipsMeta}
        currentClip={currentClip}
        nextId={nextId}
        online={online}
        canCallSender={canCallSender}
        resolvedSenderId={resolvedSenderId}
        bindVideo={bindVideo}
        run={run}
        send={send}
        watch={watch}
      />
    );
  }

  return <VideoList {...cover} videos={videos} clipsMeta={clipsMeta} online={online} run={run} watch={watch} onClose={onClose} />;
}
