// spec/app/music.md, "Story: Listen to the radio"; spec/app/music.md, "One sound at a time: a video pauses the radio, and the radio stays paused after it"
import { AppWindow, Button, EmptyState, PageHeading, PageText, Panel, RetryNotice, SignalBadge } from "@repo/ui";
import { Music as MusicIcon, Pause, Play, Radio, RotateCcw, Square } from "lucide-react";
import type { Playback } from "../gen/app__music.ts";
import { OfflineSurfaceBanner } from "./NoInternet.tsx";
import { type Covered, useCareSurface } from "./useApp.ts";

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
  const { snapshot, run, online, helperName } = useCareSurface();
  const { music } = snapshot;
  const activeStation = music.stations.find((s) => s.id === music.station);
  const isPlaying = music.playback === "Playing";
  const isFailed = music.playback === "StreamFailed";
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
        <OfflineSurfaceBanner line="Radio needs the internet." />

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
              <PageText tone="secondary">{playbackLine(music.playback, music.title)}</PageText>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isPlaying ? (
              <Button variant="prominent" size="pill" onClick={() => void run((care) => care.pauseMusic())}>
                <Pause size={22} aria-hidden />
                Pause
              </Button>
            ) : isFailed && activeStation ? (
              <Button variant="prominent" size="pill" disabled={!online || music.inCall} onClick={() => void run((care) => care.playMusic(activeStation.id))}>
                <RotateCcw size={22} aria-hidden />
                Try again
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PageHeading level="title">Stations</PageHeading>
            <PageText tone="secondary">Chosen by {helperName} in the Companion app.</PageText>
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
                      variant="tinted"
                      size="pill"
                      className={current && isPlaying ? "ring-2 ring-primary" : undefined}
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
