// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
import { setTimeout as delay } from "node:timers/promises";
import { asNumber, asRecord, asString } from "vibestack/emulate";

const kinds = ["start", "update", "eager-end", "resume", "end", "error", "close"] as const;
export type SpeechTurnKind = (typeof kinds)[number];

export interface SpeechTurnStep {
  readonly kind: SpeechTurnKind;
  readonly transcript: string;
  readonly afterMs: number;
}

const followers: Readonly<Record<SpeechTurnKind | "idle", readonly SpeechTurnKind[]>> = {
  idle: ["start", "error", "close"],
  start: ["update", "eager-end", "end", "error", "close"],
  update: ["update", "eager-end", "end", "error", "close"],
  "eager-end": ["resume", "end", "error", "close"],
  resume: ["update", "eager-end", "end", "error", "close"],
  end: ["start", "error", "close"],
  error: [],
  close: [],
};
const worded: ReadonlySet<SpeechTurnKind> = new Set(["update", "eager-end", "end"]);
const maxSteps = 64;
const maxStepMs = 60_000;

export function parseSpeechTurns(value: unknown): SpeechTurnStep[] | undefined {
  if (!Array.isArray(value) || value.length > maxSteps) return undefined;
  const steps: SpeechTurnStep[] = [];
  for (const item of value as readonly unknown[]) {
    const step = asRecord(item);
    const kind = kinds.find((known) => known === step?.kind);
    const transcript = asString(step?.transcript);
    const afterMs = step?.afterMs === undefined ? 0 : asNumber(step.afterMs);
    if (kind === undefined || !followers[steps.at(-1)?.kind ?? "idle"].includes(kind)) return undefined;
    if (worded.has(kind) !== (transcript !== undefined)) return undefined;
    if (afterMs === undefined || afterMs < 0 || afterMs > maxStepMs) return undefined;
    steps.push({ kind, transcript: transcript ?? "", afterMs });
  }
  return steps;
}

export async function playSpeechTurns(
  steps: readonly SpeechTurnStep[],
  isOpen: () => boolean,
  emit: (step: SpeechTurnStep) => void,
): Promise<void> {
  for (const step of steps) {
    if (step.afterMs > 0) await delay(step.afterMs);
    if (!isOpen()) return;
    emit(step);
  }
}
