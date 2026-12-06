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
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { useRuntime, useSetupSelector, useWorkspace } from "./useApp.ts";

const stepCopy: Record<SetupStage, { readonly title: string; readonly line: string; readonly actionLabel?: string }> = {
  WifiStep: { title: "Wi-Fi", line: "First, let’s connect this tablet to your Wi-Fi." },
  AccountStep: { title: "Email & account", line: "Connect your Grace account or email so I can help with messages and your calendar." },
  NameStep: { title: "Your name", line: "What should I call you?" },
  PaceStep: { title: "Speaking speed", line: "How fast would you like me to speak?", actionLabel: "Next" },
  TextSizeStep: { title: "Text size", line: "Choose the text size that is easiest to read.", actionLabel: "Next" },
  ExplainStep: { title: "How Grace helps", line: "While the microphone is on, your voice goes to Grace Cloud to be understood and my replies come back to be spoken.", actionLabel: "Next" },
  TalkStep: { title: "Try talking", line: "Tap Talk below and say hello.", actionLabel: "I said hello" },
  TypeStep: { title: "Try typing", line: "Type a short message below and tap Send.", actionLabel: "Send" },
  CloseStep: { title: "Close Grace", line: "Tap Close in the corner to tuck my window away." },
  ReopenStep: { title: "Open Grace again", line: "Tap Ask Grace in the side bar to bring me back.", actionLabel: "Reopen Grace" },
  HandOverStep: { title: "Ready", line: "You’re all set. I’m here whenever you need a hand." },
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

const selectSetup = (setup: Setup | undefined) => setup;

export function SetupOverlay() {
  const runtime = useRuntime();
  const setup = useSetupSelector(selectSetup);
  const { workspace, can, send } = useWorkspace();
  const [nameInput, setNameInput] = useState("");
  const [practiceDraft, setPracticeDraft] = useState("");
  if (!setup || !showsSetUp(setup)) return null;

  const step = setup.progress.step;
  const copy = stepCopy[step];
  const stepIndex = orderOf(step);
  const progress = step === "HandOverStep" ? undefined : { title: copy.title, step: Math.min(shownStepCount, Math.max(1, stepIndex + 1)), total: shownStepCount };
  const ring = ringFor(ringOn(setup));
  const cost = skipCost(step);
  const runOnboarding = (fn: (onboarding: SetupOnboarding["Service"]) => Effect.Effect<boolean>) =>
    void runtime.runPromise(Effect.flatMap(SetupOnboarding, fn));

  const preferences = workspace?.preferences.session;
  const openSetting = (page: "NetworkSettings" | "AccountSettings") => {
    const event = { type: "chooseSettingsPage", page } as const;
    if (can(event)) void send(event);
  };

  let content: React.ReactNode;
  if (step === "WifiStep") {
    content = <Button variant="prominent" size="pill" onClick={() => openSetting("NetworkSettings")}>Open Wi-Fi settings</Button>;
  } else if (step === "AccountStep") {
    content = (
      <div className="flex flex-wrap gap-3">
        {!setup.facts.online && <Button variant="tinted" size="pill" onClick={() => openSetting("NetworkSettings")}>Connect Wi-Fi</Button>}
        <Button variant="prominent" size="pill" onClick={() => openSetting("AccountSettings")}>Set up Grace account</Button>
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
        <Button type="submit" variant="prominent" size="pill" disabled={!nameInput.trim()}>Save name</Button>
      </form>
    );
  } else if (step === "PaceStep" && preferences) {
    content = (
      <div className="flex flex-wrap gap-3">
        {paces.map((pace) => (
          <Button key={pace} variant={preferences.pace === pace ? "prominent" : "tinted"} size="pill" onClick={() => {
            const event = { type: "changePreferences", settings: { ...preferences, pace } } as const;
            if (can(event)) void send(event);
          }}>{pace}</Button>
        ))}
      </div>
    );
  } else if (step === "TextSizeStep" && preferences) {
    content = (
      <div className="flex flex-wrap gap-3">
        {textSizes.map((entry) => (
          <Button key={entry.value} variant={preferences.textSize === entry.value ? "prominent" : "tinted"} size="pill" onClick={() => {
            const event = { type: "changePreferences", settings: { ...preferences, textSize: entry.value } } as const;
            if (can(event)) void send(event);
          }}>{entry.label}</Button>
        ))}
      </div>
    );
  } else if (step === "TalkStep" && !readsAloud(setup)) {
    content = <PageText role="status">Voice isn’t available right now. Choose Not now to continue.</PageText>;
  } else if (setup.phase === "EndFailed") {
    content = <PageText role="alert">Your set-up couldn’t be saved yet. Try again.</PageText>;
  }

  const action = setup.phase === "Ending"
    ? { label: "Saving…", onAction: () => undefined, saving: true }
    : setup.phase === "EndFailed" && canRetryEnd(setup)
      ? { label: "Try again", onAction: () => runOnboarding((s) => s.retryEnd()) }
      : copy.actionLabel && canAnswer(setup, step)
        ? { label: copy.actionLabel, onAction: () => runOnboarding((s) => s.answer(step)) }
        : undefined;

  const notNow = canSkip(setup, step) && cost !== "NotSkippable"
    ? { cost: skipCostCopy[cost], onNotNow: () => runOnboarding((s) => s.skip(step)) }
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
    <div className="fixed inset-0 z-25 flex items-center justify-center p-4">
      <SetupStep
        progress={progress}
        line={copy.line}
        speaking={readsAloud(setup)}
        content={content}
        action={action}
        notNow={notNow}
        ring={ring}
        dock={dock}
        onClose={onClose}
      />
    </div>
  );
}
