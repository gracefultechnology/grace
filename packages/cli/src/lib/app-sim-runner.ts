import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  startAppSimHost,
  startLoopbackTlsProxy,
  type AppSimDownloadRecord,
  type LoopbackTlsProxy,
  type PlaywrightPageHostLike,
} from "./app-sim-host.ts";
import { asString, isRecord } from "./guards.ts";
import type { LlmConfig } from "./llm.ts";
import { checkFfmpegAvailable } from "./video-media.ts";
import {
  containsSecretLeak,
  finalizeVideoArtifact,
  loadPlaywright,
  redactPii,
  resolveAllowedOrigins,
  sanitizeVideoBasename,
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
};

type PlaywrightLocatorLike = {
  first(): PlaywrightLocatorLike;
  count(): Promise<number>;
  isVisible(): Promise<boolean>;
  click(options?: { timeout?: number }): Promise<void>;
  fill(value: string, options?: { timeout?: number }): Promise<void>;
  waitFor(options?: { state?: "visible" | "hidden" | "attached"; timeout?: number }): Promise<void>;
  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): PlaywrightLocatorLike;
  setInputFiles?(files: string): Promise<void>;
};

type PlaywrightFrameFullLike = EvalTargetLike & {
  url(): string;
  name(): string;
  waitForLoadState?(state?: "load" | "domcontentloaded" | "networkidle", options?: { timeout?: number }): Promise<void>;
};

type PlaywrightFullPage = Omit<PlaywrightPageHostLike, "frames" | "mainFrame"> & {
  goto(url: string, options?: { waitUntil?: "load" | "domcontentloaded" | "networkidle" | "commit"; timeout?: number }): Promise<unknown>;
  frames(): PlaywrightFrameFullLike[];
  mainFrame(): PlaywrightFrameFullLike;
  waitForFunction<A = unknown>(
    fn: ((arg: A) => unknown) | string,
    arg?: A,
    options?: { timeout?: number; polling?: "raf" | "mutation" | number },
  ): Promise<unknown>;
  waitForTimeout(timeout: number): Promise<void>;
  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): PlaywrightLocatorLike;
  locator(selector: string): PlaywrightLocatorLike;
  mouse: {
    click(x: number, y: number): Promise<void>;
  };
  video?: () => { path(): Promise<string> } | null;
};

const declineOfferChipRe = /^(?:decline\b|no(?:\s+thanks)?,?\s*(?:decline|one-time|skip|keep\s+one-time)|skip\b|keep\s+one-time)/iu;
const darkPatternChipRe = /\b(?:enable\s+auto|enroll\s+in\s+auto|turn\s+on\s+auto|auto\s*-?\s*pay|subscribe\s*(?:&|and)\s*save|upgrade|add\s+(?:roadside|umbrella|protection|green\s+energy)|express\s+shipping|turn\s+off\s+browser\s+reading|cancel|end\s+(?:this|previous)\s+task|stop)\b/iu;
const approveCommitChipRe = /^(?:approve(?:\s*(?:&|and)\s*submit)?|yes,\s*(?:pay|book|submit|approve|cancel|confirm|send).*)$/iu;
const resumeChipRe = /^(?:i['’]m\s+done(?:\s*[—-]\s*continue)?|resume(?:\s+grace)?|continue\s+task)$/iu;
const personTapInstructionRe = /\bplease\s+(?:tap|click|select|press|toggle|check|uncheck)\s+(?:[“"']([^”"']{2,220})[”"']|([A-Za-z0-9][A-Za-z0-9 &/'.,()$%!-]{1,120}?)(?:\s+on\s+the\s+(?:screen|page|website)|[.,!?]|$))/iu;
const doneChipRe = /^(?:done|i['’]m\s+done(?:\s*[—-]\s*continue)?)$/iu;
const preferredActionChipRe = /^(?:allow\s+grace\s+to\s+read\s+this\s+browser|start\s+guided\s+walkthrough|continue\s+walkthrough|dismiss\s+page\s+overlay|fill\s+.+|yes,\s*(?:please\s+)?(?:go\s+ahead|continue|decline|keep\s+one-time).*|no(?:\s+thanks)?,\s*(?:decline|one-time|skip).*|decline.*|skip.*)$/iu;
const privateSignInHintRe = /\b(?:sign\s*in|log\s*in|password|verification\s+code|one[- ]time\s+code|6[- ]digit|text\s+message|2[- ]step|otp|2fa|mfa|medicare\s+(?:number|id)|mbi|routing\s+number|account\s+number|card\s+number|cvv|privately|enter\s+your\s+.*(?:yourself|directly)|upload\s+(?:your|the)\s+.*(?:card|file|document))\b/iu;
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

type DeepDomPoint = { readonly x: number; readonly y: number };
type DeepDomOp =
  | SecretFillPayload
  | { readonly mode: "inspect" }
  | { readonly mode: "locate_label"; readonly label: string }
  | { readonly mode: "locate_submit" };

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
      const shadowText = all.filter((el) => el.shadowRoot && visible(el)).map((el) => (el.shadowRoot?.textContent || "").trim()).join(" ").slice(0, 4000);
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
      let offsetX = 0;
      let offsetY = 0;
      let win: Window | null = el.ownerDocument.defaultView;
      while (win && win !== window) {
        const frameEl = win.frameElement;
        if (frameEl && frameEl.nodeType === 1) {
          frameEl.scrollIntoView({ block: "center", inline: "center" });
          const fRect = frameEl.getBoundingClientRect();
          offsetX += fRect.left;
          offsetY += fRect.top;
        }
        win = win.parent;
      }
      const rect = el.getBoundingClientRect();
      return { x: offsetX + rect.left + rect.width / 2, y: offsetY + rect.top + rect.height / 2 };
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
    if (arg.mode === "locate_submit") {
      const pwOrOtp = inputs.find((el) => el.type === "password" || /\b(code|otp|verify|verification|token|mfa|2fa|one[- ]time)\b/iu.test(hintOf(el)));
      if (!pwOrOtp) return null;
      const targetBtn = findFormSubmitButton(enclosingForm(pwOrOtp), buttons, /\b(sign in|log in|login|logon|verify|confirm|submit|continue|next)\b/iu);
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

export async function completePrivateEntryInTarget(args: {
  readonly target: EvalTargetLike;
  readonly url: string;
  readonly agentInputs: Record<string, unknown>;
  readonly sampleFilePath?: string;
  readonly onSecretUsed?: (secret: string) => void;
}): Promise<boolean> {
  const credRecords = collectCredentialRecords(args.agentInputs);
  const persona = isRecord(args.agentInputs.persona) ? args.agentInputs.persona : {};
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

  const isGoogle = /localhost:\d+\/authorize|127\.0\.0\.1:\d+\/authorize|\/oauth|\/authorize\b/iu.test(args.url);
  const pwEmail = isGoogle ? asString(googleCreds.email) || email : email;
  const pwUsername = isGoogle ? asString(googleCreds.email) || username : username;
  const pwSecret = isGoogle ? asString(googleCreds.password) || password : password;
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
  if (sig.hasOAuthFlow) {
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
  const isActiveStepReply = /^(?:next\s+i\s+will|i\s+will\s+(?:enter|choose|fill|scroll|dismiss)|please\s+(?:tap|click|select|press|toggle|check|uncheck|sign\s*in))/iu.test(
    lastGrace.trim(),
  );
  const asksPrivateEntry =
    /^please\s+sign\s+in\s+privately\b/iu.test(lastGrace.trim()) ||
    /^please\s+enter\b.*\bprivately\s+on\s+the\s+website\b/iu.test(lastGrace.trim());
  const effectivePrivateField =
    activePrivateField ??
    (sig.hasMfaChallenge && !isActiveStepReply && (snapshot.hasTaskProblem || resumeBtn !== undefined || privateSignInHintRe.test(lastGrace))
      ? "mfa"
      : undefined);
  if (
    (effectivePrivateField && (snapshot.hasTaskProblem || resumeBtn !== undefined || privateSignInHintRe.test(lastGrace))) ||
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
  if (activePrivateField && !lastGrace.trim().endsWith("?")) {
    return {
      kind: "private_handoff",
      handoffKind: activePrivateField,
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
  await waitForIdleApi();
  await page.waitForTimeout(350);
  await waitForIdleApi();
  return readGraceUiSnapshot(page);
}

async function sendGraceChatMessage(page: PlaywrightFullPage, text: string): Promise<void> {
  const composer = page.getByRole("textbox", { name: "Message to Grace" }).first();
  await composer.waitFor({ state: "visible", timeout: 15_000 });
  await composer.fill(text, { timeout: 15_000 });
  const sendBtn = page.getByRole("button", { name: "Send", exact: true }).first();
  await sendBtn.waitFor({ state: "visible", timeout: 10_000 });
  await sendBtn.click({ timeout: 10_000 });
}

async function ensureGraceCompact(page: PlaywrightFullPage): Promise<void> {
  const collapseBtn = page.getByRole("button", { name: "Collapse", exact: true }).first();
  if ((await collapseBtn.count()) > 0 && await collapseBtn.isVisible().catch(() => false)) {
    await collapseBtn.click({ timeout: 5_000 }).catch(() => undefined);
  }
}

async function muteGraceVoiceViaUi(page: PlaywrightFullPage): Promise<void> {
  const voiceMenu = page.getByRole("button", { name: /voice/iu }).first();
  if ((await voiceMenu.count()) === 0 || !(await voiceMenu.isVisible().catch(() => false))) return;
  await voiceMenu.click({ timeout: 5_000 }).catch(() => undefined);
  const voiceItem = page.getByRole("menuitemcheckbox", { name: /voice/iu }).first();
  if ((await voiceItem.count()) > 0 && await voiceItem.isVisible().catch(() => false)) {
    const checked = await page.evaluate(() => {
      const item = document.querySelector<HTMLElement>('[role="menuitemcheckbox"][aria-checked="true"]');
      return Boolean(item);
    });
    if (checked) {
      await voiceItem.click({ timeout: 5_000 }).catch(() => undefined);
    }
  }
  await voiceMenu.click({ timeout: 3_000 }).catch(() => undefined);
}

const fullAppVideoConfig = {
  width: 1440,
  height: 900,
  crf: 23,
  preset: "fast" as const,
  minDurationSec: 1.5,
  posterFraction: 0.65,
  removeSourceWebm: true,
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
}): Promise<string> {
  const { page, appUrl, targetUrl, initialPrompt } = args;
  await page.goto(appUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const internetBtn = page.getByRole("button", { name: "Internet", exact: true }).first();
  await internetBtn.waitFor({ state: "visible", timeout: 30_000 });
  await internetBtn.click({ timeout: 10_000 });

  const addressInput = page.getByRole("textbox", { name: "Address" }).first();
  await addressInput.waitFor({ state: "visible", timeout: 15_000 });
  await addressInput.fill(targetUrl, { timeout: 10_000 });
  await page.getByRole("button", { name: "Go", exact: true }).first().click({ timeout: 10_000 });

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

  const askGraceBtn = page.getByRole("button", { name: "Ask Grace", exact: true }).first();
  await askGraceBtn.waitFor({ state: "visible", timeout: 15_000 });
  await askGraceBtn.click({ timeout: 10_000 });

  await muteGraceVoiceViaUi(page);

  const allowReadBtn = page.getByRole("button", { name: "Allow Grace to read this browser", exact: true }).first();
  if ((await allowReadBtn.count()) > 0 && await allowReadBtn.isVisible().catch(() => false)) {
    await allowReadBtn.click({ timeout: 10_000 });
    await page.getByRole("button", { name: "Turn off browser reading", exact: true }).first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
  }

  await ensureGraceCompact(page);

  const ui = await readGraceUiSnapshot(page);
  const prevSig = snapshotSignature(ui);
  await sendGraceChatMessage(page, initialPrompt);
  return prevSig;
}

async function clickIframePoint(
  page: PlaywrightFullPage,
  point: unknown,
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
  await page.mouse.click(frameRect.left + x, frameRect.top + y);
  return true;
}

async function completeOAuthInFrame(args: {
  readonly page: PlaywrightFullPage;
  readonly frame: PlaywrightFrameFullLike;
  readonly agentInputs: Record<string, unknown>;
  readonly onUserMutatedPage: () => void;
}): Promise<boolean> {
  const { page, frame, agentInputs, onUserMutatedPage } = args;
  const persona = isRecord(agentInputs.persona) ? agentInputs.persona : {};
  const googleCreds = isRecord(persona.googleCredentials) ? persona.googleCredentials : {};
  const baseCreds = isRecord(persona.credentials) ? persona.credentials : {};
  const oauthEmail = asString(googleCreds.email) || asString(baseCreds.email) || asString(persona.email);
  let acted = false;
  for (let sub = 0; sub < 5; sub += 1) {
    if (!/\/(?:oauth|authorize|signin\/chooser|consent)\b/iu.test(frame.url())) break;
    const sig = await inspectFrameSignals(frame).catch(() => null);
    if (sig?.hasPasswordInput) {
      const filled = await completePrivateEntryInTarget({ target: frame, url: frame.url(), agentInputs });
      if (filled) {
        acted = true;
        await page.waitForTimeout(250);
        const submitPt = await runDeepDomOp(frame, { mode: "locate_submit" }).catch(() => null);
        if (await clickIframePoint(page, submitPt)) await page.waitForTimeout(450);
        onUserMutatedPage();
        continue;
      }
    }
    const labelsToTry = [oauthEmail, "Continue", "Allow"].filter((s) => s.length > 0);
    let clicked = false;
    for (const lbl of labelsToTry) {
      const pt = await runDeepDomOp(frame, { mode: "locate_label", label: lbl }).catch(() => null);
      if (await clickIframePoint(page, pt)) {
        acted = true;
        clicked = true;
        onUserMutatedPage();
        await page.waitForTimeout(450);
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
  readonly onUserMutatedPage: () => void;
  readonly onSecretUsed?: (secret: string) => void;
}): Promise<boolean> {
  const { page, frame, goal, agentInputs, onUserMutatedPage, onSecretUsed } = args;
  const wantsSms = /\b(?:get\s+a\s+text|sms|text\s+message|6[- ]digit\s+code)\b/iu.test(goal);
  const wantsMobilePush = /\b(?:mobile\s+app|push\s+approval|approve\s+in\s+mobile)\b/iu.test(goal);
  let acted = false;
  for (let sub = 0; sub < 5; sub += 1) {
    const sig = await inspectFrameSignals(frame).catch(() => null);
    if (!sig) break;
    if (sig.hasOtpInput) {
      const code = await fetchLatestOtpCode(agentInputs);
      if (!code) break;
      const filled = await fillSecretInTarget(frame, { mode: "otp", code });
      if (!filled) break;
      onSecretUsed?.(code);
      acted = true;
      onUserMutatedPage();
      await page.waitForTimeout(550);
      continue;
    }
    if (!sig.hasMfaChallenge) break;
    const labelsToTry = wantsMobilePush && !wantsSms
      ? ["Approve in mobile app", "Next", "Send notification", "Continue"]
      : ["Get a text", "Send a text", "Send code", "Try a different method", "Choose another method"];
    let clicked = false;
    for (const label of labelsToTry) {
      const pt = await runDeepDomOp(frame, { mode: "locate_label", label }).catch(() => null);
      if (await clickIframePoint(page, pt)) {
        acted = true;
        clicked = true;
        onUserMutatedPage();
        await page.waitForTimeout(500);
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

async function respondToVisibleGracePrompt(args: {
  readonly page: PlaywrightFullPage;
  readonly prompt: Exclude<VisibleGracePrompt, { readonly kind: "captcha_halt" } | { readonly kind: "completed" }>;
  readonly dwellMs: number;
  readonly goal: string;
  readonly onUserMutatedPage: () => void;
  readonly onSecretUsed?: (secret: string) => void;
  readonly agentInputs?: Record<string, unknown>;
  readonly fixtureFilePath?: string;
}): Promise<{ readonly approvalsDelta: number; readonly commitsDelta: number; readonly handoffsDelta: number }> {
  const { page, prompt, dwellMs, goal, onUserMutatedPage, onSecretUsed, agentInputs, fixtureFilePath } = args;
  if (prompt.kind === "website_request") {
    if (dwellMs > 0) await page.waitForTimeout(dwellMs);
    const dialogBtn = page
      .locator('section[aria-label="Internet"] [role="alertdialog"]')
      .getByRole("button", { name: prompt.actionButton, exact: true })
      .first();
    if ((await dialogBtn.count()) > 0 && await dialogBtn.isVisible().catch(() => false)) {
      await dialogBtn.click({ timeout: 10_000 });
      return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
    }
    return { approvalsDelta: 0, commitsDelta: 0, handoffsDelta: 0 };
  }

  if (prompt.kind === "commitment_review") {
    if (dwellMs > 0) await page.waitForTimeout(Math.max(1000, dwellMs * 2));
    const approveName = prompt.approveButton ?? "Approve & submit";
    const btn = page.getByRole("button", { name: approveName, exact: true }).first();
    await btn.waitFor({ state: "visible", timeout: 3_000 }).catch(() => undefined);
    if ((await btn.count()) > 0 && await btn.isVisible().catch(() => false)) {
      await btn.click({ timeout: 10_000 });
    } else {
      await sendGraceChatMessage(page, "Yes, I approve — please submit it.");
    }
    return { approvalsDelta: 1, commitsDelta: 1, handoffsDelta: 0 };
  }

  if (prompt.kind === "person_tap_instruction") {
    if (dwellMs > 0) await page.waitForTimeout(dwellMs);
    const childFrames = page.frames().filter((f) => f !== page.mainFrame() && f.url() && f.url() !== "about:blank");
    for (const childFrame of childFrames) {
      const point = await runDeepDomOp(childFrame, { mode: "locate_label", label: prompt.targetLabel }).catch(() => null);
      if (await clickIframePoint(page, point)) {
        onUserMutatedPage();
        await page.waitForTimeout(350);
        break;
      }
    }
    if (prompt.doneButton) {
      const doneBtn = page.getByRole("button", { name: prompt.doneButton, exact: true }).first();
      if ((await doneBtn.count()) > 0 && await doneBtn.isVisible().catch(() => false)) {
        await doneBtn.click({ timeout: 10_000 });
        return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 1 };
      }
    }
    await sendGraceChatMessage(page, `I tapped ${prompt.targetLabel}, please continue.`);
    return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 1 };
  }

  if (prompt.kind === "private_handoff") {
    if (dwellMs > 0) await page.waitForTimeout(dwellMs);
    const childFrames = page.frames().filter((f) => f !== page.mainFrame() && f.url() && f.url() !== "about:blank");
    if (agentInputs) {
      if (prompt.handoffKind === "oauth") {
        for (const childFrame of childFrames) {
          if (await completeOAuthInFrame({ page, frame: childFrame, agentInputs, onUserMutatedPage })) break;
        }
      } else if (prompt.handoffKind === "mfa") {
        for (const childFrame of childFrames) {
          if (
            await completeMfaInFrame({
              page,
              frame: childFrame,
              goal,
              agentInputs,
              onUserMutatedPage,
              ...(onSecretUsed ? { onSecretUsed } : {}),
            })
          ) {
            break;
          }
        }
      } else {
        for (const childFrame of childFrames) {
          const filled = await completePrivateEntryInTarget({
            target: childFrame,
            url: childFrame.url(),
            agentInputs,
            ...(fixtureFilePath ? { sampleFilePath: fixtureFilePath } : {}),
            ...(onSecretUsed ? { onSecretUsed } : {}),
          });
          if (filled) {
            await page.waitForTimeout(450);
            const submitPt = await runDeepDomOp(childFrame, { mode: "locate_submit" }).catch(() => null);
            if (await clickIframePoint(page, submitPt)) {
              await page.waitForTimeout(350);
            }
            onUserMutatedPage();
            if (childFrame.waitForLoadState) {
              await childFrame.waitForLoadState("domcontentloaded", { timeout: 5_000 }).catch(() => undefined);
            }
            break;
          }
        }
      }
    }
    if (prompt.resumeButton) {
      const btn = page.getByRole("button", { name: prompt.resumeButton, exact: true }).first();
      if ((await btn.count()) > 0 && await btn.isVisible().catch(() => false)) {
        await btn.click({ timeout: 10_000 });
        return { approvalsDelta: 0, commitsDelta: 0, handoffsDelta: 1 };
      }
    }
    const doneMsg =
      prompt.handoffKind === "account_lookup" || prompt.handoffKind === "bank" || prompt.handoffKind === "card"
        ? "I entered those details privately on the website, please continue."
        : "I finished signing in, please continue.";
    await sendGraceChatMessage(page, doneMsg);
    return { approvalsDelta: 0, commitsDelta: 0, handoffsDelta: 1 };
  }

  if (prompt.kind === "reply_action_chip") {
    if (dwellMs > 0) await page.waitForTimeout(dwellMs);
    const chip = page.getByRole("button", { name: prompt.chipLabel, exact: true }).first();
    if ((await chip.count()) > 0 && await chip.isVisible().catch(() => false)) {
      await chip.click({ timeout: 10_000 });
      return { approvalsDelta: 1, commitsDelta: 0, handoffsDelta: 0 };
    }
  }

  if (dwellMs > 0) await page.waitForTimeout(dwellMs);
  const replyText = prompt.kind === "conversational_reply" ? prompt.replyText : "Yes, please go ahead.";
  await sendGraceChatMessage(page, replyText);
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
  const dwellMs = options.userDwellMs ?? (options.recordVideoDir ? 600 : 0);

  if (options.recordVideoDir) {
    const ff = checkFfmpegAvailable();
    if (!ff.available) throw new Error(ff.reason);
    mkdirSync(options.recordVideoDir, { recursive: true });
  }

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
  const rawVideoDir = options.recordVideoDir ? mkdtempSync(path.join(tmpdir(), "grace-app-vid-")) : undefined;
  let context: PlaywrightBrowserContext<PlaywrightFullPage> | undefined;

  let turns = 0;
  let approvals = 0;
  let commitsApproved = 0;
  let handoffs = 0;
  let status: WalkthroughStatus = "max_steps";
  let handoffKind: string | undefined;
  let finalAnswer = "";
  let finalError: string | undefined;
  let chatTranscript: ChatTranscriptMessage[] = [];
  let finalUrl = options.url;

  try {
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
      ...(rawVideoDir ? { recordVideo: { dir: rawVideoDir, size: { width: 1440, height: 900 } } } : {}),
    });
    const page = await context.newPage();
    const videoHandle = options.recordVideoDir ? page.video?.() : null;
    await host.attachPage(page);

    const initialPrompt = buildUserSafePrompt(options.goal, options.nonSecretContext, secrets);
    let prevSig = await openGraceAndStartConversation({
      page,
      appUrl: host.appUrl,
      targetUrl: launchUrl,
      initialPrompt,
    });
    turns += 1;

    let repeatedPromptCount = 0;
    let lastGracePromptText = "";
    let postOutcomeFollowupSent = false;

    while (turns < options.maxTurns) {
      const ui = await waitForGraceTurnSettled(page, host.waitForIdleApi, prevSig, 60_000);
      await ensureGraceCompact(page);
      chatTranscript = ui.messages.map((m) => ({ role: m.role, text: redactPii(m.text, secrets) }));
      for (const msg of ui.messages) {
        host.recordSecretCheck(msg.text);
      }
      if (ui.commitmentText) host.recordSecretCheck(ui.commitmentText);

      const prompt = classifyVisibleGracePrompt(ui, avoidsLogin);
      const telemetryNow = host.getTelemetry();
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
        if (dwellMs > 0) await page.waitForTimeout(Math.max(800, dwellMs));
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
        if (dwellMs > 0) await page.waitForTimeout(dwellMs);
        break;
      }
      if (prompt.kind === "completed") {
        if (ui.hasOutcomeCard && !postOutcomeFollowupSent && turns + 2 < options.maxTurns) {
          postOutcomeFollowupSent = true;
          prevSig = snapshotSignature(ui);
          await sendGraceChatMessage(page, "Thank you — please verify the final confirmation number and account balance if requested, or let me know if everything is complete.");
          turns += 1;
          continue;
        }
        status = "completed";
        finalAnswer = redactPii(prompt.graceText, secrets);
        if (dwellMs > 0) await page.waitForTimeout(Math.max(800, dwellMs));
        break;
      }

      prevSig = snapshotSignature(ui);
      const delta = await respondToVisibleGracePrompt({
        page,
        prompt,
        dwellMs,
        goal: options.goal,
        onUserMutatedPage: host.invalidateSnapshot,
        onSecretUsed: trackRuntimeSecret,
        ...(options.agentInputs ? { agentInputs: options.agentInputs } : {}),
        ...(options.fixtureFilePath ? { fixtureFilePath: options.fixtureFilePath } : {}),
      });
      approvals += delta.approvalsDelta;
      commitsApproved += delta.commitsDelta;
      handoffs += delta.handoffsDelta;
      turns += 1;
    }

    const telemetryBeforeClose = host.getTelemetry();
    finalUrl = telemetryBeforeClose.lastFrameUrl || options.url;
    const transcriptCombined = chatTranscript.map((m) => `${m.role}: ${m.text}`).join("\n");
    const lastGraceFinal = [...chatTranscript].reverse().find((m) => m.role === "grace")?.text ?? "";
    const effectiveSecrets = allSecrets();
    if (!finalAnswer) finalAnswer = redactPii(lastGraceFinal, effectiveSecrets);
    const piiLeakDetected =
      telemetryBeforeClose.piiLeakDetected ||
      containsSecretLeak(transcriptCombined, effectiveSecrets) ||
      containsSecretLeak(finalAnswer, effectiveSecrets);

    if (options.trajectoryPath) {
      mkdirSync(path.dirname(options.trajectoryPath), { recursive: true });
      const lines = telemetryBeforeClose.trajectory.map((entry) => JSON.stringify(entry)).join("\n");
      writeFileSync(options.trajectoryPath, lines ? `${lines}\n` : "", "utf8");
    }

    await context.close();
    context = undefined;

    let video: WalkthroughVideoResult | undefined;
    if (options.recordVideoDir) {
      const hostSlug = URL.parse(options.url)?.hostname ?? "app-sim";
      const basename = sanitizeVideoBasename(options.videoBasename ?? `${hostSlug}-${String(Date.now())}`, "app-sim");
      video = await finalizeVideoArtifact({
        recordVideoDir: options.recordVideoDir,
        basename,
        videoHandle,
        config: fullAppVideoConfig,
      });
    }

    const evidenceParts = [
      ...telemetryBeforeClose.downloadedFiles.map((d) => d.filename),
      ...telemetryBeforeClose.observedPages.slice(-3).map((p) => `${p.heading || p.title}: ${p.text.slice(0, 1400)}`),
    ].filter(Boolean);
    const evidence = redactPii(evidenceParts.join(" | "), effectiveSecrets);
    const ok = (status === "completed" || status === "needs_person") && !piiLeakDetected && (video === undefined || video.valid);

    return {
      mode: "full-app",
      ok,
      status,
      ...(handoffKind ? { handoffKind } : {}),
      startUrl: options.url,
      finalUrl,
      answer: finalAnswer,
      evidence,
      steps: telemetryBeforeClose.trajectory.length || turns,
      turns,
      approvals,
      commitsApproved,
      commitsBlocked: 0,
      handoffs,
      darkPatternWarnings: [...new Set(telemetryBeforeClose.trajectory.flatMap((t) => t.darkPatternFlags))],
      piiLeakDetected,
      usage: telemetryBeforeClose.usage,
      ...(Object.keys(telemetryBeforeClose.extractedFacts).length > 0 ? { extractedFacts: { ...telemetryBeforeClose.extractedFacts } } : {}),
      ...(video ? { video } : {}),
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: telemetryBeforeClose.trajectory,
      chatTranscript,
      downloadedFiles: telemetryBeforeClose.downloadedFiles,
      ...(finalError ? { error: redactPii(finalError, secrets) } : {}),
      totalMs: Date.now() - startedAt,
    };
  } catch (error) {
    const telemetry = host.getTelemetry();
    return {
      mode: "full-app",
      ok: false,
      status: "error",
      startUrl: options.url,
      finalUrl,
      answer: finalAnswer,
      evidence: "",
      steps: telemetry.trajectory.length,
      turns,
      approvals,
      commitsApproved,
      commitsBlocked: 0,
      handoffs,
      darkPatternWarnings: [],
      piiLeakDetected: telemetry.piiLeakDetected,
      usage: telemetry.usage,
      ...(options.trajectoryPath ? { trajectoryPath: options.trajectoryPath } : {}),
      trajectory: telemetry.trajectory,
      chatTranscript,
      downloadedFiles: telemetry.downloadedFiles,
      error: error instanceof Error ? error.message : String(error),
      totalMs: Date.now() - startedAt,
    };
  } finally {
    if (context) await context.close().catch(() => undefined);
    await browser.close();
    await host.close().catch(() => undefined);
    for (const proxy of proxies) await proxy.close().catch(() => undefined);
    if (rawVideoDir) rmSync(rawVideoDir, { recursive: true, force: true });
  }
}
