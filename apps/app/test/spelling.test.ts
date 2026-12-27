// spec/app/spokenEntry.md, "Story: Say a password or code one character at a time"
import { expect, it } from "vitest";
import {
  boxCharacters, entryHolding, hearWords, heldWords, mayFinish, mostArriveInTime, nothingMeasured, noticeShown, rested, turnFrom, waitingMark, withMeasure,
  type EntryKind, type SpokenEntry,
} from "../gen/app__spokenEntry.ts";
import { boxSaid, formsIn, loudChunks, measured, missedEveryPause, type Recording, type StreamEvent } from "../scripts/speechMeasure.ts";
import { endTurn, hearTranscript, hearTurn, quietTurn, spokenWords, typedCharacters, writtenCharacters } from "../src/spelling.ts";
import phrases from "./fixtures/spokenEntry.json" with { type: "json" };

const kinds: Readonly<Record<string, EntryKind>> = {
  PasswordEntry: "PasswordEntry", NumberCode: "NumberCode", PhoneNumber: "PhoneNumber", MembershipCode: "MembershipCode",
};
const opened = ({ kind, length, start }: { kind: string; length: number; start: string }) => entryHolding(kinds[kind], length, typedCharacters(start));
const shown = (entry: SpokenEntry) => writtenCharacters(boxCharacters(entry, false));
const box = (entry: SpokenEntry) => writtenCharacters(boxCharacters(rested(entry), true));

// spec/app/spokenEntry.md, "Spoken letters, numbers and symbols become the characters she means"; spec/app/spokenEntry.md, "Ordinary speech adds nothing to the box"; spec/app/spokenEntry.md, "A correction changes only what she names"
it.each(phrases)("$id: “$heard” fills the box as she means, and shows only that after every word", (phrase) => {
  let entry = opened(phrase);
  const display = spokenWords(phrase.heard).map((word) => {
    const before = entry;
    entry = hearWords(entry, [word]);
    if (!entry.corrected) expect(entry.settled.slice(0, before.settled.length)).toEqual(before.settled);
    return shown(entry);
  });
  expect(display).toEqual(phrase.shown);
  expect(heldWords(entry).map((word) => word.said).join(" ")).toBe(phrase.held);
  expect(noticeShown(rested(entry), true)).toBe(phrase.notice);
  expect(box(entry)).toBe(phrase.box);
});

// spec/app/spokenEntry.md, "Where a pause falls never changes the result"
it.each(phrases)("$id: a pause after any word leaves the same box", (phrase) => {
  const words = spokenWords(phrase.heard);
  const whole = hearTranscript(opened(phrase), phrase.heard);
  for (let at = 0; at <= words.length; at += 1) {
    const paused = hearWords(opened(phrase), words.slice(0, at));
    expect(hearWords(paused.held ? paused : rested(paused), words.slice(at)), `after ${at} words`).toEqual(whole);
  }
});

it("starts again after a held sentence, once she is quiet", () => {
  const talking = hearTranscript(entryHolding("PasswordEntry", 0, ["a", "b"]), "hold on, let me find my glasses");
  expect(box(hearTranscript(talking, "four two"))).toBe("ab");
  expect(box(hearTranscript(rested(talking), "four two"))).toBe("ab42");
});

it("reads what follows a quiet in the same turn, though each update repeats the whole turn", () => {
  const before = hearTurn(turnFrom(entryHolding("PasswordEntry", 0, [])), "a b hold on");
  expect(box(before)).toBe("ab");
  const quiet = quietTurn(turnFrom(entryHolding("PasswordEntry", 0, [])), "a b hold on");
  expect(box(hearTurn(quiet, "a b hold on c"))).toBe("abc");
  expect(box(hearTurn(quiet, "a b hold on c d"))).toBe("abcd");
  expect(box(hearTurn(endTurn(quiet, "a b hold on c d."), "e"))).toBe("abcde");
  const spelling = turnFrom(entryHolding("PasswordEntry", 0, []));
  expect(box(hearTurn(quietTurn(spelling, "a b"), "a d"))).toBe("ad");
});

it("types a capital after a quiet that follows then a capital", () => {
  const waiting = rested(hearTranscript(entryHolding("PasswordEntry", 0, ["x"]), "then a capital"));
  expect(waitingMark(waiting)).toBe("CapitalWaiting");
  expect(box(hearTranscript(waiting, "b"))).toBe("xB");
});

it("keeps what she types while she is speaking", () => {
  const spoken = hearTranscript(entryHolding("PasswordEntry", 0, []), "S M");
  expect(box(hearTranscript(entryHolding("PasswordEntry", 0, typedCharacters(`${shown(spoken)}X`)), "I"))).toBe("smXi");
});

it("finishes only when done comes last and the box is not empty", () => {
  const empty = entryHolding("PasswordEntry", 0, []);
  expect(mayFinish(hearTranscript(empty, "done"))).toBe(false);
  expect(mayFinish(hearTranscript(empty, "t h done"))).toBe(true);
  expect(mayFinish(hearTranscript(empty, "t h done x"))).toBe(false);
  expect(mayFinish(hearTranscript(empty, "t h done with that"))).toBe(false);
  expect(mayFinish(hearTranscript(empty, "t € h done"))).toBe(false);
  expect(mayFinish(hearTranscript(empty, "Bravo done"))).toBe(false);
  const code = entryHolding("NumberCode", 4, []);
  expect(mayFinish(hearTranscript(code, "one two three four done"))).toBe(true);
  expect(mayFinish(hearTranscript(code, "one two three four five done"))).toBe(false);
  expect(mayFinish(hearTranscript(rested(hearTranscript(code, "one two three four five hold on")), "done"))).toBe(false);
  expect(mayFinish(hearTranscript(code, "one two three four for done"))).toBe(false);
  expect(mayFinish(hearTranscript(code, "one two three four five delete that four done"))).toBe(true);
});

it("marks a waiting capital or repeat without typing anything", () => {
  const empty = entryHolding("PasswordEntry", 0, []);
  expect([waitingMark(empty), waitingMark(hearTranscript(empty, "capital")), waitingMark(hearTranscript(empty, "double"))]).toEqual(["NothingWaiting", "CapitalWaiting", "RepeatWaiting"]);
  expect(shown(hearTranscript(empty, "capital"))).toBe("");
  for (const unsure of ["Bravo", "you are", "a at", "question"]) expect(waitingMark(hearTranscript(empty, unsure)), unsure).toBe("UnsureWaiting");
  expect(["at", "oh", "a", "b at", "Bravo Tango"].map((sure) => waitingMark(hearTranscript(empty, sure)))).toEqual(Array(5).fill("NothingWaiting"));
});

// spec/app/spokenEntry.md, "Every character she says stays in order and none is cut without a word"
it("writes back every character a keyboard can type", () => {
  const keys = "aA0`~!@#$%^&*()-_=+[{]}\\|;:'\",<.>/? ";
  expect(writtenCharacters(typedCharacters(keys))).toBe(keys);
});

// spec/app/spokenEntry.md, "A measurement counts what happened and never says what she said"
it("measures delay, wrong characters and early turn ends without a word of what was said", () => {
  const recording: Recording = {
    kind: "PasswordEntry", length: 0, start: "", box: "Zq7", synthetic: true,
    words: [{ said: "capital", startMs: 0, endMs: 400 }, { said: "z", startMs: 650, endMs: 900 }, { said: "q", startMs: 1150, endMs: 1400 }, { said: "seven", startMs: 1650, endMs: 2000 }],
  };
  const quick: StreamEvent[] = [
    { type: "update", atMs: 1100, transcript: "Capital Z," },
    { type: "end", atMs: 1200, transcript: "Capital Z." },
    { type: "update", atMs: 1900, transcript: "Q" },
    { type: "end", atMs: 2600, transcript: "Q7." },
  ];
  const measure = measured(recording, quick);
  expect(measure).toEqual({ characters: 3, wrong: 0, delays: [200, 500, 600], timed: 2, inTime: 1, endedEarly: 1 });
  expect(Object.values(measure).flat().every((value) => typeof value === "number")).toBe(true);
  expect(mostArriveInTime(measure)).toBe(false);
  expect(mostArriveInTime(withMeasure(measure, { ...nothingMeasured, timed: 2, inTime: 2 }))).toBe(true);
  expect(measured(recording, [{ type: "end", atMs: 2600, transcript: "Capital Z, 9." }])).toMatchObject({ wrong: 2, delays: [1700] });
  expect(measured(recording, [])).toMatchObject({ wrong: 3, delays: [], timed: 2, inTime: 0 });
  expect(measured(recording, [{ type: "update", atMs: 2600, transcript: "Capital Z Q 7" }])).toMatchObject({ wrong: 0, endedEarly: 0 });
  const talking = { ...recording, box: "abcd", words: ["a", "b", "hold", "on", "c", "d"].map((word, i) => ({ said: word, startMs: 400 * i + (i > 3 ? 3000 : 0), endMs: 400 * i + 300 + (i > 3 ? 3000 : 0) })) };
  expect(boxSaid(talking)).toBe("abcd");
  expect(measured(talking, [
    { type: "update", atMs: 700, transcript: "A B" }, { type: "update", atMs: 1600, transcript: "A B hold on" },
    { type: "update", atMs: 5100, transcript: "A B hold on C" }, { type: "end", atMs: 5600, transcript: "A B, hold on. C D." },
  ])).toMatchObject({ characters: 4, wrong: 0 });
  expect(formsIn([{ type: "end", atMs: 1, transcript: "S-M-I-T-H. SMITH S M I T H, s, m, i" }])).toEqual({ joined: 1, hyphenated: 1, separate: 1 });
});

it("hears a pause in a noisy room as quiet, and steady noise as nothing said", () => {
  const chunk = 160;
  const room = (level: number, i: number) => Math.round(level * Math.sin(i * 12.9898) * Math.cos(i * 4.1414));
  const recorded = (levels: readonly number[], noise: number) => {
    const pcm = Buffer.alloc(levels.length * chunk * 2);
    levels.forEach((level, at) => { for (let i = 0; i < chunk; i += 1) pcm.writeInt16LE(room(noise + level, at * chunk + i), (at * chunk + i) * 2); });
    return pcm;
  };
  const speech = [0, 0, 0, 6000, 6000, 6000, 0, 0, 0, 6000, 6000, 0, 0];
  for (const noise of [0, 60, 900]) expect(loudChunks(recorded(speech, noise), chunk * 2), `noise ${noise}`).toEqual(speech.map((level) => level > 0));
  expect(loudChunks(recorded(Array(20).fill(0), 900), chunk * 2).some(Boolean)).toBe(false);
  const paused: Recording = { kind: "PasswordEntry", length: 0, start: "", box: "ab", synthetic: true, words: [{ said: "a", startMs: 0, endMs: 300 }, { said: "b", startMs: 1300, endMs: 1600 }] };
  expect(missedEveryPause(paused, [540, 1900], 400)).toBe(false);
  expect(missedEveryPause(paused, [1900], 400)).toBe(true);
  expect(missedEveryPause(paused, [], 2000)).toBe(false);
});
