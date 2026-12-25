// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Each practice step rings at most one control"; spec/app/setup.md, "Every step but the explanation can be put off, at a stated cost, and is offered again in one place"
import { Button, GraceDock, Input, SetupStep, type SetupRing } from "@repo/ui";
import { Effect } from "effect";
import { useState } from "react";
import type { DisplayPreferences, Pace, TextSize } from "../gen/app__preferences.ts";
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
import { SavedDetailsService } from "./savedDetails.vibe";
import { SetupNarration } from "./SetupNarration.tsx";
import setupPrompts from "./setupPrompts.json" with { type: "json" };
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { useRuntime, useSetupSelector, useWorkspace } from "./useApp.ts";

const stepCopy: Record<SetupStage, { readonly title: string; readonly actionLabel?: string }> = {
  WifiStep: { title: "Wi-Fi" },
  AccountStep: { title: "Email & account" },
  NameStep: { title: "Your name" },
  PaceStep: { title: "Speaking speed", actionLabel: "Next" },
  TextSizeStep: { title: "Text size", actionLabel: "Next" },
  ExplainStep: { title: "How Grace helps", actionLabel: "Next" },
  TalkStep: { title: "Try talking", actionLabel: "I said hello" },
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

const ringFor = (target: RingTarget): SetupRing | undefined =>
  target === "RingOnTalk" ? "talk" : target === "RingOnType" ? "type" : target === "RingOnClose" ? "close" : undefined;

const paces: readonly Pace[] = ["Slower", "Normal", "Faster"];
const textSizes: readonly { readonly value: TextSize; readonly label: string }[] = [
  { value: "Smaller", label: "Smaller" },
  { value: "StandardText", label: "Normal" },
  { value: "Larger", label: "Larger" },
  { value: "Largest", label: "Largest" },
];

type Choice = Pick<DisplayPreferences, "pace" | "textSize">;

const selectSetup = (setup: Setup | undefined) => setup;

export function SetupOverlay() {
  const runtime = useRuntime();
  const setup = useSetupSelector(selectSetup);
  const { workspace, can, send } = useWorkspace();
  const [nameInput, setNameInput] = useState("");
  const [practiceDraft, setPracticeDraft] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [trying, setTrying] = useState<{ readonly before: Choice; readonly tried: Choice }>();
  if (!setup || !showsSetUp(setup)) return null;

  const step = setup.progress.step;
  const copy = stepCopy[step];
  const prompt = setup.phase === "EndFailed" ? "EndFailed" : step === "TalkStep" && !talkPracticeAvailable(setup) ? "TalkUnavailable" : step;
  const stepIndex = orderOf(step);
  const progress = step === "HandOverStep" ? undefined : { title: copy.title, step: Math.min(shownStepCount, Math.max(1, stepIndex + 1)), total: shownStepCount };
  const ring = ringFor(ringOn(setup));
  const cost = skipCost(step);
  const runOnboarding = (fn: (onboarding: SetupOnboarding["Service"]) => Effect.Effect<boolean>) =>
    void runtime.runPromise(Effect.flatMap(SetupOnboarding, fn));

  const preferences = workspace?.preferences.session;
  const stillTrying = trying && preferences?.pace === trying.tried.pace && preferences.textSize === trying.tried.textSize ? trying : undefined;
  const prefer = (choice: Partial<Choice>) => {
    if (!preferences) return;
    const settings = { ...preferences, ...choice };
    const event = { type: "changePreferences", settings } as const;
    if (!can(event)) return;
    setTrying({ before: stillTrying?.before ?? preferences, tried: settings });
    void send(event);
  };
  const undoTrying = () => {
    if (stillTrying) prefer({ pace: stillTrying.before.pace, textSize: stillTrying.before.textSize });
    setTrying(undefined);
  };
  const openSetting = (page: "NetworkSettings" | "AccountSettings") => {
    const event = { type: "chooseSettingsPage", page } as const;
    if (can(event)) void send(event);
  };

  let content: React.ReactNode;
  if (step === "WifiStep") {
    content = <Button variant="prominent" size="pill" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="connectivityChanged" onClick={() => openSetting("NetworkSettings")}>Open Wi-Fi settings</Button>;
  } else if (step === "AccountStep") {
    content = (
      <div className="flex flex-wrap gap-3">
        {!setup.facts.online && <Button variant="tinted" size="pill" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="connectivityChanged" onClick={() => openSetting("NetworkSettings")}>Connect Wi-Fi</Button>}
        <Button variant="prominent" size="pill" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="accountChanged" onClick={() => openSetting("AccountSettings")}>Set up Grace account</Button>
      </div>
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
        <Button type="submit" variant="prominent" size="pill" disabled={!nameInput.trim()} data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="nameChanged">Save name</Button>
      </form>
    );
  } else if (step === "PaceStep" && preferences) {
    content = (
      <div className="flex flex-wrap gap-3">
        {paces.map((pace) => (
          <Button key={pace} variant={preferences.pace === pace ? "prominent" : "tinted"} size="pill" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" onClick={() => prefer({ pace })}>{pace}</Button>
        ))}
      </div>
    );
  } else if (step === "TextSizeStep" && preferences) {
    content = (
      <div className="flex flex-wrap gap-3">
        {textSizes.map((entry) => (
          <Button key={entry.value} variant={preferences.textSize === entry.value ? "prominent" : "tinted"} size="pill" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" onClick={() => prefer({ textSize: entry.value })}>{entry.label}</Button>
        ))}
      </div>
    );
  }

  const action = setup.phase === "Ending"
    ? { label: "Saving…", onAction: () => undefined, saving: true }
    : setup.phase === "EndFailed" && canRetryEnd(setup)
      ? { label: "Try again", onAction: () => runOnboarding((s) => s.retryEnd()) }
      : copy.actionLabel && canAnswer(setup, step)
        ? { label: copy.actionLabel, onAction: () => { setTrying(undefined); runOnboarding((s) => s.answer(step)); } }
        : undefined;

  const notNow = canSkip(setup, step) && cost !== "NotSkippable"
    ? { cost: skipCostCopy[cost], onNotNow: () => { undoTrying(); runOnboarding((s) => s.skip(step)); } }
    : undefined;

  const dock = step === "TalkStep" || step === "TypeStep" ? (
    <GraceDock
      value={practiceDraft}
      onValueChange={setPracticeDraft}
      onMicChange={(on) => { if (on && step === "TalkStep" && canAnswer(setup, "TalkStep")) runOnboarding((s) => s.answer("TalkStep")); }}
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
    <div className="fixed inset-0 z-25 flex items-center justify-center p-4" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer">
      <SetupStep
        progress={progress}
        line={prompt === "EndFailed" || prompt === "TalkUnavailable"
          ? <span role={prompt === "EndFailed" ? "alert" : "status"}>{setupPrompts[prompt]}</span>
          : setupPrompts[prompt]}
        speaking={speaking}
        content={<>
          {content}
          {preferences && readsAloud(setup, preferences) && (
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
