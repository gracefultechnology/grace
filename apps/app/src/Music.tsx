// spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "One sound at a time: a video pauses the radio, and the radio stays paused after it"; spec/app/music.md, "Story: See the radio on Home"
import { Alert, AppWindow, Button, EmptyState, PageHeading, PageText, Panel, RetryNotice, SignalBadge } from "@repo/ui";
import { Music as MusicIcon, Pause, Play, Radio, Square, WifiOff } from "lucide-react";
import { musicGlance, type Music as MusicState } from "../gen/app__music.ts";
import { type Covered, selectOnline, useCarePlatform, useCarePlatformActions, useWorkspaceSelector } from "./useApp.ts";

const rawRadioStreamOrigin: unknown = import.meta.env.VITE_RADIO_STREAM_ORIGIN;
const radioStreamOrigin = typeof rawRadioStreamOrigin === "string" ? rawRadioStreamOrigin.trim().replace(/\/+$/, "") : "";

function streamUrlFor(stationId: string): string | undefined {
  return radioStreamOrigin ? `${radioStreamOrigin}/${encodeURIComponent(stationId)}.mp3` : undefined;
}

function playbackLine(music: MusicState): string {
  const glance = musicGlance(music);
  switch (glance.tag) {
    case "MusicNotSetUp":
      return glance.tryAgain ? "Can’t reach the radio list" : "Not set up";
    case "NotPlaying":
      return "Choose a station to listen";
    case "MusicStarting":
      return "Starting…";
    case "MusicPlaying":
      return glance.title ? `Playing · ${glance.title}` : "Playing";
    case "MusicPaused":
      return "Paused";
    case "MusicPausedForCall":
      return "Paused for a call";
    case "MusicPausedForVideo":
      return "Paused for video";
    case "StationNotWorking":
      return "This station isn’t working";
  }
}

export function RadioAudioPlayer() {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const { music } = snapshot;
  const active = music.station !== "" && (music.playback === "Loading" || music.playback === "Playing");
  if (!active) return null;
  return (
    <audio
      key={music.station}
      aria-label="Radio audio player"
      data-station-id={music.station}
      src={streamUrlFor(music.station)}
      autoPlay
      preload="none"
      onPlaying={() => {
        if (music.playback === "Loading") void run((care) => care.reportMusicPlaying());
      }}
      onError={() => {
        if (music.playback === "Loading" || music.playback === "Playing") {
          void run((care) => care.reportMusicFailed());
        }
      }}
    />
  );
}

export function Music({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline);

  const { music } = snapshot;
  const activeStation = music.stations.find((s) => s.id === music.station);
  const isPlaying = music.playback === "Playing";
  const isLoading = music.playback === "Loading";
  const isPaused = music.playback === "Paused" || music.playback === "PausedForCall" || music.playback === "PausedForVideo" || music.playback === "StreamFailed";
  const canResume = isPaused && !music.inCall && !music.videoPlaying && online && music.radioList === "Reached";

  return (
    <AppWindow
      {...cover}
      title="Music"
      icon={<MusicIcon size={26} strokeWidth={2} aria-hidden />}
      closeLabel="Close Music"
      onClose={onClose}
    >
      <div className="flex flex-col gap-5 pb-6">
        {!online ? (
          <Alert variant="caution" icon={<WifiOff size={24} aria-hidden />}>
            Radio needs the internet.
          </Alert>
        ) : null}

        {music.radioList === "CantReach" ? (
          <RetryNotice onRetry={() => void run((care) => care.tryRadioListAgain())}>
            Not set up — Grace couldn’t reach the radio list.
          </RetryNotice>
        ) : null}

        <Panel className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-4">
            <span className="flex size-16 items-center justify-center rounded-xl bg-accent text-primary">
              <Radio size={32} strokeWidth={2} aria-hidden />
            </span>
            <div>
              <PageHeading level="title">{activeStation?.name ?? "Radio"}</PageHeading>
              <PageText tone="secondary">{playbackLine(music)}</PageText>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isPlaying ? (
              <Button variant="tinted" size="pill" onClick={() => void run((care) => care.pauseMusic())}>
                <Pause size={22} aria-hidden />
                Pause
              </Button>
            ) : canResume ? (
              <Button variant="prominent" size="pill" onClick={() => void run((care) => care.resumeMusic())}>
                <Play size={22} aria-hidden />
                {music.playback === "StreamFailed" ? "Try again" : "Resume"}
              </Button>
            ) : activeStation && !isLoading ? (
              <Button variant="prominent" size="pill" disabled={!online || music.inCall || music.radioList !== "Reached"} onClick={() => void run((care) => care.playMusic(activeStation.id))}>
                <Play size={22} aria-hidden />
                Play
              </Button>
            ) : null}
            {music.playback !== "Stopped" ? (
              <Button variant="plain" size="pill" onClick={() => void run((care) => care.stopMusic())}>
                <Square size={20} aria-hidden />
                Stop
              </Button>
            ) : null}
          </div>
        </Panel>

        <section aria-label="Stations" className="flex flex-col gap-3">
          <PageHeading level="title">Stations</PageHeading>
          {music.stations.length === 0 ? (
            <EmptyState title="No stations available" />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {music.stations.map((station) => {
                const current = music.station === station.id && music.playback !== "Stopped";
                const starting = current && isLoading;
                return (
                  <Panel key={station.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-body-lg font-bold text-foreground">{station.name}</div>
                        <div className="text-body text-muted-foreground capitalize">{station.genre}</div>
                      </div>
                      {current && isPlaying ? <SignalBadge tone="ok" size="sm">Playing</SignalBadge> : starting ? <SignalBadge tone="info" size="sm">Starting…</SignalBadge> : null}
                    </div>
                    <Button
                      variant={current && isPlaying ? "tinted" : "prominent"}
                      size="compact"
                      disabled={!online || music.radioList !== "Reached" || music.inCall}
                      onClick={() => void run((care) => (current && isPlaying ? care.pauseMusic() : care.playMusic(station.id)))}
                    >
                      {current && isPlaying ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
                      {current && isPlaying ? "Pause" : "Play"}
                    </Button>
                  </Panel>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppWindow>
  );
}
