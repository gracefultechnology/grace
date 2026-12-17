// spec/app/setup.md, "Set-up is written, and spoken once she is connected and cloud speech is available"
import { assert, describe, it } from "@effect/vitest";
import { checksVolumeFirst } from "../gen/app__setup.ts";
import { clipOf, recordingsFor } from "../src/recordedVoice.ts";
import { type Live, type Outcome, type Step, type Talk, afterOutcome, asksLate, chipsOf, ctxOf, decide, emptyDone, expand, lastOf, moved, nodeOf, nodes, nudged, piecesOf, questionOf, sentences, shownNode, startTalk, submitted, wentBack } from "../src/setupScript.ts";

const networks = [
  { name: "Synthetic Home", locked: true, signal: 3 },
  { name: "Synthetic Cafe", locked: false, signal: 2 },
  { name: "Synthetic Far", locked: true, signal: 0 },
];
const named = ["Synthetic", "Margaret", "Doctor", "Louder", "Maybe"];
const liveOnly: readonly { readonly sentence: string; readonly why: string }[] = [];
const spoken = ["yes", "no", "not now", "go back", "say that again", "slower", "faster", "louder", "softer", "bigger", "smaller", "that's good", "I'm stuck", "stop talking", "talk to me", "um what was that", "I don't know", "maybe", "hey grace", "doctor on Tuesday at ten", "Google", "Apple", "try again", "another one", "skip", "voice off", "voice on", "tell me more"];
const boxSaid: Record<string, readonly string[]> = {
  name: ["Margaret", "my name is Margaret"], spell: ["s m i t h", "done", "start again", "delete"], password: ["done"],
  digits: ["5 5 5", "5 5 5 1 2 3 4 5 6 7", "done", "delete", "start over", "1 2 3 4 5 6 done"], code: ["1 2 3", "done"],
};
const outcomesFor: Record<string, readonly Outcome[]> = { choose: ["joined", "wrong", "far"], join: ["joined", "wrong", "far"], sendCode: ["done", "failed"], verify: ["done", "failed"], redeem: ["done", "failed"], google: ["signedIn", "offline", "failed", "left"] };
const live0: Live = { scale: 100, pace: "Normal", volume: 60, voice: true, online: false, account: false, wifi: "list", networks };

type Heard = { readonly sentence: string; readonly offline: string | undefined; readonly screen: string; readonly path: string };

const keyOf = (t: Talk) => {
  const c = ctxOf(t);
  const id = lastOf(t).id;
  const before = t.trail.length > 1 ? t.trail[t.trail.length - 2]?.id : "";
  const early = ["meet", "meetMore", "hear", "hearAgain", "reading", "readingAgain", "soundOff"].includes(id);
  return JSON.stringify([id, before, early ? [c.scale, c.volume, c.pace] : [c.scale === c.start.scale, c.volume === c.start.volume], c.voice, c.heard, c.skipped.length > 0, c.online, c.account, c.network === "Synthetic Far", c.codeFailed, c.codeResent, c.resumeAt, Boolean(c.name), c.wifi, c.lookedAgain, c.phone.length, c.code.length, c.provider]);
};

function walk(): { readonly heard: readonly Heard[]; readonly reached: ReadonlySet<string> } {
  const heard = new Map<string, Heard>();
  const seen = new Set<string>();
  const reached = new Set<string>();
  const queue: { readonly talk: Talk; readonly path: string }[] = [];
  const listen = (talk: Talk, path: string) => {
    if (!talk.live.voice) return;
    const pieces = [...expand(piecesOf(talk)), ...(asksLate(talk) ? questionOf(talk) : [])];
    for (const piece of pieces) {
      const key = `${piece.text}\u0000${piece.offline ?? "\u0001"}`;
      if (!heard.has(key)) heard.set(key, { sentence: piece.text, offline: piece.offline, screen: lastOf(talk).id, path });
    }
  };
  const push = (talk: Talk, path: string) => {
    listen(talk, path);
    const key = keyOf(talk);
    if (seen.has(key) || seen.size >= 20000) return;
    seen.add(key);
    queue.push({ talk, path });
  };
  const apply = (talk: Talk, step: Step): Talk => {
    const patch = step.patch ?? {};
    const live: Live = { ...talk.live, ...(step.voice === undefined ? {} : { voice: step.voice }), ...(patch.scale === undefined ? {} : { scale: patch.scale }), ...(patch.volume === undefined ? {} : { volume: patch.volume }), ...(patch.pace === undefined ? {} : { pace: patch.pace }), ...(patch.online === true ? { online: true } : {}) };
    return moved({ ...talk, live }, step, (target, here, heard) => checksVolumeFirst(nodeOf[target], nodeOf[here], talk.live.voice, heard, false, false));
  };
  for (const live of [live0, { ...live0, wifi: "off" as const }, { ...live0, wifi: "none" as const, networks: [] }, { ...live0, online: true }, { ...live0, online: true, account: true }, { ...live0, voice: false }]) push({ ...startTalk(live), started: true }, "start");
  push({ ...startTalk(live0, "reading"), started: true }, "voice off from the start, then on");
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const { talk, path } = next;
    const id = lastOf(talk).id;
    const node = shownNode(id, talk.live.voice);
    reached.add(nodes[id].hearing === true && !talk.live.voice ? "soundOff" : id);
    if (node.home) continue;
    const ctx = ctxOf(talk);
    const here = `${path} → ${id}`;
    const take = (step: Step, label: string) => {
      if (step.act) push(apply(talk, step), `${here}: ${label}`);
      for (const outcome of step.act ? outcomesFor[step.act.kind] ?? ["done" as const] : ["done" as const]) {
        const after = step.act ? afterOutcome(step, outcome, { ...ctx, ...step.patch }, id) : step;
        const acted = step.act ? apply(talk, step) : talk;
        push(apply(acted, after), `${here}: ${label}${step.act ? ` (${step.act.kind} ${outcome})` : ""}`);
      }
    };
    const { chips, networks: shown } = chipsOf(node, ctx);
    const tries: readonly (readonly [string, boolean])[] = [...chips.map((chip) => [chip.label, true] as const), ...(node.options?.(ctx) ?? []).filter((option) => option.hidden === true).map((option) => [option.label, true] as const), ...shown.map((one) => [one.name, true] as const), ...spoken.map((words) => [words, false] as const), ...(boxSaid[node.mode ?? ""] ?? []).map((words) => [words, false] as const)];
    for (const [words, tap] of tries) {
      const decided = tap && words === "Skip" && node.skip ? { step: node.skip(ctx) } : decide(node, id, ctx, words, tap, talk.trail.length > 1);
      if (decided === undefined) continue;
      if (decided.step === "back") {
        if (talk.trail.length > 1) push(wentBack(talk), `${here}: ${tap ? "[tap] " : ""}${words}`);
        continue;
      }
      take(decided.step, `${tap ? "[tap] " : ""}${words}`);
    }
    if (node.auto) take(node.auto(ctx), "(moves on by itself)");
    const once = nudged(talk);
    listen(once, `${here}: (silence 1)`);
    listen(nudged(once), `${here}: (silence 2)`);
    if (node.field || node.mode === "name" || node.mode === "password") {
      const typed = node.field === "phone" ? "5551234567" : node.field === "code" ? "123456" : node.mode === "password" ? "synthetic24" : "Margaret";
      const step = submitted(node, ctx, typed);
      if (step) take(step, `[typed] ${typed}`);
      take(emptyDone(id), "[tap] Done with the box empty");
    }
    if (id === "password") for (const said of ["delete", "start over", "done", "s y n done"]) {
      const step = node.free?.(said, { ...ctx, password: "syn" });
      if (step) take(step, `[spelled] ${said}`);
    }
  }
  return { heard: [...heard.values()], reached };
}

describe("Every sentence Grace says in set-up has a recording", () => {
  const { heard, reached } = walk();
  const playable = ({ sentence, offline }: Heard) => recordingsFor(sentence, offline === undefined ? undefined : offline === "" ? [] : sentences(offline)) !== undefined;
  const allowed = new Set(liveOnly.map((one) => one.sentence));

  it("walks every screen", () => {
    assert.deepEqual(Object.keys(nodes).filter((id) => !reached.has(id)), ["plan"]);
  });

  it("finds a recording for each sentence, or its recorded nameless wording", () => {
    const missing = new Map<string, Heard>();
    for (const one of heard) if (!playable(one) && !allowed.has(one.sentence) && !missing.has(one.sentence)) missing.set(one.sentence, one);
    assert.deepEqual([...missing.values()].map((one) => `"${one.sentence}" on ${one.screen}, after ${one.path}`), []);
  });

  it("never plays a sentence with a name in it", () => {
    const leaks = heard.filter((one) => named.some((name) => one.sentence.includes(name)) && clipOf(one.sentence) === undefined && one.offline === undefined && !allowed.has(one.sentence));
    assert.deepEqual([...new Set(leaks.map((one) => `"${one.sentence}" on ${one.screen}, after ${one.path}`))], []);
  });

  it("keeps the live-only list short and current", () => {
    assert.isAtMost(liveOnly.length, 3);
    for (const one of liveOnly) assert.isTrue(heard.some((said) => said.sentence === one.sentence), `"${one.sentence}" is no longer said; take it off the list`);
  });
});
