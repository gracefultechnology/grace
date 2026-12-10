// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Working together rings Talk while Grace speaks"; spec/app/setup.md, "Set-up listens only after saying where her voice goes"; spec/app/setup.md, "Every step but Meet Grace can be put off, at a stated cost, and is offered again in one place"; spec/app/setup.md, "Get connected says what went wrong with the Wi-Fi in Grace's words"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"; spec/app/setup.md, "Within a run, a step advances only on its own answer, a skip, or its outcome coming true"
import { AnswerChip, AnswerChips, Button, GraceDock, GraceOrb, Input, PageText, Progress, VoiceBars, WifiNetworkRow, cn } from "@repo/ui";
import { Effect, Schema } from "effect";
import { ChevronDown, ChevronLeft, ChevronUp, Volume2, VolumeX } from "lucide-react";
import { type CSSProperties, type FormEvent, type ReactNode, useState, useSyncExternalStore } from "react";
import { Schemas as SetupSchemas } from "../gen/app__setup.effect.vibe";
import { Schemas as NetworkSchemas } from "../gen/app__network.effect.vibe";
import { useMachine } from "../gen/app__network.react.ts";
import { type DisplayPreferences, type TextSize, textScalePercent, volumeChoice } from "../gen/app__preferences.ts";
import { type Setup, type SetupStage, canAnswer, canBack, canRetryEnd, canSkip, listens, readsAloud, ringOn, shownStepCount, shownStepOf, showsSetUp, skipCost, wifiLine } from "../gen/app__setup.ts";
import { useAccountOperations } from "./accountOperations.ts";
import { GoogleConnection, GraceAccountSettings } from "./GraceAccountSettings.tsx";
import { sentBy } from "./actors.auth.vibe";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import {
  type SetupLine, type SetupVoice, accountReplies, boxLabels, dontKnowWifi, good, googleOpensDirectly, hearAnswers, hearQuestion, heardName, lesson, noCard, noMobile, noText, notNow,
  readAnswers, readQuestion, shownLine, sizeNote, spellLine, stillHard, volumeNote, wifiHelpLine, wifiLines, wifiRetry, wifiShows,
} from "./setupLines.ts";
import { SetupSpeech } from "./setupSpeech.vibe";
import { useRuntime, useSetupSelector, useSetupVoice, useWorkspace } from "./useApp.ts";
import { row, wifiPageStoreFor } from "./wifiPageStore.ts";
import { ssidOf } from "./wifi.vibe";
import { deviceWifiStore, type WifiRuntime } from "./wifiStore.ts";

const textSizes: readonly TextSize[] = ["Smaller", "StandardText", "Larger", "Largest"];
const pacePercent = { Slower: 80, Normal: 100, Faster: 115 } as const;
const roundButton = "inline-flex h-14 shrink-0 cursor-pointer whitespace-nowrap items-center gap-2 rounded-full bg-card pr-7 pl-4 text-lead font-semibold text-foreground shadow-sm transition-transform active:scale-97 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring";
const keyframes = "@keyframes grace-line{from{opacity:0;transform:translateY(10px);visibility:hidden}to{opacity:1;transform:none;visibility:visible}}@keyframes grace-gone{to{opacity:0;visibility:hidden}}";

const sentences = (text: string) => text.match(/[^.!?…]+[.!?…]*["”’]?/gu)?.map((part) => part.trim()).filter(Boolean) ?? [text];
const readingTime = (part: string, pace: number) => 500 + (part.split(/\s+/u).length * 400 * 100) / pace;
const gap = 650;
const appear = (delay: number): CSSProperties => ({ animation: `grace-line 450ms ease-out ${delay}ms both` });
const shownFor = (from: number, until: number | undefined): CSSProperties => ({
  position: "absolute", insetInline: 0, top: 0, animation: until === undefined ? `grace-line 450ms ease-out ${from}ms both` : `grace-line 450ms ease-out ${from}ms both, grace-gone 1ms linear ${until}ms forwards`,
});

type Speaking = "talking" | "asked" | "reading";

function speakingOf(line: SetupLine, voice: SetupVoice, spoken: boolean): Speaking {
  if (spoken && voice.saying === line.key) return "talking";
  if (spoken && voice.said === line.key) return "asked";
  return "reading";
}

function timing(text: string, speaking: Speaking, pace: number) {
  const parts = speaking === "asked" ? [] : sentences(text);
  const starts: number[] = [];
  let at = 0;
  for (const part of parts) {
    starts.push(at);
    at += readingTime(part, pace) + gap;
  }
  return { parts, starts, total: parts.length === 0 ? 0 : at - gap };
}

function Heading({ line, speaking, pace, zoom, top }: { line: SetupLine; speaking: Speaking; pace: number; zoom: number; top: boolean }) {
  const { parts, starts, total } = timing(line.text, speaking, pace);
  return (
    <h1 key={`${line.key}:${speaking}`} style={{ fontSize: 46 * zoom }} className={cn("relative m-0 max-w-[860px] leading-[1.15] font-semibold text-balance text-foreground", !top && "min-h-[2.3em]")}>
      {parts.map((part, index) => (
        <span key={`${String(starts[index])}:${part}`} style={shownFor(starts[index] ?? 0, speaking === "talking" && index === parts.length - 1 ? undefined : (starts[index + 1] ?? total))}>{part}</span>
      ))}
      <span style={speaking === "talking" ? { visibility: "hidden" } : appear(total)}>{line.show}</span>
    </h1>
  );
}

function AnswerBox({ label, numeric, secret, delay, zoom, onDone, onTyped }: { label: string; numeric?: boolean; secret?: boolean; delay: number; zoom: number; onDone: (typed: string) => void; onTyped?: (typed: string) => void }) {
  const [typed, setTyped] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim()) return;
    const value = typed;
    setTyped("");
    onDone(value);
  };
  return (
    <form onSubmit={submit} style={appear(delay)} className="flex w-full max-w-[860px] items-center gap-4">
      <Input value={typed} onChange={(event) => { setTyped(event.target.value); onTyped?.(event.target.value); }} type={secret ? "password" : "text"}
        inputMode={numeric ? "numeric" : "text"} autoComplete="off" placeholder={label} aria-label={label}
        style={{ fontSize: 34 * zoom, height: 76 * zoom }} className="flex-1 px-7 font-semibold tracking-wide" />
      <Button type="submit" variant="main" size="pill" disabled={!typed.trim()} onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}
        style={{ fontSize: 26 * zoom, height: 76 * zoom }} className="px-10">Done</Button>
    </form>
  );
}

function Chips({ labels, delay, onChoose }: { labels: readonly string[]; delay: number; onChoose: (label: string) => void }) {
  if (labels.length === 0) return null;
  return (
    <div style={appear(delay)}>
      <AnswerChips className="justify-center">
        {labels.map((label) => <AnswerChip key={label} onClick={() => onChoose(label)}>{label}</AnswerChip>)}
      </AnswerChips>
    </div>
  );
}

function NetworkList({ children }: { children: ReactNode }) {
  const [edges, setEdges] = useState({ up: false, down: false });
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const measure = (element: HTMLDivElement | null) => {
    if (!element) return;
    const up = element.scrollTop > 4;
    const down = element.scrollTop + element.clientHeight < element.scrollHeight - 4;
    if (up !== edges.up || down !== edges.down) setEdges({ up, down });
  };
  const page = (by: number) => list?.scrollBy({ top: by * list.clientHeight * 0.8, behavior: "smooth" });
  return (
    <div className="relative flex min-h-0 w-full shrink flex-col">
      <div ref={(element) => { if (element !== list) setList(element); measure(element); }} onScroll={(event) => measure(event.currentTarget)} role="list" aria-label="Wi‑Fi networks nearby"
        className="-m-1 flex min-h-0 w-full shrink flex-col gap-2.5 overflow-y-auto p-1 text-left [scrollbar-width:none]">
        {children}
      </div>
      {edges.up && (
        <Button variant="capsule" aria-label="Show the networks above" onClick={() => page(-1)} className="absolute -top-3 left-1/2 size-16 -translate-x-1/2 p-0 text-chrome transition-none active:scale-96">
          <ChevronUp aria-hidden size={32} strokeWidth={2.6} />
        </Button>
      )}
      {edges.down && (
        <Button variant="capsule" aria-label="Show more networks below" onClick={() => page(1)} className="absolute -bottom-3 left-1/2 size-16 -translate-x-1/2 p-0 text-chrome transition-none active:scale-96">
          <ChevronDown aria-hidden size={32} strokeWidth={2.6} />
        </Button>
      )}
    </div>
  );
}

type Frame = { line: SetupLine; body: (delay: number) => ReactNode; box?: (delay: number) => ReactNode; top?: boolean; back?: () => void };
type Screen = (frame: Frame) => ReactNode;

function SetupWifi({ runtime, base, voice, screen, onDontKnow }: { runtime: WifiRuntime; base: SetupLine; voice: SetupVoice; screen: Screen; onDontKnow: () => void }) {
  const { state: n, can, send } = useMachine(runtime);
  const store = wifiPageStoreFor(runtime);
  const page = useSyncExternalStore(store.subscribe, store.getPage, store.getPage);
  const { nearby } = useSyncExternalStore(store.subscribe, store.getOffers, store.getOffers);
  const [retrying, setRetrying] = useState<number>();
  if (!n || !page) return screen({ line: base, body: () => null });
  const run = (effect: Effect.Effect<void>) => void runtime.runPromise(effect);
  const name = ssidOf(n);
  const which = wifiLine(n);
  const ask = which === "WifiAsk";
  const line: SetupLine = ask ? (voice.wifiHelp ? { ...base, key: "WifiStep:help", text: wifiHelpLine.text, show: wifiHelpLine.show } : base)
    : { ...base, key: `WifiStep:${which}:${name}:${n.version}`, text: wifiLines[which](name), show: wifiShows[which](name) };
  const another = () => {
    setRetrying(undefined);
    if (can({ type: "cancel" }, "Person")) void send({ type: "cancel" }, sentBy("Person"));
  };
  if (which === "WifiWrong" && retrying !== n.version) {
    return screen({ line, back: another, body: (delay) => <Chips labels={[wifiRetry.again, wifiRetry.another]} delay={delay} onChoose={(label) => (label === wifiRetry.again ? setRetrying(n.version) : another())} /> });
  }
  if (n.phase === "PrivateEntry") {
    return screen({ line, back: another, body: () => null, box: (delay) => (
      <AnswerBox key={n.version} label={boxLabels.password} secret delay={delay} zoom={1}
        onTyped={(typed) => {
          const report = { type: "reportEntry", version: n.version, ready: typed !== "" } as const;
          if ((typed !== "") !== n.entryReady && can(report, "Person")) void send(report, sentBy("Person"));
        }}
        onDone={(typed) => run(page.join(Schema.decodeUnknownSync(NetworkSchemas.SecretWifiPassword)(typed)))} />
    ) });
  }
  if (which === "WifiFar") {
    return screen({ line, back: another, body: (delay) => <Chips labels={[wifiRetry.another, wifiRetry.again]} delay={delay} onChoose={(label) => (label === wifiRetry.again ? run(page.retry()) : another())} /> });
  }
  if (!ask) return screen({ line, body: () => null });
  const found = n.discovery.tag === "NetworksFound" ? n.discovery.networks : [];
  const offers = nearby.filter((offer) => found.some((network) => network.id === offer.network.id));
  return screen({ line, top: offers.length > 0, body: (delay) => (
    <>
      {offers.length > 0 && (
        <div style={appear(delay)} className="flex min-h-0 w-full max-w-[868px] shrink flex-col items-center gap-3">
          <NetworkList>
            {offers.map((offer) => {
              const shown = row(offer);
              return (
                <div role="listitem" key={offer.network.id}>
                  <WifiNetworkRow name={shown.name} signal={shown.signal} locked={shown.locked} className="bg-card shadow-sm"
                    onClick={() => { if (can({ type: "choose", network: offer.network }, "Person")) run(page.choose(offer)); }} />
                </div>
              );
            })}
          </NetworkList>
        </div>
      )}
      <Chips labels={[dontKnowWifi]} delay={delay} onChoose={onDontKnow} />
    </>
  ) });
}

function SetupAccount({ line, voice, screen, note, skipAccount }: { line: SetupLine; voice: SetupVoice; screen: Screen; note: (account: NonNullable<SetupVoice["account"]>) => void; skipAccount: (before: string) => void }) {
  const { setup, pending, run } = useAccountOperations();
  const snapshot = setup?.graceAccount;
  const at = voice.account?.screen ?? "phone";
  const phone = voice.account?.phone ?? "";
  const address = `+1${phone}`;
  const sendCode = (then: "code" | "codeFailed") => run({ kind: "sendCode", provider: "sms", address }, () => note({ screen: then, phone }));
  if (snapshot?.tag === "GraceSignedOut" && snapshot.smsCode) {
    if (at === "phoneCheck") return screen({ line, body: (delay) => (
      <Chips labels={["Yes", "No"]} delay={delay} onChoose={(label) => (label === "Yes" ? sendCode("code") : note({ screen: "phone" }))} />
    ) });
    if (at === "code" || at === "codeFailed") return screen({ line,
      box: (delay) => <AnswerBox key={at} label={boxLabels.code} numeric delay={delay} zoom={1}
        onDone={(typed) => run({ kind: "verifyCode", provider: "sms", address, code: Schema.decodeUnknownSync(SetupSchemas.SecretSignInCode)(typed.replace(/\D/gu, "")) }, () => note({ screen: "plan", phone }))} />,
      body: (delay) => <Chips labels={[noText]} delay={delay} onChoose={() => sendCode(at)} /> });
    return screen({ line,
      box: (delay) => <AnswerBox label={boxLabels.phone} numeric delay={delay} zoom={1} onDone={(typed) => {
        const digits = typed.replace(/\D/gu, "").slice(-10);
        if (digits.length === 10) note({ screen: "phoneCheck", phone: digits });
      }} />,
      body: (delay) => <Chips labels={[noMobile]} delay={delay} onChoose={() => skipAccount(accountReplies.noMobile)} /> });
  }
  const member = snapshot?.tag === "GraceSignedIn" ? snapshot : undefined;
  if (member && at === "plan") return screen({ line,
    box: (delay) => <AnswerBox label={boxLabels.plan} delay={delay} zoom={1} onDone={(typed) => run({ kind: "redeemMembershipCode", code: Schema.decodeUnknownSync(SetupSchemas.SecretRedemptionCode)(typed.replace(/\s/gu, "").toUpperCase()), expectedAccountId: member.accountId })} />,
    body: (delay) => <Chips labels={[noCard]} delay={delay} onChoose={() => skipAccount(accountReplies.noCard)} /> });
  return screen({ line, body: (delay) => <div style={appear(delay)} aria-busy={pending || undefined}><GraceAccountSettings /></div> });
}

const selectSetup = (setup: Setup | undefined) => setup;

export function SetupOverlay() {
  const setup = useSetupSelector(selectSetup);
  if (!setup || !showsSetUp(setup)) return null;
  return <SetupScreen setup={setup} />;
}

function SetupScreen({ setup }: { setup: Setup }) {
  const runtime = useRuntime();
  const { workspace, can, send } = useWorkspace();
  const voice = useSetupVoice();
  const device = useSyncExternalStore(deviceWifiStore.subscribe, deviceWifiStore.get, deviceWifiStore.get);
  const [practiceDraft, setPracticeDraft] = useState("");
  const preferences: DisplayPreferences | undefined = workspace?.preferences.session;
  const step = setup.progress.step;
  const line = shownLine(setup, voice);
  const zoom = preferences ? textScalePercent(preferences) / 100 : 1;
  const pace = preferences ? pacePercent[preferences.pace] : 100;
  const spoken = voice.saying !== undefined || voice.said !== undefined;
  const speech = (fn: (service: SetupSpeech["Service"]) => Effect.Effect<unknown>) => void runtime.runPromise(Effect.flatMap(SetupSpeech, fn));
  const runOnboarding = (fn: (onboarding: SetupOnboarding["Service"]) => Effect.Effect<boolean>) => runtime.runPromise(Effect.flatMap(SetupOnboarding, fn));
  const tap = (label: string) => speech((s) => s.tap(label));
  const land = (said: { before?: string; after?: string }) => speech((s) => s.land(said));
  const answer = (st: SetupStage, said?: { before?: string; after?: string }) => void runOnboarding((s) => s.answer(st)).then((answered) => { if (answered && said) land(said); });
  const setPreferences = (settings: DisplayPreferences) => {
    const event = { type: "changePreferences", settings } as const;
    if (can(event)) void send(event);
  };

  const tune = (label: string) => {
    if (!preferences) return;
    if (step === "MeetStep") {
      const by = label === "Louder" ? 20 : -20;
      const volume = Math.min(100, Math.max(20, preferences.volume + by));
      if (volume !== preferences.volume) setPreferences(volumeChoice(preferences, volume));
      speech((s) => s.note({ tune: { on: step, question: hearQuestion(volume), note: volumeNote(volume, by, volume !== preferences.volume), answers: hearAnswers(volume, false) } }));
      return;
    }
    const at = textSizes.indexOf(preferences.textSize);
    const by = label === "Smaller" ? -1 : 1;
    const next = Math.min(textSizes.length - 1, Math.max(0, at + by));
    const textSize = textSizes[next] ?? preferences.textSize;
    if (next !== at) setPreferences({ ...preferences, textSize });
    speech((s) => s.note({ tune: { on: step, question: readQuestion(next), note: sizeNote(next, by, next !== at), answers: readAnswers(next, false) } }));
  };
  const comfortLesson = (say?: string) => ({ before: [say, preferences ? lesson(preferences.voiceOutput, preferences.volume, textScalePercent(preferences)) : undefined].filter(Boolean).join(" ") });
  const chooseComfort = (label: string) => {
    if (label === "Yes" || label === "That’s good") return answer(step, step === "MeetStep" ? { before: good } : comfortLesson());
    if (label === "Still hard to hear") return answer(step, { before: stillHard.hear });
    if (label === "Still hard to read") return answer(step, comfortLesson(stillHard.read));
    tune(label);
  };

  const shownStep = shownStepOf(step);
  const skip = canSkip(setup, step) && skipCost(step) !== "NotSkippable" ? () => speech((s) => s.skip(step)) : undefined;
  const toggleVoice = () => { if (preferences) setPreferences({ ...preferences, voiceOutput: !preferences.voiceOutput }); };

  const inner = voice.tune !== undefined || voice.more === true || voice.wifiHelp === true || voice.nameHeard !== undefined || voice.spell !== undefined || voice.provider !== undefined ||
    (voice.account !== undefined && voice.account.screen !== "phone" && voice.account.screen !== "plan");
  const screen: Screen = ({ line: shown, body, box, top, back }) => {
    const goBack = back ?? (canBack(setup) || inner ? () => speech((s) => s.back()) : undefined);
    const said = speakingOf(shown, voice, spoken);
    const delay = timing(shown.text, said, pace).total;
    const listening = (readsAloud(setup) ? listens(setup) : voice.listening === true) && said !== "talking" && !setup.googleOpen;
    return (
      <div className="fixed inset-0 z-25 overflow-hidden bg-gradient-frame-soft font-sans text-grace-ink">
        <style>{keyframes}</style>
        <div className="absolute inset-0 flex flex-col items-center px-16 pt-12 pb-10">
          <div className="flex w-full flex-none items-center gap-6">
            <div className="flex min-w-max flex-1 basis-0">
              {goBack && (
                <button type="button" onClick={goBack} className={roundButton}>
                  <ChevronLeft aria-hidden className="size-8" strokeWidth={2.4} /> Back
                </button>
              )}
            </div>
            <Progress value={Math.min(shownStep, shownStepCount)} max={shownStepCount} aria-label="Set-up progress" className="h-3 min-w-24 flex-[0_1_440px] bg-primary/20" />
            <div className="flex min-w-max flex-1 basis-0 justify-end gap-3">
              {preferences && (
                <button type="button" aria-pressed={!preferences.voiceOutput} onClick={toggleVoice} className={cn(roundButton, "pr-6 pl-5")}>
                  {preferences.voiceOutput ? <Volume2 aria-hidden className="size-7" strokeWidth={2.2} /> : <VolumeX aria-hidden className="size-7" strokeWidth={2.2} />}
                  {preferences.voiceOutput ? "Sound on" : "Sound off"}
                </button>
              )}
              {skip && <button type="button" onClick={skip} className={cn(roundButton, "px-7")}>Skip</button>}
            </div>
          </div>
          <div style={{ paddingTop: top ? (zoom > 1.1 ? 0 : 32) : zoom > 1.2 ? 40 : zoom > 1.1 ? 84 : 120 }} className="flex min-h-0 w-full max-w-[920px] flex-1 flex-col items-center justify-start gap-6 text-center">
            <GraceOrb glow={said === "talking" ? "welcome" : "rest"} size={88} animated={said === "talking" || listening} />
            <Heading line={shown} speaking={said} pace={pace} zoom={zoom} top={top === true} />
            {said !== "talking" && box?.(delay)}
            {shown.value !== undefined && said !== "talking" && (
              <div style={{ fontSize: 40 * zoom, ...appear(delay) }} className="max-w-[860px] rounded-window bg-card px-10 py-5 leading-tight font-semibold tracking-wide text-balance text-foreground shadow-sm" aria-live="polite">
                {shown.value}
              </div>
            )}
            {top !== true && <div className="min-h-[60px] w-full max-w-[860px]" />}
            {said !== "talking" && body(delay)}
          </div>
          <div className="mt-4 flex w-full max-w-[920px] flex-none flex-col items-center gap-3">
            {ringOn(setup) === "RingOnTalk" ? (
              <GraceDock value={practiceDraft} onValueChange={setPracticeDraft} onSend={() => setPracticeDraft("")} />
            ) : (
              <span style={{ fontSize: 20 * zoom, minHeight: 32 * zoom }} className="flex items-center justify-center gap-3 text-center font-semibold text-foreground" aria-live="polite">
                {listening && <><VoiceBars /> I’m listening</>}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const chips = (labels: readonly string[], onChoose: (label: string) => void) => (delay: number) => <Chips labels={labels} delay={delay} onChoose={onChoose} />;
  const offered = line.answers.filter((label) => label !== notNow || step === "EmailStep");

  if (setup.phase === "Ending") return screen({ line: { ...line, key: "Ending", text: "Saving…", show: "Saving…" }, body: () => null });
  if (setup.phase === "EndFailed") return screen({ line: { ...line, key: "EndFailed", text: "Your set-up couldn’t be saved yet.", show: "Your set-up couldn’t be saved yet." }, body: chips(canRetryEnd(setup) ? ["Try again"] : [], () => void runOnboarding((s) => s.retryEnd())) });
  if (step === "MeetStep" || step === "ComfortStep") return screen({ line, body: chips(offered, chooseComfort) });
  if (step === "WifiStep") {
    return device ? <SetupWifi runtime={device} base={line} voice={voice} screen={screen} onDontKnow={() => speech((s) => s.note({ wifiHelp: true }))} /> : screen({ line, body: () => null });
  }
  if (step === "AccountStep") {
    const skipAccount = (before: string) => void runOnboarding((s) => s.skip("AccountStep")).then((skipped) => { if (skipped) land({ before }); });
    return setup.facts.online
      ? <SetupAccount line={line} voice={voice} screen={screen} note={(account) => speech((s) => s.note({ account }))} skipAccount={skipAccount} />
      : screen({ line, body: () => null });
  }
  if (step === "EmailStep") {
    if (voice.provider === "Google" && !googleOpensDirectly(setup) && voice.google?.on !== "EmailStep") {
      return screen({ line, body: (delay) => <div style={appear(delay)}><GoogleConnection onSetUp={() => undefined} /></div> });
    }
    return screen({ line, body: chips(offered, tap) });
  }
  if (step === "NameStep") {
    if (voice.nameHeard !== undefined) return screen({ line, body: chips(["Yes", "No"], tap) });
    const spelling = voice.spell !== undefined;
    return screen({ line, body: () => null, box: (delay) => (
      <AnswerBox key={spelling ? "spell" : "name"} label={spelling ? spellLine.label : boxLabels.name} delay={delay} zoom={zoom}
        onDone={(typed) => speech((s) => s.note({ spell: undefined, nameHeard: spelling ? typed.trim() : heardName(typed) }))} />
    ) });
  }
  if (step === "FirstTryStep" && !canAnswer(setup, "FirstTryStep")) return screen({ line, body: () => <PageText role="status">I need the internet and your accounts before I can answer.</PageText> });
  return screen({ line, body: () => null });
}
