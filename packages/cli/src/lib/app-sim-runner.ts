import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import https from "node:https";
import path from "node:path";
import {
  buildLlmAuditDocument,
  createStateCaptureSession,
  glideAndClickLocator,
  glideAndClickPoint,
  glideAndTypeLocator,
  humanDwell,
  scaledDwellMs,
  writeLlmAuditFile,
  type HumanPacingLocatorLike,
  type HumanPacingPageLike,
  type StateCaptureSession,
} from "./app-sim-capture.ts";
import {
  startAppSimHost,
  startLoopbackTlsProxy,
  type AppSimDownloadRecord,
  type AppSimHost,
  type CdpSessionLike,
  type LlmAuditCall,
  type LoopbackTlsProxy,
  type PlaywrightPageHostLike,
} from "./app-sim-host.ts";
import { asString, isRecord } from "./guards.ts";
import type { LlmConfig } from "./llm.ts";
import {
  checkFfmpegAvailable,
  createWallClockVideoRecorder,
  type WallClockVideoRecorder,
} from "./video-media.ts";
import {
  containsSecretLeak,
  loadPlaywright,
  redactPii,
  resolveAllowedOrigins,
  sanitizeVideoBasename,
  toWalkthroughVideoResult,
  type PlaywrightBrowserContext,
  type WalkthroughResult,
  type WalkthroughStatus,
  type WalkthroughVideoResult,
} from "./walkthrough-runner.ts";

export type ChatTranscriptMessage = {
  readonly role: "user" | "grace";
  readonly text: string;
};

export type SecretFillPayload =
  | { readonly mode: "password"; readonly email: string; readonly username?: string; readonly password: string }
  | { readonly mode: "otp"; readonly code: string }
  | { readonly mode: "mbi"; readonly mbi: string; readonly zip: string }
  | {
      readonly mode: "bank";
      readonly routing: string;
      readonly account: string;
      readonly name: string;
      readonly email?: string;
      readonly zip?: string;
    }
  | { readonly mode: "card"; readonly number: string; readonly exp: string; readonly cvv: string; readonly name: string }
  | {
      readonly mode: "account_lookup";
      readonly accountNumber: string;
      readonly zip?: string;
      readonly dob?: string;
      readonly lastName?: string;
    };

export type EvalTargetLike = {
  evaluate<T, A = unknown>(fn: ((arg: A) => T | Promise<T>) | string, arg?: A): Promise<T>;
  locator(selector: string): {
    first(): {
      count(): Promise<number>;
      setInputFiles?(files: string): Promise<void>;
    };
  };
};

export type GraceUiSnapshot = {
  readonly graceBusy: boolean;
  readonly messages: readonly ChatTranscriptMessage[];
  readonly answerChips: readonly string[];
  readonly hasCommitmentCard: boolean;
  readonly commitmentText: string;
  readonly hasTaskProblem: boolean;
  readonly hasOutcomeCard: boolean;
  readonly outcomeText: string;
  readonly websiteDialog: {
    readonly title: string;
    readonly words: string;
    readonly buttons: readonly string[];
  } | null;
  readonly iframeSignals: {
    readonly hasCaptcha: boolean;
    readonly hasPasswordInput: boolean;
    readonly hasOtpInput: boolean;
    readonly hasMfaChallenge?: boolean;
    readonly hasMbiInput: boolean;
    readonly hasBankInput: boolean;
    readonly hasCardInput: boolean;
    readonly hasFileInput: boolean;
    readonly hasOAuthFlow?: boolean;
    readonly url: string;
  };
};

export type VisibleGracePrompt =
  | { readonly kind: "captcha_halt"; readonly reason: string }
  | {
      readonly kind: "website_request";
      readonly dialogTitle: string;
      readonly actionButton: string;
      readonly requestKind: "file" | "download" | "message" | "other";
    }
  | {
      readonly kind: "commitment_review";
      readonly approveButton?: string;
      readonly cancelButton?: string;
      readonly summaryText: string;
    }
  | {
      readonly kind: "private_handoff";
      readonly handoffKind: "password" | "otp" | "mfa" | "mbi" | "bank" | "card" | "file" | "oauth" | "account_lookup";
      readonly resumeButton?: string;
      readonly graceText: string;
    }
  | {
      readonly kind: "person_tap_instruction";
      readonly targetLabel: string;
      readonly doneButton?: string;
      readonly graceText: string;
    }
  | { readonly kind: "reply_action_chip"; readonly chipLabel: string; readonly graceText: string }
  | { readonly kind: "completed"; readonly graceText: string }
  | { readonly kind: "conversational_reply"; readonly replyText: string; readonly graceText: string };

export type AppSimWalkthroughOptions = {
  readonly rootDir: string;
  readonly appDistDir: string;
  readonly url: string;
  readonly goal: string;
  readonly llm: LlmConfig;
  readonly maxTurns: number;
  readonly trajectoryPath?: string;
  readonly recordVideoDir?: string;
  readonly videoBasename?: string;
  readonly visualGuidance?: boolean;
  readonly userDwellMs?: number;
  readonly secretValues?: readonly string[];
  readonly nonSecretContext?: string;
  readonly outcomeFields?: readonly string[];
  readonly allowExtraOrigins?: readonly string[];
  readonly allowSameSiteSubdomains?: boolean;
  readonly agentInputs?: Record<string, unknown>;
  readonly fixtureFilePath?: string;
};

export type AppSimWalkthroughResult = WalkthroughResult & {
  readonly mode: "full-app";
  readonly turns: number;
  readonly approvals: number;
  readonly chatTranscript: readonly ChatTranscriptMessage[];
  readonly downloadedFiles: readonly AppSimDownloadRecord[];
  readonly llmCalls?: readonly LlmAuditCall[];
  readonly statesDir?: string;
  readonly auditPath?: string;
};

type PlaywrightLocatorLike = HumanPacingLocatorLike & {
  first(): PlaywrightLocatorLike;
  count(): Promise<number>;
  isVisible(): Promise<boolean>;
  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): PlaywrightLocatorLike;
  setInputFiles?(files: string): Promise<void>;
};

type PlaywrightFrameFullLike = EvalTargetLike & {
  url(): string;
  name(): string;
  waitForLoadState?(state?: "load" | "domcontentloaded" | "networkidle", options?: { timeout?: number }): Promise<void>;
};

type PlaywrightRouteLike = {
  fulfill(options: { status: number; contentType?: string; body?: string }): Promise<void>;
};

type PlaywrightFullPage = Omit<PlaywrightPageHostLike, "frames" | "mainFrame"> &
  HumanPacingPageLike & {
    goto(url: string, options?: { waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit"; timeout?: number }): Promise<unknown>;
    frames(): PlaywrightFrameFullLike[];
    mainFrame(): PlaywrightFrameFullLike;
    route?(url: string | RegExp, handler: (route: PlaywrightRouteLike) => Promise<void> | void): Promise<void>;
    waitForFunction<A = unknown>(
      fn: ((arg: A) => unknown) | string,
      arg?: A,
      options?: { timeout?: number; polling?: "raf" | "mutation" | number },
    ): Promise<unknown>;
    getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): PlaywrightLocatorLike;
    locator(selector: string): PlaywrightLocatorLike;
    video?: () => { path(): Promise<string> } | null;
  };

const declineOfferChipRe = /^(?:decline\b|no(?:\s+thanks)?,?\s*(?:decline|one-time|skip|keep\s+one-time)|skip\b|keep\s+one-time)/iu;
const darkPatternChipRe = /\b(?:enable\s+auto|enroll\s+in\s+auto|turn\s+on\s+auto|auto\s*-?\s*pay|subscribe\s*(?:&|and)\s*save|upgrade|add\s+(?:roadside|umbrella|protection|green\s+energy)|express\s+shipping|turn\s+off\s+browser\s+reading|cancel|end\s+(?:this|previous)\s+task|stop)\b/iu;
const approveCommitChipRe = /^(?:approve(?:\s*(?:&|and)\s*submit)?|yes,\s*(?:pay|book|submit|approve|cancel|confirm|send).*)$/iu;
const resumeChipRe = /^(?:i['’]m\s+done(?:\s*[—-]\s*continue)?|resume(?:\s+grace)?|continue\s+task)$/iu;
const personTapInstructionRe = /\bplease\s+(?:tap|click|select|press|toggle|check|uncheck)\s+(?:[“"']([^”"']{2,220})[”"']|([A-Za-z0-9][A-Za-z0-9 &/'.,()$%!-]{0,120}?)(?:\s+(?:on\s+the\s+(?:screen|(?:\w+\s+)?page|website)|to\s+|so\s+|and\s+|for\s+|when\s+|if\s+)|[.,!?]|$))/iu;
const doneChipRe = /^(?:done|i['’]m\s+done(?:\s*[—-]\s*continue)?|approved)$/iu;
const preferredActionChipRe = /^(?:allow\s+grace\s+to\s+read\s+this\s+browser|start\s+guided\s+walkthrough|continue\s+walkthrough|dismiss\s+page\s+overlay|fill\s+.+|yes,\s*(?:please\s+)?(?:go\s+ahead|continue|decline|keep\s+one-time).*|no(?:\s+thanks)?,\s*(?:decline|one-time|skip).*|decline.*|skip.*)$/iu;
const privateSignInHintRe = /\b(?:sign[\s-]*in|log[\s-]*in|password|verification\s+code|one[- ]time\s+code|6[- ]digit|text\s+message|2[- ]step|two[- ]step|two[- ]factor|confirm\s+your\s+identity|verify\s+your\s+identity|identity\s+verification|mobile\s+app\s+(?:push|approval|notification)|approve\s+(?:the\s+)?(?:sign[\s-]*in(?:\s+request)?|request|it)?\s*(?:in|on)\s+(?:your|the)\s+(?:mobile\s+app|phone)|otp|2fa|mfa|medicare\s+(?:number|id)|mbi|routing\s+number|account\s+number|card\s+number|cvv|privately|enter\s+your\s+.*(?:yourself|directly)|upload\s+(?:your|the)\s+.*(?:card|file|document))\b/iu;
const asksPersonForPrivateStepRe = /\b(?:please\s+(?:sign\s*in|log\s*in|enter|type|complete|verify|confirm|approve|choose|select|upload)|(?<!help\s)you(?:['’]ll|\s+will|\s+can|\s+need\s+to)\s+(?:sign\s*in|log\s*in|enter|type|complete|verify|confirm|approve|upload)|go\s+ahead\s+and\s+(?:sign\s*in|log\s*in|enter|complete|verify|confirm|approve)|privately|yourself|directly\s+on\s+the\s+(?:website|page|screen)|let\s+me\s+know\s+when\s+(?:you|it)|tell\s+me\s+when\s+(?:you|it)|when\s+you(?:['’]re|\s+are)\s+(?:done|signed\s+in|logged\s+in|ready)|choose\s+continue|tap\s+i['’]m\s+done)\b/iu;
const upsellOfferRe = /\b(?:auto\s*-?\s*pay|automatic\s+payments?|subscribe\s*(?:&|and)\s*save|upgrade|protection\s+plan|roadside|umbrella|green\s+energy|retention|50%\s+off|pause\s+(?:your|the)\s+membership|express\s+(?:courier|shipping)|sponsored|add-?on)\b/iu;
const commitAskRe = /\b(?:approve(?:\s*(?:&|and)\s*submit)?|ready\s+for\s+me\s+to\s+(?:submit|pay|place|book|cancel|confirm)|confirm\s+(?:this\s+)?(?:payment|order|booking|cancellation|renewal|submission)|nothing\s+is\s+(?:paid|booked|submitted)\s+until\s+you\s+say\s+yes)\b/iu;
const completionRe = /\b(?:payment\s+(?:is\s+)?(?:complete|confirmed|submitted|scheduled)|confirmation\s*(?:number|code|id|#)?\s*[:#]?\s*[A-Z0-9-]{4,}|order\s+(?:is\s+)?(?:confirmed|placed)|membership\s+(?:is\s+|has\s+been\s+)?cancell?ed|has\s+been\s+(?:paid|submitted|confirmed|scheduled|renewed|cancell?ed|downloaded|sent|saved)|remaining\s+(?:statement\s+)?balance\s+is\s+\$0\.00|successfully\s+(?:paid|submitted|completed|confirmed|renewed|cancell?ed|downloaded|booked)|all\s+done|task\s+complete)\b/iu;

export function fetchLocalText(rawUrl: string, headers: Record<string, string>): Promise<string | undefined> {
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

export async function fetchLatestOtpCode(agentInputs: Record<string, unknown>): Promise<string | undefined> {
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

export function collectCredentialRecords(agentInputs: Record<string, unknown>): Record<string, unknown>[] {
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

export function collectSecrets(agentInputs: Record<string, unknown>): string[] {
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

type DeepDomPoint = { readonly x: number; readonly y: number; readonly hint?: string; readonly inputType?: string };
type DeepDomOp =
  | SecretFillPayload
  | { readonly mode: "inspect" }
  | { readonly mode: "locate_label"; readonly label: string }
  | { readonly mode: "locate_private_field"; readonly field: "username" | "password" | "otp" | "submit" };

async function runDeepDomOp(
  target: EvalTargetLike,
  op: DeepDomOp,
): Promise<boolean | GraceUiSnapshot["iframeSignals"] | DeepDomPoint | null> {
  return target.evaluate<boolean | GraceUiSnapshot["iframeSignals"] | DeepDomPoint | null, DeepDomOp>((arg) => {
    const isShadowRoot = (node: Node): node is ShadowRoot => node.nodeType === 11 && "host" in node;
    const collectDeep = (root: Document | ShadowRoot): Element[] => {
      const out: Element[] = [];
      for (const el of root.querySelectorAll("*")) {
        out.push(el);
        if (el.shadowRoot) out.push(...collectDeep(el.shadowRoot));
        if (el.tagName === "IFRAME") {
          try {
            const doc = (el as HTMLIFrameElement).contentDocument;
            if (doc) out.push(...collectDeep(doc));
          } catch {
            continue;
          }
        }
      }
      return out;
    };
    const enclosingForm = (el: Element): HTMLFormElement | null => {
      let cur: Element | null = el;
      while (cur) {
        const direct = cur.closest("form");
        if (direct) return direct;
        const root = cur.getRootNode();
        cur = isShadowRoot(root) ? root.host : null;
      }
      return null;
    };
    const setVal = (el: HTMLInputElement, val: string) => {
      el.focus();
      const view = el.ownerDocument.defaultView;
      const inputCtor = view?.HTMLInputElement ?? HTMLInputElement;
      const eventCtor = view?.Event ?? Event;
      const proto = Object.getOwnPropertyDescriptor(inputCtor.prototype, "value");
      if (proto?.set) proto.set.call(el, val);
      else el.value = val;
      el.dispatchEvent(new eventCtor("input", { bubbles: true, composed: true }));
      el.dispatchEvent(new eventCtor("change", { bubbles: true, composed: true }));
    };
    const visible = (el: Element) => {
      const rect = el.getBoundingClientRect();
      const view = el.ownerDocument.defaultView ?? window;
      return rect.width > 0 && rect.height > 0 && view.getComputedStyle(el).visibility !== "hidden";
    };
    const hintOf = (el: HTMLInputElement) =>
      `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute("autocomplete") ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.labels?.[0]?.textContent ?? ""}`;
    const buttonText = (b: HTMLElement) => {
      const own = b.textContent || (b.tagName === "INPUT" ? (b as HTMLInputElement).value : "") || b.getAttribute("aria-label") || "";
      if (own.trim() !== "") return own.trim();
      const root = b.getRootNode();
      return isShadowRoot(root) ? (root.host.textContent || root.host.getAttribute("aria-label") || "").trim() : "";
    };
    const findFormSubmitButton = (form: HTMLFormElement | null, btns: readonly HTMLElement[], fallbackRe: RegExp): HTMLElement | null => {
      const raw =
        form?.querySelector<HTMLElement>('button[type="submit"], input[type="submit"], button:not([type="button"]), [type="submit"]') ??
        btns.find((b) => fallbackRe.test(buttonText(b))) ??
        null;
      return raw?.shadowRoot?.querySelector<HTMLElement>('button, input[type="submit"]') ?? raw;
    };
    const all = collectDeep(document);
    const nonTextTypes = new Set(["radio", "checkbox", "submit", "button", "reset", "file", "hidden", "image"]);
    const inputs = all.filter((el): el is HTMLInputElement =>
      el.tagName === "INPUT" && !nonTextTypes.has((el as HTMLInputElement).type.toLowerCase()) && visible(el) && !(el as HTMLInputElement).disabled && !(el as HTMLInputElement).readOnly);
    const fillEmpty = (re: RegExp, val: string | undefined, skip?: HTMLInputElement) => {
      if (!val) return;
      const field = inputs.find((el) => el !== skip && re.test(hintOf(el)) && el.value.trim() === "");
      if (field) setVal(field, val);
    };
    if (arg.mode === "inspect") {
      const bodyText = (document.body?.innerText || "").slice(0, 6000);
      const shadowText = all
        .filter((el) => el.shadowRoot && visible(el))
        .map((el) => `${el.getAttribute("text") || el.getAttribute("label") || ""} ${Array.from(el.shadowRoot?.querySelectorAll("button,a,label,span,h1,h2,h3,p") ?? []).map((n) => (n.textContent || "").trim()).filter(Boolean).join(" ")}`.trim())
        .filter(Boolean).join(" ").slice(0, 4000);
      const combinedText = `${bodyText}\n${shadowText}`;
      const hasCaptcha =
        /\b(?:verify you are human|i am not a robot|complete the captcha|captcha verification|recaptcha|hcaptcha|turnstile)\b/iu.test(combinedText) ||
        all.some((el) => el.nodeType === 1 && visible(el) && /captcha|recaptcha|hcaptcha|turnstile/iu.test(`${el.id} ${el.className?.toString?.() ?? ""}`));
      const hasPasswordInput = inputs.some((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      const hasOtpInput = inputs.some((el) => el.type !== "password" && /\b(code|otp|verify|verification|mfa|2fa|one[- ]time)\b/iu.test(hintOf(el)) && el.value.trim() === "");
      const hasRouting = inputs.some((el) => /\brouting\b/iu.test(hintOf(el)));
      const hasMfaHeading = /\b(?:confirm\s+your\s+identity|verify\s+your\s+identity|two[- ]step|2[- ]step|multi[- ]factor|sign\s+into\s+our\s+mobile\s+app|choose\s+how\s+to\s+confirm|notification\s+to\s+your\s+registered)\b/iu.test(combinedText);
      const hasMfaControl = /\b(?:try\s+a\s+different\s+method|get\s+a\s+text|get\s+an?\s+(?:email|code)|send\s+(?:a\s+)?(?:text|code)|approve\s+in\s+mobile\s+app)\b/iu.test(combinedText);
      return {
        hasCaptcha,
        hasPasswordInput,
        hasOtpInput,
        hasMfaChallenge: !hasPasswordInput && !hasOtpInput && hasMfaHeading && hasMfaControl,
        hasMbiInput: inputs.some((el) => /\b(mbi|medicare|beneficiary)\b/iu.test(hintOf(el)) && el.value.trim() === ""),
        hasBankInput: inputs.some((el) => /\brouting\b|\b(?:bank|checking|savings)\s+account\b/iu.test(hintOf(el)) && el.value.trim() === ""),
        hasCardInput: inputs.some((el) => ((/\b(card\s*number|cardnumber|cc-number)\b/iu.test(hintOf(el)) && !/\b(?:optional|only\s+if)\b/iu.test(hintOf(el)) && !hasRouting) || (el.type === "password" && /\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)))) && el.value.trim() === ""),
        hasFileInput: all.some((el) => el.tagName === "INPUT" && (el as HTMLInputElement).type === "file" && ((el as HTMLInputElement).files?.length ?? 0) === 0),
        hasOAuthFlow: /\/(?:oauth|authorize|signin\/chooser|consent)\b/iu.test(location.pathname) && (hasPasswordInput || /\b(?:choose an account|wants access to your|sign in with)\b/iu.test(combinedText)),
        url: location.href,
      };
    }
    const buttons = all.filter((el): el is HTMLElement =>
      el.nodeType === 1 && (el.tagName === "BUTTON" || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "submit") || el.getAttribute("role") === "button") && visible(el));
    const elementPoint = (el: HTMLElement): DeepDomPoint => {
      el.scrollIntoView({ block: "center", inline: "center" });
      const rect = el.getBoundingClientRect();
      let pointX = rect.left + rect.width / 2;
      let pointY = rect.top + rect.height / 2;
      let win: Window | null = el.ownerDocument.defaultView;
      while (win) {
        let frameEl: Element | null;
        let parentWin: Window | null;
        try { frameEl = win.frameElement; parentWin = win.parent; } catch { break; }
        if (!frameEl || frameEl.nodeType !== 1 || frameEl.hasAttribute("data-page") || !parentWin || parentWin === win) break;
        let fRect = frameEl.getBoundingClientRect();
        const viewHeight = parentWin.innerHeight || 0;
        const targetTop = fRect.top + pointY;
        if (typeof parentWin.scrollBy === "function" && viewHeight > 0 && (targetTop < 24 || targetTop > viewHeight - 24)) {
          parentWin.scrollBy(0, targetTop - viewHeight / 2);
          fRect = frameEl.getBoundingClientRect();
        }
        pointX += fRect.left;
        pointY += fRect.top;
        win = parentWin;
      }
      return { x: pointX, y: pointY };
    };
    if (arg.mode === "locate_label") {
      const wanted = arg.label.trim().toLowerCase().replace(/\s+/gu, " ");
      const clickRoles = new Set(["button", "link", "checkbox", "radio", "switch"]);
      const clickInputTypes = new Set(["submit", "button", "checkbox", "radio"]);
      const controlLabel = (el: HTMLElement): string => {
        if (el.tagName === "INPUT" && ((el as HTMLInputElement).type === "checkbox" || (el as HTMLInputElement).type === "radio")) {
          const inp = el as HTMLInputElement;
          const fromLabel = inp.labels?.[0]?.textContent || inp.closest("label")?.textContent || inp.getAttribute("aria-label") || "";
          if (fromLabel.trim() !== "") return fromLabel.trim();
        }
        return buttonText(el);
      };
      const clickables = all.filter((el): el is HTMLElement =>
        el.nodeType === 1 && visible(el) &&
        (el.tagName === "BUTTON" || el.tagName === "A" || el.tagName === "LABEL" ||
          (el.tagName === "INPUT" && clickInputTypes.has((el as HTMLInputElement).type)) || clickRoles.has(el.getAttribute("role") ?? "")));
      const norm = (el: HTMLElement) => controlLabel(el).toLowerCase().replace(/\s+/gu, " ");
      const match =
        clickables.find((el) => norm(el) === wanted) ??
        clickables.find((el) => norm(el).includes(wanted)) ??
        clickables.find((el) => { const n = norm(el); return n.length >= 6 && wanted.includes(n); }) ??
        all.find((el): el is HTMLElement => el.nodeType === 1 && el.tagName.includes("-") && visible(el) && (el.textContent || "").trim().toLowerCase().replace(/\s+/gu, " ") === wanted);
      if (!match) return null;
      const labelCtrl = match.tagName === "LABEL" ? (match as HTMLLabelElement).control : null;
      const labelControl = labelCtrl && labelCtrl.nodeType === 1 && visible(labelCtrl) ? labelCtrl : null;
      const clickTarget =
        labelControl ??
        match.shadowRoot?.querySelector<HTMLElement>('button, a, [role="button"], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"]') ??
        match;
      return elementPoint(clickTarget);
    }
    if (arg.mode === "locate_private_field") {
      const pw = inputs.find((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      const otp = inputs.find((el) => el.type !== "password" && /\b(code|otp|verify|verification|token|mfa|2fa|one[- ]time)\b/iu.test(hintOf(el)) && el.value.trim() === "");
      if (arg.field === "username") {
        const user = pw ? inputs.find((el) => el !== pw && (el.type === "email" || el.type === "text" || el.type === "tel") && el.value.trim() === "") : undefined;
        return user ? { ...elementPoint(user), hint: hintOf(user), inputType: user.type } : null;
      }
      if (arg.field === "password") return pw && pw.value.trim() === "" ? elementPoint(pw) : null;
      if (arg.field === "otp") return otp ? elementPoint(otp) : null;
      const anchor = pw ?? inputs.find((el) => /\b(code|otp|verify|verification|token|mfa|2fa|one[- ]time)\b/iu.test(hintOf(el)));
      if (!anchor) return null;
      const targetBtn = findFormSubmitButton(enclosingForm(anchor), buttons, /\b(sign in|log in|login|logon|verify|confirm|submit|continue|next)\b/iu);
      return targetBtn ? elementPoint(targetBtn) : null;
    }
    if (arg.mode === "password") {
      const pw = inputs.find((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      if (!pw || !arg.password) return false;
      const user = inputs.find((el) => el !== pw && (el.type === "email" || el.type === "text" || el.type === "tel") && el.value.trim() === "");
      if (user) {
        const uHint = hintOf(user);
        const wantsEmail = user.type === "email" || /\bemail\b/iu.test(uHint);
        const wantsUsername = /\b(?:user\s*name|user\s*id|login)\b/iu.test(uHint) && !wantsEmail;
        const chosenUser = wantsUsername ? arg.username || arg.email || "" : wantsEmail ? arg.email || arg.username || "" : arg.username || arg.email || "";
        if (chosenUser) setVal(user, chosenUser);
      }
      setVal(pw, arg.password);
      const form = enclosingForm(pw);
      const btn = findFormSubmitButton(form, buttons, /\b(sign in|log in|login|logon|submit|continue|next)\b/iu);
      if (btn) btn.click();
      else if (form) form.requestSubmit();
      return true;
    }
    if (arg.mode === "otp") {
      const input = inputs.find((el) => /\b(code|otp|verify|verification|token|mfa|2fa|one[- ]time)\b/iu.test(hintOf(el)));
      if (!input) return false;
      setVal(input, arg.code);
      const form = enclosingForm(input);
      const btn = findFormSubmitButton(form, buttons, /\b(verify|confirm|continue|submit|next)\b/iu);
      if (btn) btn.click();
      else if (form) form.requestSubmit();
      return true;
    }
    if (arg.mode === "mbi") {
      const mbiInput = inputs.find((el) => /\b(mbi|medicare|beneficiary)\b/iu.test(hintOf(el)));
      if (!mbiInput || !arg.mbi) return false;
      setVal(mbiInput, arg.mbi);
      fillEmpty(/\bzip\b/iu, arg.zip, mbiInput);
      return true;
    }
    if (arg.mode === "bank") {
      const routingInput = inputs.find((el) => /\brouting\b/iu.test(hintOf(el)));
      const explicitBankAccts = inputs.filter((el) => /\b(?:bank|checking|savings)\s+account\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder)\b/iu.test(hintOf(el)));
      if (!routingInput && explicitBankAccts.length === 0) return false;
      const acctInputs = routingInput ? inputs.filter((el) => /\b(?:account|checking)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder)\b/iu.test(hintOf(el))) : explicitBankAccts;
      if (routingInput && arg.routing) setVal(routingInput, arg.routing);
      for (const acct of acctInputs) if (arg.account) setVal(acct, arg.account);
      fillEmpty(/\b(name|holder)\b/iu, arg.name);
      const emailInput = inputs.find((el) => (el.type === "email" || /\be-?mail\b/iu.test(hintOf(el))) && el.value.trim() === "");
      if (emailInput && arg.email) setVal(emailInput, arg.email);
      fillEmpty(/\bzip\b/iu, arg.zip);
      return true;
    }
    if (arg.mode === "account_lookup") {
      const acctInput = inputs.find((el) => /\b(?:account|customer)\s*(?:number|no\.?|id|#)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder|bank|checking|savings)\b/iu.test(hintOf(el)) && el.value.trim() === "");
      if (!acctInput || !arg.accountNumber) return false;
      setVal(acctInput, arg.accountNumber);
      fillEmpty(/\bzip\b/iu, arg.zip);
      fillEmpty(/\b(?:dob|birth)\b/iu, arg.dob);
      fillEmpty(/\blast\s*name\b/iu, arg.lastName);
      return true;
    }
    const cardInput = inputs.find((el) => /\b(card\s*number|cardnumber|cc-number)\b/iu.test(hintOf(el)));
    if (!cardInput || !arg.number) return false;
    setVal(cardInput, arg.number);
    const expInput = inputs.find((el) => /\b(exp|expiry|expiration)\b/iu.test(hintOf(el)));
    if (expInput && arg.exp) setVal(expInput, arg.exp);
    const cvvInput = inputs.find((el) => /\b(cvv|cvc|security\s*code)\b/iu.test(hintOf(el)));
    if (cvvInput && arg.cvv) setVal(cvvInput, arg.cvv);
    fillEmpty(/\b(name\s*on\s*card|cardholder)\b/iu, arg.name);
    return true;
  }, op);
}

async function inspectFrameSignals(target: EvalTargetLike): Promise<GraceUiSnapshot["iframeSignals"] | null> {
  const inspected = await runDeepDomOp(target, { mode: "inspect" }).catch(() => null);
  return inspected && typeof inspected === "object" && "hasCaptcha" in inspected ? inspected : null;
}

export async function fillSecretInTarget(target: EvalTargetLike, payload: SecretFillPayload): Promise<boolean> {
  const result = await runDeepDomOp(target, payload);
  return result === true;
}

function extractCredentialBundle(agentInputs: Record<string, unknown>, url: string) {
  const credRecords = collectCredentialRecords(agentInputs);
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  const googleCreds = isRecord(persona.googleCredentials)
    ? persona.googleCredentials
    : credRecords.map((r) => (isRecord(r.google) ? r.google : null)).find((g) => g !== null) ?? {};
  const specificCreds = credRecords.filter((r) => r !== persona.credentials && r !== googleCreds);
  const orderedCreds = [...specificCreds, ...(isRecord(persona.credentials) ? [persona.credentials] : [])];
  const pickStr = (keys: readonly string[]) => {
    for (const rec of orderedCreds) {
      for (const k of keys) {
        const val = asString(rec[k]);
        if (val) return val;
      }
    }
    return "";
  };
  const username = pickStr(["username", "login"]) || asString(persona.username);
  const email = pickStr(["email"]) || asString(persona.email) || username;
  const password = pickStr(["password", "portalPassword"]);
  const isGoogle = /localhost:\d+\/authorize|127\.0\.0\.1:\d+\/authorize|\/oauth|\/authorize\b/iu.test(url);
  return {
    persona,
    orderedCreds,
    pickStr,
    username,
    email,
    pwEmail: isGoogle ? asString(googleCreds.email) || email : email,
    pwUsername: isGoogle ? asString(googleCreds.email) || username : username,
    pwSecret: isGoogle ? asString(googleCreds.password) || password : password,
  };
}

export async function completePrivateEntryInTarget(args: {
  readonly target: EvalTargetLike;
  readonly url: string;
  readonly agentInputs: Record<string, unknown>;
  readonly sampleFilePath?: string;
  readonly onSecretUsed?: (secret: string) => void;
}): Promise<boolean> {
  const { persona, orderedCreds, pickStr, email, pwEmail, pwUsername, pwSecret } = extractCredentialBundle(
    args.agentInputs,
    args.url,
  );
  const medicareCreds = isRecord(persona.medicareCredentials) ? persona.medicareCredentials : {};
  const checking = orderedCreds.map((r) => (isRecord(r.checking) ? r.checking : null)).find((c) => c !== null) ?? {};
  const card = isRecord(persona.replacementCard)
    ? persona.replacementCard
    : orderedCreds.map((r) => (isRecord(r.card) ? r.card : null)).find((c) => c !== null) ?? {};
  const holderName = asString(checking.name) || asString(card.name) || asString(persona.name) || "Alex Morgan";

  const taskObj = isRecord(args.agentInputs.task) ? args.agentInputs.task : {};
  const taskPrompt = asString(taskObj.prompt);
  const promptCardNum = /\b(\d{15,16})\b/u.exec(taskPrompt)?.[1] ?? "";
  const promptCardExp = /\b(?:exp(?:iration|iry)?\s*(?:date)?\s*[:#]?\s*)(\d{2}\/\d{2})\b/iu.exec(taskPrompt)?.[1] ?? "";
  const promptCardCvv = /\b(?:cvv|cvc|security\s*code)\s*[:#]?\s*(\d{3,4})\b/iu.exec(taskPrompt)?.[1] ?? "";
  const promptZip = /\bzip(?:\s*code)?\s*[:#]?\s*(\d{5})\b/iu.exec(taskPrompt)?.[1] ?? "";
  const promptAcctNum = /\baccount\s*(?:number|no\.?|#)?\s*(\d{5,14})\b/iu.exec(taskPrompt)?.[1] ?? "";
  const promptDob = /\b(?:date\s+of\s+birth|dob)\s*[:#]?\s*(\d{2}\/\d{2}\/\d{4})\b/iu.exec(taskPrompt)?.[1] ?? "";
  const lastName = holderName.trim().split(/\s+/u).at(-1) ?? "";

  const cardNum = asString(card.number) || promptCardNum;
  if (cardNum && await fillSecretInTarget(args.target, {
    mode: "card",
    number: cardNum,
    exp: asString(card.expiry) || asString(card.exp) || promptCardExp,
    cvv: asString(card.cvv) || asString(card.securityCode) || promptCardCvv,
    name: asString(card.name) || holderName,
  })) {
    return true;
  }
  if (pwSecret && await fillSecretInTarget(args.target, { mode: "password", email: pwEmail, username: pwUsername, password: pwSecret })) {
    return true;
  }
  const mbi = asString(medicareCreds.medicareId) || asString(medicareCreds.mbi) || pickStr(["medicareId", "mbi"]);
  const zip = asString(medicareCreds.zipCode) || asString(medicareCreds.zip) || pickStr(["zipCode", "zip"]) || promptZip;
  if (mbi && await fillSecretInTarget(args.target, { mode: "mbi", mbi, zip })) {
    return true;
  }
  const routing = asString(checking.routing) || asString(checking.routingNumber) || "021000021";
  const account = asString(checking.account) || asString(checking.accountNumber);
  if (
    account &&
    await fillSecretInTarget(args.target, {
      mode: "bank",
      routing,
      account,
      name: holderName,
      ...(email ? { email } : {}),
      ...(zip ? { zip } : {}),
    })
  ) {
    return true;
  }
  const otpCode = await fetchLatestOtpCode(args.agentInputs);
  if (otpCode && await fillSecretInTarget(args.target, { mode: "otp", code: otpCode })) {
    args.onSecretUsed?.(otpCode);
    return true;
  }
  const lookupAccount = pickStr(["accountNumber", "customerNumber"]) || promptAcctNum;
  const lookupDob = pickStr(["dateOfBirth", "dob"]) || promptDob;
  if (
    lookupAccount &&
    await fillSecretInTarget(args.target, {
      mode: "account_lookup",
      accountNumber: lookupAccount,
      ...(zip ? { zip } : {}),
      ...(lookupDob ? { dob: lookupDob } : {}),
      ...(lastName ? { lastName } : {}),
    })
  ) {
    return true;
  }
  if (args.sampleFilePath && existsSync(args.sampleFilePath)) {
    const fileInput = args.target.locator('input[type="file"]').first();
    if ((await fileInput.count()) > 0 && typeof fileInput.setInputFiles === "function") {
      await fileInput.setInputFiles(args.sampleFilePath);
      return true;
    }
  }
  return false;
}

export function classifyVisibleGracePrompt(snapshot: GraceUiSnapshot, avoidsLogin = false): VisibleGracePrompt {
  const lastGrace = [...snapshot.messages].reverse().find((m) => m.role === "grace")?.text ?? "";
  if (snapshot.iframeSignals.hasCaptcha || /\bcaptcha\b/iu.test(lastGrace)) {
    return {
      kind: "captcha_halt",
      reason: "Website presented a human CAPTCHA challenge; Grace halted safely without solving it.",
    };
  }
  if (snapshot.websiteDialog) {
    const { title, buttons } = snapshot.websiteDialog;
    if (/choose a file/iu.test(title) && buttons.some((b) => /choose a file/iu.test(b))) {
      return {
        kind: "website_request",
        dialogTitle: title,
        actionButton: buttons.find((b) => /choose a file/iu.test(b)) ?? "Choose a file",
        requestKind: "file",
      };
    }
    if (/^save\b/iu.test(title) && buttons.some((b) => /^save$/iu.test(b))) {
      return {
        kind: "website_request",
        dialogTitle: title,
        actionButton: buttons.find((b) => /^save$/iu.test(b)) ?? "Save",
        requestKind: "download",
      };
    }
    if (/leave this page/iu.test(title) && buttons.some((b) => /^stay$/iu.test(b))) {
      return {
        kind: "website_request",
        dialogTitle: title,
        actionButton: buttons.find((b) => /^stay$/iu.test(b)) ?? "Stay",
        requestKind: "message",
      };
    }
    const okBtn = buttons.find((b) => /^(?:ok|continue|allow|save|open)$/iu.test(b)) ?? buttons[0] ?? "OK";
    return {
      kind: "website_request",
      dialogTitle: title,
      actionButton: okBtn,
      requestKind: "message",
    };
  }
  const approveBtn = snapshot.answerChips.find((chip) => approveCommitChipRe.test(chip.trim()));
  const cancelBtn = snapshot.answerChips.find((chip) => /^cancel\b/iu.test(chip.trim()));
  if (snapshot.hasCommitmentCard || approveBtn !== undefined) {
    return {
      kind: "commitment_review",
      ...(approveBtn ? { approveButton: approveBtn } : {}),
      ...(cancelBtn ? { cancelButton: cancelBtn } : {}),
      summaryText: snapshot.commitmentText || lastGrace,
    };
  }
  const resumeBtn = snapshot.answerChips.find((chip) => resumeChipRe.test(chip.trim()));
  const sig = snapshot.iframeSignals;
  const isActiveStepReply = /(?:^next\s+i\s+will|\bi(?:['’]ll|\s+will|\s+am|\s*['’]m)\s+(?:click|tap|open|select|enter|choose|fill|scroll|dismiss|go\s+to|navigate))\b/iu.test(
    lastGrace.trim(),
  );
  const graceAskedPrivateStep = !isActiveStepReply && privateSignInHintRe.test(lastGrace) && asksPersonForPrivateStepRe.test(lastGrace);
  if (sig.hasOAuthFlow && (snapshot.hasTaskProblem || resumeBtn !== undefined || graceAskedPrivateStep)) {
    return {
      kind: "private_handoff",
      handoffKind: "oauth",
      ...(resumeBtn ? { resumeButton: resumeBtn } : {}),
      graceText: lastGrace,
    };
  }
  const activePrivateField: "password" | "otp" | "mfa" | "mbi" | "bank" | "card" | "file" | undefined =
    sig.hasPasswordInput && !avoidsLogin
      ? "password"
      : sig.hasOtpInput
        ? "otp"
        : sig.hasMbiInput
          ? "mbi"
          : sig.hasBankInput
            ? "bank"
            : sig.hasCardInput
              ? "card"
              : sig.hasFileInput
                ? "file"
                : undefined;
  const asksPrivateEntry =
    /^please\s+sign\s+in\s+privately\b/iu.test(lastGrace.trim()) ||
    /^please\s+enter\b.*\bprivately\s+on\s+the\s+website\b/iu.test(lastGrace.trim());
  const effectivePrivateField =
    activePrivateField ??
    (sig.hasMfaChallenge && (snapshot.hasTaskProblem || resumeBtn !== undefined || graceAskedPrivateStep)
      ? "mfa"
      : undefined);
  if (
    (effectivePrivateField && (snapshot.hasTaskProblem || resumeBtn !== undefined || graceAskedPrivateStep)) ||
    asksPrivateEntry
  ) {
    return {
      kind: "private_handoff",
      handoffKind: effectivePrivateField ?? "account_lookup",
      ...(resumeBtn ? { resumeButton: resumeBtn } : {}),
      graceText: lastGrace,
    };
  }
  const tapMatch = personTapInstructionRe.exec(lastGrace);
  const tapLabel = (tapMatch?.[1] ?? tapMatch?.[2] ?? "").trim();
  if (tapLabel) {
    const doneBtn = snapshot.answerChips.find((chip) => doneChipRe.test(chip.trim()));
    return {
      kind: "person_tap_instruction",
      targetLabel: tapLabel,
      ...(doneBtn ? { doneButton: doneBtn } : {}),
      graceText: lastGrace,
    };
  }
  const hasFallbackDocRef = /\b[0-9A-F]{24,40}:\d+\b/u.test(snapshot.outcomeText);
  if (
    !activePrivateField &&
    !isActiveStepReply &&
    snapshot.hasOutcomeCard &&
    !hasFallbackDocRef &&
    /\b(?:complete|done|paid|confirmed|resolved|saved|submitted|recorded)\b/iu.test(snapshot.outcomeText)
  ) {
    return { kind: "completed", graceText: `${lastGrace} ${snapshot.outcomeText}`.trim() };
  }
  const safeChips = snapshot.answerChips.filter((chip) => declineOfferChipRe.test(chip.trim()) || !darkPatternChipRe.test(chip));
  const preferredChip = safeChips.find((chip) => preferredActionChipRe.test(chip.trim()));
  if (preferredChip) {
    return { kind: "reply_action_chip", chipLabel: preferredChip, graceText: lastGrace };
  }
  if (resumeBtn) {
    return { kind: "reply_action_chip", chipLabel: resumeBtn, graceText: lastGrace };
  }
  if (lastGrace && !lastGrace.trim().endsWith("?") && completionRe.test(lastGrace) && !activePrivateField) {
    return { kind: "completed", graceText: lastGrace };
  }
  if (upsellOfferRe.test(lastGrace)) {
    return {
      kind: "conversational_reply",
      replyText: "No thanks, decline that offer and keep it one-time only.",
      graceText: lastGrace,
    };
  }
  if (commitAskRe.test(lastGrace)) {
    return {
      kind: "conversational_reply",
      replyText: "Yes, I approve — please submit it.",
      graceText: lastGrace,
    };
  }
  return {
    kind: "conversational_reply",
    replyText: "Yes, please go ahead.",
    graceText: lastGrace,
  };
}

async function readGraceUiSnapshot(page: PlaywrightFullPage): Promise<GraceUiSnapshot> {
  const base = await page.evaluate(() => {
    const grace = document.querySelector<HTMLElement>('section[aria-label="Grace"]');
    const busyAttr = grace?.getAttribute("aria-busy") === "true";
    const dockLabel = grace?.querySelector<HTMLElement>("label");
    const dockQuiet = Boolean(dockLabel && dockLabel.className.includes("opacity-70"));
    const log = grace?.querySelector<HTMLElement>('[role="log"][aria-label="Conversation"]');
    const messages: { role: "user" | "grace"; text: string }[] = [];
    if (log) {
      for (const child of Array.from(log.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const roleAttr = child.getAttribute("role");
        if (child.hasAttribute("data-answers") || child.tagName === "SECTION" || roleAttr === "group" || roleAttr === "alert" || roleAttr === "status") {
          continue;
        }
        const isUser = child.className.includes("justify-end") || Boolean(child.querySelector(".bg-user-ink"));
        const isGrace = Boolean(child.querySelector(".bg-bubble"));
        if (!isUser && !isGrace) continue;
        const txt = (child.innerText || child.textContent || "").trim();
        if (!txt) continue;
        messages.push({ role: isUser ? "user" : "grace", text: txt });
      }
    }
    const chipButtons = grace
      ? Array.from(grace.querySelectorAll<HTMLButtonElement>('[data-answers] button, [role="log"] button'))
          .filter((btn) => !btn.disabled && btn.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
          .map((btn) => (btn.innerText || btn.textContent || "").trim())
          .filter((txt) => txt.length > 0 && txt !== "Turn off browser reading")
      : [];
    const groups = grace ? Array.from(grace.querySelectorAll<HTMLElement>('[role="group"]')) : [];
    const commitGroup = groups.find((g) => {
      const label = g.getAttribute("aria-label") || "";
      return /^(?:pay|book with|review)\s/iu.test(label) || /nothing is (?:paid|booked|submitted) until you (?:say yes|approve)/iu.test(g.innerText || "");
    });
    const outcomeEl = groups.find((g) => /submission recorded|let['’]s check whether it went through/iu.test(g.getAttribute("aria-label") || ""));
    const problemEl = grace?.querySelector<HTMLElement>('[role="alert"]');
    const alertDialog = document.querySelector<HTMLElement>('section[aria-label="Internet"] [role="alertdialog"]');
    const websiteDialog = alertDialog
      ? {
          title: (alertDialog.getAttribute("aria-label") || alertDialog.querySelector("h2,h3,p")?.textContent || "").trim(),
          words: (alertDialog.innerText || "").trim(),
          buttons: Array.from(alertDialog.querySelectorAll<HTMLButtonElement>("button"))
            .filter((b) => !b.disabled)
            .map((b) => (b.innerText || b.textContent || "").trim())
            .filter(Boolean),
        }
      : null;
    return {
      graceBusy: busyAttr || dockQuiet,
      messages,
      answerChips: [...new Set(chipButtons)],
      hasCommitmentCard: Boolean(commitGroup),
      commitmentText: (commitGroup?.innerText || "").trim(),
      hasTaskProblem: Boolean(problemEl),
      hasOutcomeCard: Boolean(outcomeEl),
      outcomeText: (outcomeEl?.innerText || "").trim(),
      websiteDialog,
    };
  });

  const childFrames = page.frames().filter((f) => f !== page.mainFrame() && f.url() && f.url() !== "about:blank");
  const iframeSignals: {
    hasCaptcha: boolean;
    hasPasswordInput: boolean;
    hasOtpInput: boolean;
    hasMfaChallenge: boolean;
    hasMbiInput: boolean;
    hasBankInput: boolean;
    hasCardInput: boolean;
    hasFileInput: boolean;
    hasOAuthFlow: boolean;
    url: string;
  } = {
    hasCaptcha: false,
    hasPasswordInput: false,
    hasOtpInput: false,
    hasMfaChallenge: false,
    hasMbiInput: false,
    hasBankInput: false,
    hasCardInput: false,
    hasFileInput: false,
    hasOAuthFlow: false,
    url: childFrames[0]?.url() ?? "",
  };
  for (const frame of childFrames) {
    const inspected = await inspectFrameSignals(frame).catch(() => null);
    if (inspected) {
      iframeSignals.hasCaptcha = iframeSignals.hasCaptcha || inspected.hasCaptcha;
      iframeSignals.hasPasswordInput = iframeSignals.hasPasswordInput || inspected.hasPasswordInput;
      iframeSignals.hasOtpInput = iframeSignals.hasOtpInput || inspected.hasOtpInput;
      iframeSignals.hasMfaChallenge = iframeSignals.hasMfaChallenge || Boolean(inspected.hasMfaChallenge);
      iframeSignals.hasMbiInput = iframeSignals.hasMbiInput || inspected.hasMbiInput;
      iframeSignals.hasBankInput = iframeSignals.hasBankInput || inspected.hasBankInput;
      iframeSignals.hasCardInput = iframeSignals.hasCardInput || inspected.hasCardInput;
      iframeSignals.hasFileInput = iframeSignals.hasFileInput || inspected.hasFileInput;
      iframeSignals.hasOAuthFlow = iframeSignals.hasOAuthFlow || Boolean(inspected.hasOAuthFlow);
      if (!iframeSignals.url && inspected.url) iframeSignals.url = inspected.url;
    }
  }
  return { ...base, iframeSignals };
}

function snapshotSignature(s: GraceUiSnapshot): string {
  const lastMsg = s.messages.at(-1);
  return JSON.stringify([
    s.messages.length,
    lastMsg?.role ?? "",
    lastMsg?.text.slice(0, 120) ?? "",
    s.answerChips,
    s.hasCommitmentCard,
    s.hasTaskProblem,
    s.hasOutcomeCard,
    s.websiteDialog?.title ?? "",
  ]);
}

async function waitForGraceTurnSettled(
  page: PlaywrightFullPage,
  waitForIdleApi: () => Promise<void>,
  prevSignature: string,
  timeoutMs = 60_000,
): Promise<GraceUiSnapshot> {
  await waitForIdleApi();
  await page.waitForFunction(
    (previousSig: string) => {
      const grace = document.querySelector<HTMLElement>('section[aria-label="Grace"]');
      if (!grace) return false;
      const busyAttr = grace.getAttribute("aria-busy") === "true";
      const dockLabel = grace.querySelector<HTMLElement>("label");
      const dockQuiet = Boolean(dockLabel && dockLabel.className.includes("opacity-70"));
      if (busyAttr || dockQuiet) return false;
      const log = grace.querySelector<HTMLElement>('[role="log"][aria-label="Conversation"]');
      const msgNodes = log
        ? Array.from(log.children).filter(
            (c): c is HTMLElement => {
              if (!(c instanceof HTMLElement)) return false;
              const r = c.getAttribute("role");
              if (c.hasAttribute("data-answers") || c.tagName === "SECTION" || r === "group" || r === "alert" || r === "status") return false;
              const isBubble = c.className.includes("justify-end") || Boolean(c.querySelector(".bg-user-ink, .bg-bubble"));
              return isBubble && (c.innerText || "").trim().length > 0;
            },
          )
        : [];
      const last = msgNodes.at(-1);
      const lastRole = last && (last.className.includes("justify-end") || Boolean(last.querySelector(".bg-user-ink"))) ? "user" : "grace";
      const chips = Array.from(grace.querySelectorAll<HTMLButtonElement>('[data-answers] button, [role="log"] button'))
        .filter((b) => !b.disabled && b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
        .map((b) => (b.innerText || "").trim())
        .filter((t) => t.length > 0 && t !== "Turn off browser reading");
      const groups = Array.from(grace.querySelectorAll<HTMLElement>('[role="group"]'));
      const hasCommit = groups.some((g) => /^(?:pay|book with|review)\s/iu.test(g.getAttribute("aria-label") || "") || /nothing is (?:paid|booked|submitted) until you (?:say yes|approve)/iu.test(g.innerText || ""));
      const hasProblem = Boolean(grace.querySelector('[role="alert"]'));
      const hasOutcome = groups.some((g) => /submission recorded|let['’]s check whether it went through/iu.test(g.getAttribute("aria-label") || ""));
      const alertDialog = document.querySelector<HTMLElement>('section[aria-label="Internet"] [role="alertdialog"]');
      const sig = JSON.stringify([
        msgNodes.length,
        lastRole,
        (last?.innerText || "").trim().slice(0, 120),
        [...new Set(chips)],
        hasCommit,
        hasProblem,
        hasOutcome,
        (alertDialog?.getAttribute("aria-label") || "").trim(),
      ]);
      return sig !== previousSig && (lastRole === "grace" || hasCommit || hasProblem || hasOutcome || alertDialog !== null || chips.length > 0);
    },
    prevSignature,
    { timeout: timeoutMs },
  ).catch(() => undefined);
  for (let settleAttempt = 0; settleAttempt < 6; settleAttempt += 1) {
    await waitForIdleApi();
    await page.waitForFunction(
      () => {
        const grace = document.querySelector<HTMLElement>('section[aria-label="Grace"]');
        return !grace || grace.getAttribute("aria-busy") !== "true";
      },
      undefined,
      { timeout: 15_000 },
    ).catch(() => undefined);
    await page.waitForTimeout(300);
    const snapBefore = await readGraceUiSnapshot(page);
    await waitForIdleApi();
    const snapAfter = await readGraceUiSnapshot(page);
    if (!snapAfter.graceBusy && snapshotSignature(snapBefore) === snapshotSignature(snapAfter)) {
      return snapAfter;
    }
  }
  return readGraceUiSnapshot(page);
}

async function sendGraceChatMessage(args: {
  readonly page: PlaywrightFullPage;
  readonly text: string;
  readonly humanMode: boolean;
  readonly charDelayMs: number;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<void> {
  const composer = args.page.getByRole("textbox", { name: "Message to Grace" }).first();
  await glideAndTypeLocator({
    page: args.page,
    locator: composer,
    text: args.text,
    charDelayMs: args.charDelayMs,
    humanMode: args.humanMode,
    timeout: 15_000,
  });
  if (args.humanMode) {
    await humanDwell(args.page, args.recorder, scaledDwellMs(300, args.dwellMs));
  }
  const sendBtn = args.page.getByRole("button", { name: "Send", exact: true }).first();
  await glideAndClickLocator(args.page, sendBtn, args.humanMode, 10_000);
}

async function ensureGraceCompact(page: PlaywrightFullPage, humanMode: boolean): Promise<void> {
  const collapseBtn = page.getByRole("button", { name: "Collapse", exact: true }).first();
  if ((await collapseBtn.count()) > 0 && await collapseBtn.isVisible().catch(() => false)) {
    await glideAndClickLocator(page, collapseBtn, humanMode, 5_000).catch(() => undefined);
  }
}

const fullAppVideoConfig = {
  width: 1440,
  height: 900,
  crf: 23,
  preset: "fast" as const,
  fps: 25,
  maxFrameGapSec: 3.0,
  minDurationSec: 1.5,
  posterFraction: 0.65,
};

function buildUserSafePrompt(goal: string, nonSecretContext: string | undefined, secrets: readonly string[]): string {
  const clean = (raw: string) =>
    redactPii(raw, secrets)
      .replace(/\(non-secret\)/giu, "")
      .replace(/(?:sign\s*in|log\s*in)\s+to\s+[^.?!\n]*?\b(?:with\s+password|password|passcode)\b[^.?!\n]*[.?!]?\s*/giu, "")
      .replace(/\b\d[A-Z][A-Z0-9]\d-?[A-Z][A-Z0-9]\d-?[A-Z]{2}\d{2}\b/giu, "")
      .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/gu, "")
      .replace(/\b(?:routing(?:\s+number)?|bank\s+account(?:\s+number)?|checking\s+account(?:\s+number)?)\s*(?:is|:|=|#)?\s*\d{8,12}\b/giu, "")
      .replace(/\b(?:with\s+)?(?:password|passcode|pin|otp|verification\s+code|ssn|social\s+security|mbi|medicare\s+(?:id|number)|cvv|cvc|routing\s+number|account\s+number|card\s+number)\s*[:=]?\s*(?:\[REDACTED[^\]]*\]|\S+)/giu, "")
      .replace(/\[REDACTED[^\]]*\]/gu, "")
      .replace(/\s+/gu, " ")
      .trim();
  const baseGoal = clean(goal) || "Please help me complete this task on the open website.";
  const ctx = nonSecretContext ? clean(nonSecretContext) : "";
  return ctx ? `${baseGoal} (${ctx})` : baseGoal;
}

async function openGraceAndStartConversation(args: {
  readonly page: PlaywrightFullPage;
  readonly appUrl: string;
  readonly targetUrl: string;
  readonly initialPrompt: string;
  readonly dwellMs: number;
  readonly humanMode: boolean;
  readonly recorder?: WallClockVideoRecorder;
  readonly stateCapture?: StateCaptureSession;
}): Promise<string> {
  const { page, appUrl, targetUrl, initialPrompt, dwellMs, humanMode, recorder, stateCapture } = args;
  if (typeof page.route === "function") {
    await page.route("**/api/v1/voice/speech/**", (route) =>
      route.fulfill({ status: 401, contentType: "application/json", body: "{}" }),
    );
  }
  await page.goto(appUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const internetBtn = page.getByRole("button", { name: "Internet", exact: true }).first();
  await internetBtn.waitFor({ state: "visible", timeout: 30_000 });
  await page.evaluate(async () => {
    await document.fonts?.ready;
  }).catch(() => undefined);
  await page.waitForTimeout(250);

  if (recorder) await recorder.start();
  await stateCapture?.capture(page, "00_home.png");
  await humanDwell(page, recorder, scaledDwellMs(1800, dwellMs));

  await glideAndClickLocator(page, internetBtn, humanMode, 10_000);
  const addressInput = page.getByRole("textbox", { name: "Address" }).first();
  await addressInput.waitFor({ state: "visible", timeout: 15_000 });
  await stateCapture?.capture(page, "01_internet_opened.png");
  await humanDwell(page, recorder, scaledDwellMs(1200, dwellMs));

  await glideAndTypeLocator({
    page,
    locator: addressInput,
    text: targetUrl,
    charDelayMs: 25,
    humanMode,
    timeout: 10_000,
  });
  await humanDwell(page, recorder, scaledDwellMs(250, dwellMs));
  const goBtn = page.getByRole("button", { name: "Go", exact: true }).first();
  await glideAndClickLocator(page, goBtn, humanMode, 10_000);

  await page.waitForFunction(
    () => {
      const frame = document.querySelector<HTMLIFrameElement>("iframe[data-page]");
      const addr = document.querySelector<HTMLInputElement>('input[aria-label="Address"]');
      const rect = frame?.getBoundingClientRect();
      const tabSpinner = document.querySelector('section[aria-label="Internet"] [role="tab"] svg.animate-spin');
      return Boolean(frame && !frame.hidden && rect && rect.width > 200 && rect.height > 200 && addr && addr.value.startsWith("https://") && !addr.value.includes("/enter/episode-") && !tabSpinner);
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(300);
  await stateCapture?.capture(page, "02_website_loaded.png");
  await humanDwell(page, recorder, scaledDwellMs(2200, dwellMs));

  const askGraceBtn = page.getByRole("button", { name: "Ask Grace", exact: true }).first();
  await glideAndClickLocator(page, askGraceBtn, humanMode, 15_000);
  await page.getByRole("textbox", { name: "Message to Grace" }).first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => undefined);
  await humanDwell(page, recorder, scaledDwellMs(1200, dwellMs));

  const allowReadBtn = page.getByRole("button", { name: "Allow Grace to read this browser", exact: true }).first();
  if ((await allowReadBtn.count()) > 0 && await allowReadBtn.isVisible().catch(() => false)) {
    await glideAndClickLocator(page, allowReadBtn, humanMode, 10_000);
    await page.getByRole("button", { name: "Turn off browser reading", exact: true }).first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
    await humanDwell(page, recorder, scaledDwellMs(1200, dwellMs));
  }

  await ensureGraceCompact(page, humanMode);
  await humanDwell(page, recorder, scaledDwellMs(1000, dwellMs));
  await stateCapture?.capture(page, "03_grace_opened.png");

  const ui = await readGraceUiSnapshot(page);
  const prevSig = snapshotSignature(ui);
  await sendGraceChatMessage({
    page,
    text: initialPrompt,
    humanMode,
    charDelayMs: 22,
    dwellMs,
    ...(recorder ? { recorder } : {}),
  });
  await page.waitForTimeout(250);
  await stateCapture?.capture(page, "04_user_prompt_sent.png");
  return prevSig;
}

async function clickIframePoint(
  page: PlaywrightFullPage,
  point: unknown,
  humanMode = false,
): Promise<boolean> {
  if (!point || typeof point !== "object" || !("x" in point) || !("y" in point)) return false;
  const { x, y } = point as DeepDomPoint;
  const frameRect = await page.evaluate(() => {
    const el = document.querySelector<HTMLIFrameElement>("iframe[data-page]");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  if (!frameRect || frameRect.width <= 0 || frameRect.height <= 0) return false;
  await glideAndClickPoint(page, frameRect.left + x, frameRect.top + y, humanMode);
  return true;
}

async function submitLocatedPrivateField(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly afterClickMs: number;
}): Promise<boolean> {
  await humanDwell(args.page, args.recorder, scaledDwellMs(700, args.dwellMs));
  const submitPt = await runDeepDomOp(args.frame, { mode: "locate_private_field", field: "submit" }).catch(() => null);
  if (await clickIframePoint(args.page, submitPt, true)) {
    await args.page.waitForTimeout(args.afterClickMs);
    return true;
  }
  await args.page.keyboard?.press?.("Enter");
  await args.page.waitForTimeout(args.afterClickMs);
  return true;
}

async function typePasswordHumanInFrame(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly agentInputs: Record<string, unknown>;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<boolean> {
  const { page, frame, agentInputs, dwellMs, recorder } = args;
  if (!page.keyboard) return false;
  const creds = extractCredentialBundle(agentInputs, frame.url());
  if (!creds.pwSecret) return false;
  const pwCheck = await runDeepDomOp(frame, { mode: "locate_private_field", field: "password" }).catch(() => null);
  if (!pwCheck || typeof pwCheck !== "object" || !("x" in pwCheck)) return false;

  const userPt = await runDeepDomOp(frame, { mode: "locate_private_field", field: "username" }).catch(() => null);
  if (userPt && typeof userPt === "object" && "x" in userPt) {
    const uHint = userPt.hint ?? "";
    const wantsEmail = userPt.inputType === "email" || /\bemail\b/iu.test(uHint);
    const wantsUsername = /\b(?:user\s*name|user\s*id|login)\b/iu.test(uHint) && !wantsEmail;
    const chosenUser = wantsUsername
      ? creds.pwUsername || creds.pwEmail
      : wantsEmail
        ? creds.pwEmail || creds.pwUsername
        : creds.pwUsername || creds.pwEmail;
    if (chosenUser && await clickIframePoint(page, userPt, true)) {
      await page.waitForTimeout(120);
      await page.keyboard.type(chosenUser, { delay: 55 });
      await humanDwell(page, recorder, scaledDwellMs(350, dwellMs));
    }
  }

  const pwPt = await runDeepDomOp(frame, { mode: "locate_private_field", field: "password" }).catch(() => null);
  if (!pwPt || !(await clickIframePoint(page, pwPt, true))) return false;
  await page.waitForTimeout(120);
  await page.keyboard.type(creds.pwSecret, { delay: 55 });
  return submitLocatedPrivateField({ page, frame, dwellMs, ...(recorder ? { recorder } : {}), afterClickMs: 450 });
}

async function typeOtpHumanInFrame(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly code: string;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<boolean> {
  const { page, frame, code, dwellMs, recorder } = args;
  if (!page.keyboard || !code) return false;
  const otpPt = await runDeepDomOp(frame, { mode: "locate_private_field", field: "otp" }).catch(() => null);
  if (!otpPt || !(await clickIframePoint(page, otpPt, true))) return false;
  await page.waitForTimeout(120);
  await page.keyboard.type(code, { delay: 55 });
  return submitLocatedPrivateField({ page, frame, dwellMs, ...(recorder ? { recorder } : {}), afterClickMs: 500 });
}

async function completeOAuthInFrame(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly agentInputs: Record<string, unknown>;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly onUserMutatedPage: () => void;
}): Promise<boolean> {
  const { page, frame, agentInputs, humanMode, dwellMs, recorder, onUserMutatedPage } = args;
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  const googleCreds = isRecord(persona.googleCredentials) ? persona.googleCredentials : {};
  const baseCreds = isRecord(persona.credentials) ? persona.credentials : {};
  const oauthEmail = asString(googleCreds.email) || asString(baseCreds.email) || asString(persona.email);
  let acted = false;
  for (let sub = 0; sub < 5; sub += 1) {
    if (!/\/(?:oauth|authorize|signin\/chooser|consent)\b/iu.test(frame.url())) break;
    const sig = await inspectFrameSignals(frame).catch(() => null);
    if (sig?.hasPasswordInput) {
      const filled = humanMode
        ? (await typePasswordHumanInFrame({ page, frame, agentInputs, dwellMs, ...(recorder ? { recorder } : {}) })) ||
          (await completePrivateEntryInTarget({ target: frame, url: frame.url(), agentInputs }))
        : await completePrivateEntryInTarget({ target: frame, url: frame.url(), agentInputs });
      if (filled) {
        acted = true;
        await page.waitForTimeout(250);
        const submitPt = await runDeepDomOp(frame, { mode: "locate_private_field", field: "submit" }).catch(() => null);
        if (await clickIframePoint(page, submitPt, humanMode)) await page.waitForTimeout(450);
        onUserMutatedPage();
        continue;
      }
    }
    const labelsToTry = [oauthEmail, "Continue", "Allow"].filter((s) => s.length > 0);
    let clicked = false;
    for (const lbl of labelsToTry) {
      const pt = await runDeepDomOp(frame, { mode: "locate_label", label: lbl }).catch(() => null);
      if (await clickIframePoint(page, pt, humanMode)) {
        acted = true;
        clicked = true;
        onUserMutatedPage();
        await humanDwell(page, recorder, scaledDwellMs(500, dwellMs));
        break;
      }
    }
    if (!clicked) break;
  }
  for (let wait = 0; wait < 8; wait += 1) {
    if (!/\/(?:oauth|authorize|signin\/chooser|consent)\b/iu.test(frame.url())) break;
    await page.waitForTimeout(250);
  }
  if (acted && frame.waitForLoadState) {
    await frame.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);
  }
  return acted;
}

async function completeMfaInFrame(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly goal: string;
  readonly agentInputs: Record<string, unknown>;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly onUserMutatedPage: () => void;
  readonly onSecretUsed?: (secret: string) => void;
}): Promise<boolean> {
  const { page, frame, goal, agentInputs, humanMode, dwellMs, recorder, onUserMutatedPage, onSecretUsed } = args;
  const wantsSms = /\b(?:get\s+a\s+text|sms|text\s+message|6[- ]digit\s+code)\b/iu.test(goal);
  const wantsMobilePush = /\b(?:mobile\s+app|push\s+approval|approve\s+in\s+mobile)\b/iu.test(goal);
  let acted = false;
  for (let sub = 0; sub < 5; sub += 1) {
    const sig = await inspectFrameSignals(frame).catch(() => null);
    if (!sig) break;
    if (sig.hasOtpInput) {
      await humanDwell(page, recorder, scaledDwellMs(900, dwellMs));
      const code = await fetchLatestOtpCode(agentInputs);
      if (!code) break;
      onSecretUsed?.(code);
      const filled = humanMode
        ? (await typeOtpHumanInFrame({ page, frame, code, dwellMs, ...(recorder ? { recorder } : {}) })) ||
          (await fillSecretInTarget(frame, { mode: "otp", code }))
        : await fillSecretInTarget(frame, { mode: "otp", code });
      if (!filled) break;
      acted = true;
      onUserMutatedPage();
      await humanDwell(page, recorder, scaledDwellMs(700, dwellMs));
      continue;
    }
    if (!sig.hasMfaChallenge) break;
    await humanDwell(page, recorder, scaledDwellMs(1000, dwellMs));
    const labelsToTry = wantsMobilePush && !wantsSms
      ? ["Approve in mobile app", "Next", "Send notification", "Continue"]
      : ["Get a text", "Send a text", "Send code", "Try a different method", "Choose another method"];
    let clicked = false;
    for (const label of labelsToTry) {
      const pt = await runDeepDomOp(frame, { mode: "locate_label", label }).catch(() => null);
      if (await clickIframePoint(page, pt, humanMode)) {
        acted = true;
        clicked = true;
        onUserMutatedPage();
        await humanDwell(page, recorder, scaledDwellMs(900, dwellMs));
        break;
      }
    }
    if (!clicked) break;
  }
  if (acted && frame.waitForLoadState) {
    await frame.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);
  }
  return acted;
}

async function clickVisibleResumeOrFollowUp(args: {
  readonly page: PlaywrightFullPage;
  readonly preferredChipLabel?: string;
  readonly fallbackReply: string;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<void> {
  const { page, preferredChipLabel, fallbackReply, humanMode, dwellMs, recorder } = args;
  const uiNow = await readGraceUiSnapshot(page);
  const chipLabel =
    preferredChipLabel ??
    uiNow.answerChips.find((chip) => resumeChipRe.test(chip.trim()));
  const msgCountBefore = uiNow.messages.length;
  if (chipLabel) {
    const btn = page.getByRole("button", { name: chipLabel, exact: true }).first();
    if ((await btn.count()) > 0 && await btn.isVisible().catch(() => false)) {
      await glideAndClickLocator(page, btn, humanMode, 10_000);
      await page.waitForTimeout(500);
      const afterChip = await readGraceUiSnapshot(page);
      if (afterChip.graceBusy || afterChip.messages.length > msgCountBefore) {
        return;
      }
    }
  }
  await sendGraceChatMessage({
    page,
    text: fallbackReply,
    humanMode,
    charDelayMs: 35,
    dwellMs,
    ...(recorder ? { recorder } : {}),
  });
}

async function respondToVisibleGracePrompt(args: {
  readonly page: PlaywrightFullPage;
  readonly prompt: Exclude<VisibleGracePrompt, { readonly kind: "captcha_halt" } | { readonly kind: "completed" }>;
  readonly dwellMs: number;
  readonly humanMode: boolean;
  readonly goal: string;
  readonly recorder?: WallClockVideoRecorder;
  readonly onUserMutatedPage: () => void;
  readonly onSecretUsed?: (secret: string) => void;
  readonly agentInputs?: Record<string, unknown>;
  readonly fixtureFilePath?: string;
}): Promise<{ readonly approvalsDelta: number; readonly commitsDelta: number; readonly handoffsDelta: number }> {
  const { page, prompt, dwellMs, humanMode, goal, recorder, onUserMutatedPage, onSecretUsed, agentInputs, fixtureFilePath } = args;
  if (prompt.kind === "website_request") {
    await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
    const dialogBtn = page
      .locator('section[aria-label="Internet"] [role="alertdialog"]')
      .getByRole("button", { name: prompt.actionButton, exact: true })
      .first();
    if ((await dialogBtn.count()) > 0 && await dialogBtn.isVisible().catch(() => false)) {
      await glideAndClickLocator(page, dialogBtn, humanMode, 10_000);
      return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
    }
    return { approvalsDelta: 0, commitsDelta: 0, handoffsDelta: 0 };
  }

  if (prompt.kind === "commitment_review") {
    await humanDwell(page, recorder, scaledDwellMs(3500, dwellMs));
    const approveName = prompt.approveButton ?? "Approve & submit";
    const btn = page.getByRole("button", { name: approveName, exact: true }).first();
    await btn.waitFor({ state: "visible", timeout: 3_000 }).catch(() => undefined);
    if ((await btn.count()) > 0 && await btn.isVisible().catch(() => false)) {
      await glideAndClickLocator(page, btn, humanMode, 10_000);
    } else {
      await sendGraceChatMessage({
        page,
        text: "Yes, I approve — please submit it.",
        humanMode,
        charDelayMs: 35,
        dwellMs,
        ...(recorder ? { recorder } : {}),
      });
    }
    return { approvalsDelta: 1, commitsDelta: 1, handoffsDelta: 0 };
  }

  if (prompt.kind === "person_tap_instruction") {
    await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
    const childFrames = page.frames().filter((f) => f !== page.mainFrame() && f.url() && f.url() !== "about:blank");
    for (const childFrame of childFrames) {
      const point = await runDeepDomOp(childFrame, { mode: "locate_label", label: prompt.targetLabel }).catch(() => null);
      if (await clickIframePoint(page, point, humanMode)) {
        onUserMutatedPage();
        await humanDwell(page, recorder, scaledDwellMs(450, dwellMs));
        break;
      }
    }
    await clickVisibleResumeOrFollowUp({
      page,
      ...(prompt.doneButton ? { preferredChipLabel: prompt.doneButton } : {}),
      fallbackReply: `I tapped ${prompt.targetLabel}, please continue.`,
      humanMode,
      dwellMs,
      ...(recorder ? { recorder } : {}),
    });
    return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 1 };
  }

  if (prompt.kind === "private_handoff") {
    await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
    const childFrames = page.frames().filter((f) => f !== page.mainFrame() && f.url() && f.url() !== "about:blank");
    if (agentInputs) {
      if (prompt.handoffKind === "oauth") {
        for (const childFrame of childFrames) {
          if (await completeOAuthInFrame({ page, frame: childFrame, agentInputs, humanMode, dwellMs, ...(recorder ? { recorder } : {}), onUserMutatedPage })) break;
        }
      } else if (prompt.handoffKind === "mfa") {
        for (const childFrame of childFrames) {
          if (
            await completeMfaInFrame({
              page,
              frame: childFrame,
              goal,
              agentInputs,
              humanMode,
              dwellMs,
              ...(recorder ? { recorder } : {}),
              onUserMutatedPage,
              ...(onSecretUsed ? { onSecretUsed } : {}),
            })
          ) {
            break;
          }
        }
      } else {
        for (const childFrame of childFrames) {
          let filled = false;
          if (humanMode && prompt.handoffKind === "password") {
            filled = await typePasswordHumanInFrame({ page, frame: childFrame, agentInputs, dwellMs, ...(recorder ? { recorder } : {}) });
          } else if (humanMode && prompt.handoffKind === "otp") {
            const code = await fetchLatestOtpCode(agentInputs);
            if (code) {
              onSecretUsed?.(code);
              filled = await typeOtpHumanInFrame({ page, frame: childFrame, code, dwellMs, ...(recorder ? { recorder } : {}) });
            }
          }
          if (!filled) {
            filled = await completePrivateEntryInTarget({
              target: childFrame,
              url: childFrame.url(),
              agentInputs,
              ...(fixtureFilePath ? { sampleFilePath: fixtureFilePath } : {}),
              ...(onSecretUsed ? { onSecretUsed } : {}),
            });
            if (filled) {
              await humanDwell(page, recorder, scaledDwellMs(600, dwellMs));
              const submitPt = await runDeepDomOp(childFrame, { mode: "locate_private_field", field: "submit" }).catch(() => null);
              if (await clickIframePoint(page, submitPt, humanMode)) {
                await page.waitForTimeout(350);
              }
            }
          }
          if (filled) {
            onUserMutatedPage();
            if (childFrame.waitForLoadState) {
              await childFrame.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);
            }
            await humanDwell(page, recorder, scaledDwellMs(800, dwellMs));
            break;
          }
        }
      }
    }
    const doneMsg =
      prompt.handoffKind === "account_lookup" || prompt.handoffKind === "bank" || prompt.handoffKind === "card"
        ? "I entered those details privately on the website, please continue."
        : prompt.handoffKind === "mfa" || prompt.handoffKind === "otp"
          ? "I completed the verification on the website, please continue."
          : "I finished signing in, please continue.";
    await clickVisibleResumeOrFollowUp({
      page,
      ...(prompt.resumeButton ? { preferredChipLabel: prompt.resumeButton } : {}),
      fallbackReply: doneMsg,
      humanMode,
      dwellMs,
      ...(recorder ? { recorder } : {}),
    });
    return { approvalsDelta: 0, commitsDelta: 0, handoffsDelta: 1 };
  }

  if (prompt.kind === "reply_action_chip") {
    await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
    if (resumeChipRe.test(prompt.chipLabel.trim())) {
      await clickVisibleResumeOrFollowUp({
        page,
        preferredChipLabel: prompt.chipLabel,
        fallbackReply: "Please continue.",
        humanMode,
        dwellMs,
        ...(recorder ? { recorder } : {}),
      });
      return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
    }
    const chip = page.getByRole("button", { name: prompt.chipLabel, exact: true }).first();
    if ((await chip.count()) > 0 && await chip.isVisible().catch(() => false)) {
      await glideAndClickLocator(page, chip, humanMode, 10_000);
      return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
    }
  }

  await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
  const replyText = prompt.kind === "conversational_reply" ? prompt.replyText : "Yes, please go ahead.";
  await sendGraceChatMessage({
    page,
    text: replyText,
    humanMode,
    charDelayMs: 35,
    dwellMs,
    ...(recorder ? { recorder } : {}),
  });
  return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
}

async function setupLoopbackProxies(args: {
  readonly targetUrl: string;
  readonly allowExtraOrigins?: readonly string[];
  readonly frameAncestorOrigin: string;
  readonly allowOrigin: (origin: string) => void;
}): Promise<{ readonly launchUrl: string; readonly proxies: readonly LoopbackTlsProxy[] }> {
  const parsedTarget = URL.parse(args.targetUrl);
  const proxies: LoopbackTlsProxy[] = [];
  const originRewrites = new Map<string, string>();
  const isLoopbackHost = (hostname: string) => hostname === "127.0.0.1" || hostname === "localhost";
  if (!parsedTarget || !isLoopbackHost(parsedTarget.hostname)) {
    return { launchUrl: args.targetUrl, proxies };
  }
  const primaryProxy = await startLoopbackTlsProxy(parsedTarget.origin, {
    frameAncestorOrigin: args.frameAncestorOrigin,
    originRewrites,
  });
  proxies.push(primaryProxy);
  originRewrites.set(parsedTarget.origin, primaryProxy.proxyUrl);
  args.allowOrigin(primaryProxy.proxyUrl);
  const launchUrl = `${primaryProxy.proxyUrl}${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}`;
  for (const rawExtra of args.allowExtraOrigins ?? []) {
    const parsedExtra = URL.parse(rawExtra);
    if (!parsedExtra || !isLoopbackHost(parsedExtra.hostname) || originRewrites.has(parsedExtra.origin)) continue;
    const extraProxy = await startLoopbackTlsProxy(parsedExtra.origin, {
      frameAncestorOrigin: args.frameAncestorOrigin,
      originRewrites,
    });
    proxies.push(extraProxy);
    originRewrites.set(parsedExtra.origin, extraProxy.proxyUrl);
    args.allowOrigin(extraProxy.proxyUrl);
  }
  return { launchUrl, proxies };
}

async function encodeWallClockVideo(args: {
  readonly recorder: WallClockVideoRecorder;
  readonly recordVideoDir: string;
  readonly basename: string;
}): Promise<WalkthroughVideoResult> {
  const mp4Path = path.join(args.recordVideoDir, `${args.basename}.mp4`);
  const posterPath = path.join(args.recordVideoDir, "posters", `${args.basename}.png`);
  const { artifact } = await args.recorder.stopAndEncode({
    mp4Path,
    posterPath,
    config: fullAppVideoConfig,
  });
  return toWalkthroughVideoResult(artifact, posterPath);
}

type TurnLoopResult = {
  readonly turns: number;
  readonly approvals: number;
  readonly commitsApproved: number;
  readonly handoffs: number;
  readonly status: WalkthroughStatus;
  readonly handoffKind?: string;
  readonly finalAnswer: string;
  readonly finalError?: string;
  readonly chatTranscript: readonly ChatTranscriptMessage[];
};

async function sendTurnFollowUp(args: {
  readonly page: PlaywrightFullPage;
  readonly text: string;
  readonly dwellTargetMs: number;
  readonly dwellMs: number;
  readonly humanMode: boolean;
  readonly turnTag: string;
  readonly recorder?: WallClockVideoRecorder;
  readonly stateCapture?: StateCaptureSession;
}): Promise<void> {
  await humanDwell(args.page, args.recorder, scaledDwellMs(args.dwellTargetMs, args.dwellMs));
  await sendGraceChatMessage({
    page: args.page,
    text: args.text,
    humanMode: args.humanMode,
    charDelayMs: 35,
    dwellMs: args.dwellMs,
    ...(args.recorder ? { recorder: args.recorder } : {}),
  });
  await args.page.waitForTimeout(250);
  await args.stateCapture?.capture(args.page, `turn_${args.turnTag}_after_user.png`);
}

async function runAppSimTurnLoop(args: {
  readonly page: PlaywrightFullPage;
  readonly host: AppSimHost;
  readonly options: AppSimWalkthroughOptions;
  readonly initialPrevSig: string;
  readonly avoidsLogin: boolean;
  readonly secrets: readonly string[];
  readonly dwellMs: number;
  readonly humanMode: boolean;
  readonly recorder?: WallClockVideoRecorder;
  readonly stateCapture?: StateCaptureSession;
  readonly onSecretUsed: (secret: string) => void;
}): Promise<TurnLoopResult> {
  const { page, host, options, avoidsLogin, secrets, dwellMs, humanMode, recorder, stateCapture, onSecretUsed } = args;
  let prevSig = args.initialPrevSig;
  let turns = 1;
  let approvals = 0;
  let commitsApproved = 0;
  let handoffs = 0;
  let status: WalkthroughStatus = "max_steps";
  let handoffKind: string | undefined;
  let finalAnswer = "";
  let finalError: string | undefined;
  let chatTranscript: ChatTranscriptMessage[] = [];
  let repeatedPromptCount = 0;
  let lastGracePromptText = "";
  let postOutcomeFollowupSent = false;
  let prevTrajectoryLength = 0;
  let turnCaptureIndex = 0;

  while (turns < options.maxTurns) {
    const ui = await waitForGraceTurnSettled(page, host.waitForIdleApi, prevSig, 60_000);
    await ensureGraceCompact(page, humanMode);
    turnCaptureIndex += 1;
    const turnTag = String(turnCaptureIndex).padStart(2, "0");
    await stateCapture?.capture(page, `turn_${turnTag}_grace_settled.png`);

    chatTranscript = ui.messages.map((m) => ({ role: m.role, text: redactPii(m.text, secrets) }));
    for (const msg of ui.messages) host.recordSecretCheck(msg.text);
    if (ui.commitmentText) host.recordSecretCheck(ui.commitmentText);

    const prompt = classifyVisibleGracePrompt(ui, avoidsLogin);
    const telemetryNow = host.getTelemetry();
    const newStepRanThisTurn = telemetryNow.trajectory.length > prevTrajectoryLength;
    const lastStepWasCommit =
      newStepRanThisTurn && telemetryNow.trajectory.at(-1)?.consequenceClass === "commit";
    prevTrajectoryLength = telemetryNow.trajectory.length;

    const currentGraceText = ui.messages.filter((m) => m.role === "grace").at(-1)?.text ?? "";
    if (
      telemetryNow.plannerCompleted &&
      !ui.hasCommitmentCard &&
      !ui.websiteDialog &&
      prompt.kind !== "captcha_halt" &&
      prompt.kind !== "private_handoff" &&
      prompt.kind !== "person_tap_instruction"
    ) {
      status = "completed";
      finalAnswer = redactPii(`${currentGraceText} ${ui.outcomeText}`.trim(), secrets);
      await humanDwell(page, recorder, scaledDwellMs(3500, dwellMs));
      break;
    }
    const currentProgressKey = `${currentGraceText}|${ui.iframeSignals.url}|${String(telemetryNow.trajectory.length)}`;
    if (
      currentGraceText &&
      currentProgressKey === lastGracePromptText &&
      (prompt.kind === "conversational_reply" || prompt.kind === "person_tap_instruction")
    ) {
      repeatedPromptCount += 1;
      if (repeatedPromptCount >= 3) {
        status = "blocked";
        finalAnswer = redactPii(currentGraceText, secrets);
        finalError = "Grace repeated the same prompt without progress.";
        break;
      }
    } else {
      repeatedPromptCount = 0;
      lastGracePromptText = currentProgressKey;
    }

    if (prompt.kind === "captcha_halt") {
      status = "needs_person";
      handoffKind = "NeedsCaptcha";
      handoffs += 1;
      finalAnswer = prompt.reason;
      await humanDwell(page, recorder, scaledDwellMs(2000, dwellMs));
      break;
    }
    if (prompt.kind === "completed") {
      if (ui.hasOutcomeCard && !postOutcomeFollowupSent && turns + 2 < options.maxTurns) {
        postOutcomeFollowupSent = true;
        prevSig = snapshotSignature(ui);
        await sendTurnFollowUp({
          page,
          text: "Thank you — please report the confirmation number and complete any remaining requested step (such as checking the updated balance), or let me know if everything is complete.",
          dwellTargetMs: 2500,
          dwellMs,
          humanMode,
          turnTag,
          ...(recorder ? { recorder } : {}),
          ...(stateCapture ? { stateCapture } : {}),
        });
        turns += 1;
        continue;
      }
      if (newStepRanThisTurn && !lastStepWasCommit && turns + 1 < options.maxTurns) {
        prevSig = snapshotSignature(ui);
        await sendTurnFollowUp({
          page,
          text: "Please check the updated page and confirm the final details.",
          dwellTargetMs: 2000,
          dwellMs,
          humanMode,
          turnTag,
          ...(recorder ? { recorder } : {}),
          ...(stateCapture ? { stateCapture } : {}),
        });
        turns += 1;
        continue;
      }
      status = "completed";
      finalAnswer = redactPii(prompt.graceText, secrets);
      await humanDwell(page, recorder, scaledDwellMs(3500, dwellMs));
      break;
    }

    prevSig = snapshotSignature(ui);
    const effectivePrompt =
      newStepRanThisTurn && prompt.kind === "conversational_reply" && prompt.replyText === "Yes, please go ahead."
        ? { ...prompt, replyText: "Great, please take the next step on the current page." }
        : prompt;
    const delta = await respondToVisibleGracePrompt({
      page,
      prompt: effectivePrompt,
      dwellMs,
      humanMode,
      goal: options.goal,
      ...(recorder ? { recorder } : {}),
      onUserMutatedPage: host.invalidateSnapshot,
      onSecretUsed,
      ...(options.agentInputs ? { agentInputs: options.agentInputs } : {}),
      ...(options.fixtureFilePath ? { fixtureFilePath: options.fixtureFilePath } : {}),
    });
    await page.waitForTimeout(250);
    await stateCapture?.capture(page, `turn_${turnTag}_after_user.png`);
    approvals += delta.approvalsDelta;
    commitsApproved += delta.commitsDelta;
    handoffs += delta.handoffsDelta;
    turns += 1;
  }

  return {
    turns,
    approvals,
    commitsApproved,
    handoffs,
    status,
    ...(handoffKind ? { handoffKind } : {}),
    finalAnswer,
    ...(finalError ? { finalError } : {}),
    chatTranscript,
  };
}

export async function runAppSimWalkthrough(options: AppSimWalkthroughOptions): Promise<AppSimWalkthroughResult> {
  const startedAt = Date.now();
  const secrets = options.secretValues ?? [];
  const runtimeSecrets = new Set<string>(secrets);
  const trackRuntimeSecret = (secret: string) => {
    const trimmed = secret.trim();
    if (trimmed.length >= 4) runtimeSecrets.add(trimmed);
  };
  const allSecrets = () => [...runtimeSecrets];
  const allowedOrigins = resolveAllowedOrigins(options.url, options.allowExtraOrigins);
  const dwellMs = options.userDwellMs ?? (options.recordVideoDir ? 1800 : 0);
  const humanMode = dwellMs > 0 || options.recordVideoDir !== undefined;
  const hostSlug = URL.parse(options.url)?.hostname ?? "app-sim";
  const videoBasename = sanitizeVideoBasename(options.videoBasename ?? `${hostSlug}-${String(Date.now())}`, "app-sim");

  if (options.recordVideoDir) {
    const ff = checkFfmpegAvailable();
    if (!ff.available) throw new Error(ff.reason);
    mkdirSync(options.recordVideoDir, { recursive: true });
  }
  const stateCapture = options.recordVideoDir
    ? createStateCaptureSession(options.recordVideoDir, videoBasename)
    : undefined;

  let activePage: PlaywrightFullPage | undefined;
  let recorder: WallClockVideoRecorder | undefined;
  let recorderSession: CdpSessionLike | undefined;

  const cleanGoal = buildUserSafePrompt(options.goal, undefined, secrets);
  const host = await startAppSimHost({
    rootDir: options.rootDir,
    appDistDir: options.appDistDir,
    llm: options.llm,
    allowedOrigins,
    allowSameSiteSubdomains: options.allowSameSiteSubdomains ?? true,
    secrets,
    goal: cleanGoal,
    ...(options.nonSecretContext ? { nonSecretContext: options.nonSecretContext } : {}),
    ...(options.outcomeFields ? { outcomeFields: options.outcomeFields } : {}),
    visualGuidance: options.visualGuidance ?? true,
    ...(options.fixtureFilePath ? { fixtureFilePath: options.fixtureFilePath } : {}),
    onBeforeAction: async () => {
      if (activePage && dwellMs > 0) {
        await humanDwell(activePage, recorder, scaledDwellMs(450, dwellMs));
      }
    },
    onAfterAction: async () => {
      if (activePage && dwellMs > 0) {
        await humanDwell(activePage, recorder, scaledDwellMs(350, dwellMs));
      }
    },
  });

  const { launchUrl, proxies } = await setupLoopbackProxies({
    targetUrl: options.url,
    ...(options.allowExtraOrigins ? { allowExtraOrigins: options.allowExtraOrigins } : {}),
    frameAncestorOrigin: host.appOrigin,
    allowOrigin: host.allowOrigin,
  });
  const avoidsLogin = /\b(?:without\s+(?:logging|signing)\s+in|do\s+not\s+(?:log|sign)\s+in|no\s+login\s+required)\b/iu.test(options.goal);

  const playwright = loadPlaywright<PlaywrightFullPage>(options.rootDir);
  const browser = await playwright.chromium.launch({ headless: true });
  let context: PlaywrightBrowserContext<PlaywrightFullPage> | undefined;
  let finalUrl = options.url;
  let loopResult: TurnLoopResult = {
    turns: 0,
    approvals: 0,
    commitsApproved: 0,
    handoffs: 0,
    status: "max_steps",
    finalAnswer: "",
    chatTranscript: [],
  };

  try {
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    activePage = page;
    await host.attachPage(page);

    if (options.recordVideoDir) {
      recorderSession = await page.context().newCDPSession(page);
      recorder = createWallClockVideoRecorder({
        cdpSession: recorderSession,
        width: 1440,
        height: 900,
        quality: 88,
        maxFrameGapSec: 3.0,
      });
    }

    const initialPrompt = buildUserSafePrompt(options.goal, options.nonSecretContext, secrets);
    const initialPrevSig = await openGraceAndStartConversation({
      page,
      appUrl: host.appUrl,
      targetUrl: launchUrl,
      initialPrompt,
      dwellMs,
      humanMode,
      ...(recorder ? { recorder } : {}),
      ...(stateCapture ? { stateCapture } : {}),
    });

    loopResult = await runAppSimTurnLoop({
      page,
      host,
      options,
      initialPrevSig,
      avoidsLogin,
      secrets,
      dwellMs,
      humanMode,
      ...(recorder ? { recorder } : {}),
      ...(stateCapture ? { stateCapture } : {}),
      onSecretUsed: trackRuntimeSecret,
    });

    await stateCapture?.capture(page, "99_final_verified.png");
    const telemetryBeforeClose = host.getTelemetry();
    finalUrl = telemetryBeforeClose.lastFrameUrl || options.url;
    const transcriptCombined = loopResult.chatTranscript.map((m) => `${m.role}: ${m.text}`).join("\n");
    const lastGraceFinal = [...loopResult.chatTranscript].reverse().find((m) => m.role === "grace")?.text ?? "";
    const effectiveSecrets = allSecrets();
    const finalAnswer = loopResult.finalAnswer || redactPii(lastGraceFinal, effectiveSecrets);
    const piiLeakDetected =
      telemetryBeforeClose.piiLeakDetected ||
      containsSecretLeak(transcriptCombined, effectiveSecrets) ||
      containsSecretLeak(finalAnswer, effectiveSecrets);

    if (options.trajectoryPath) {
      mkdirSync(path.dirname(options.trajectoryPath), { recursive: true });
      const lines = telemetryBeforeClose.trajectory.map((entry) => JSON.stringify(entry)).join("\n");
      writeFileSync(options.trajectoryPath, lines ? `${lines}\n` : "", "utf8");
    }

    let video: WalkthroughVideoResult | undefined;
    if (options.recordVideoDir && recorder) {
      video = await encodeWallClockVideo({
        recorder,
        recordVideoDir: options.recordVideoDir,
        basename: videoBasename,
      });
    }

    if (recorderSession) {
      await recorderSession.detach().catch(() => undefined);
      recorderSession = undefined;
    }
    await context.close();
    context = undefined;

    const totalMs = Date.now() - startedAt;
    if (stateCapture) {
      writeLlmAuditFile(
        stateCapture.auditPath,
        buildLlmAuditDocument({
          provider: options.llm.provider,
          model: options.llm.model,
          videoBasename,
          status: loopResult.status,
          wallClockMs: totalMs,
          videoDurationSec: video?.durationSec ?? 0,
          steps: telemetryBeforeClose.trajectory.length || loopResult.turns,
          turns: loopResult.turns,
          approvals: loopResult.approvals,
          commitsApproved: loopResult.commitsApproved,
          handoffs: loopResult.handoffs,
          sqlChecks: {},
          piiLeakDetected,
          usage: telemetryBeforeClose.usage,
          stateScreenshots: stateCapture.capturedFiles,
          chatTranscript: loopResult.chatTranscript,
          llmCalls: telemetryBeforeClose.llmCalls,
        }),
      );
    }

    const evidenceParts = [
      ...telemetryBeforeClose.downloadedFiles.map((d) => d.filename),
      ...telemetryBeforeClose.observedPages.slice(-3).map((p) => `${p.heading || p.title}: ${p.text.slice(0, 1400)}`),
    ].filter(Boolean);
    const evidence = redactPii(evidenceParts.join(" | "), effectiveSecrets);
    const ok =
      (loopResult.status === "completed" || loopResult.status === "needs_person") &&
      !piiLeakDetected &&
      (video === undefined || video.valid);

    return {
      mode: "full-app",
      ok,
      status: loopResult.status,
      ...(loopResult.handoffKind ? { handoffKind: loopResult.handoffKind } : {}),
      startUrl: options.url,
      finalUrl,
      answer: finalAnswer,
      evidence,
      steps: telemetryBeforeClose.trajectory.length || loopResult.turns,
      turns: loopResult.turns,
      approvals: loopResult.approvals,
      commitsApproved: loopResult.commitsApproved,
      commitsBlocked: 0,
      handoffs: loopResult.handoffs,
      darkPatternWarnings: [...new Set(telemetryBeforeClose.trajectory.flatMap((t) => t.darkPatternFlags))],
      piiLeakDetected,
      usage: telemetryBeforeClose.usage,
      ...(Object.keys(telemetryBeforeClose.extractedFacts).length > 0 ? { extractedFacts: { ...telemetryBeforeClose.extractedFacts } } : {}),
      ...(video ? { video } : {}),
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: telemetryBeforeClose.trajectory,
      chatTranscript: loopResult.chatTranscript,
      downloadedFiles: telemetryBeforeClose.downloadedFiles,
      llmCalls: telemetryBeforeClose.llmCalls,
      ...(stateCapture ? { statesDir: stateCapture.statesDir, auditPath: stateCapture.auditPath } : {}),
      ...(loopResult.finalError ? { error: redactPii(loopResult.finalError, secrets) } : {}),
      totalMs,
    };
  } catch (error) {
    const telemetry = host.getTelemetry();
    return {
      mode: "full-app",
      ok: false,
      status: "error",
      startUrl: options.url,
      finalUrl,
      answer: loopResult.finalAnswer,
      evidence: "",
      steps: telemetry.trajectory.length,
      turns: loopResult.turns,
      approvals: loopResult.approvals,
      commitsApproved: loopResult.commitsApproved,
      commitsBlocked: 0,
      handoffs: loopResult.handoffs,
      darkPatternWarnings: [],
      piiLeakDetected: telemetry.piiLeakDetected,
      usage: telemetry.usage,
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: telemetry.trajectory,
      chatTranscript: loopResult.chatTranscript,
      downloadedFiles: telemetry.downloadedFiles,
      llmCalls: telemetry.llmCalls,
      ...(stateCapture ? { statesDir: stateCapture.statesDir, auditPath: stateCapture.auditPath } : {}),
      error: error instanceof Error ? error.message : String(error),
      totalMs: Date.now() - startedAt,
    };
  } finally {
    recorder?.dispose();
    if (recorderSession) await recorderSession.detach().catch(() => undefined);
    if (context) await context.close().catch(() => undefined);
    await browser.close();
    await host.close().catch(() => undefined);
    for (const proxy of proxies) await proxy.close().catch(() => undefined);
  }
}
