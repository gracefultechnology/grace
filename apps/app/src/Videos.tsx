// spec/app/videos.md, "Story: Watch family clips and saved shows"; spec/app/videos.md, "Captions are on unless she turns them off"; spec/app/videos.md, "The end screen's Next names the video that comes next, and there is none after the last"
import { Alert, AppWindow, Button, EmptyState, ListRow, PageHeading, PageText, Panel, SettingsSwitchRow, SignalBadge } from "@repo/ui";
import { Clapperboard, Pause, Play, RotateCcw, Subtitles, Video, WifiOff, X } from "lucide-react";
import type { ComponentProps } from "react";
import { useCarePlatform, useCarePlatformActions, useWorkspaceActions, useWorkspaceSelector } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

const clipMeta: Readonly<Record<string, { readonly title: string; readonly sender: string; readonly senderId: string; readonly duration: string }>> = {
  "clip-leo-recital": { title: "Leo’s piano recital", sender: "Susan", senderId: "susan", duration: "2 min" },
  "clip-garden-tour": { title: "Backyard roses", sender: "David", senderId: "david", duration: "1 min" },
};

function videoTitle(id: string, shows: readonly { id: string; title: string; addedBy: string }[]): string {
  const clip = clipMeta[id];
  if (clip) return clip.title;
  return shows.find((s) => s.id === id)?.title ?? id;
}

export function Videos({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { send } = useWorkspaceActions();
  const online = useWorkspaceSelector(selectOnline);

  const { videos } = snapshot;
  const orderedIds = [...videos.clips, ...videos.shows.map((s) => s.id)];
  const currentIndex = orderedIds.indexOf(videos.current);
  const nextId = currentIndex >= 0 && currentIndex + 1 < orderedIds.length ? orderedIds[currentIndex + 1] : undefined;
  const currentClip = videos.current ? clipMeta[videos.current] : undefined;

  if (videos.playback !== "VideoIdle" && videos.current !== "") {
    const title = videoTitle(videos.current, videos.shows);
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
                {nextId ? (
                  <Button variant="tinted" size="pill" onClick={() => void run((care) => care.playVideo(nextId))}>
                    <Play size={22} aria-hidden />
                    Next: {videoTitle(nextId, videos.shows)}
                  </Button>
                ) : null}
                {currentClip ? (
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
              <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-row bg-surface-soft p-6 text-center">
                <Clapperboard size={48} strokeWidth={1.8} className="text-primary" aria-hidden />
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
                  <div className="mt-2 rounded-row bg-card px-4 py-2 text-body font-semibold text-foreground shadow-tile">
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
                ) : (
                  <Button variant="prominent" size="pill" disabled={videos.inCall} onClick={() => void run((care) => care.resumeVideo())}>
                    <Play size={22} aria-hidden />
                    Play
                  </Button>
                )}
                {playing ? (
                  <Button variant="tinted" size="pill" onClick={() => void run((care) => care.endVideo())}>
                    Finish video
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
            <PageText tone="secondary">Family clips and shows from your family will appear here.</PageText>
          </EmptyState>
        ) : videos.clips.length === 0 && videos.shows.length === 0 ? (
          <EmptyState title="No videos yet">
            <PageText tone="secondary">When family sends a clip or adds a show, it appears here.</PageText>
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
                label="Captions"
                description="Show spoken words on screen while videos play."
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
