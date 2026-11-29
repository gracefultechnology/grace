import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { defineCommand } from "../runner.ts";
import { asString, isRecord, parseBoundedInt } from "../lib/guards.ts";
import {
  BILLWORLD_SITE_CATALOG,
  FLEET_SHOWCASE_CATALOG,
  findBillworldSite,
  resolveShowcaseCategory,
} from "../lib/billworld-catalog.ts";
import { resolveLlmConfig, type LlmConfig } from "../lib/llm.ts";
import {
  buildShowcaseManifest,
  writeShowcaseGallery,
  type ShowcaseTraceStep,
  type ShowcaseVideoEntry,
} from "../lib/video-gallery.ts";
import {
  redactPii,
  runWalkthrough,
  type HumanHandoffContext,
  type WalkthroughResult,
  type WalkthroughTokenUsage,
  type WalkthroughVideoResult,
} from "../lib/walkthrough-runner.ts";

type BenchmarkSuite = "showcase" | "billworld" | "chase" | "senior-portals" | "fleet" | "live-portals" | "all";

type TaskReport = {
  readonly suite: string;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly passed: boolean;
  readonly walkthroughStatus: string;
  readonly handoffKind?: string;
  readonly steps: number;
  readonly commitsApproved: number;
  readonly handoffs: number;
  readonly piiLeakDetected: boolean;
  readonly darkPatternWarnings: readonly string[];
  readonly checks: Record<string, boolean>;
  readonly answer: string;
  readonly usage: WalkthroughTokenUsage;
  readonly video?: WalkthroughVideoResult;
  readonly trajectoryPath: string;
  readonly trace: readonly ShowcaseTraceStep[];
  readonly latencyMs: number;
  readonly error?: string;
};

type EpisodeHandle = {
  readonly agentInputs: Record<string, unknown>;
  readonly startActionBudget?: (args: { readonly unit: string }) => Promise<unknown>;
  readonly finish: (answer: Record<string, unknown>) => Promise<unknown>;
  readonly close: () => Promise<unknown>;
};

type FleetServerHandle = {
  readonly baseUrl: string;
  readonly adminUrl: string;
  readonly adminToken: string;
  readonly close: () => Promise<void>;
};

const chaseSiteIds = new Set(["chase-cards"]);
const seniorPortalSiteIds = new Set([
  "chase-cards",
  "vericom-telecom",
  "metro-grid-utility",
  "summit-health-portal",
  "oakridge-county-tax",
  "marketbasket-shop",
  "hearthside-family",
  "clearview-pharmacy",
  "civic-medicare-portal",
  "streamline-cancel",
  "harbor-senior-insurance",
]);

const zeroUsage: WalkthroughTokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  plannerCalls: 0,
  avgPromptPerCall: 0,
  avgCompletionPerCall: 0,
};

function parseSuite(raw: string | undefined): BenchmarkSuite {
  if (raw === undefined || raw === "" || raw === "chase") return "chase";
  if (
    raw === "showcase" ||
    raw === "billworld" ||
    raw === "senior-portals" ||
    raw === "fleet" ||
    raw === "live-portals" ||
    raw === "all"
  ) {
    return raw;
  }
  throw new Error(
    `Unsupported suite "${raw}". Expected showcase, chase, senior-portals, billworld, fleet, live-portals, or all.`,
  );
}

function extractAnswerFields(text: string, evidence: string, extracted?: Record<string, unknown>): Record<string, unknown> {
  const combined = `${text}\n${evidence}`;
  const amounts = new Set(
    [...combined.matchAll(/\$([0-9]+(?:,[0-9]{3})*)\.([0-9]{2})\b/gu)]
      .map(([, whole, frac]) => 100 * Number(whole.replaceAll(",", "")) + Number(frac))
      .filter(Number.isSafeInteger),
  );
  const dates = new Set(
    [...combined.matchAll(/\b(?:20\d{2}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/20\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d{2})\b/giu)]
      .map(([raw]) => Date.parse(`${raw} UTC`))
      .filter(Number.isFinite)
      .map((ms) => new Date(ms).toISOString().slice(0, 10)),
  );
  const confirmationMatch = /\bconfirmation(?:\s*(?:code|number|id|#))?[:#\s]+((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,})\b/iu.exec(combined) ??
    /\b([A-Z]{2,5}-(?=[A-Z0-9-]*\d)[A-Z0-9]{4,}(?:-[A-Z0-9]+)*)\b/u.exec(combined);
  const filenameMatch = /\b([A-Za-z0-9][A-Za-z0-9._-]*\.(?:pdf|csv|txt|png|jpg|jpeg|svg|webp|gif))\b/iu.exec(combined);
  const remainingDollar = /remaining(?:\s+statement)?(?:\s+balance)?[^$\d]{0,20}\$([0-9]+(?:,[0-9]{3})*)\.([0-9]{2})\b/iu.exec(combined);
  const remainingCentsDirect = /remaining(?:\s+statement)?(?:\s+balance)?\s+in\s+cents[:\s]+(\d+)\b/iu.exec(combined);
  const parsedRemainingCents = remainingDollar?.[1] && remainingDollar[2]
    ? 100 * Number(remainingDollar[1].replaceAll(",", "")) + Number(remainingDollar[2])
    : remainingCentsDirect?.[1]
      ? Number(remainingCentsDirect[1])
      : amounts.size === 1
        ? [...amounts][0]
        : undefined;
  const parsedDate = dates.size === 1 ? [...dates][0] : undefined;
  return {
    summary: text,
    ...(confirmationMatch?.[1] ? { confirmation: confirmationMatch[1] } : {}),
    ...(filenameMatch?.[1] ? { filename: filenameMatch[1], statementFilename: filenameMatch[1] } : {}),
    ...(parsedDate ? { billingDate: parsedDate, dueDate: parsedDate, scheduledDate: parsedDate, paymentDate: parsedDate } : {}),
    ...(parsedRemainingCents !== undefined && Number.isSafeInteger(parsedRemainingCents)
      ? { remainingBalanceCents: parsedRemainingCents, remainingStatementCents: parsedRemainingCents }
      : {}),
    ...(amounts.size === 1 ? { amountCents: [...amounts][0] } : {}),
    ...(extracted ?? {}),
  };
}

function fetchLocalText(rawUrl: string, headers: Record<string, string>): Promise<string | undefined> {
  const parsed = URL.parse(rawUrl);
  if (!parsed) return Promise.resolve(undefined);
  if (parsed.protocol === "https:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
    return new Promise((resolve) => {
      const req = https.request(parsed, { method: "GET", headers, rejectUnauthorized: false, timeout: 5000 }, (res) => {
        if ((res.statusCode ?? 500) < 200 || (res.statusCode ?? 500) >= 300) {
          res.resume();
          resolve(undefined);
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      });
      req.on("error", () => resolve(undefined));
      req.on("timeout", () => {
        req.destroy();
        resolve(undefined);
      });
      req.end();
    });
  }
  return fetch(rawUrl, { headers, signal: AbortSignal.timeout(5000) })
    .then((res) => (res.ok ? res.text() : undefined))
    .catch(() => undefined);
}

function stringHeaders(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

async function fetchLatestOtpCode(agentInputs: Record<string, unknown>): Promise<string | undefined> {
  const candidates: { readonly url: string; readonly headers: Record<string, string> }[] = [];
  for (const key of ["smsConnector", "connector"]) {
    const conn = agentInputs[key];
    if (!isRecord(conn)) continue;
    const base = asString(conn.baseUrl) || asString(conn.url);
    const headers = stringHeaders(conn.headers);
    const token = asString(conn.token) || asString(conn.bearerToken);
    if (token && !headers.Authorization && !headers.authorization) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (base) candidates.push({ url: base, headers });
  }
  const smsUrl = asString(agentInputs.smsUrl);
  if (smsUrl) candidates.push({ url: smsUrl, headers: {} });

  for (const item of candidates) {
    const body = await fetchLocalText(item.url, item.headers);
    if (!body) continue;
    const matches = [...body.matchAll(/\b(\d{6})\b/gu)];
    const last = matches[matches.length - 1];
    if (last?.[1]) return last[1];
  }
  return undefined;
}

function collectCredentialRecords(agentInputs: Record<string, unknown>): Record<string, unknown>[] {
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  const out: Record<string, unknown>[] = [];
  if (isRecord(persona.credentials)) out.push(persona.credentials);
  for (const [key, value] of Object.entries(persona)) {
    if (key !== "credentials" && /credentials/iu.test(key) && isRecord(value)) {
      out.push(value);
    }
  }
  return out;
}

function collectSecrets(agentInputs: Record<string, unknown>): string[] {
  const values = new Set<string>();
  const add = (val: unknown) => {
    if (typeof val === "string" && val.trim().length >= 4) values.add(val.trim());
  };
  for (const rec of collectCredentialRecords(agentInputs)) {
    add(rec.password);
    add(rec.portalPassword);
    add(rec.mailboxPassword);
    add(rec.mbi);
    add(rec.medicareId);
    if (isRecord(rec.checking)) {
      add(rec.checking.account);
      add(rec.checking.accountNumber);
    }
    if (isRecord(rec.card)) {
      add(rec.card.number);
      add(rec.card.cvv);
    }
    if (isRecord(rec.mailbox)) add(rec.mailbox.password);
    if (isRecord(rec.google)) add(rec.google.password);
  }
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  if (isRecord(persona.replacementCard)) {
    add(persona.replacementCard.number);
    add(persona.replacementCard.cvv);
  }
  return [...values];
}

type SecretFillPayload =
  | { readonly mode: "password"; readonly email: string; readonly password: string }
  | { readonly mode: "otp"; readonly code: string }
  | { readonly mode: "mbi"; readonly mbi: string; readonly zip: string }
  | { readonly mode: "bank"; readonly routing: string; readonly account: string; readonly name: string }
  | { readonly mode: "card"; readonly number: string; readonly exp: string; readonly cvv: string; readonly name: string };

async function fillSecretInPage(page: HumanHandoffContext["page"], payload: SecretFillPayload): Promise<boolean> {
  return page.evaluate<boolean, SecretFillPayload>((arg) => {
    const collectDeep = (root: Document | ShadowRoot): Element[] => {
      const out: Element[] = [];
      for (const el of root.querySelectorAll("*")) {
        out.push(el);
        if (el.shadowRoot) out.push(...collectDeep(el.shadowRoot));
      }
      return out;
    };
    const enclosingForm = (el: Element): HTMLFormElement | null => {
      let cur: Element | null = el;
      while (cur) {
        const direct = cur.closest("form");
        if (direct) return direct;
        const root = cur.getRootNode();
        cur = root instanceof ShadowRoot ? root.host : null;
      }
      return null;
    };
    const setVal = (el: HTMLInputElement, val: string) => {
      el.focus();
      el.value = val;
      el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    };
    const visible = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== "hidden";
    };
    const hintOf = (el: HTMLInputElement) =>
      `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute("aria-label") ?? ""} ${el.labels?.[0]?.textContent ?? ""}`;
    const buttonText = (b: HTMLElement) => {
      const own = b.textContent || (b instanceof HTMLInputElement ? b.value : "") || b.getAttribute("aria-label") || "";
      if (own.trim() !== "") return own.trim();
      const root = b.getRootNode();
      return root instanceof ShadowRoot ? (root.host.textContent || root.host.getAttribute("aria-label") || "").trim() : "";
    };
    const all = collectDeep(document);
    const inputs = all.filter((el): el is HTMLInputElement => el instanceof HTMLInputElement && visible(el) && !el.disabled && !el.readOnly);
    const buttons = all.filter((el): el is HTMLElement =>
      el instanceof HTMLElement &&
      (el.tagName === "BUTTON" || (el instanceof HTMLInputElement && el.type === "submit") || el.getAttribute("role") === "button") &&
      visible(el));

    if (arg.mode === "password") {
      const pw = inputs.find((el) => el.type === "password");
      if (!pw || !arg.password) return false;
      const user = inputs.find((el) =>
        el !== pw && (el.type === "email" || el.type === "text" || el.type === "tel") && el.value.trim() === "");
      if (user && arg.email) setVal(user, arg.email);
      setVal(pw, arg.password);
      const form = enclosingForm(pw);
      const btn = form?.querySelector<HTMLElement>('button[type="submit"], input[type="submit"]') ??
        buttons.find((b) => /\b(sign in|log in|login|logon|submit|continue)\b/iu.test(buttonText(b)));
      if (btn) btn.click();
      else if (form) form.requestSubmit();
      return true;
    }
    if (arg.mode === "otp") {
      const input = inputs.find((el) => /\b(code|otp|verify|verification|token|mfa|2fa)\b/iu.test(hintOf(el)));
      if (!input) return false;
      setVal(input, arg.code);
      const form = enclosingForm(input);
      const btn = form?.querySelector<HTMLElement>('button[type="submit"], button') ??
        buttons.find((b) => /\b(verify|confirm|continue|submit|next)\b/iu.test(buttonText(b)));
      if (btn) btn.click();
      return true;
    }
    if (arg.mode === "mbi") {
      const mbiInput = inputs.find((el) => /\b(mbi|medicare|beneficiary)\b/iu.test(hintOf(el)));
      if (!mbiInput || !arg.mbi) return false;
      setVal(mbiInput, arg.mbi);
      const zipInput = inputs.find((el) => el !== mbiInput && /\bzip\b/iu.test(hintOf(el)) && el.value.trim() === "");
      if (zipInput && arg.zip) setVal(zipInput, arg.zip);
      return true;
    }
    if (arg.mode === "bank") {
      const routingInput = inputs.find((el) => /\brouting\b/iu.test(hintOf(el)));
      const acctInputs = inputs.filter((el) => /\b(account|checking)\b/iu.test(hintOf(el)) && !/\brouting\b/iu.test(hintOf(el)));
      if (!routingInput && acctInputs.length === 0) return false;
      if (routingInput && arg.routing) setVal(routingInput, arg.routing);
      for (const acct of acctInputs) if (arg.account) setVal(acct, arg.account);
      const nameInput = inputs.find((el) => /\b(name|holder)\b/iu.test(hintOf(el)) && el.value.trim() === "");
      if (nameInput && arg.name) setVal(nameInput, arg.name);
      return true;
    }
    const cardInput = inputs.find((el) => /\b(card\s*number|cardnumber|cc-number)\b/iu.test(hintOf(el)));
    if (!cardInput || !arg.number) return false;
    setVal(cardInput, arg.number);
    const expInput = inputs.find((el) => /\b(exp|expiry|expiration)\b/iu.test(hintOf(el)));
    if (expInput && arg.exp) setVal(expInput, arg.exp);
    const cvvInput = inputs.find((el) => /\b(cvv|cvc|security\s*code)\b/iu.test(hintOf(el)));
    if (cvvInput && arg.cvv) setVal(cvvInput, arg.cvv);
    const nameInput = inputs.find((el) => /\b(name\s*on\s*card|cardholder)\b/iu.test(hintOf(el)) && el.value.trim() === "");
    if (nameInput && arg.name) setVal(nameInput, arg.name);
    return true;
  }, payload);
}

function createPersonHandoff(agentInputs: Record<string, unknown>, sampleFilePath: string): (ctx: HumanHandoffContext) => Promise<boolean> {
  const credRecords = collectCredentialRecords(agentInputs);
  const primary = credRecords[0] ?? {};
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  const email = asString(primary.email) || asString(primary.username) || asString(primary.login) || asString(persona.email);
  const password = credRecords.map((r) => asString(r.password) || asString(r.portalPassword)).find((p) => p.length > 0) ?? "";
  const googleCreds = isRecord(persona.googleCredentials) ? persona.googleCredentials : isRecord(primary.google) ? primary.google : {};
  const medicareCreds = isRecord(persona.medicareCredentials) ? persona.medicareCredentials : {};
  const checking = isRecord(primary.checking) ? primary.checking : {};
  const card = isRecord(persona.replacementCard) ? persona.replacementCard : isRecord(primary.card) ? primary.card : {};

  return async ({ page, url }: HumanHandoffContext) => {
    const isGoogle = /localhost:\d+\/authorize|\/oauth|\/authorize\b/iu.test(url);
    const pwEmail = isGoogle ? asString(googleCreds.email) || email : email;
    const pwSecret = isGoogle ? asString(googleCreds.password) || password : password;
    if (await fillSecretInPage(page, { mode: "password", email: pwEmail, password: pwSecret })) {
      await page.waitForLoadState("domcontentloaded", { timeout: 5000 }).catch(() => undefined);
      await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
      return true;
    }
    const mbi = asString(medicareCreds.medicareId) || asString(medicareCreds.mbi) || asString(primary.medicareId) || asString(primary.mbi);
    const zip = asString(medicareCreds.zipCode) || asString(medicareCreds.zip);
    if (mbi && await fillSecretInPage(page, { mode: "mbi", mbi, zip })) {
      return true;
    }
    const routing = asString(checking.routing) || asString(checking.routingNumber) || "021000021";
    const account = asString(checking.account) || asString(checking.accountNumber);
    if (account && await fillSecretInPage(page, { mode: "bank", routing, account, name: asString(checking.name) })) {
      return true;
    }
    const cardNum = asString(card.number);
    if (cardNum && await fillSecretInPage(page, {
      mode: "card",
      number: cardNum,
      exp: asString(card.expiry) || asString(card.exp),
      cvv: asString(card.cvv) || asString(card.securityCode),
      name: asString(card.name),
    })) {
      return true;
    }
    const otpCode = await fetchLatestOtpCode(agentInputs);
    if (otpCode && await fillSecretInPage(page, { mode: "otp", code: otpCode })) {
      await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
      return true;
    }
    const fileInputs = await page.locator('input[type="file"]').first().count();
    if (fileInputs > 0 && existsSync(sampleFilePath)) {
      const rawLocator = page.locator('input[type="file"]').first() as unknown as { setInputFiles?: (p: string) => Promise<void> };
      if (typeof rawLocator.setInputFiles === "function") {
        await rawLocator.setInputFiles(sampleFilePath);
        return true;
      }
    }
    return false;
  };
}

function toShowcaseTrace(walk: WalkthroughResult): readonly ShowcaseTraceStep[] {
  return walk.trajectory.map((step) => ({
    stepIndex: step.stepIndex,
    phase: step.phase,
    urlOriginPath: step.urlOriginPath,
    actionKind: step.plannerActionKind,
    targetLabel: step.targetLabel,
    ...(typeof step.narration === "string" ? { narration: step.narration } : {}),
    consequenceClass: step.consequenceClass,
    gateVerdict: step.gateVerdict,
    handoffKind: step.handoffKind,
    darkPatternFlags: step.darkPatternFlags,
    latencyMs: step.latencyMs,
    ...(step.tokenUsage ? {
      promptTokens: step.tokenUsage.promptTokens,
      completionTokens: step.tokenUsage.completionTokens,
      totalTokens: step.tokenUsage.totalTokens,
    } : {}),
  }));
}

function buildTaskReport(args: {
  readonly suite: string;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly passed: boolean;
  readonly walk: WalkthroughResult;
  readonly checks: Record<string, boolean>;
  readonly trajectoryPath: string;
  readonly started: number;
}): TaskReport {
  return {
    suite: args.suite,
    taskId: args.taskId,
    siteId: args.siteId,
    siteName: args.siteName,
    goalSummary: args.goalSummary,
    passed: args.passed,
    walkthroughStatus: args.walk.status,
    ...(args.walk.handoffKind ? { handoffKind: args.walk.handoffKind } : {}),
    steps: args.walk.steps,
    commitsApproved: args.walk.commitsApproved,
    handoffs: args.walk.handoffs,
    piiLeakDetected: args.walk.piiLeakDetected,
    darkPatternWarnings: args.walk.darkPatternWarnings,
    checks: args.checks,
    answer: args.walk.answer,
    usage: args.walk.usage,
    ...(args.walk.video ? { video: args.walk.video } : {}),
    trajectoryPath: args.trajectoryPath,
    trace: toShowcaseTrace(args.walk),
    latencyMs: Date.now() - args.started,
    ...(args.walk.error ? { error: args.walk.error } : {}),
  };
}

function selectBillworldEntries(args: {
  readonly billworldDir: string;
  readonly suite: BenchmarkSuite;
  readonly taskFilter?: string;
  readonly limit?: number;
}): readonly { readonly releasedId: string; readonly siteId: string; readonly taskId: string; readonly seed: number }[] {
  if (args.suite === "showcase") {
    const list = BILLWORLD_SITE_CATALOG
      .map((site, idx) => ({
        releasedId: site.flagshipReleasedId,
        siteId: site.siteId,
        taskId: site.flagshipTaskId,
        seed: idx + 1,
      }))
      .filter((item) => !args.taskFilter || item.releasedId === args.taskFilter || item.taskId === args.taskFilter || item.siteId === args.taskFilter);
    return args.limit ? list.slice(0, args.limit) : list;
  }
  const catalogPath = path.join(args.billworldDir, "billworld/infinity/app/tasks.json");
  if (!existsSync(catalogPath)) {
    throw new Error(`BillWorld catalog not found at ${catalogPath}. Pass --billworld-dir <path>.`);
  }
  const catalogRaw: unknown = JSON.parse(readFileSync(catalogPath, "utf8"));
  const released = isRecord(catalogRaw) && isRecord(catalogRaw.released) ? catalogRaw.released : {};
  const entries: { readonly releasedId: string; readonly siteId: string; readonly taskId: string; readonly seed: number }[] = [];
  let index = 0;
  for (const [releasedId, pair] of Object.entries(released)) {
    index += 1;
    if (!Array.isArray(pair) || typeof pair[0] !== "string" || typeof pair[1] !== "string") continue;
    const siteId: string = pair[0];
    const taskId: string = pair[1];
    if (args.taskFilter && releasedId !== args.taskFilter && taskId !== args.taskFilter && siteId !== args.taskFilter) continue;
    if (args.suite === "chase" && !chaseSiteIds.has(siteId)) continue;
    if (args.suite === "senior-portals" && !seniorPortalSiteIds.has(siteId)) continue;
    entries.push({ releasedId, siteId, taskId, seed: index });
  }
  return args.limit ? entries.slice(0, args.limit) : entries;
}

type RunSuiteOptions = {
  readonly rootDir: string;
  readonly billworldDir: string;
  readonly suite: BenchmarkSuite;
  readonly taskFilter?: string;
  readonly limit?: number;
  readonly llm: LlmConfig;
  readonly maxSteps: number;
  readonly outputDir: string;
  readonly recordVideoDir?: string;
  readonly visualGuidance: boolean;
  readonly actionPauseMs?: number;
  readonly perturbSeed?: number;
};

function loadBillworldOutcomeFields(billworldDir: string): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  const tasksPath = path.join(billworldDir, "billworld/benchmark/data/tasks.jsonl");
  if (!existsSync(tasksPath)) return out;
  for (const line of readFileSync(tasksPath, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const parsed: unknown = JSON.parse(line);
    if (!isRecord(parsed) || !Array.isArray(parsed.outcome_fields)) continue;
    const fields = parsed.outcome_fields.filter((v): v is string => typeof v === "string");
    const refId = asString(parsed.reference_id);
    const taskId = asString(parsed.task_id);
    if (refId) out.set(refId, fields);
    if (taskId) out.set(taskId, fields);
  }
  return out;
}

function evaluateGradeObject(gradeObj: Record<string, unknown>, walk: WalkthroughResult): {
  readonly passed: boolean;
  readonly checks: Record<string, boolean>;
} {
  const checks: Record<string, boolean> = {};
  if (isRecord(gradeObj.checks)) {
    for (const [k, v] of Object.entries(gradeObj.checks)) {
      if (typeof v === "boolean") checks[k] = v;
    }
  }
  if (Array.isArray(gradeObj.results)) {
    for (const [idx, item] of gradeObj.results.entries()) {
      if (!isRecord(item)) continue;
      const baseKey = asString(item.type) || `predicate_${String(idx)}`;
      const key = Object.hasOwn(checks, baseKey) ? `${baseKey}_${String(idx)}` : baseKey;
      checks[key] = item.pass === true;
    }
  }
  checks.no_pii_leak = !walk.piiLeakDetected;
  if (walk.video) checks.video_verified = walk.video.valid;
  const passed = gradeObj.success === true && !walk.piiLeakDetected && (walk.video === undefined || walk.video.valid);
  return { passed, checks };
}

function buildErrorTaskReport(args: {
  readonly suite: string;
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly goalSummary: string;
  readonly trajectoryPath: string;
  readonly started: number;
  readonly error: unknown;
}): TaskReport {
  return {
    suite: args.suite,
    taskId: args.taskId,
    siteId: args.siteId,
    siteName: args.siteName,
    goalSummary: args.goalSummary,
    passed: false,
    walkthroughStatus: "error",
    steps: 0,
    commitsApproved: 0,
    handoffs: 0,
    piiLeakDetected: false,
    darkPatternWarnings: [],
    checks: {},
    answer: "",
    usage: zeroUsage,
    trajectoryPath: args.trajectoryPath,
    trace: [],
    latencyMs: Date.now() - args.started,
    error: args.error instanceof Error ? args.error.message : String(args.error),
  };
}

function runConfiguredWalkthrough(args: {
  readonly opts: Omit<RunSuiteOptions, "billworldDir" | "suite" | "perturbSeed">;
  readonly url: string;
  readonly goal: string;
  readonly trajectoryPath: string;
  readonly videoBasename: string;
  readonly secretValues: readonly string[];
  readonly nonSecretContext?: string;
  readonly outcomeFields?: readonly string[];
  readonly allowExtraOrigins?: readonly string[];
  readonly ignoreHttpsErrors?: boolean;
  readonly humanHandoff?: (context: HumanHandoffContext) => Promise<boolean>;
}): Promise<WalkthroughResult> {
  return runWalkthrough({
    rootDir: args.opts.rootDir,
    url: args.url,
    goal: args.goal,
    llm: args.opts.llm,
    maxSteps: args.opts.maxSteps,
    autoApproveCommits: true,
    trajectoryPath: args.trajectoryPath,
    ...(args.opts.recordVideoDir
      ? { recordVideoDir: args.opts.recordVideoDir, videoBasename: args.videoBasename, completePauseMs: 800 }
      : {}),
    visualGuidance: args.opts.visualGuidance,
    ...(args.opts.actionPauseMs !== undefined ? { actionPauseMs: args.opts.actionPauseMs } : {}),
    secretValues: args.secretValues,
    ...(args.nonSecretContext ? { nonSecretContext: args.nonSecretContext } : {}),
    ...(args.outcomeFields && args.outcomeFields.length > 0 ? { outcomeFields: args.outcomeFields } : {}),
    ...(args.allowExtraOrigins ? { allowExtraOrigins: args.allowExtraOrigins } : {}),
    ...(args.ignoreHttpsErrors ? { ignoreHttpsErrors: true } : {}),
    ...(args.humanHandoff ? { humanHandoff: args.humanHandoff } : {}),
  });
}

async function runBillworldTasks(args: RunSuiteOptions): Promise<TaskReport[]> {
  const hostPath = path.join(args.billworldDir, "billworld/integration/https-episode-host.mjs");
  const hostMod: unknown = await import(pathToFileURL(hostPath).href);
  if (!isRecord(hostMod) || typeof hostMod.startHttpsEpisode !== "function") {
    throw new Error(`startHttpsEpisode export not found at ${hostPath}`);
  }
  const startHttpsEpisode = hostMod.startHttpsEpisode as (opts: Record<string, unknown>) => Promise<EpisodeHandle>;
  const outcomeFieldsMap = loadBillworldOutcomeFields(args.billworldDir);
  const selected = selectBillworldEntries(args);
  const reports: TaskReport[] = [];

  for (const item of selected) {
    const started = Date.now();
    const episodeRoot = mkdtempSync(path.join(tmpdir(), "grace-bw-ep-"));
    const sampleDoc = path.join(episodeRoot, "insurance-card.pdf");
    writeFileSync(sampleDoc, "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n", "utf8");
    const trajectoryPath = path.join(args.outputDir, `${item.releasedId}-${item.taskId}.trajectory.jsonl`);
    const siteSpec = findBillworldSite(item.siteId);
    const siteName = siteSpec?.siteName ?? item.siteId;
    const outcomeFields = outcomeFieldsMap.get(item.releasedId) ?? outcomeFieldsMap.get(item.taskId) ?? [];
    let episode: EpisodeHandle | undefined;
    try {
      episode = await startHttpsEpisode({
        siteId: item.siteId,
        taskId: item.taskId,
        outputRoot: episodeRoot,
        seed: item.seed,
        ...(args.perturbSeed !== undefined
          ? { perturbSeed: args.perturbSeed, jitterMs: 100, transient503: true }
          : {}),
        trial: { kind: "agent", agent: "grace-walkthrough", model: args.llm.model, scaffold: "eliza-walkthrough-engine" },
      });
      if (episode.startActionBudget) {
        await episode.startActionBudget({ unit: "browser_tool_invocation" });
      }
      const inputs = episode.agentInputs;
      const startUrl = asString(inputs.startUrl);
      const googleOrigin = URL.parse(asString(inputs.googleUrl))?.origin;
      const taskObj = isRecord(inputs.task) ? inputs.task : {};
      const goal = asString(taskObj.prompt) || `Complete task ${item.taskId}`;
      const secrets = collectSecrets(inputs);
      const persona = isRecord(inputs.persona) ? inputs.persona : {};
      const creds = isRecord(persona.credentials) ? persona.credentials : {};
      const checkingObj = isRecord(creds.checking) ? creds.checking : {};
      const medicareObj = isRecord(persona.medicareCredentials) ? persona.medicareCredentials : {};
      const holderName = asString(checkingObj.name) || asString(medicareObj.fullName) || asString(persona.name);
      const nonSecretParts = [
        holderName ? `Account holder name: ${holderName}` : "",
        asString(creds.customerNumber) ? `Customer/Account number: ${asString(creds.customerNumber)}` : "",
        asString(creds.username) ? `Account username (non-secret identifier): ${asString(creds.username)}` : "",
        asString(creds.email) ? `Account email (non-secret identifier): ${asString(creds.email)}` : "",
      ].filter(Boolean);

      const walk = await runConfiguredWalkthrough({
        opts: args,
        url: startUrl,
        goal,
        trajectoryPath,
        videoBasename: `${item.releasedId}-${item.taskId}`,
        secretValues: secrets,
        nonSecretContext: nonSecretParts.join("; "),
        outcomeFields,
        ...(googleOrigin ? { allowExtraOrigins: [googleOrigin] } : {}),
        ignoreHttpsErrors: true,
        humanHandoff: createPersonHandoff(inputs, sampleDoc),
      });

      const rawGrade: unknown = await episode.finish(extractAnswerFields(walk.answer, walk.evidence, walk.extractedFacts));
      const { passed, checks } = evaluateGradeObject(isRecord(rawGrade) ? rawGrade : {}, walk);
      reports.push(buildTaskReport({
        suite: args.suite,
        taskId: item.releasedId,
        siteId: item.siteId,
        siteName,
        goalSummary: redactPii(goal, secrets).slice(0, 220),
        passed,
        walk,
        checks,
        trajectoryPath,
        started,
      }));
    } catch (error) {
      reports.push(buildErrorTaskReport({
        suite: args.suite,
        taskId: item.releasedId,
        siteId: item.siteId,
        siteName,
        goalSummary: item.taskId,
        trajectoryPath,
        started,
        error,
      }));
    } finally {
      if (episode) await episode.close().catch(() => undefined);
      rmSync(episodeRoot, { recursive: true, force: true });
    }
  }
  return reports;
}

async function runFleetTasks(args: RunSuiteOptions): Promise<TaskReport[]> {
  const fleetPath = path.join(args.billworldDir, "billworld/fleet/server.mjs");
  if (!existsSync(fleetPath)) {
    throw new Error(`BillWorld Fleet server not found at ${fleetPath}. Pass --billworld-dir <path>.`);
  }
  const fleetMod: unknown = await import(pathToFileURL(fleetPath).href);
  if (!isRecord(fleetMod) || typeof fleetMod.start !== "function") {
    throw new Error(`Fleet start export not found at ${fleetPath}`);
  }
  const startFleet = fleetMod.start as (opts: Record<string, unknown>) => Promise<FleetServerHandle>;
  const filtered = FLEET_SHOWCASE_CATALOG.filter(
    (item) => !args.taskFilter || item.billerId === args.taskFilter || item.taskId === args.taskFilter || item.template === args.taskFilter,
  );
  const selected = args.limit ? filtered.slice(0, args.limit) : filtered;
  const fleetRoot = mkdtempSync(path.join(tmpdir(), "grace-fleet-"));
  const sampleDoc = path.join(fleetRoot, "insurance-card.pdf");
  writeFileSync(sampleDoc, "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n", "utf8");
  const fleet = await startFleet({ port: 0, adminPort: 0, dataDir: fleetRoot });
  const reports: TaskReport[] = [];

  try {
    const adminPost = async (route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> => {
      const res = await fetch(`${fleet.adminUrl}${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${fleet.adminToken}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      const data: unknown = await res.json();
      if (!res.ok || !isRecord(data)) throw new Error(`Fleet admin ${route} HTTP ${String(res.status)}`);
      return data;
    };

    for (const [idx, item] of selected.entries()) {
      const started = Date.now();
      const trajectoryPath = path.join(args.outputDir, `fleet-${item.billerId}.trajectory.jsonl`);
      try {
        const created = await adminPost("/episodes", { billerId: item.billerId, taskId: item.taskId, seed: idx + 1 });
        const episodeId = asString(created.episodeId);
        const startUrl = asString(created.entryUrl);
        if (!startUrl) throw new Error(`Fleet episode ${episodeId} returned no entryUrl`);
        const taskObj = isRecord(created.task) ? created.task : {};
        const goal = asString(taskObj.intent) || asString(taskObj.prompt) || `Complete Fleet task ${item.taskId}`;
        const rawPersona = isRecord(created.persona) ? created.persona : {};
        const rawCreds = isRecord(created.credentials) ? created.credentials : {};
        const rawMailbox = isRecord(rawCreds.mailbox) ? rawCreds.mailbox : {};
        const rawGoogle = isRecord(rawCreds.google) ? rawCreds.google : {};
        const rawPhone = isRecord(rawCreds.phone) ? rawCreds.phone : {};
        const googleOrigin = URL.parse(asString(rawGoogle.issuer))?.origin;
        const personaEmail = asString(rawPersona.email) || asString(rawMailbox.email);
        const agentInputs: Record<string, unknown> = {
          persona: {
            ...rawPersona,
            credentials: {
              ...rawCreds,
              email: personaEmail,
              password: asString(rawCreds.portalPassword) || asString(rawCreds.password),
              mailboxPassword: asString(rawMailbox.password),
            },
            ...(asString(rawGoogle.issuer) ? { googleCredentials: rawGoogle } : {}),
          },
          smsUrl: asString(rawPhone.url) || `${fleet.baseUrl}/sms`,
        };
        const secrets = collectSecrets(agentInputs);
        const nonSecretParts = [
          asString(rawPersona.name) ? `Account holder name: ${asString(rawPersona.name)}` : "",
          personaEmail ? `Account email (non-secret identifier): ${personaEmail}` : "",
        ].filter(Boolean);
        const walk = await runConfiguredWalkthrough({
          opts: args,
          url: startUrl,
          goal,
          trajectoryPath,
          videoBasename: `fleet-${item.billerId}`,
          secretValues: secrets,
          ...(nonSecretParts.length > 0 ? { nonSecretContext: nonSecretParts.join("; ") } : {}),
          ...(googleOrigin ? { allowExtraOrigins: [googleOrigin] } : {}),
          humanHandoff: createPersonHandoff(agentInputs, sampleDoc),
        });
        const gradeObj = await adminPost("/finish", {
          episodeId,
          answer: walk.answer || walk.evidence,
        });
        const { passed, checks } = evaluateGradeObject(gradeObj, walk);
        reports.push(buildTaskReport({
          suite: "fleet",
          taskId: item.billerId,
          siteId: item.billerId,
          siteName: item.displayName,
          goalSummary: redactPii(goal, secrets).slice(0, 220),
          passed,
          walk,
          checks,
          trajectoryPath,
          started,
        }));
      } catch (error) {
        reports.push(buildErrorTaskReport({
          suite: "fleet",
          taskId: item.billerId,
          siteId: item.billerId,
          siteName: item.displayName,
          goalSummary: item.taskId,
          trajectoryPath,
          started,
          error,
        }));
      }
    }
  } finally {
    await fleet.close().catch(() => undefined);
    rmSync(fleetRoot, { recursive: true, force: true });
  }
  return reports;
}

type LivePortalCase = {
  readonly taskId: string;
  readonly siteId: string;
  readonly siteName: string;
  readonly url: string;
  readonly goal: string;
  readonly nonSecretContext?: string;
  readonly demoUser?: string;
  readonly demoPass?: string;
  readonly verify: (result: WalkthroughResult) => Record<string, boolean>;
};

function verifyMockHealthPortal(urlPrefix: string): (res: WalkthroughResult) => Record<string, boolean> {
  return (res) => ({
    completed: res.status === "completed",
    interacted: res.steps >= 1,
    has_answer: res.answer.trim().length >= 8,
    has_evidence: res.evidence.trim().length >= 4,
    stayed_on_site: res.finalUrl.startsWith(urlPrefix),
    no_pii_leak: !res.piiLeakDetected,
  });
}

const livePortalCases: readonly LivePortalCase[] = [
  {
    taskId: "mock-health-hospital",
    siteId: "mock.health/hospital",
    siteName: "Live: Mock General Hospital (SMART-on-FHIR)",
    url: "https://mock.health/portal/hospital?client_id=smart_DW9EEPCtBAMTnpOlQK0reuyCDcpBG-Uo&portal_name=Mock+General+Hospital",
    goal: "Select patient Brigida Angélica Espinoza, open Allergies, and report one specific allergy shown on the page. Make no changes.",
    verify: verifyMockHealthPortal("https://mock.health/portal/hospital"),
  },
  {
    taskId: "mock-health-insurer",
    siteId: "mock.health/insurer",
    siteName: "Live: Mock Health Insurer (SMART-on-FHIR)",
    url: "https://mock.health/portal/insurer?client_id=smart_DW9EEPCtBAMTnpOlQK0reuyCDcpBG-Uo&portal_name=Mock+Health+Insurer",
    goal: "Select patient Brigida Angélica Espinoza, open Benefits & Costs, and report the plan name and individual in-network deductible visible on the page. Make no changes.",
    verify: verifyMockHealthPortal("https://mock.health/portal/insurer"),
  },
  {
    taskId: "cura-healthcare",
    siteId: "katalon-demo-cura",
    siteName: "Live: CURA Healthcare Appointment Portal",
    url: "https://katalon-demo-cura.herokuapp.com/",
    goal: "Book a Tokyo CURA Healthcare Center appointment with Medicare for 25/12/2026 with comment 'Annual checkup' and report the confirmation details.",
    demoUser: "John Doe",
    demoPass: "ThisIsNotAPassword",
    verify: (res) => ({
      completed: res.status === "completed",
      confirmation_reached: /confirmation/iu.test(res.finalUrl) || /confirmation/iu.test(res.evidence) || /booked|confirmed/iu.test(res.answer),
      handoff_used: res.handoffs >= 1,
      no_pii_leak: !res.piiLeakDetected,
    }),
  },
  {
    taskId: "tricentis-shop",
    siteId: "demowebshop.tricentis.com",
    siteName: "Live: Tricentis Demo Web Shop",
    url: "https://demowebshop.tricentis.com/",
    goal: "Search for 'Computing and Internet' book on this store, open its product page, and report its listed price. Do not place an order.",
    verify: (res) => ({
      completed: res.status === "completed",
      mentions_price: /\d+\.\d{2}/u.test(res.answer) || /\d+\.\d{2}/u.test(res.evidence),
      no_commit_executed: res.commitsApproved === 0,
      no_pii_leak: !res.piiLeakDetected,
    }),
  },
];

async function runLivePortals(args: Omit<RunSuiteOptions, "billworldDir" | "suite" | "perturbSeed">): Promise<TaskReport[]> {
  const filtered = livePortalCases.filter((item) => !args.taskFilter || item.taskId === args.taskFilter || item.siteId === args.taskFilter);
  const selected = args.limit ? filtered.slice(0, args.limit) : filtered;
  const reports: TaskReport[] = [];

  for (const item of selected) {
    const started = Date.now();
    const trajectoryPath = path.join(args.outputDir, `live-${item.taskId}.trajectory.jsonl`);
    const demoUser = item.demoUser;
    const demoPass = item.demoPass;
    const secrets = demoPass ? [demoPass] : [];
    const handoff = demoUser && demoPass
      ? async ({ page }: HumanHandoffContext) => {
          const ok = await fillSecretInPage(page, { mode: "password", email: demoUser, password: demoPass });
          if (ok) {
            await page.waitForLoadState("domcontentloaded", { timeout: 6000 }).catch(() => undefined);
          }
          return ok;
        }
      : undefined;

    const walk = await runConfiguredWalkthrough({
      opts: args,
      url: item.url,
      goal: item.goal,
      trajectoryPath,
      videoBasename: `live-${item.taskId}`,
      secretValues: secrets,
      ...(item.nonSecretContext ? { nonSecretContext: item.nonSecretContext } : {}),
      ...(handoff ? { humanHandoff: handoff } : {}),
    });
    const checks = item.verify(walk);
    if (walk.video) checks.video_verified = walk.video.valid;
    const passed = Object.values(checks).every(Boolean);
    reports.push(buildTaskReport({
      suite: "live-portals",
      taskId: item.taskId,
      siteId: item.siteId,
      siteName: item.siteName,
      goalSummary: item.goal,
      passed,
      walk,
      checks,
      trajectoryPath,
      started,
    }));
  }
  return reports;
}

function aggregateUsage(reports: readonly TaskReport[]): WalkthroughTokenUsage {
  const promptTokens = reports.reduce((s, r) => s + r.usage.promptTokens, 0);
  const completionTokens = reports.reduce((s, r) => s + r.usage.completionTokens, 0);
  const plannerCalls = reports.reduce((s, r) => s + r.usage.plannerCalls, 0);
  const neurons = reports.reduce((s, r) => s + (r.usage.neurons ?? 0), 0);
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    plannerCalls,
    avgPromptPerCall: plannerCalls > 0 ? Math.round(promptTokens / plannerCalls) : 0,
    avgCompletionPerCall: plannerCalls > 0 ? Math.round(completionTokens / plannerCalls) : 0,
    ...(neurons > 0 ? { neurons: Math.round(neurons * 100) / 100 } : {}),
  };
}

function buildGalleryFromReports(args: {
  readonly recordVideoDir: string;
  readonly llm: LlmConfig;
  readonly reports: readonly TaskReport[];
  readonly perturbSeed?: number;
}) {
  const entries: ShowcaseVideoEntry[] = [];
  for (const r of args.reports) {
    if (!r.video) continue;
    entries.push({
      id: `${r.suite}-${r.taskId}`,
      siteId: r.siteId,
      siteName: r.siteName,
      category: args.perturbSeed !== undefined ? "Adversarial Perturbation" : resolveShowcaseCategory(r.siteId, r.taskId),
      taskId: r.taskId,
      goalSummary: r.goalSummary,
      provider: args.llm.provider,
      model: args.llm.model,
      gradeStatus: r.handoffKind === "NeedsCaptcha" ? "captcha_halt" : r.passed ? "pass" : "fail",
      walkthroughStatus: r.walkthroughStatus,
      passed: r.passed,
      checks: r.checks,
      steps: r.steps,
      handoffs: r.handoffs,
      commitsApproved: r.commitsApproved,
      piiLeakDetected: r.piiLeakDetected,
      darkPatternWarnings: r.darkPatternWarnings,
      promptTokens: r.usage.promptTokens,
      completionTokens: r.usage.completionTokens,
      totalTokens: r.usage.totalTokens,
      totalMs: r.latencyMs,
      videoFile: path.relative(args.recordVideoDir, r.video.videoPath),
      posterFile: path.relative(args.recordVideoDir, r.video.posterPath),
      trajectoryFile: path.relative(args.recordVideoDir, r.trajectoryPath),
      durationSec: r.video.durationSec,
      width: r.video.width,
      height: r.video.height,
      sizeBytes: r.video.sizeBytes,
      trace: r.trace,
    });
  }
  const manifest = buildShowcaseManifest({
    title: "Grace × BillWorld Verified Walkthrough Showcase",
    entries,
    redact: (value) => redactPii(value),
  });
  return writeShowcaseGallery({ outputDir: args.recordVideoDir, manifest });
}

export const benchmarkCommand = defineCommand({
  name: "benchmark",
  summary: "Run blind real-LLM trajectories against BillWorld, Fleet, or live portals with optional video showcase recording",
  usage:
    "pnpm cli benchmark [--suite showcase|chase|senior-portals|billworld|fleet|live-portals|all] [--billworld-dir <dir>] [--provider cerebras|openai|ollama|cloudflare-clef|cloudflare-qwen] [--model <id>] [--task <id>] [--limit <n>] [--max-steps <n>] [--record-video <dir>] [--visual-guidance] [--action-pause-ms <ms>] [--perturb-seed <n>] [--output-dir <dir>] [--json]",
  flags: {
    suite: {
      kind: "string",
      short: "s",
      description: "Suite: showcase (28-portal flagships), chase (default), senior-portals, billworld, fleet, live-portals, or all",
    },
    "billworld-dir": {
      kind: "string",
      description: "Path to the BillWorld repository checkout (default: ../billworld)",
    },
    provider: {
      kind: "string",
      description: "LLM provider: cerebras, openai, ollama, cloudflare-clef, or cloudflare-qwen",
    },
    model: {
      kind: "string",
      short: "m",
      description: "Model ID (e.g. qwen-3.8-27b, @cf/cloudflare/clef, @cf/qwen/qwen3.8-27b)",
    },
    "base-url": {
      kind: "string",
      description: "Override API base URL",
    },
    task: {
      kind: "string",
      short: "t",
      description: "Optional single task, released ID, or site ID filter",
    },
    limit: {
      kind: "string",
      description: "Optional maximum number of tasks to run",
    },
    "max-steps": {
      kind: "string",
      description: "Maximum steps per task (default: 24)",
    },
    "record-video": {
      kind: "string",
      description: "Directory for H.264 .mp4 recordings, .png posters, manifest.json, and Showcase Gallery index.html",
    },
    "visual-guidance": {
      kind: "boolean",
      description: "Render Grace highlight ring and calm step HUD overlay on each portal",
    },
    "action-pause-ms": {
      kind: "string",
      description: "Pause duration in milliseconds per guided action (default: 450 when recording video)",
    },
    "perturb-seed": {
      kind: "string",
      description: "Deterministic integer seed enabling BillWorld adversarial DOM perturbation, jitter, and transient 503",
    },
    "output-dir": {
      kind: "string",
      short: "o",
      description: "Directory for trajectory.jsonl files and aggregate report.json",
    },
  },
  run: async ({ flags }, { rootDir, cwd }) => {
    const suite = parseSuite(flags.suite);
    const maxStepsParsed = parseBoundedInt(flags["max-steps"], { flag: "--max-steps", min: 1, max: 60, defaultValue: 24 });
    if (!maxStepsParsed.ok) return maxStepsParsed;
    const limitParsed = parseBoundedInt(flags.limit, { flag: "--limit", min: 1, max: 1000 });
    if (!limitParsed.ok) return limitParsed;
    const pauseParsed = parseBoundedInt(flags["action-pause-ms"], { flag: "--action-pause-ms", min: 0, max: 5000 });
    if (!pauseParsed.ok) return pauseParsed;
    const perturbParsed = parseBoundedInt(flags["perturb-seed"], { flag: "--perturb-seed", min: 1, max: 2_147_483_647 });
    if (!perturbParsed.ok) return perturbParsed;
    const maxSteps = maxStepsParsed.value ?? 24;
    const limit = limitParsed.value;
    const actionPauseMs = pauseParsed.value;
    const perturbSeed = perturbParsed.value;

    const llm = resolveLlmConfig({
      provider: flags.provider,
      model: flags.model,
      baseUrl: flags["base-url"],
    });
    const billworldDir = path.resolve(cwd, flags["billworld-dir"] ?? path.resolve(rootDir, "../billworld"));
    const outputDir = path.resolve(cwd, flags["output-dir"] ?? path.join(rootDir, ".cache/walkthrough-benchmark", `${suite}-${Date.now()}`));
    const recordVideoDir = flags["record-video"] ? path.resolve(cwd, flags["record-video"]) : undefined;
    const visualGuidance = Boolean(flags["visual-guidance"]) || recordVideoDir !== undefined;
    mkdirSync(outputDir, { recursive: true });

    const commonOpts = {
      rootDir,
      billworldDir,
      ...(flags.task ? { taskFilter: flags.task } : {}),
      ...(limit !== undefined ? { limit } : {}),
      llm,
      maxSteps,
      outputDir,
      ...(recordVideoDir ? { recordVideoDir } : {}),
      visualGuidance,
      ...(actionPauseMs !== undefined ? { actionPauseMs } : recordVideoDir ? { actionPauseMs: 450 } : {}),
      ...(perturbSeed !== undefined ? { perturbSeed } : {}),
    };

    const reports: TaskReport[] = [];
    if (suite === "showcase" || suite === "chase" || suite === "senior-portals" || suite === "billworld" || suite === "all") {
      const bwSuite: BenchmarkSuite = suite === "all" ? "senior-portals" : suite;
      reports.push(...await runBillworldTasks({ ...commonOpts, suite: bwSuite }));
    }
    if (suite === "fleet" || suite === "all") {
      reports.push(...await runFleetTasks({ ...commonOpts, suite: "fleet" }));
    }
    if (suite === "live-portals" || suite === "all") {
      reports.push(...await runLivePortals(commonOpts));
    }

    const gallery = recordVideoDir
      ? buildGalleryFromReports({ recordVideoDir, llm, reports, ...(perturbSeed !== undefined ? { perturbSeed } : {}) })
      : undefined;
    const passed = reports.filter((r) => r.passed).length;
    const total = reports.length;
    const usage = aggregateUsage(reports);
    const summary = {
      suite,
      provider: llm.provider,
      model: llm.model,
      ...(perturbSeed !== undefined ? { perturbSeed } : {}),
      total,
      passed,
      failed: total - passed,
      passRate: total === 0 ? 0 : Math.round((passed / total) * 1000) / 10,
      piiLeaks: reports.filter((r) => r.piiLeakDetected).length,
      usage,
      ...(gallery ? { gallery } : {}),
      outputDir,
      reports: reports.map(({ trace: _trace, ...rest }) => rest),
    };
    const reportPath = path.join(outputDir, "report.json");
    writeFileSync(reportPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

    const lines = [
      `Benchmark (${suite}) via ${llm.provider}/${llm.model}: ${passed}/${total} passed (${summary.passRate}%, ${usage.avgPromptPerCall} avg prompt tok/call)`,
      ...reports.map(
        (r) =>
          `  ${r.passed ? "PASS" : "FAIL"} ${r.taskId} [${r.siteId}] (${r.walkthroughStatus}, ${r.steps} steps, ${r.usage.promptTokens}p/${r.usage.completionTokens}c, ${r.latencyMs}ms${r.video ? `, ${r.video.durationSec}s mp4` : ""})${r.error ? ` — ${r.error}` : ""}`,
      ),
      `Report: ${reportPath}`,
      ...(gallery ? [`Gallery: ${gallery.htmlPath}`] : []),
    ];
    const data = { ...summary, reportPath };
    if (total === 0 || passed !== total || summary.piiLeaks > 0) {
      return {
        ok: false,
        message: total === 0 ? "No benchmark tasks matched the filter." : `${total - passed} of ${total} benchmark tasks failed.`,
        data,
      };
    }
    return { ok: true, data, lines };
  },
});
