// spec/app/setup.md, "Story: Set up my tablet"; spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"; spec/app/setup.md, "Working together is answered by voice alone, with no dock"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"; spec/app/network.md, "Story: Join the network I choose"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"
import { AnswerChip, AnswerChips, Button, GraceOrb, Input, Progress, Spinner, Switch, UserBubble, WifiNetworkRow, cn } from "@repo/ui";
import { Effect } from "effect";
import { ChevronDown, ChevronLeft, ChevronUp, Volume2, VolumeX } from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { type Setup, canRetryEnd, showsSetUp } from "../gen/app__setup.ts";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { boxed, canGoBack, chipsOf, ctxOf, keepsPassword, lastOf, nodeNow, nodes, progressAt, sentences, steps } from "./setupScript.ts";
import { SetupSpeech } from "./setupSpeech.vibe";
import { useRuntime, useSetupSelector, useSetupTalk } from "./useApp.ts";
import { barWeights, voiceLevel } from "./voiceLevel.ts";

const focusRing = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring";
const buttonIcon = "size-7 flex-none";
const backButton = "inline-flex h-16 shrink-0 cursor-pointer whitespace-nowrap items-center gap-2 rounded-full bg-card pr-7 pl-4 text-lead font-semibold text-foreground shadow-sm transition-transform active:scale-97";
const bodyTop = 88;
const outlined = "border-2 border-solid border-primary/25 bg-transparent text-primary shadow-none";

const until = (shown: boolean) => (shown ? undefined : { display: "none" });
const fadeIn = "motion-safe:[animation:grace-line_450ms_ease-out]";
const breath = (index: number) => `${String(-Math.round(((((0.25 - index * 0.18) % 1) + 1) % 1) * 1100))}ms`;

function SampleWriting({ shown }: { shown: boolean }) {
  return (
    <div aria-label="Sample writing" style={until(shown)} className={cn("w-full max-w-[600px] divide-y divide-border rounded-window bg-card px-8 text-left text-foreground shadow-sm", shown && fadeIn)}>
      <div className="py-5">
        <p className="m-0 text-body-lg leading-snug font-semibold">Lunch with Sarah</p>
        <p className="m-0 text-body leading-snug text-muted-foreground">Today at 12:30, Rosie’s Café</p>
      </div>
      <div className="py-5">
        <p className="m-0 text-body-lg leading-snug font-semibold">Tom</p>
        <p className="m-0 text-body leading-snug text-muted-foreground">Looking forward to Sunday. I’ll bring the photos!</p>
      </div>
    </div>
  );
}

function LowerNav({ answers, skipping, shown, chosen, pick }: { answers: readonly string[]; skipping: boolean; shown: boolean; chosen: string | undefined; pick: (label: string, skip: boolean) => void }) {
  return (
    <div className="z-10 mt-6 flex h-16 w-full flex-none items-center justify-end gap-4">
      {(skipping || answers.length > 0) && (
        <div style={{ visibility: shown ? undefined : "hidden" }} className={cn("flex items-center gap-4", shown && fadeIn)}>
          {answers.map((label) => (
            <button key={label} type="button" data-label={label} data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" onClick={() => chosen === undefined && pick(label, false)} className={cn(focusRing, backButton, outlined, "px-8 transition-opacity duration-300", chosen !== undefined && chosen !== label && "pointer-events-none opacity-0")}>
              {label}
            </button>
          ))}
          {skipping && <button type="button" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="skip" onClick={() => chosen === undefined && pick("Skip", true)} className={cn(focusRing, backButton, outlined, "px-8 transition-opacity duration-300", chosen !== undefined && "pointer-events-none opacity-0")}>Skip</button>}
        </div>
      )}
    </div>
  );
}

function ListeningLine({ voice, listening, quiet, hearing, replying, talking, under }: { voice: boolean; listening: string | undefined; quiet: string | undefined; hearing: boolean; replying: boolean; talking: boolean; under?: string }) {
  if (voice && listening) return <div role="status" style={{ visibility: hearing && !replying ? "visible" : "hidden" }} className={cn("flex text-lead items-center justify-center gap-3 font-medium text-foreground", under)}><VoiceBars active={hearing} />{listening}</div>;
  if (!voice && quiet && !talking) return <div role="status" className={cn("flex text-body-lg items-center justify-center font-medium text-muted-foreground transition-opacity duration-300", replying && "opacity-0", under)}>{quiet}</div>;
  return null;
}

function NetworkList({ rows, locked }: { rows: readonly ReactNode[]; locked: boolean }) {
  const [at, setAt] = useState(0);
  const [most, setMost] = useState<number>();
  const pages = Math.ceil(rows.length / 3);
  const measure = (element: HTMLDivElement | null) => {
    const row = element?.firstElementChild;
    if (!element || !(row instanceof HTMLElement)) return;
    const style = getComputedStyle(element);
    const max = Math.ceil(row.offsetHeight * 3 + (parseFloat(style.rowGap) || 0) * 2 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
    if (max !== most) setMost(max);
  };
  const turn = (by: -1 | 1) => {
    const open = by < 0 ? at > 0 : at < pages - 1;
    return (
      <button type="button" tabIndex={open ? undefined : -1} aria-hidden={open ? undefined : true} onClick={() => !locked && open && setAt(at + by)} style={{ visibility: open ? undefined : "hidden" }} className={cn(focusRing, backButton, by < 0 ? "justify-self-start" : "justify-self-end pr-5 pl-7")}>
        {by < 0 && <ChevronUp aria-hidden className={cn(buttonIcon, "-mr-[2px]")} strokeWidth={2.4} />}
        {by < 0 ? "Previous" : "Next"}
        {by > 0 && <ChevronDown aria-hidden className={cn(buttonIcon, "-ml-[2px]")} strokeWidth={2.4} />}
      </button>
    );
  };
  return (
    <>
      <div className="relative flex w-full shrink-0 flex-col">
        <div ref={measure} style={{ minHeight: most }} role="list" aria-label="Wi‑Fi networks nearby" className="-m-1 flex w-full flex-col gap-4 p-1 text-left">
          {rows.slice(at * 3, at * 3 + 3)}
        </div>
      </div>
      {pages > 1 && (
        <div className="mt-1 grid w-full grid-cols-[1fr_auto_1fr] items-center pr-2">
          {turn(-1)}
          <span className="text-lead font-medium text-foreground tabular-nums">Page {at + 1} of {pages}</span>
          {turn(1)}
        </div>
      )}
    </>
  );
}

const selectSetup = (setup: Setup | undefined) => setup;
const onKeyboard = (change: () => void) => {
  window.addEventListener("resize", change);
  window.addEventListener("graceime", change);
  return () => {
    window.removeEventListener("resize", change);
    window.removeEventListener("graceime", change);
  };
};
const keyboardTop = () => window.innerHeight - (Number(document.documentElement.dataset.ime) || 0);
const keyboardUp = () => (Number(document.documentElement.dataset.ime) || 0) > 0;

export function SetupOverlay() {
  const setup = useSetupSelector(selectSetup);
  if (!setup || !showsSetUp(setup)) return null;
  return <SetupScreen setup={setup} />;
}

function VoiceBars({ active }: { active: boolean }) {
  const heights = useSyncExternalStore(voiceLevel.subscribe, voiceLevel.get, voiceLevel.get);
  return (
    <span aria-hidden className="inline-flex h-5 flex-none items-center gap-[3px]">
      {barWeights.map((weight, index) => (
        <span key={weight} style={{ minHeight: active ? (heights[index] ?? 2.5) : undefined, animationDelay: breath(index) }} className={cn("h-[2.5px] max-h-5 w-[3px] flex-none rounded-full bg-current transition-[min-height] duration-75 ease-linear motion-reduce:!min-h-[2.5px]", active && "motion-safe:[animation:grace-breath_1100ms_ease-in-out_infinite]")} />
      ))}
    </span>
  );
}

function EndingScreen({ failed, canRetry, onRetry, onLeave }: { failed: boolean; canRetry: boolean; onRetry: () => void; onLeave: () => void }) {
  return (
    <section aria-label="Setting up" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" className="fixed inset-0 z-25 flex flex-col items-center justify-center gap-9 overflow-hidden bg-gradient-frame-soft font-sans text-grace-ink">
      <GraceOrb glow="rest" size={88} />
      <h1 className="m-0 text-display font-semibold text-foreground">{failed ? "Your set-up couldn’t be saved yet." : "Saving…"}</h1>
      {failed && canRetry && (
        <AnswerChips className="justify-center">
          <AnswerChip data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="retryEnd" onClick={onRetry}>Try again</AnswerChip>
        </AnswerChips>
      )}
      <button type="button" data-story='spec/app/setup.md, "Leaving mid-way resumes at the same step"' data-quint="leave" onClick={onLeave} className={cn(focusRing, backButton, outlined, "absolute top-12 right-16 px-5")}>
        Close
      </button>
    </section>
  );
}

function SetupScreen({ setup }: { setup: Setup }) {
  const runtime = useRuntime();
  const talk = useSetupTalk();
  const speech = (fn: (service: SetupSpeech["Service"]) => Effect.Effect<unknown>) => void runtime.runPromise(Effect.flatMap(SetupSpeech, fn));
  const [typed, setTyped] = useState("");
  const [lastHeading, setLastHeading] = useState("");
  const [lessonOn, setLessonOn] = useState<string>();
  const [readyOn, setReadyOn] = useState<string>();
  const [hidden, setHidden] = useState(false);
  const [typedFor, setTypedFor] = useState(() => ({ epoch: talk.epoch, id: lastOf(talk).id, network: ctxOf(talk).network }));
  const chipsRef = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  const [, settle] = useReducer((n: number) => n + 1, 0);
  const above = useSyncExternalStore(onKeyboard, keyboardTop, keyboardTop);
  const keyboard = useSyncExternalStore(onKeyboard, keyboardUp, keyboardUp);
  const bubbleRef = useCallback((to: HTMLDivElement | null) => {
    if (!to) return;
    const label = to.dataset.chip;
    const from = label ? chipsRef.current?.querySelector<HTMLElement>(`[data-label="${CSS.escape(label)}"]`) : undefined;
    if (!from) {
      to.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.22,1,.36,1)" });
      return;
    }
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const zoom = b.width / (to.offsetWidth || b.width) || 1;
    to.animate(
      [
        { transform: `translate(${String((a.left + a.width / 2 - (b.left + b.width / 2)) / zoom)}px, ${String((a.top + a.height / 2 - (b.top + b.height / 2)) / zoom)}px) scale(${String(a.width / b.width)}, ${String(a.height / b.height)})` },
        { transform: "none" },
      ],
      { duration: 700, easing: "cubic-bezier(.22,1,.36,1)" },
    );
  }, []);
  const last = lastOf(talk);
  const node = nodeNow(talk);
  const ctx = ctxOf(talk);
  const { reply, status, line, busy = false } = talk;
  const sheet = setup.googleOpen && last.id === "emailSignIn";
  const field = node.field;
  const [partialFor, setPartialFor] = useState(talk.partial);
  if (partialFor !== talk.partial) {
    setPartialFor(talk.partial);
    if (talk.partial !== undefined && field !== "password") setTyped(talk.partial);
  }
  if (typedFor.epoch !== talk.epoch) {
    const keepTypedPassword = field === "password" && keepsPassword(typedFor.id) && typedFor.network === ctx.network;
    setTypedFor({ epoch: talk.epoch, id: last.id, network: ctx.network });
    if (!keepTypedPassword) setTyped(field && field !== "password" ? String(ctx[field] ?? "") : "");
  }

  const leave = () => { void runtime.runPromise(Effect.flatMap(SetupOnboarding, (s) => s.leave())); };
  if (setup.phase === "Ending" || setup.phase === "EndFailed") {
    return (
      <EndingScreen
        failed={setup.phase === "EndFailed"}
        canRetry={canRetryEnd(setup)}
        onRetry={() => { void runtime.runPromise(Effect.flatMap(SetupOnboarding, (s) => s.retryEnd())); }}
        onLeave={leave}
      />
    );
  }

  const value = node.value?.(ctx);
  const { networks: found, chips: offered } = chipsOf(node, ctx);
  const chipList = offered.filter((chip) => !chip.skip);
  const skipping = offered.length !== chipList.length;
  const talkingView = status === "talking" || Boolean(reply?.held);
  const firstWords = talk.lead ?? node.intro?.(ctx) ?? node.say(ctx);
  const opening = talk.started && line === "" && talk.asked !== true && !talk.returning && !talk.brief && !reply ? sentences(firstWords)[0] : undefined;
  const heading = talk.waiting === "slow" ? "This is taking longer than usual. I’m still getting your account." : talk.waiting ? "One moment…" : !talk.started ? lastHeading : (opening ?? (talkingView && line === "" ? lastHeading : talkingView && line !== undefined ? line : node.show(ctx)));
  if (heading && heading !== lastHeading) setLastHeading(heading);
  if (talk.started && status !== "talking" && talk.waiting === undefined && readyOn !== last.id) setReadyOn(last.id);
  const answering = talk.started && (readyOn === last.id || Boolean(reply));
  const alone = talk.alone === true && Boolean(reply);
  const boxShown = answering;
  const sizeWords = /^This is (already )?the (largest|smallest) size\.$/u.test(line ?? "");
  const sampleShown = sizeWords || (!alone && (last.id === "readingAgain" || (!talkingView && opening === undefined) || sentences(node.say(ctx)).includes(heading)));
  const introducing = last.id === "meet" && talkingView && line !== undefined && (nodes.meet.intro?.(ctx) ?? "").includes(line);
  const listeningWords = last.id === "together" || node.auto || node.home ? undefined : node.field || node.mode === "password" || node.mode === "spell" || node.mode === "digits" || node.mode === "name" ? "Listening. Say it, or type it." : found.length > 0 ? "Listening. Say its name, or tap it." : "Listening. Say an answer, or tap one.";
  const hearing = ctx.voice && talk.started && status !== "talking" && !reply && listeningWords !== undefined;
  if (hearing && lessonOn === undefined) setLessonOn(last.id);
  const listeningShown = node.mode === "password" && listeningWords ? "I’m listening. Say each letter or number. Say “capital A” for a capital A." : lessonOn !== undefined && lessonOn !== last.id ? "I’m listening." : listeningWords?.replace(/^Listening\./u, "I’m listening.");
  const quietWords = listeningWords === undefined ? undefined : listeningWords === "Listening. Say it, or type it." ? "Voice is off. Type your answer." : "Voice is off. Tap your answers.";
  const sample = last.id === "reading" || last.id === "readingAgain";
  const secret = last.id === "password";
  const spokenDots = secret && typed === "" && ctx.spokenPasswordCount > 0 ? "•".repeat(ctx.spokenPasswordCount) : undefined;
  const typing = boxed(node);
  const numbers = node.mode === "digits";
  const showKeyboard = keyboard && typing;
  const shift = showKeyboard ? lift : 0;
  const boxRef = (form: HTMLFormElement | null) => {
    const column = form?.closest<HTMLElement>("[data-lifts]");
    if (!form || !column) return;
    const moved = new DOMMatrixReadOnly(getComputedStyle(column).transform).m42 + new DOMMatrixReadOnly(getComputedStyle(form).transform).m42;
    const want = showKeyboard ? Math.max(0, Math.ceil(form.getBoundingClientRect().bottom - moved - (above - 40))) : 0;
    if (want !== lift) setLift(want);
  };
  const pick = (label: string, skip: boolean) => speech((s) => (skip ? s.skip() : s.answer(label, true)));
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (reply) return;
    if (!typed.trim() && spokenDots === undefined) event?.currentTarget.querySelector("input")?.focus();
    speech((s) => s.submit(typed));
  };
  const at = progressAt(talk);
  const cornerWays = found.length > 0 || typing;
  const bubbles = chipList.length > 0 && found.length === 0 && !cornerWays;

  return (
    <section aria-label="Setting up" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" className="fixed inset-0 z-25 overflow-hidden bg-gradient-frame-soft font-sans text-grace-ink">
      <div className={cn("absolute inset-0 flex flex-col items-center px-16 pt-12 pb-12 transition-[padding] duration-300", sheet && "pr-[calc(50vw+40px)] pl-10")}>
        <div className="flex w-full flex-none items-center gap-4 [transform:translateZ(0)] isolate">
          <div className="flex min-w-max flex-1 basis-0">
            {canGoBack(talk) && (
              <button type="button" data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="back" onClick={() => !reply && speech((s) => s.back())} className={cn(focusRing, backButton, outlined)}>
                <ChevronLeft aria-hidden className={cn(buttonIcon, "-mr-[5px]")} strokeWidth={2.4} /> Back
              </button>
            )}
          </div>
          <Progress value={at + 1} max={steps.length} aria-label="Set-up progress" aria-valuetext={`${steps[at] ?? ""}, step ${String(at + 1)} of ${String(steps.length)}`} className="h-3 w-[440px] min-w-0 shrink bg-primary/20 [&>*]:will-change-transform" />
          <div className="flex min-w-max flex-1 basis-0 justify-end gap-2">
            <label className={cn(backButton, outlined, "gap-4 pr-4 pl-5")}>
              {ctx.voice ? <Volume2 aria-hidden className={cn(buttonIcon, "-mr-[5px]")} strokeWidth={2.4} /> : <VolumeX aria-hidden className={cn(buttonIcon, "-mr-[5px]")} strokeWidth={2.4} />}
              Voice
              <Switch size="sm" checked={ctx.voice} onCheckedChange={() => speech((s) => s.toggleVoice())} aria-label="Grace’s voice" />
            </label>
            {!sheet && (
              <button type="button" data-story='spec/app/setup.md, "Leaving mid-way resumes at the same step"' data-quint="leave" onClick={leave} className={cn(focusRing, backButton, outlined, "px-5")}>
                Close
              </button>
            )}
          </div>
        </div>
        <div data-column className="flex min-h-0 w-full max-w-[920px] flex-1 flex-col items-center justify-start gap-6 text-center">
          <style>{"@keyframes grace-line{from{opacity:0}to{opacity:1}}@keyframes grace-breath{0%,100%{height:2.5px}50%{height:15.5px}}"}</style>
          <div aria-hidden className={cn("min-h-0 w-full", ctx.scale > 100 ? "shrink" : "flex-none")} style={{ height: bodyTop - 24 }} />
          <h1 key={heading} className={cn("m-0 max-w-[860px] text-display leading-[1.15] font-semibold text-balance text-foreground", fadeIn)}>
            {heading}
          </h1>
          {sheet && <ListeningLine voice={ctx.voice} listening={listeningShown} quiet={quietWords} hearing={hearing} replying={Boolean(reply)} talking={talkingView} />}
          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-6">
            {introducing && <div aria-hidden className={cn("pointer-events-none", fadeIn)}><GraceOrb glow="welcome" size={168} animated /></div>}
            {talk.waiting && <Spinner size="lg" label="Waiting for your account" className="size-12" />}
            {sample && !showKeyboard && (!alone || sizeWords) && <SampleWriting shown={sampleShown} />}
            {typing && !reply?.held && !alone && (
              <div data-lifts style={{ transform: shift ? `translateY(${String(-shift)}px)` : undefined }} onTransitionEnd={(event) => event.target === event.currentTarget && settle()} className="flex w-full max-w-[860px] flex-col items-center gap-6 transition-[transform] duration-300 ease-out">
                <ListeningLine voice={ctx.voice} listening={listeningShown} quiet={quietWords} hearing={hearing && answering} replying={Boolean(reply)} talking={talkingView || !answering} />
                <form ref={boxRef} onSubmit={submit} style={until(boxShown)} className={cn("flex w-full max-w-[860px] items-center gap-4", boxShown && fadeIn)}>
                  <div className="relative flex-1">
                    <Input
                      value={spokenDots ?? typed}
                      disabled={busy}
                      type={secret && (hidden || spokenDots !== undefined) ? "password" : "text"}
                      onChange={(event) => {
                        const next = spokenDots !== undefined ? event.target.value.replace(/^•+/u, "") : event.target.value;
                        speech((s) => s.typing(next));
                        setTyped(next);
                      }}
                      onFocus={() => { if (spokenDots === undefined) speech((s) => s.typing(typed)); }}
                      inputMode={numbers ? "numeric" : "text"}
                      autoComplete="off"
                      placeholder={node.label?.(ctx) ?? "Type your answer"}
                      aria-label={node.label?.(ctx) ?? "Your answer"}
                      className="h-16 w-full px-7 text-title font-semibold tracking-wide"
                    />
                  </div>
                  {secret && spokenDots === undefined && (
                    <button type="button" aria-pressed={hidden} onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={() => setHidden((now) => !now)} className={cn(focusRing, backButton, outlined, "px-7")}>
                      <span className="grid">
                        <span className="col-start-1 row-start-1">{hidden ? "Show" : "Hide"}</span>
                        <span aria-hidden className="invisible col-start-1 row-start-1">{hidden ? "Hide" : "Show"}</span>
                      </span>
                    </button>
                  )}
                  {secret ? (
                    <Button type="submit" variant="main" size="pill" loading={busy} data-story='spec/app/network.md, "Story: Join the network I choose"' data-quint="join" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} className="h-16 px-10 text-lead">
                      Done
                    </Button>
                  ) : (
                    <Button type="submit" variant="main" size="pill" loading={busy} data-story='spec/app/setup.md, "Story: Set up my tablet"' data-quint="answer" onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} className="h-16 px-10 text-lead">
                      Done
                    </Button>
                  )}
                </form>
              </div>
            )}
            {value !== undefined && !alone && (
              <div className="max-w-[860px] rounded-window bg-card text-display px-10 py-5 leading-tight font-semibold tracking-wide text-balance text-foreground shadow-sm" aria-live="polite">
                {value}
              </div>
            )}
            {found.length > 0 && !reply?.held && !alone && (
              <div style={until(answering)} className={cn("flex min-h-0 w-full max-w-[868px] shrink flex-col items-center gap-3 transition-opacity duration-300 ease-out", answering && fadeIn, reply && "pointer-events-none opacity-0")}>
                <ListeningLine voice={ctx.voice} listening={listeningShown} quiet={quietWords} hearing={hearing} replying={Boolean(reply)} talking={talkingView} under="mb-1" />
                <NetworkList key={`${String(talk.epoch)}:${last.id}`} locked={Boolean(reply)} rows={found.map((network) => (
                  <div role="listitem" key={network.name}>
                    <WifiNetworkRow data-story='spec/app/network.md, "Story: Join the network I choose"' data-quint="choose" name={network.name} signal={network.signal} locked={network.locked} onClick={() => pick(network.name, false)} chevron={false} className="bg-card shadow-sm [&_.font-bold]:font-semibold" />
                  </div>
                ))} />
              </div>
            )}
          </div>
          <div className="relative w-full flex-none">
            {(bubbles || ((listeningWords || quietWords) && found.length === 0 && !typing)) && !sheet && (
              <div ref={chipsRef} style={answering && !reply?.held && !alone ? undefined : { visibility: "hidden" }} className={cn(answering && fadeIn)}>
                <ListeningLine voice={ctx.voice} listening={listeningShown} quiet={quietWords} hearing={hearing} replying={Boolean(reply)} talking={talkingView} under="mb-4" />
                {!bubbles && <div aria-hidden className="h-16" />}
                {bubbles && (
                  <AnswerChips className="justify-center">
                    {chipList.map((option) => {
                      const mine = reply?.chip === option.label;
                      return (
                        <AnswerChip
                          key={option.label}
                          data-label={option.label}
                          data-story='spec/app/setup.md, "Story: Set up my tablet"'
                          data-quint="answer"
                          onClick={() => !reply && pick(option.label, option.skip)}
                          className={cn(
                            "transition-[opacity,transform] duration-[400ms] ease-out [&_path]:transition-[fill,stroke] [&_path]:duration-200 [&_span]:transition-colors [&_span]:duration-200",
                            "[&_path]:fill-card [&_path]:[stroke-dasharray:none]",
                            !mine && "[&_path]:stroke-primary/25",
                            mine && "[&_path]:fill-user-ink [&_path]:stroke-user-ink [&_span]:text-primary-foreground",
                            mine && reply && reply.phase !== "fill" && "opacity-0 duration-0",
                            reply && !mine && "pointer-events-none scale-95 opacity-0",
                          )}
                        >
                          {option.label}
                        </AnswerChip>
                      );
                    })}
                  </AnswerChips>
                )}
              </div>
            )}
            {reply && !reply.quiet && reply.phase !== "fill" && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-0 w-full max-w-[860px]">
                <div ref={bubbleRef} data-chip={reply.chip} className={cn("absolute right-0 bottom-0 origin-center transition-[opacity,transform] duration-300 ease-out", reply.phase === "leave" && "-translate-y-1.5 opacity-0")}>
                  <UserBubble>{reply.chip ?? reply.words}</UserBubble>
                </div>
              </div>
            )}
          </div>
        </div>
        <LowerNav answers={cornerWays && !reply?.held ? chipList.map((chip) => chip.label) : []} skipping={skipping && !reply?.held} shown={answering && !alone} chosen={reply ? (reply.chip ?? "") : undefined} pick={pick} />
        <div className="sr-only"><span aria-live="polite" /></div>
      </div>
    </section>
  );
}
