// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Each practice step rings at most one control"; spec/app/setup.md, "Every step but the explanation can be put off, at a stated cost, and is offered again in one place"
import { Button, GraceDock, Input, PageText, SetupStep, type SetupRing } from "@repo/ui";
import { Effect } from "effect";
import { useState } from "react";
import type { Pace, TextSize } from "../gen/app__preferences.ts";
import {
  type RingTarget,
  type Setup,
  type SetupStage,
  type SkipCost,
  canAnswer,
  canLeave,
  talkPracticeAvailable,
  canRetryEnd,
  canSkip,
  orderOf,
  readsAloud,
  ringOn,
  shownStepCount,
  showsSetUp,
  skipCost,
} from "../gen/app__setup.ts";
import { SpeechActions } from "./graceSpeech.vibe";
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupNarration } from "./SetupNarration.tsx";
import setupPrompts from "./setupPrompts.json" with { type: "json" };
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { useHeard, useRuntime, useSetupSelector, useWorkspace } from "./useApp.ts";

const stepCopy: Record<SetupStage, { readonly title: string; readonly actionLabel?: string }> = {
  WifiStep: { title: "Wi-Fi" },
  AccountStep: { title: "Email & account" },
  NameStep: { title: "Your name" },
  PaceStep: { title: "Speaking speed", actionLabel: "Next" },
  TextSizeStep: { title: "Text size", actionLabel: "Next" },
  ExplainStep: { title: "How Grace helps", actionLabel: "Next" },
  TalkStep: { title: "Try talking", actionLabel: "Continue" },
  TypeStep: { title: "Try typing", actionLabel: "Send" },
  CloseStep: { title: "Close Grace" },
  ReopenStep: { title: "Open Grace again", actionLabel: "Reopen Grace" },
  HandOverStep: { title: "Ready" },
};

const skipCostCopy: Record<SkipCost, string> = {
  NeedsInternet: "You’ll need Wi-Fi before setting up your account.",
  NoEmailYet: "Grace still helps with everything else. You can connect your email later in Email.",
  GreetsWithoutName: "Grace will greet you without a name. You can add it later in Settings.",
  KeepsCurrentSetting: "Your current setting stays. You can change it later in Settings.",
  LearnsLater: "You can try this later in Grace’s window.",
  NotSkippable: "",
};

const primaryLanguages: readonly { readonly code: string; readonly label: string }[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
];

const extraLanguages: readonly { readonly code: string; readonly label: string }[] = [
  { code: "de", label: "Deutsch" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "zh", label: "中文" },
];

const ringFor = (target: RingTarget): SetupRing | undefined =>
  target === "RingOnTalk" ? "talk" : target === "RingOnType" ? "type" : target === "RingOnClose" ? "close" : undefined;

const paces: readonly Pace[] = ["Slower", "Normal", "Faster"];
const textSizes: readonly { readonly value: TextSize; readonly label: string }[] = [
  { value: "Smaller", label: "Smaller" },
  { value: "StandardText", label: "Normal" },
  { value: "Larger", label: "Larger" },
  { value: "Largest", label: "Largest" },
];

const selectSetup = (setup: Setup | undefined) => setup;

function SetupStepBody({
  setup,
  showingLanguageStep,
  languageCode,
  showMoreLanguages,
  nameInput,
  capturedSpeech,
  talkListening,
  talkError,
  preferences,
  can,
  send,
  onChooseLanguage,
  onShowMoreLanguages,
  onOpenSetting,
  onNameInputChange,
  onSaveName,
}: {
  setup: Setup;
  showingLanguageStep: boolean;
  languageCode: string;
  showMoreLanguages: boolean;
  nameInput: string;
  capturedSpeech: string;
  talkListening: boolean;
  talkError: string | null;
  preferences: ReturnType<typeof useWorkspace>["workspace"] extends infer W ? W extends { preferences: { session: infer S } } ? S | undefined : undefined : undefined;
  can: ReturnType<typeof useWorkspace>["can"];
  send: ReturnType<typeof useWorkspace>["send"];
  onChooseLanguage: (code: string) => void;
  onShowMoreLanguages: () => void;
  onOpenSetting: (page: "NetworkSettings" | "AccountSettings") => void;
  onNameInputChange: (value: string) => void;
  onSaveName: () => void;
}) {
  const step = setup.progress.step;
  if (showingLanguageStep) {
    return (
      <div
        className="flex flex-col gap-3"
        data-story='spec/app/setup.md, "Story: Set up my tablet"'
        data-quint="hostStarted"
      >
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Choose language">
          {[...primaryLanguages, ...(showMoreLanguages ? extraLanguages : [])].map((entry) => (
            <Button
              key={entry.code}
              role="radio"
              aria-checked={languageCode === entry.code}
              variant={languageCode === entry.code ? "prominent" : "tinted"}
              size="pill"
              onClick={() => onChooseLanguage(entry.code)}
            >
              {entry.label}
            </Button>
          ))}
          {!showMoreLanguages ? (
            <Button variant="plain" size="pill" onClick={onShowMoreLanguages}>
              More languages
            </Button>
          ) : null}
        </div>
      </div>
    );
  }
  if (step === "WifiStep") {
    return (
      <Button
        variant="prominent"
        size="pill"
        data-story='spec/app/setup.md, "Story: Set up my tablet"'
        data-quint="connectivityChanged"
        onClick={() => onOpenSetting("NetworkSettings")}
      >
        Open Wi-Fi settings
      </Button>
    );
  }
  if (step === "AccountStep") {
    return (
      <div className="flex flex-wrap gap-3">
        {!setup.facts.online && (
          <Button
            variant="tinted"
            size="pill"
            data-story='spec/app/setup.md, "Story: Set up my tablet"'
            data-quint="connectivityChanged"
            onClick={() => onOpenSetting("NetworkSettings")}
          >
            Connect Wi-Fi
          </Button>
        )}
        <Button
          variant="prominent"
          size="pill"
          data-story='spec/app/setup.md, "Story: Set up my tablet"'
          data-quint="accountChanged"
          onClick={() => onOpenSetting("AccountSettings")}
        >
          Set up Grace account
        </Button>
      </div>
    );
  }
  if (step === "NameStep") {
    return (
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); onSaveName(); }}>
        <Input aria-label="Your name" value={nameInput} onChange={(event) => onNameInputChange(event.currentTarget.value)} placeholder="Your first name" />
        <Button
          type="submit"
          variant="prominent"
          size="pill"
          disabled={!nameInput.trim()}
          data-story='spec/app/setup.md, "Story: Set up my tablet"'
          data-quint="nameChanged"
        >
          Save name
        </Button>
      </form>
    );
  }
  if (step === "PaceStep" && preferences) {
    return (
      <div className="flex flex-wrap gap-3">
        {paces.map((pace) => (
          <Button
            key={pace}
            variant={preferences.pace === pace ? "prominent" : "tinted"}
            size="pill"
            data-story='spec/app/setup.md, "Story: Set up my tablet"'
            data-quint="answer"
            onClick={() => {
              const event = { type: "changePreferences", settings: { ...preferences, pace } } as const;
              if (can(event)) void send(event);
            }}
          >
            {pace}
          </Button>
        ))}
      </div>
    );
  }
  if (step === "TextSizeStep" && preferences) {
    return (
      <div className="flex flex-wrap gap-3">
        {textSizes.map((entry) => (
          <Button
            key={entry.value}
            variant={preferences.textSize === entry.value ? "prominent" : "tinted"}
            size="pill"
            data-story='spec/app/setup.md, "Story: Set up my tablet"'
            data-quint="answer"
            onClick={() => {
              const event = { type: "changePreferences", settings: { ...preferences, textSize: entry.value } } as const;
              if (can(event)) void send(event);
            }}
          >
            {entry.label}
          </Button>
        ))}
      </div>
    );
  }
  if (step === "TalkStep") {
    return (
      <div className="flex flex-col gap-2" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="speechChanged">
        {capturedSpeech !== "" ? (
          <PageText role="status">I heard: “{capturedSpeech}”</PageText>
        ) : talkListening ? (
          <PageText role="status" tone="secondary">Listening… say hello.</PageText>
        ) : null}
        {talkError !== null ? <PageText role="alert" tone="secondary">{talkError}</PageText> : null}
      </div>
    );
  }
  return null;
}

export function SetupOverlay() {
  const runtime = useRuntime();
  const setup = useSetupSelector(selectSetup);
  const { workspace, can, send } = useWorkspace();
  const heard = useHeard();
  const [languageCode, setLanguageCode] = useState("en");
  const [languageConfirmed, setLanguageConfirmed] = useState(false);
  const [showMoreLanguages, setShowMoreLanguages] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [practiceDraft, setPracticeDraft] = useState("");
  const [talkListening, setTalkListening] = useState(false);
  const [capturedSpeech, setCapturedSpeech] = useState("");
  const [talkError, setTalkError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  if (!setup || !showsSetUp(setup)) return null;

  const step = setup.progress.step;
  const heardWords = heard?.words.trim() ?? "";
  if (step === "TalkStep" && heardWords !== "" && heardWords !== capturedSpeech) {
    setCapturedSpeech(heardWords);
    setTalkListening(false);
    setTalkError(null);
  }

  const showingLanguageStep = step === "WifiStep" && !languageConfirmed;
  const chooseLanguage = (code: string) => {
    setLanguageCode(code);
    if (typeof document !== "undefined") document.documentElement.lang = code;
  };

  const copy = stepCopy[step];
  const prompt = setup.phase === "EndFailed" ? "EndFailed" : step === "TalkStep" && !talkPracticeAvailable(setup) ? "TalkUnavailable" : step;
  const stepIndex = orderOf(step);
  const totalSteps = shownStepCount + 1;
  const progress = showingLanguageStep
    ? { title: "Language", step: 1, total: totalSteps }
    : step === "HandOverStep"
      ? undefined
      : { title: copy.title, step: Math.min(totalSteps, Math.max(2, stepIndex + 2)), total: totalSteps };
  const ring = showingLanguageStep ? undefined : ringFor(ringOn(setup));
  const cost = skipCost(step);
  const runOnboarding = (fn: (onboarding: SetupOnboarding["Service"]) => Effect.Effect<boolean>) =>
    void runtime.runPromise(Effect.flatMap(SetupOnboarding, fn));

  const preferences = workspace?.preferences.session;
  const openSetting = (page: "NetworkSettings" | "AccountSettings") => {
    const event = { type: "chooseSettingsPage", page } as const;
    if (can(event)) void send(event);
  };
  const saveName = () => {
    if (!nameInput.trim()) return;
    void runtime.runPromise(Effect.flatMap(SavedDetailsService, (svc) => svc.saveName(nameInput))).then((saved) => {
      if (saved) setNameInput("");
    });
  };

  const startTalkPractice = () => {
    setTalkError(null);
    if (!talkPracticeAvailable(setup)) {
      setTalkError("Voice isn’t available right now. Choose Not now to continue.");
      return;
    }
    setTalkListening(true);
    void runtime.runPromise(Effect.flatMap(SpeechActions, (speech) => speech.talk())).then(
      (notice) => {
        if (notice !== undefined) {
          setTalkListening(false);
          setTalkError("Allow the microphone or choose Not now to continue.");
        }
      },
      () => {
        setTalkListening(false);
        setTalkError("Voice couldn’t start right now. Try again or choose Not now.");
      },
    );
  };

  const stopTalkPractice = () => {
    setTalkListening(false);
    const stopEvent = { type: "interact", input: { tag: "StopVoice" } } as const;
    if (can(stopEvent)) void send(stopEvent);
  };

  const content = (
    <SetupStepBody
      setup={setup}
      showingLanguageStep={showingLanguageStep}
      languageCode={languageCode}
      showMoreLanguages={showMoreLanguages}
      nameInput={nameInput}
      capturedSpeech={capturedSpeech}
      talkListening={talkListening}
      talkError={talkError}
      preferences={preferences}
      can={can}
      send={send}
      onChooseLanguage={chooseLanguage}
      onShowMoreLanguages={() => setShowMoreLanguages(true)}
      onOpenSetting={openSetting}
      onNameInputChange={setNameInput}
      onSaveName={saveName}
    />
  );

  const talkValidated = capturedSpeech !== "";
  const action = showingLanguageStep
    ? { label: "Continue", onAction: () => setLanguageConfirmed(true) }
    : setup.phase === "Ending"
      ? { label: "Saving…", onAction: () => undefined, saving: true }
      : setup.phase === "EndFailed" && canRetryEnd(setup)
        ? { label: "Try again", onAction: () => runOnboarding((s) => s.retryEnd()) }
        : step === "TalkStep"
          ? (talkValidated && canAnswer(setup, "TalkStep")
            ? { label: copy.actionLabel ?? "Continue", onAction: () => runOnboarding((s) => s.answer("TalkStep")) }
            : undefined)
          : copy.actionLabel && canAnswer(setup, step)
            ? { label: copy.actionLabel, onAction: () => runOnboarding((s) => s.answer(step)) }
            : undefined;

  const notNow = !showingLanguageStep && canSkip(setup, step) && cost !== "NotSkippable"
    ? { cost: skipCostCopy[cost], onNotNow: () => runOnboarding((s) => s.skip(step)) }
    : undefined;

  const dock = !showingLanguageStep && (step === "TalkStep" || step === "TypeStep") ? (
    <GraceDock
      value={step === "TalkStep" ? (capturedSpeech || practiceDraft) : practiceDraft}
      listening={step === "TalkStep" && talkListening}
      mic={step === "TalkStep" ? talkListening : false}
      micUnavailable={step === "TalkStep" && !talkPracticeAvailable(setup) ? "Voice isn’t available right now" : undefined}
      onValueChange={setPracticeDraft}
      onMicChange={(on) => {
        if (step !== "TalkStep") return;
        if (on) startTalkPractice();
        else stopTalkPractice();
      }}
      onSend={() => {
        if (step === "TypeStep" && practiceDraft.trim() && canAnswer(setup, "TypeStep")) {
          setPracticeDraft("");
          runOnboarding((s) => s.answer("TypeStep"));
        }
      }}
    />
  ) : undefined;

  const onClose = step === "CloseStep" && canAnswer(setup, "CloseStep")
    ? () => runOnboarding((s) => s.answer("CloseStep"))
    : canLeave(setup)
      ? () => runOnboarding((s) => s.leave())
      : undefined;

  return (
    <div
      className="fixed inset-0 z-25 flex items-center justify-center p-4"
      data-story='spec/app/setup.md, "Story: Set up my tablet"'
      data-quint="answer"
    >
      <SetupStep
        progress={progress}
        line={showingLanguageStep
          ? "Choose the language you’d like Grace to use."
          : prompt === "EndFailed" || prompt === "TalkUnavailable"
            ? <span role={prompt === "EndFailed" ? "alert" : "status"}>{setupPrompts[prompt]}</span>
            : setupPrompts[prompt]}
        speaking={speaking}
        content={<>
          {content}
          {!showingLanguageStep && preferences && readsAloud(setup, preferences) && (
            <SetupNarration lineKey={prompt === "NameStep" ? "name.say" : `setup.${prompt}`} preferences={preferences} onSpeaking={setSpeaking} />
          )}
        </>}
        action={action}
        notNow={notNow}
        ring={ring}
        dock={dock}
        onClose={onClose}
      />
    </div>
  );
}
