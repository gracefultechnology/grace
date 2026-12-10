// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Working together rings Talk while Grace speaks"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"; spec/app/setup.md, "Every step but Meet Grace can be put off, at a stated cost, and is offered again in one place"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"
import { AnswerChip, AnswerChips, Button, GraceDock, Input, PageText, SetupStep, type SetupRing, type SetupStepProps } from "@repo/ui";
import { Effect } from "effect";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { useMachine } from "../gen/app__network.react.ts";
import type { TextSize } from "../gen/app__preferences.ts";
import {
  type RingTarget,
  type Setup,
  type SetupStage,
  canAnswer,
  canLeave,
  canRetryEnd,
  canSkip,
  readsAloud,
  ringOn,
  shownStepCount,
  shownStepOf,
  showsSetUp,
  skipCost,
  wifiLine,
} from "../gen/app__setup.ts";
import { GoogleConnection, GraceAccountSettings } from "./GraceAccountSettings.tsx";
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { firstQuestion, googleOpensDirectly, openGoogleLabel, shownLine, skipCostCopy, stepCopy, tryAgain, wifiLines } from "./setupLines.ts";
import { SetupSpeech } from "./setupSpeech.vibe";
import { useRuntime, useSetupSelector, useSetupVoice, useWorkspace } from "./useApp.ts";
import { Wifi, type WifiShell } from "./Wifi.tsx";
import { ssidOf } from "./wifi.vibe";
import { deviceWifiStore, type WifiRuntime } from "./wifiStore.ts";

const stepNames = ["Meet Grace", "Get comfortable", "Get connected", "Email and calendar", "About you", "Working together", "First try"] as const;

const ringFor = (target: RingTarget): SetupRing | undefined => (target === "RingOnTalk" ? "talk" : undefined);

const textSizes: readonly TextSize[] = ["Smaller", "StandardText", "Larger", "Largest"];

const setupShell: WifiShell = ({ pageTitle, onBack, children }) => (
  <div className="flex flex-col gap-4">
    {onBack && <div><Button variant="tinted" size="pill" onClick={onBack}>Back</Button></div>}
    {pageTitle && <PageText>{pageTitle}</PageText>}
    {children}
  </div>
);

function WifiStepCard({ runtime, card }: { runtime: WifiRuntime; card: SetupStepProps }) {
  const join = useMachine(runtime).state;
  const line = join ? wifiLines[wifiLine(join)](ssidOf(join)) : card.line;
  return <SetupStep {...card} line={line} />;
}

function WifiStepPage({ card }: { card: SetupStepProps }) {
  const device = useSyncExternalStore(deviceWifiStore.subscribe, deviceWifiStore.get, deviceWifiStore.get);
  return device ? <WifiStepCard runtime={device} card={card} /> : <SetupStep {...card} />;
}

const selectSetup = (setup: Setup | undefined) => setup;

export function SetupOverlay() {
  const runtime = useRuntime();
  const setup = useSetupSelector(selectSetup);
  const { workspace, can, send } = useWorkspace();
  const voice = useSetupVoice();
  const [nameInput, setNameInput] = useState("");
  const [practiceDraft, setPracticeDraft] = useState("");
  if (!setup || !showsSetUp(setup)) return null;

  const step = setup.progress.step;
  const copy = stepCopy[step];
  const line = shownLine(setup, voice);
  const { provider, nameHeard } = voice;
  const speech = (fn: (service: SetupSpeech["Service"]) => Effect.Effect<unknown>) => void runtime.runPromise(Effect.flatMap(SetupSpeech, fn));
  const setProvider = (chosen: "Google" | "Apple" | undefined) => speech((s) => s.choose(chosen));
  const shown = shownStepOf(step);
  const progress = step === "HandOverStep" ? undefined : { title: stepNames[shown - 1] ?? "", step: shown, total: shownStepCount };
  const ring = ringFor(ringOn(setup));
  const cost = skipCost(step);
  const runOnboarding = (fn: (onboarding: SetupOnboarding["Service"]) => Effect.Effect<boolean>) =>
    runtime.runPromise(Effect.flatMap(SetupOnboarding, fn));
  const answer = (st: SetupStage) => void runOnboarding((s) => s.answer(st));

  const preferences = workspace?.preferences.session;
  const openSetting = (page: "NetworkSettings" | "AccountSettings") => {
    const event = { type: "chooseSettingsPage", page } as const;
    void runOnboarding((s) => s.leave()).then(() => { if (can(event)) void send(event); });
  };
  const askFirstQuestion = () => speech((s) => s.askFirstQuestion(false));
  const openGoogle = () => speech((s) => s.openGoogle());

  let content: ReactNode;
  if (step === "ComfortStep" && preferences) {
    const at = textSizes.indexOf(preferences.textSize);
    const resize = (by: number) => {
      const textSize = textSizes[Math.min(textSizes.length - 1, Math.max(0, at + by))] ?? preferences.textSize;
      const event = { type: "changePreferences", settings: { ...preferences, textSize } } as const;
      if (textSize !== preferences.textSize && can(event)) void send(event);
    };
    content = (
      <AnswerChips>
        <AnswerChip disabled={at >= textSizes.length - 1} onClick={() => resize(1)}>Make it bigger</AnswerChip>
        <AnswerChip disabled={at <= 0} onClick={() => resize(-1)}>Make it smaller</AnswerChip>
      </AnswerChips>
    );
  } else if (step === "WifiStep") {
    content = <Wifi shell={setupShell} />;
  } else if (step === "AccountStep") {
    content = setup.facts.online
      ? <GraceAccountSettings />
      : <Button variant="tinted" size="pill" onClick={() => openSetting("NetworkSettings")}>Connect Wi‑Fi first</Button>;
  } else if (step === "EmailStep") {
    content = voice.google?.on === "EmailStep" ? (
      voice.google.end === "Failed" ? (
        <AnswerChips>
          <AnswerChip onClick={openGoogle}>{tryAgain}</AnswerChip>
        </AnswerChips>
      ) : null
    ) : provider === "Google" && googleOpensDirectly(setup) ? (
      <AnswerChips>
        <AnswerChip onClick={openGoogle}>{openGoogleLabel}</AnswerChip>
      </AnswerChips>
    ) : provider === undefined ? (
      <AnswerChips>
        <AnswerChip onClick={() => setProvider("Google")}>Google</AnswerChip>
        <AnswerChip onClick={() => setProvider("Apple")}>Apple</AnswerChip>
      </AnswerChips>
    ) : provider === "Google" ? (
      <GoogleConnection onSetUp={() => openSetting("AccountSettings")} />
    ) : (
      <div className="flex flex-col items-start gap-3">
        <Button variant="tinted" size="pill" onClick={() => setProvider(undefined)}>Back</Button>
      </div>
    );
  } else if (step === "NameStep" && nameHeard !== undefined) {
    content = (
      <AnswerChips>
        <AnswerChip onClick={() => speech((s) => s.confirmName(true))}>Yes</AnswerChip>
        <AnswerChip onClick={() => speech((s) => s.confirmName(false))}>No</AnswerChip>
      </AnswerChips>
    );
  } else if (step === "NameStep") {
    content = (
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!nameInput.trim()) return;
        void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.saveName(nameInput))).then((saved) => {
          if (saved) setNameInput("");
        });
      }}>
        <Input aria-label="Your name" value={nameInput} onChange={(event) => setNameInput(event.currentTarget.value)} placeholder="Your first name" />
        <Button type="submit" variant="prominent" size="pill" disabled={!nameInput.trim()}>Save name</Button>
      </form>
    );
  } else if (step === "TogetherStep" && !readsAloud(setup)) {
    content = <PageText role="status">My voice isn’t available right now. Choose Not now to continue.</PageText>;
  } else if (step === "FirstTryStep") {
    content = canAnswer(setup, "FirstTryStep")
      ? <AnswerChips><AnswerChip onClick={askFirstQuestion}>{firstQuestion}</AnswerChip></AnswerChips>
      : <PageText role="status">I need the internet and your accounts before I can answer. Choose Not now to finish.</PageText>;
  } else if (setup.phase === "EndFailed") {
    content = <PageText role="alert">Your set-up couldn’t be saved yet. Try again.</PageText>;
  }

  const action = setup.phase === "Ending"
    ? { label: "Saving…", onAction: () => undefined, saving: true }
    : setup.phase === "EndFailed" && canRetryEnd(setup)
      ? { label: "Try again", onAction: () => void runOnboarding((s) => s.retryEnd()) }
      : copy.actionLabel && canAnswer(setup, step)
        ? { label: copy.actionLabel, onAction: () => answer(step) }
        : undefined;

  const notNow = canSkip(setup, step) && cost !== "NotSkippable"
    ? { cost: skipCostCopy[cost], onNotNow: () => { setProvider(undefined); void runOnboarding((s) => s.skip(step)); } }
    : undefined;

  const dock = step === "TogetherStep" ? (
    <GraceDock
      value={practiceDraft}
      onValueChange={setPracticeDraft}
      onSend={() => setPracticeDraft("")}
    />
  ) : undefined;

  const onClose = canLeave(setup) ? () => void runOnboarding((s) => s.leave()) : undefined;

  const card: SetupStepProps = { progress, line: line.text, speaking: readsAloud(setup), content, action, notNow, ring, dock, onClose };
  return (
    <div className="fixed inset-0 z-25 flex items-center justify-center p-4">
      {step === "WifiStep" ? <WifiStepPage card={card} /> : <SetupStep {...card} />}
    </div>
  );
}
