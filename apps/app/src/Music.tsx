// spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "Music pauses when a call or video starts and resumes only on her tap"
import { Alert, AppWindow, Button, EmptyState, PageHeading, PageText, Panel, RetryNotice, SignalBadge } from "@repo/ui";
import { Music as MusicIcon, Pause, Play, Radio, Square, WifiOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import type { Playback, Station } from "../gen/app__music.ts";
import { useCarePlatform, useCarePlatformActions, useWorkspaceSelector } from "./useApp.ts";

type Covered = Pick<ComponentProps<"div">, "inert" | "aria-hidden">;

const selectOnline = (w: { device: { connectivity: string } } | undefined) => w?.device.connectivity === "Online";

const extraStations: readonly Station[] = [
  { id: "bbc-world", name: "World Service", genre: "news" },
  { id: "calm-piano", name: "Calm Piano", genre: "instrumental" },
  { id: "golden-era", name: "Golden Classics", genre: "classics" },
];

function playbackLine(playback: Playback, title: string): string {
  switch (playback) {
    case "Stopped":
      return "Choose a station to listen";
    case "Loading":
      return "Starting…";
    case "Playing":
      return title ? `Playing · ${title}` : "Playing";
    case "Paused":
      return "Paused";
    case "PausedForCall":
      return "Paused for a call";
    case "PausedForVideo":
      return "Paused for video";
    case "StreamFailed":
      return "This station isn’t working";
  }
}

export function Music({ onClose, ...cover }: Covered & { onClose: () => void }) {
  const snapshot = useCarePlatform();
  const { run } = useCarePlatformActions();
  const online = useWorkspaceSelector(selectOnline);
  const [showMore, setShowMore] = useState(false);

  const { music } = snapshot;
  const activeStation = music.stations.find((s) => s.id === music.station);
  const isPlaying = music.playback === "Playing";
  const isPaused = music.playback === "Paused" || music.playback === "PausedForCall" || music.playback === "PausedForVideo";
  const canResume = isPaused && !music.inCall && !music.videoPlaying && online;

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
            <span className="flex size-16 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Radio size={32} strokeWidth={2} aria-hidden />
            </span>
            <div>
              <PageHeading level="title">{activeStation?.name ?? "Radio"}</PageHeading>
              <PageText tone="secondary">{playbackLine(music.playback, music.title)}</PageText>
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
                Resume
              </Button>
            ) : activeStation ? (
              <Button variant="prominent" size="pill" disabled={!online || music.inCall} onClick={() => void run((care) => care.playMusic(activeStation.id))}>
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
          <div className="flex items-center justify-between">
            <PageHeading level="title">Stations</PageHeading>
            <Button variant="tinted" size="compact" onClick={() => setShowMore((prev) => !prev)}>
              {showMore ? "Hide more stations" : "More stations"}
            </Button>
          </div>
          {music.stations.length === 0 ? (
            <EmptyState title="No stations available" />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {music.stations.map((station) => {
                const current = music.station === station.id && music.playback !== "Stopped";
                return (
                  <Panel key={station.id} variant="white" className="flex flex-col gap-3 p-5 shadow-tile">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-body-lg font-bold text-foreground">{station.name}</div>
                        <div className="text-body text-muted-foreground capitalize">{station.genre}</div>
                      </div>
                      {current && isPlaying ? <SignalBadge tone="ok" size="sm">Playing</SignalBadge> : null}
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

        {showMore ? (
          <section aria-label="More stations" className="flex flex-col gap-3">
            <PageHeading level="section">More stations</PageHeading>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {extraStations.map((station) => {
                const alreadyAdded = music.stations.some((s) => s.id === station.id);
                return (
                  <Panel key={station.id} className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-body font-bold text-foreground">{station.name}</div>
                      <div className="text-detail text-muted-foreground capitalize">{station.genre}</div>
                    </div>
                    <Button
                      variant="tinted"
                      size="compact"
                      disabled={alreadyAdded}
                      onClick={() => void run((care) => care.chooseStations([...music.stations, station]))}
                    >
                      {alreadyAdded ? "Added" : "Add"}
                    </Button>
                  </Panel>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </AppWindow>
  );
}
