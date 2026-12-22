// spec/app/spokenEntry.md, "Story: Say a password or code one character at a time"
import { expect, it } from "vitest";
import {
  boxCharacters, entryHolding, heldWords, mayFinish, mostArriveInTime, nothingMeasured, rested, waitingMark, withMeasure,
  type EntryKind, type SpokenEntry,
} from "../gen/app__spokenEntry.ts";
import { formsIn, measured, type Recording, type StreamEvent } from "../scripts/speechMeasure.ts";
import { hearTranscript, spokenWords, typedCharacters, writtenCharacters } from "../src/spelling.ts";
import phrases from "./fixtures/spokenEntry.json" with { type: "json" };

const kinds: Readonly<Record<string, EntryKind>> = {
  PasswordEntry: "PasswordEntry", NumberCode: "NumberCode", PhoneNumber: "PhoneNumber", MembershipCode: "MembershipCode",
};
const opened = ({ kind, length, start }: { kind: string; length: number; start: string }) => entryHolding(kinds[kind], length, typedCharacters(start));
const shown = (entry: SpokenEntry) => writtenCharacters(boxCharacters(entry, false));
const box = (entry: SpokenEntry) => writtenCharacters(boxCharacters(rested(entry), true));
const said = (transcript: string) => spokenWords(transcript).map((word) => word.said);

// spec/app/spokenEntry.md, "Spoken letters, numbers and symbols become the characters she means"; spec/app/spokenEntry.md, "Ordinary speech adds nothing to the box"; spec/app/spokenEntry.md, "A correction changes only what she names"
it.each(phrases)("$id: “$heard” fills the box as she means, and shows only that after every word", (phrase) => {
  let entry = opened(phrase);
  const display = said(phrase.heard).map((word) => {
    const before = entry;
    entry = hearTranscript(entry, word);
    if (!entry.corrected) expect(entry.settled.slice(0, before.settled.length)).toEqual(before.settled);
    return shown(entry);
  });
  expect(display).toEqual(phrase.shown);
  expect(heldWords(entry).map((word) => word.said).join(" ")).toBe(phrase.held);
  expect(entry.notice).toBe(phrase.notice);
  expect(box(entry)).toBe(phrase.box);
});

// spec/app/spokenEntry.md, "Where a pause falls never changes the result"
it.each(phrases)("$id: a pause after any word leaves the same box", (phrase) => {
  const words = said(phrase.heard);
  const whole = hearTranscript(opened(phrase), phrase.heard);
  for (let at = 0; at <= words.length; at += 1) {
    const paused = hearTranscript(opened(phrase), words.slice(0, at).join(" "));
    expect(hearTranscript(paused.held ? paused : rested(paused), words.slice(at).join(" ")), `after ${at} words`).toEqual(whole);
  }
});

it("starts again after a held sentence, once she is quiet", () => {
  const talking = hearTranscript(entryHolding("PasswordEntry", 0, ["a", "b"]), "hold on, let me find my glasses");
  expect(box(hearTranscript(talking, "four two"))).toBe("ab");
  expect(box(hearTranscript(rested(talking), "four two"))).toBe("ab42");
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
});

it("marks a waiting capital or repeat without typing anything", () => {
  const empty = entryHolding("PasswordEntry", 0, []);
  expect([waitingMark(empty), waitingMark(hearTranscript(empty, "capital")), waitingMark(hearTranscript(empty, "double"))]).toEqual(["NothingWaiting", "CapitalWaiting", "RepeatWaiting"]);
  expect(shown(hearTranscript(empty, "capital"))).toBe("");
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
  expect(formsIn([{ type: "end", atMs: 1, transcript: "S-M-I-T-H. SMITH S M I T H, s, m, i" }])).toEqual({ joined: 1, hyphenated: 1, separate: 1 });
});
