// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Working together rings Talk while Grace speaks"; spec/app/setup.md, "Every step but Meet Grace can be put off, at a stated cost, and is offered again in one place"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"
import { AnswerChip, AnswerChips, Button, GraceDock, Input, PageText, SetupStep, type SetupRing, type SetupStepProps } from "@repo/ui";
import { Effect } from "effect";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { useMachine } from "../gen/app__network.react.ts";
import type { TextSize } from "../gen/app__preferences.ts";
import { enabled } from "../gen/app__workspace.ts";
import {
  type RingTarget,
  type Setup,
  type SetupStage,
  type SkipCost,
  type WifiLine,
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
import { useRuntime, useSetupSelector, useWorkspace } from "./useApp.ts";
import { Wifi, type WifiShell } from "./Wifi.tsx";
import { ssidOf } from "./wifi.vibe";
import { deviceWifiStore, type WifiRuntime } from "./wifiStore.ts";

const stepNames = ["Meet Grace", "Get comfortable", "Get connected", "Email and calendar", "About you", "Working together", "First try"] as const;

const firstQuestion = "What’s on my calendar today?";

const stepCopy: Record<SetupStage, { readonly line: string; readonly actionLabel?: string }> = {
  MeetStep: { line: "Hello. I’m Grace. I’m going to help you set up your tablet. I help with everyday things: your email, your appointments, your bills, and your family.", actionLabel: "Let’s start" },
  ComfortStep: { line: "Is the writing easy to read?", actionLabel: "Yes, it’s easy to read" },
  WifiStep: { line: "Next, let’s get you online. Which one is your Wi‑Fi?" },
  AccountStep: { line: "Now, your Grace account. Sign in with your mobile number or email, and I’ll send you a code." },
  EmailStep: { line: "Next, your email and calendar. Do you use Google or Apple for them? I can bring them in, so I can read your email to you and keep track of your appointments." },
  NameStep: { line: "Now, a little about you. What should I call you?" },
  TogetherStep: { line: "Next, how to ask me for help, any time. Just say, Hey Grace. Try it now. While the microphone is on, your voice goes to Grace’s cloud to be understood, and my replies come back to be spoken." },
  FirstTryStep: { line: `Let’s practice a task together. Ask me, “${firstQuestion}”` },
  HandOverStep: { line: "You’re all set. I’m here whenever you need a hand." },
};

const wifiLines: Record<WifiLine, (network: string) => string> = {
  WifiAsk: () => stepCopy.WifiStep.line,
  WifiPassword: (network) => `What’s the password for ${network}? It’s often on a sticker on your internet box.`,
  WifiJoining: (network) => `Connecting to ${network}…`,
  WifiWrong: (network) => `That password didn’t work for ${network}. It’s often on a sticker on your internet box. Shall we try again?`,
  WifiFar: (network) => `I couldn’t reach ${network}. It may be too far from the tablet. Shall we try another network?`,
};

const skipCostCopy: Record<SkipCost, string> = {
  NeedsInternet: "We’ll get you online later.",
  GraceCannotHelp: "I can’t help with email and tasks until your Grace account is set up.",
  NoEmailYet: "You can add your email and calendar any time in Settings.",
  GreetsWithoutName: "I’ll greet you without a name. You can add it later in Settings.",
  KeepsCurrentSetting: "Your current setting stays. You can change it later in Settings.",
  LearnsLater: "You can try this later in my window.",
  NotSkippable: "",
};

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
  const { workspace, can, send, current, say } = useWorkspace();
  const [nameInput, setNameInput] = useState("");
  const [practiceDraft, setPracticeDraft] = useState("");
  const [provider, setProvider] = useState<"Google" | "Apple">();
  if (!setup || !showsSetUp(setup)) return null;

  const step = setup.progress.step;
  const copy = stepCopy[step];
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
  const askFirstQuestion = () => {
    void runOnboarding((s) => s.answer("FirstTryStep")).then(async (answered) => {
      if (!answered) return;
      const open = { type: "openGrace" } as const;
      const edit = { type: "interact", input: { tag: "EditDraft", text: firstQuestion } } as const;
      if (enabled(current(), open, "Person")) await send(open);
      if (enabled(current(), edit, "Person")) await send(edit);
      await say({ tag: "SendDraft", revision: current().assistant.conversation.draftRevision });
    });
  };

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
    content = provider === undefined ? (
      <AnswerChips>
        <AnswerChip onClick={() => setProvider("Google")}>Google</AnswerChip>
        <AnswerChip onClick={() => setProvider("Apple")}>Apple</AnswerChip>
      </AnswerChips>
    ) : provider === "Google" ? (
      <GoogleConnection onSetUp={() => openSetting("AccountSettings")} />
    ) : (
      <div className="flex flex-col items-start gap-3">
        <PageText role="status">Apple sign-in isn’t here yet. Someone can add your Apple email in Settings later.</PageText>
        <Button variant="tinted" size="pill" onClick={() => setProvider(undefined)}>Back</Button>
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
      onMicChange={(on) => { if (on && canAnswer(setup, "TogetherStep")) answer("TogetherStep"); }}
      onSend={() => setPracticeDraft("")}
    />
  ) : undefined;

  const onClose = canLeave(setup) ? () => void runOnboarding((s) => s.leave()) : undefined;

  const card: SetupStepProps = { progress, line: copy.line, speaking: readsAloud(setup), content, action, notNow, ring, dock, onClose };
  return (
    <div className="fixed inset-0 z-25 flex items-center justify-center p-4">
      {step === "WifiStep" ? <WifiStepPage card={card} /> : <SetupStep {...card} />}
    </div>
  );
}
