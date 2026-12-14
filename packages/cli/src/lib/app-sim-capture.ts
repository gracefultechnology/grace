import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LlmAuditCall } from "./app-sim-host.ts";
import { isRecord } from "./guards.ts";
import type { WallClockVideoRecorder } from "./video-media.ts";
import type { PlaywrightInputPageMethods, WalkthroughTokenUsage } from "./walkthrough-runner.ts";

export type HumanPacingLocatorLike = {
  waitFor(options?: { state?: "visible" | "hidden" | "attached"; timeout?: number }): Promise<void>;
  click(options?: { timeout?: number }): Promise<void>;
  fill(value: string, options?: { timeout?: number }): Promise<void>;
  boundingBox?(): Promise<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null>;
  scrollIntoViewIfNeeded?(options?: { timeout?: number }): Promise<void>;
};

export type HumanPacingPageLike = Pick<PlaywrightInputPageMethods, "waitForTimeout" | "mouse" | "keyboard"> & {
  screenshot?(options: { path: string; type?: "png" | "jpeg"; fullPage?: boolean }): Promise<Buffer>;
};

export type LlmAuditChatMessage = {
  readonly role: "user" | "grace";
  readonly text: string;
};

export type GmailAuditSummary = {
  readonly injectedCount: number;
  readonly readCount: number;
  readonly receiptVerifiedInGmail: boolean;
  readonly emailOtpReadViaGraceEmail: boolean;
  readonly emailLinkOpenedViaGraceEmail: boolean;
  readonly subjects: readonly string[];
};

export type WebArenaEnvironmentKind = "local-stateful-webarena" | "external-webarena";

export type WebArenaGradeFields = {
  readonly officialScore?: 0 | 1;
  readonly noActionScore?: 0 | 1;
  readonly wrongAnswerScore?: 0 | 1 | null;
  readonly evaluatorRevision?: string;
  readonly environment?: WebArenaEnvironmentKind;
};

export function pickWebArenaGradeFields(source: WebArenaGradeFields): WebArenaGradeFields {
  return {
    ...(source.officialScore !== undefined ? { officialScore: source.officialScore } : {}),
    ...(source.noActionScore !== undefined ? { noActionScore: source.noActionScore } : {}),
    ...(source.wrongAnswerScore !== undefined ? { wrongAnswerScore: source.wrongAnswerScore } : {}),
    ...(source.evaluatorRevision ? { evaluatorRevision: source.evaluatorRevision } : {}),
    ...(source.environment ? { environment: source.environment } : {}),
  };
}

export type LlmAuditDocument = WebArenaGradeFields & {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly mode: "full-app";
  readonly entryMode?: "email" | "direct";
  readonly provider: string;
  readonly model: string;
  readonly videoBasename: string;
  readonly status: string;
  readonly passed?: boolean;
  readonly directPassThroughCount: number;
  readonly clefSystemOneCount: number;
  readonly bypassedCount: number;
  readonly totalLlmCalls: number;
  readonly wallClockMs: number;
  readonly videoDurationSec: number;
  readonly videoSpeedRatio: number;
  readonly steps: number;
  readonly turns: number;
  readonly approvals: number;
  readonly commitsApproved: number;
  readonly handoffs: number;
  readonly sqlChecks: Readonly<Record<string, boolean>>;
  readonly piiLeakDetected: boolean;
  readonly usage: WalkthroughTokenUsage;
  readonly gmailAudit?: GmailAuditSummary;
  readonly stateScreenshots: readonly string[];
  readonly chatTranscript: readonly LlmAuditChatMessage[];
  readonly llmCalls: readonly LlmAuditCall[];
};

export type StateCaptureSession = {
  readonly statesDir: string;
  readonly auditPath: string;
  readonly capturedFiles: readonly string[];
  readonly capture: (page: HumanPacingPageLike, filename: string) => Promise<void>;
};

export function scaledDwellMs(targetAtDefault1800: number, dwellMs: number): number {
  if (dwellMs <= 0 || targetAtDefault1800 <= 0) return 0;
  return Math.max(50, Math.round((targetAtDefault1800 * dwellMs) / 1800));
}

export async function humanDwell(
  page: HumanPacingPageLike,
  recorder: WallClockVideoRecorder | undefined,
  totalMs: number,
): Promise<void> {
  if (totalMs <= 0) return;
  if (!recorder) {
    await page.waitForTimeout(totalMs);
    return;
  }
  await recorder.heartbeatIfStale(250);
  let remaining = totalMs;
  while (remaining > 0) {
    const slice = Math.min(remaining, 800);
    await page.waitForTimeout(slice);
    remaining -= slice;
    await recorder.heartbeatIfStale(700);
  }
}

export async function glideToPoint(
  page: HumanPacingPageLike,
  x: number,
  y: number,
  humanMode: boolean,
): Promise<void> {
  if (humanMode && typeof page.mouse.move === "function") {
    await page.mouse.move(x, y, { steps: 14 });
    await page.waitForTimeout(140);
  }
}

export async function glideAndClickPoint(
  page: HumanPacingPageLike,
  x: number,
  y: number,
  humanMode: boolean,
): Promise<void> {
  await glideToPoint(page, x, y, humanMode);
  await page.mouse.click(x, y);
}

export async function glideAndClickLocator(
  page: HumanPacingPageLike,
  locator: HumanPacingLocatorLike,
  humanMode: boolean,
  timeout = 10_000,
): Promise<void> {
  await locator.waitFor({ state: "visible", timeout });
  if (typeof locator.scrollIntoViewIfNeeded === "function") {
    await locator.scrollIntoViewIfNeeded({ timeout: 5_000 }).catch(() => undefined);
  }
  if (humanMode && typeof locator.boundingBox === "function" && typeof page.mouse.move === "function") {
    const box = await locator.boundingBox().catch(() => null);
    if (box && box.width > 0 && box.height > 0) {
      await glideAndClickPoint(page, box.x + box.width / 2, box.y + box.height / 2, true);
      return;
    }
  }
  await locator.click({ timeout });
}

export async function glideAndTypeLocator(args: {
  readonly page: HumanPacingPageLike;
  readonly locator: HumanPacingLocatorLike;
  readonly text: string;
  readonly charDelayMs: number;
  readonly humanMode: boolean;
  readonly timeout?: number;
}): Promise<void> {
  const timeout = args.timeout ?? 15_000;
  await args.locator.waitFor({ state: "visible", timeout });
  if (!args.humanMode || args.charDelayMs <= 0 || !args.page.keyboard) {
    await args.locator.fill(args.text, { timeout });
    return;
  }
  await glideAndClickLocator(args.page, args.locator, true, timeout);
  await args.locator.fill("", { timeout });
  await args.locator.click({ timeout });
  await args.page.keyboard.type(args.text, { delay: args.charDelayMs });
}

export function createStateCaptureSession(recordVideoDir: string, videoBasename: string): StateCaptureSession {
  const statesDir = path.join(recordVideoDir, "states", videoBasename);
  rmSync(statesDir, { recursive: true, force: true });
  mkdirSync(statesDir, { recursive: true });
  const auditPath = path.join(statesDir, "llm-audit.json");
  const captured: string[] = [];
  return {
    statesDir,
    auditPath,
    get capturedFiles() {
      return [...captured];
    },
    capture: async (page, filename) => {
      if (typeof page.screenshot !== "function") return;
      const target = path.join(statesDir, filename);
      await page.screenshot({ path: target, type: "png" }).catch(() => undefined);
      if (existsSync(target)) {
        captured.push(filename);
      }
    },
  };
}

export type BuildLlmAuditInput = Omit<
  LlmAuditDocument,
  | "schemaVersion"
  | "generatedAt"
  | "mode"
  | "passed"
  | "directPassThroughCount"
  | "clefSystemOneCount"
  | "bypassedCount"
  | "totalLlmCalls"
  | "videoSpeedRatio"
>;

export function buildLlmAuditDocument(args: BuildLlmAuditInput): LlmAuditDocument {
  const directPassThroughCount = args.llmCalls.filter(
    (c) => c.mode === "direct_apps_app_passthrough" && !c.bypassed,
  ).length;
  const clefSystemOneCount = args.llmCalls.filter(
    (c) => c.mode === "cloudflare_clef_system_one" && !c.bypassed,
  ).length;
  const bypassedCount = args.llmCalls.filter((c) => c.bypassed).length;
  const videoSpeedRatio =
    args.videoDurationSec > 0
      ? Math.round(((args.wallClockMs / 1000) / args.videoDurationSec) * 100) / 100
      : 0;
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: "full-app",
    ...(args.entryMode ? { entryMode: args.entryMode } : {}),
    provider: args.provider,
    model: args.model,
    videoBasename: args.videoBasename,
    status: args.status,
    ...pickWebArenaGradeFields(args),
    directPassThroughCount,
    clefSystemOneCount,
    bypassedCount,
    totalLlmCalls: args.llmCalls.length,
    wallClockMs: args.wallClockMs,
    videoDurationSec: args.videoDurationSec,
    videoSpeedRatio,
    steps: args.steps,
    turns: args.turns,
    approvals: args.approvals,
    commitsApproved: args.commitsApproved,
    handoffs: args.handoffs,
    sqlChecks: { ...args.sqlChecks },
    piiLeakDetected: args.piiLeakDetected,
    usage: args.usage,
    ...(args.gmailAudit ? { gmailAudit: args.gmailAudit } : {}),
    stateScreenshots: [...args.stateScreenshots],
    chatTranscript: [...args.chatTranscript],
    llmCalls: [...args.llmCalls],
  };
}

export function writeLlmAuditFile(auditPath: string, doc: LlmAuditDocument): void {
  mkdirSync(path.dirname(auditPath), { recursive: true });
  writeFileSync(auditPath, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
}

export function updateLlmAuditWithGrade(
  args: WebArenaGradeFields & {
    readonly auditPath: string;
    readonly passed: boolean;
    readonly sqlChecks: Readonly<Record<string, boolean>>;
    readonly gmailAudit?: GmailAuditSummary;
  },
): void {
  try {
    const raw: unknown = JSON.parse(readFileSync(args.auditPath, "utf8"));
    if (!isRecord(raw)) return;
    const updated = {
      ...raw,
      passed: args.passed,
      sqlChecks: { ...args.sqlChecks },
      ...(args.gmailAudit ? { gmailAudit: args.gmailAudit } : {}),
      ...pickWebArenaGradeFields(args),
    };
    const tempPath = `${args.auditPath}.${String(process.pid)}.${String(Date.now())}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(updated, null, 2)}\n`, "utf8");
    renameSync(tempPath, args.auditPath);
  } catch {
    return;
  }
}
