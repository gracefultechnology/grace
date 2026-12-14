// spec/app/setup.md, "Set-up reads its recorded lines offline and Talk practice needs cloud speech"
import { Button } from "@repo/ui";
import { useCallback, useRef } from "react";
import { type DisplayPreferences, speechRatePercent } from "../gen/app__preferences.ts";
import { recordedSetupLine } from "./recordedSetupLine.ts";

export function SetupNarration({ lineKey, preferences, onSpeaking }: {
  lineKey: string;
  preferences: DisplayPreferences;
  onSpeaking: (playing: boolean) => void;
}) {
  const mediaRef = useRef<HTMLAudioElement | null>(null);
  const playerRef = useRef<ReturnType<typeof recordedSetupLine> | undefined>(undefined);
  const { volume } = preferences;
  const rate = speechRatePercent(preferences) / 100;
  const configure = useCallback((audio: HTMLAudioElement | null) => {
    mediaRef.current = audio;
    if (!audio) return;
    audio.volume = volume / 100;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = audio.defaultPlaybackRate;
  }, [rate, volume]);
  const bind = useCallback((element: HTMLDivElement | null) => {
    if (!element || !mediaRef.current) return;
    const recording = recordedSetupLine(mediaRef.current, lineKey);
    playerRef.current = recording;
    recording.replay();
    return () => {
      playerRef.current = undefined;
      recording.close();
      onSpeaking(false);
    };
  }, [lineKey, onSpeaking]);

  return (
    <div ref={bind}>
      <audio ref={configure} onPlaying={() => onSpeaking(true)} onPause={() => onSpeaking(false)} onEnded={() => onSpeaking(false)} onError={() => onSpeaking(false)} />
      <Button
        variant="tinted"
        size="pill"
        data-story='spec/app/setup.md, "Story: Set up my tablet"'
        data-quint="readsAloud"
        onClick={() => playerRef.current?.replay()}
      >
        Read aloud
      </Button>
    </div>
  );
}
