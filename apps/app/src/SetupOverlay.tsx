// spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"; spec/app/setup.md, "Working together is answered by voice alone, with no dock"; spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"; spec/app/network.md, "The password goes from Grace's field to Android only, and Show never shares it with Grace"
import { AnswerChip, AnswerChips, Button, GraceOrb, Input, Progress, Spinner, Switch, UserBubble, WifiNetworkRow, cn } from "@repo/ui";
import { Effect } from "effect";
import { ChevronDown, ChevronLeft, ChevronUp, CircleHelp, Volume2, VolumeX } from "lucide-react";
import { type FormEvent, type ReactNode, useCallback, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { type Setup, canRetryEnd, showsSetUp } from "../gen/app__setup.ts";
import { SetupOnboarding } from "./setupOnboarding.vibe";
import { boxed, canGoBack, chipsOf, ctxOf, lastOf, nodeNow, nodes, progressAt, steps } from "./setupScript.ts";
import { SetupSpeech } from "./setupSpeech.vibe";
import { useRuntime, useSetupSelector, useSetupTalk } from "./useApp.ts";
import { barWeights, voiceLevel } from "./voiceLevel.ts";

const focusRing = "outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring";
const backButton = "inline-flex h-16 shrink-0 cursor-pointer whitespace-nowrap items-center gap-2 rounded-full bg-card pr-7 pl-4 text-lead font-semibold text-foreground shadow-sm transition-transform active:scale-97";
const outlined = "border-2 border-solid border-primary/25 bg-transparent text-primary shadow-none";

function SampleWriting({ shown }: { shown: boolean }) {
  return (
    <div aria-label="Sample writing" style={{ visibility: shown ? undefined : "hidden" }} className={cn("w-full max-w-[600px] divide-y divide-border rounded-window bg-card px-8 text-left text-foreground shadow-sm", shown && "motion-safe:[animation:grace-line_450ms_ease-out]")}>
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

function Corner({ answers, skipping, shown, chosen, pick }: { answers: readonly string[]; skipping: boolean; shown: boolean; chosen: string | undefined; pick: (label: string, skip: boolean) => void }) {
  return (
    <div style={{ visibility: shown ? undefined : "hidden" }} className={cn("absolute right-16 bottom-12 z-10 flex items-center gap-4", shown && "motion-safe:[animation:grace-line_450ms_ease-out]")}>
      {answers.map((label) => (
        <button key={label} type="button" data-label={label} onClick={() => chosen === undefined && pick(label, false)} className={cn(focusRing, backButton, outlined, "pr-7 pl-5 transition-opacity duration-300", chosen !== undefined && chosen !== label && "pointer-events-none opacity-0")}>
          <CircleHelp aria-hidden size={26} strokeWidth={2.2} />
          {label}
        </button>
      ))}
      {skipping && <button type="button" onClick={() => chosen === undefined && pick("Skip", true)} className={cn(focusRing, backButton, outlined, "px-8 transition-opacity duration-300", chosen !== undefined && "pointer-events-none opacity-0")}>Skip</button>}
    </div>
  );
}

function NetworkList({ rows, locked, children }: { rows: readonly ReactNode[]; locked: boolean; children: ReactNode }) {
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
      <button type="button" tabIndex={open ? undefined : -1} aria-hidden={open ? undefined : true} onClick={() => !locked && open && setAt(at + by)} style={{ visibility: open ? undefined : "hidden" }} className={cn(focusRing, backButton, "text-primary", by < 0 ? "justify-self-start" : "justify-self-end pr-5 pl-7")}>
        {by < 0 && <ChevronUp aria-hidden size={26} strokeWidth={2.4} />}
        {by < 0 ? "Previous page" : "Next page"}
        {by > 0 && <ChevronDown aria-hidden size={26} strokeWidth={2.4} />}
      </button>
    );
  };
  return (
    <>
      {children}
      <div className="relative flex w-full shrink-0 flex-col">
        <div ref={measure} style={{ minHeight: most }} role="list" aria-label="Wi‑Fi networks nearby" className="-m-1 flex w-full flex-col gap-4 p-1 text-left">
          {rows.slice(at * 3, at * 3 + 3)}
        </div>
      </div>
      {pages > 1 && (
        <div className="mt-1 grid w-full grid-cols-[1fr_auto_1fr] items-center pr-2">
          {turn(-1)}
          <span className="text-body-lg font-medium text-muted-foreground tabular-nums">Page {at + 1} of {pages}</span>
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
        <span key={weight} style={{ height: active ? (heights[index] ?? 2.5) : 2.5 }} className="h-[2.5px] w-[2.5px] flex-none rounded-full bg-current transition-[height] duration-75 ease-linear motion-reduce:!h-[2.5px]" />
      ))}
    </span>
  );
}

function SetupScreen({ setup }: { setup: Setup }) {
  const runtime = useRuntime();
  const talk = useSetupTalk();
  const speech = (fn: (service: SetupSpeech["Service"]) => Effect.Effect<unknown>) => void runtime.runPromise(Effect.flatMap(SetupSpeech, fn));
  const [typed, setTyped] = useState("");
  const [lastHeading, setLastHeading] = useState("");
  const [hidden, setHidden] = useState(false);
  const [typedFor, setTypedFor] = useState(() => ({ epoch: talk.epoch, id: lastOf(talk).id }));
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
  const { reply, status, line, brief, returning, busy = false } = talk;
  const sheet = setup.googleOpen && last.id === "emailSignIn";
  const field = node.field;
  const [partialFor, setPartialFor] = useState(talk.partial);
  if (partialFor !== talk.partial) {
    setPartialFor(talk.partial);
    if (talk.partial !== undefined) setTyped(talk.partial);
  }
  if (typedFor.epoch !== talk.epoch) {
    setTypedFor({ epoch: talk.epoch, id: last.id });
    setTyped(field ? String(ctx[field] ?? "") : "");
  }

  if (setup.phase === "Ending" || setup.phase === "EndFailed") {
    const failed = setup.phase === "EndFailed";
    return (
      <div className="fixed inset-0 z-25 flex flex-col items-center justify-center gap-9 overflow-hidden bg-gradient-frame-soft font-sans text-grace-ink">
        <GraceOrb glow="rest" size={88} />
        <h1 className="m-0 text-display font-semibold text-foreground">{failed ? "Your set-up couldn’t be saved yet." : "Saving…"}</h1>
        {failed && canRetryEnd(setup) && (
          <AnswerChips className="justify-center">
            <AnswerChip onClick={() => void runtime.runPromise(Effect.flatMap(SetupOnboarding, (s) => s.retryEnd()))}>Try again</AnswerChip>
          </AnswerChips>
        )}
      </div>
    );
  }

  const value = node.value?.(ctx);
  const { networks: found, chips: offered } = chipsOf(node, ctx);
  const chipList = offered.filter((chip) => !chip.skip);
  const skipping = offered.length !== chipList.length;
  const talkingView = status === "talking" || Boolean(reply?.held);
  const heading = talk.waiting === "slow" ? "This is taking longer than usual. I’m still getting your account." : talk.waiting ? "One moment…" : !talk.started || (talkingView && line === "") ? lastHeading : talkingView && line !== undefined ? line : node.show(ctx);
  if (heading && heading !== lastHeading) setLastHeading(heading);
  const answering = talk.started && (status !== "talking" || Boolean(reply) || talk.asked === true);
  const meeting = last.id === "meet" || last.id === "meetMore";
  const boxShown = !talkingView || brief || returning || answering;
  const sampleShown = last.id === "readingAgain" || !talkingView || line === node.show(ctx);
  const introducing = last.id === "meet" && talkingView && line !== undefined && (nodes.meet.intro?.(ctx) ?? "").includes(line);
  const listeningWords = last.id === "together" || node.auto ? undefined : node.field || node.mode === "password" || node.mode === "spell" || node.mode === "digits" || node.mode === "name" ? "Listening. Say it, or type it." : found.length > 0 ? "Listening. Say its name, or tap it." : "Listening. Say an answer, or tap one.";
  const hearing = ctx.voice && status === "listening";
  const quietWords = listeningWords?.replace(/^Listening\. Say it, or type it\.$/u, "Type it, or tap Voice off to talk.").replace(/^Listening\. Say its name, or tap it\.$/u, "Tap your Wi‑Fi, or tap Voice off to talk.").replace(/^Listening\. Say an answer, or tap one\.$/u, "Tap an answer, or tap Voice off to talk.");
  const sample = last.id === "reading" || last.id === "readingAgain";
  const secret = last.id === "password";
  const typing = boxed(node);
  const numbers = node.mode === "digits";
  const showKeyboard = keyboard && typing;
  const shift = showKeyboard ? lift : 0;
  const boxRef = (form: HTMLFormElement | null) => {
    const column = form?.closest<HTMLElement>("[data-lifts]");
    if (!form || !column) return;
    const moved = new DOMMatrixReadOnly(getComputedStyle(column).transform).m42 + new DOMMatrixReadOnly(getComputedStyle(form).transform).m42;
    const want = showKeyboard ? Math.max(0, Math.ceil(form.getBoundingClientRect().bottom - moved - (above - 32))) : 0;
    if (want !== lift) setLift(want);
  };
  const pick = (label: string, skip: boolean) => speech((s) => (skip ? s.skip() : s.answer(label, true)));
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const words = typed.trim();
    if (!words || reply) return;
    speech((s) => s.submit(typed));
  };
  const at = progressAt(talk);

  return (
    <div className="fixed inset-0 z-25 overflow-hidden bg-gradient-frame-soft font-sans text-grace-ink">
      <div className={cn("absolute inset-0 flex flex-col items-center px-16 pt-12 pb-10 transition-[padding] duration-300", sheet && "pr-[calc(50vw+40px)] pl-10")}>
        <div className="flex w-full flex-none items-center gap-6">
          <div className="flex min-w-max flex-1 basis-0">
            {canGoBack(talk) && (
              <button type="button" onClick={() => !reply && speech((s) => s.back())} className={cn(focusRing, backButton, outlined)}>
                <ChevronLeft aria-hidden className="size-8" strokeWidth={2.4} /> Back
              </button>
            )}
          </div>
          <Progress value={at + 1} max={steps.length} aria-label="Set-up progress" aria-valuetext={`${steps[at] ?? ""}, step ${String(at + 1)} of ${String(steps.length)}`} className="h-3 min-w-24 flex-[0_1_440px] bg-primary/20" />
          <div className="flex min-w-max flex-1 basis-0 justify-end gap-3">
            <label className={cn(backButton, outlined, "gap-4 pr-4 pl-5")}>
              {ctx.voice ? <Volume2 aria-hidden className="size-7" strokeWidth={2.2} /> : <VolumeX aria-hidden className="size-7" strokeWidth={2.2} />}
              Voice
              <Switch size="sm" checked={ctx.voice} onCheckedChange={() => speech((s) => s.toggleVoice())} aria-label="Grace’s voice" />
            </label>
          </div>
        </div>
        {(skipping || (found.length > 0 && chipList.length > 0)) && !reply?.held && !sheet && <Corner answers={found.length > 0 ? chipList.map((chip) => chip.label) : []} skipping={skipping} shown={answering} chosen={reply ? (reply.chip ?? "") : undefined} pick={pick} />}
        <div data-lifts style={{ paddingTop: 24, transform: shift ? `translateY(${String(-shift)}px)` : undefined }} onTransitionEnd={(event) => event.target === event.currentTarget && settle()} className="flex min-h-0 w-full max-w-[920px] flex-1 flex-col items-center justify-center gap-6 text-center transition-[transform] duration-300 ease-out">
          <style>{"@keyframes grace-line{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}"}</style>
          {meeting && <div aria-hidden className={cn("pointer-events-none transition-opacity duration-500 ease-out", !introducing && "opacity-0")}><GraceOrb glow="welcome" size={132} animated /></div>}
          <div className="relative flex w-full flex-col items-center gap-6">
          <h1 key={heading} className={cn("m-0 max-w-[860px] text-display leading-[1.15] font-semibold text-balance text-foreground motion-safe:[animation:grace-line_450ms_ease-out]", found.length === 0 && "min-h-[2.3em]")}>
            {heading}
          </h1>
          {talk.waiting && <Spinner size="lg" label="Waiting for your account" className="size-12" />}
          {sample && !showKeyboard && (
            <SampleWriting shown={sampleShown} />
          )}
          {typing && !reply?.held && (
            <form ref={boxRef} onSubmit={submit} style={{ visibility: boxShown ? undefined : "hidden" }} className={cn("flex w-full max-w-[860px] items-center gap-4", boxShown && "motion-safe:[animation:grace-line_450ms_ease-out]")}>
              <div className="relative flex-1">
              <Input
                value={typed}
                disabled={busy}
                type={secret && hidden ? "password" : "text"}
                onChange={(event) => {
                  const value = event.target.value;
                  speech((s) => s.typing(value));
                  setTyped(value);
                }}
                onFocus={() => speech((s) => s.typing(typed))}
                inputMode={numbers ? "numeric" : "text"}
                autoComplete="off"
                placeholder={node.label?.(ctx) ?? "Type your answer"}
                aria-label={node.label?.(ctx) ?? "Your answer"}
                className={cn("h-16 w-full px-7 text-title font-semibold tracking-wide", secret && "pr-32")}
              />
              {secret && (
                <button
                  type="button"
                  aria-pressed={hidden}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setHidden((now) => !now)}
                  className={cn(focusRing, "absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full px-4 py-2 text-control font-semibold text-primary")}
                >
                  {hidden ? "Show" : "Hide"}
                </button>
              )}
              </div>
              <Button
                type="submit"
                variant="main"
                size="pill"
                disabled={!typed.trim()}
                loading={busy}
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                className="h-16 px-10 text-lead"
              >
                Done
              </Button>
            </form>
          )}
          {value !== undefined && (
            <div className="max-w-[860px] rounded-window bg-card text-display px-10 py-5 leading-tight font-semibold tracking-wide text-balance text-foreground shadow-sm" aria-live="polite">
              {value}
            </div>
          )}
          {(found.length === 0 || reply) && (
            <div className="relative -mb-6 h-0 w-full max-w-[860px]">
              {reply && !reply.quiet && reply.phase !== "fill" && (
                <div ref={bubbleRef} data-chip={reply.chip} className={cn("absolute top-0 right-0 origin-center transition-[opacity,transform] duration-300 ease-out", reply.phase === "leave" && "-translate-y-1.5 opacity-0")}>
                  <UserBubble>{reply.chip ?? reply.words}</UserBubble>
                </div>
              )}
            </div>
          )}
          </div>
          {found.length > 0 && !reply?.held && (
            <div style={{ visibility: answering ? undefined : "hidden" }} className={cn("flex min-h-0 w-full max-w-[868px] shrink flex-col items-center gap-3 transition-opacity duration-300 ease-out", answering && "motion-safe:[animation:grace-line_450ms_ease-out]", reply && "pointer-events-none opacity-0")}>
              <NetworkList key={`${String(talk.epoch)}:${last.id}`} locked={Boolean(reply)} rows={found.map((network) => (
                <div role="listitem" key={network.name}>
                  <WifiNetworkRow name={network.name} signal={network.signal} locked={network.locked} onClick={() => pick(network.name, false)} className="bg-card shadow-sm" />
                </div>
              ))}>
                {ctx.voice && listeningWords ? (
                  <div role="status" style={{ visibility: hearing && !reply ? "visible" : "hidden" }} className="mb-1 flex text-body-lg items-center justify-center gap-2.5 font-medium text-primary"><VoiceBars active={hearing} />{listeningWords}</div>
                ) : !ctx.voice && quietWords && !talkingView ? (
                  <div role="status" className="mb-1 flex text-body-lg items-center justify-center font-medium text-muted-foreground">{quietWords}</div>
                ) : null}
              </NetworkList>
            </div>
          )}
          {(chipList.length > 0 || listeningWords || quietWords) && found.length === 0 && !reply?.held && !sheet && (
            <div ref={chipsRef} style={{ visibility: answering ? undefined : "hidden" }} className={cn("mt-4", answering && "motion-safe:[animation:grace-line_450ms_ease-out]")}>
              {!ctx.voice && quietWords && !talkingView && (
                <div role="status" className={cn("mb-4 flex text-body-lg items-center justify-center font-medium text-muted-foreground transition-opacity duration-300", reply && "opacity-0")}>
                  {quietWords}
                </div>
              )}
              {ctx.voice && listeningWords && (
                <div role="status" style={{ visibility: hearing && !reply ? "visible" : "hidden" }} className="mb-4 flex text-body-lg items-center justify-center gap-2.5 font-medium text-primary">
                  <VoiceBars active={hearing} />
                  {listeningWords}
                </div>
              )}
              <AnswerChips className="justify-center">
                {chipList.map((option) => {
                  const mine = reply?.chip === option.label;
                  return (
                    <AnswerChip
                      key={option.label}
                      data-label={option.label}
                      onClick={() => !reply && pick(option.label, option.skip)}
                      className={cn(
                        "transition-[opacity,transform] duration-[400ms] ease-out [&_path]:transition-[fill,stroke] [&_path]:duration-200 [&_span]:transition-colors [&_span]:duration-200",
                        "[&_path]:fill-card",
                        mine && "[&_path]:fill-user-ink [&_path]:stroke-user-ink [&_path]:[stroke-dasharray:none] [&_span]:text-primary-foreground",
                        mine && reply && reply.phase !== "fill" && "opacity-0 duration-0",
                        reply && !mine && "pointer-events-none scale-95 opacity-0",
                      )}
                    >
                      {option.label}
                    </AnswerChip>
                  );
                })}
              </AnswerChips>
            </div>
          )}
        </div>
        {!showKeyboard && <div className="mt-4 flex w-full max-w-[920px] flex-none flex-col items-center gap-3">
          <span className="flex min-h-[1.6em] items-center justify-center gap-3 text-center text-body font-semibold text-foreground" aria-live="polite" />
        </div>}
      </div>
    </div>
  );
}
