// spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "One sound at a time: a video pauses the radio, and the radio stays paused after it"; spec/app/music.md, "Story: See the radio on Home"
import { AppWindow, Button, EmptyState, PageHeading, PageText, Panel, RetryNotice, SignalBadge } from "@repo/ui";
import { ArrowUpToLine, Music as MusicIcon, Pause, Play, Radio, RotateCcw, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import { musicGlance, type Music as MusicState } from "../gen/app__music.ts";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

function playbackLine(music: MusicState): string {
  const glance = musicGlance(music);
  switch (glance.tag) {
    case "MusicNotSetUp":
      return glance.tryAgain ? "Can’t load your stations" : "Not set up";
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

export function Music({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const { snapshot, run, online } = useCareSurface();
  const [removing, setRemoving] = useState<string | null>(null);
  const { music } = snapshot;
  const activeStation = music.stations.find((s) => s.id === music.station);
  const isPlaying = music.playback === "Playing";
  const isLoading = music.playback === "Loading";
  const isFailed = music.playback === "StreamFailed";
  const isPaused = music.playback === "Paused" || music.playback === "PausedForCall" || music.playback === "PausedForVideo";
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
        <OfflineSurfaceBanner line="Radio needs the internet." />

        {music.radioList === "CantReach" ? (
          <RetryNotice onRetry={() => void run((care) => care.tryRadioListAgain())}>
            Not set up — Grace couldn’t load your stations.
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
              <Button
                variant="prominent"
                size="pill"
                data-story='spec/app/music.md, "Story: Listen to the radio"'
                data-quint="pause"
                onClick={() => void run((care) => care.pauseMusic())}
              >
                <Pause size={22} aria-hidden />
                Pause
              </Button>
            ) : isFailed && activeStation ? (
              <Button
                variant="prominent"
                size="pill"
                disabled={!online || music.inCall}
                data-story='spec/app/music.md, "Story: Listen to the radio"'
                data-quint="play"
                onClick={() => void run((care) => care.playMusic(activeStation.id))}
              >
                <RotateCcw size={22} aria-hidden />
                Try again
              </Button>
            ) : canResume ? (
              <Button
                variant="prominent"
                size="pill"
                data-story='spec/app/music.md, "Story: Listen to the radio"'
                data-quint="resume"
                onClick={() => void run((care) => care.resumeMusic())}
              >
                <Play size={22} aria-hidden />
                Resume
              </Button>
            ) : activeStation && !isLoading ? (
              <Button
                variant="prominent"
                size="pill"
                disabled={!online || music.inCall || music.radioList !== "Reached"}
                data-story='spec/app/music.md, "Story: Listen to the radio"'
                data-quint="play"
                onClick={() => void run((care) => care.playMusic(activeStation.id))}
              >
                <Play size={22} aria-hidden />
                Play
              </Button>
            ) : null}
            {music.playback !== "Stopped" ? (
              <Button
                variant="plain"
                size="pill"
                data-story='spec/app/music.md, "Story: Listen to the radio"'
                data-quint="stopMusic"
                onClick={() => void run((care) => care.stopMusic())}
              >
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
              {music.stations.map((station, index) => {
                const current = music.station === station.id && music.playback !== "Stopped";
                const starting = current && isLoading;
                const canChange = music.radioList === "Reached";
                return (
                  <Panel key={station.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-body-lg font-bold text-foreground">{station.name}</div>
                        {station.genre ? <div className="text-body text-muted-foreground capitalize">{station.genre}</div> : null}
                        {station.addedBy ? <div className="text-body text-muted-foreground">Added by {station.addedBy}</div> : null}
                      </div>
                      {current && isPlaying ? <SignalBadge tone="ok" size="sm">Playing</SignalBadge> : starting ? <SignalBadge tone="info" size="sm">Starting…</SignalBadge> : null}
                    </div>
                    <Button
                      variant="tinted"
                      size="pill"
                      className={current && isPlaying ? "ring-2 ring-primary" : undefined}
                      disabled={!online || music.radioList !== "Reached" || music.inCall}
                      data-story='spec/app/music.md, "Story: Listen to the radio"'
                      data-quint="play"
                      onClick={() => void run((care) => (current && isPlaying ? care.pauseMusic() : care.playMusic(station.id)))}
                    >
                      {current && isPlaying ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
                      {current && isPlaying ? "Pause" : "Play"}
                    </Button>
                    {removing === station.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <PageText>Remove {station.name}?</PageText>
                        <Button
                          variant="tinted-warn"
                          size="compact"
                          aria-label={`Remove ${station.name} now`}
                          data-story='spec/app/music.md, "Story: Listen to the radio"'
                          data-quint="removeStation"
                          onClick={() => { setRemoving(null); void run((care) => care.removeStation(station.id)); }}
                        >
                          Remove
                        </Button>
                        <Button variant="plain" size="compact" aria-label={`Keep ${station.name}`} onClick={() => setRemoving(null)}>
                          Keep
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {index > 0 ? (
                          <Button
                            variant="plain"
                            size="compact"
                            aria-label={`Move to top: ${station.name}`}
                            disabled={!canChange}
                            data-story='spec/app/music.md, "Story: Listen to the radio"'
                            data-quint="moveStationToTop"
                            onClick={() => void run((care) => care.moveStationToTop(station.id))}
                          >
                            <ArrowUpToLine size={20} aria-hidden />
                            Move to top
                          </Button>
                        ) : null}
                        {music.stations.length > 1 ? (
                          <Button variant="plain" size="compact" aria-label={`Remove ${station.name}`} disabled={!canChange} onClick={() => setRemoving(station.id)}>
                            <Trash2 size={20} aria-hidden />
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    )}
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
