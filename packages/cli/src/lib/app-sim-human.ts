import { existsSync } from "node:fs";
import https from "node:https";
import { rootCertificates } from "node:tls";
import {
  glideAndClickLocator,
  glideAndClickPoint,
  glideAndTypeLocator,
  humanDwell,
  scaledDwellMs,
  type HumanPacingLocatorLike,
  type HumanPacingPageLike,
} from "./app-sim-capture.ts";
import { createLoopbackTlsCert } from "./app-sim-host.ts";
import { asString, isRecord } from "./guards.ts";
import type { WallClockVideoRecorder } from "./video-media.ts";
import type { PlaywrightInputPageMethods } from "./walkthrough-runner.ts";

export type EvalTargetLike = {
  evaluate<T, A = unknown>(fn: ((arg: A) => T | Promise<T>) | string, arg?: A): Promise<T>;
  locator(selector: string): {
    first(): {
      count(): Promise<number>;
      setInputFiles?(files: string): Promise<void>;
    };
  };
};

export type HumanUiLocatorLike = HumanPacingLocatorLike & {
  first(): HumanUiLocatorLike;
  nth?(index: number): HumanUiLocatorLike;
  count(): Promise<number>;
  isVisible(): Promise<boolean>;
  innerText?(): Promise<string>;
  getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): HumanUiLocatorLike;
  setInputFiles?(files: string): Promise<void>;
};

export type HumanUiPageLike = HumanPacingPageLike &
  Pick<PlaywrightInputPageMethods, "waitForFunction"> & {
    evaluate<T, A = unknown>(fn: ((arg: A) => T | Promise<T>) | string, arg?: A): Promise<T>;
    getByRole(role: string, options?: { name?: string | RegExp; exact?: boolean }): HumanUiLocatorLike;
    locator(selector: string): HumanUiLocatorLike;
  };

export type HumanFrameLike = EvalTargetLike & {
  url(): string;
  name(): string;
  waitForLoadState?(state?: "load" | "domcontentloaded" | "networkidle", options?: { timeout?: number }): Promise<void>;
};

export type FrameSignals = {
  readonly hasCaptcha: boolean;
  readonly hasPasswordInput: boolean;
  readonly hasOtpInput: boolean;
  readonly hasMfaChallenge?: boolean;
  readonly hasMbiInput: boolean;
  readonly hasBankInput: boolean;
  readonly hasCardInput: boolean;
  readonly hasFileInput: boolean;
  readonly hasAccountLookupInput?: boolean;
  readonly hasZipInput?: boolean;
  readonly hasOAuthFlow?: boolean;
  readonly url: string;
};

export type LocatedFieldPoint = {
  readonly x: number;
  readonly y: number;
  readonly hint?: string;
  readonly inputType?: string;
  readonly valueLength?: number;
};

export type LocateOp =
  | { readonly mode: "inspect" }
  | { readonly mode: "locate_label"; readonly label: string }
  | {
      readonly mode: "locate_fields";
      readonly kind: "password" | "otp" | "mbi" | "bank" | "card" | "account_lookup";
      readonly onlyRole?: string;
      readonly onlyRoleOrdinal?: number;
    }
  | { readonly mode: "locate_submit"; readonly kind: "password" | "otp" | "generic" };

export type LocatedFieldPlan = {
  readonly fields: readonly { readonly role: string; readonly point: LocatedFieldPoint }[];
  readonly submit?: LocatedFieldPoint;
};

export function requestLocalHttp(args: {
  readonly url: string;
  readonly method?: "GET" | "POST";
  readonly headers?: Record<string, string>;
  readonly body?: string;
}): Promise<{ readonly status: number; readonly body: string } | undefined> {
  const parsed = URL.parse(args.url);
  if (!parsed) return Promise.resolve(undefined);
  const method = args.method ?? "GET";
  const headers = args.headers ?? {};
  if (parsed.protocol === "https:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
    return new Promise((resolve) => {
      const ca = [...rootCertificates, createLoopbackTlsCert("127.0.0.1").cert];
      const req = https.request(parsed, { method, headers, ca, timeout: 5_000 }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 500, body: Buffer.concat(chunks).toString("utf8") }));
      });
      req.on("error", () => resolve(undefined));
      req.on("timeout", () => {
        req.destroy();
        resolve(undefined);
      });
      if (args.body) req.write(args.body);
      req.end();
    });
  }
  return fetch(args.url, {
    method,
    headers,
    ...(args.body ? { body: args.body } : {}),
    signal: AbortSignal.timeout(5_000),
  })
    .then(async (res) => ({ status: res.status, body: await res.text() }))
    .catch(() => undefined);
}

export async function fetchLocalText(rawUrl: string, headers: Record<string, string>): Promise<string | undefined> {
  const res = await requestLocalHttp({ url: rawUrl, method: "GET", headers });
  return res && res.status >= 200 && res.status < 300 ? res.body : undefined;
}

function stringHeaders(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

function readConnectorSpec(raw: unknown): { readonly url: string; readonly headers: Record<string, string> } | undefined {
  if (!isRecord(raw)) return undefined;
  const url = asString(raw.baseUrl) || asString(raw.url);
  if (!url) return undefined;
  const headers = stringHeaders(raw.headers);
  const token = asString(raw.token) || asString(raw.bearerToken);
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return { url, headers };
}

export async function fetchLatestSmsCode(agentInputs: Record<string, unknown>): Promise<string | undefined> {
  const candidates: { readonly url: string; readonly headers: Record<string, string> }[] = [];
  const smsConn = readConnectorSpec(agentInputs.smsConnector);
  if (smsConn) candidates.push(smsConn);
  const smsUrl = asString(agentInputs.smsUrl);
  if (smsUrl) candidates.push({ url: smsUrl, headers: {} });
  for (const item of candidates) {
    const body = await fetchLocalText(item.url, item.headers);
    if (!body) continue;
    const matches = [...body.matchAll(/\b(\d{6})\b/gu)];
    const last = matches.at(-1);
    if (last?.[1]) return last[1];
  }
  return undefined;
}

export async function approveExternalMobilePush(agentInputs: Record<string, unknown>): Promise<boolean> {
  const explicit = readConnectorSpec(agentInputs.mobilePushConnector);
  let target = explicit;
  if (!target) {
    const fallback = readConnectorSpec(agentInputs.smsConnector) ?? readConnectorSpec(agentInputs.connector);
    const parsed = fallback ? URL.parse(fallback.url) : null;
    if (fallback && parsed) {
      target = {
        url: `${parsed.origin}/connector/mobile-push/approve`,
        headers: fallback.headers,
      };
    }
  }
  if (!target) return false;
  let trimmedUrl = target.url;
  while (trimmedUrl.endsWith("/")) trimmedUrl = trimmedUrl.slice(0, -1);
  const approveUrl = trimmedUrl.endsWith("/approve") ? trimmedUrl : `${trimmedUrl}/approve`;
  const res = await requestLocalHttp({
    url: approveUrl,
    method: "POST",
    headers: { ...target.headers, "content-type": "application/json" },
    body: JSON.stringify({ approved: true }),
  });
  return Boolean(res && res.status >= 200 && res.status < 300);
}

export async function locateInFrame(
  target: EvalTargetLike,
  op: LocateOp,
): Promise<FrameSignals | LocatedFieldPoint | LocatedFieldPlan | null> {
  return target.evaluate<FrameSignals | LocatedFieldPoint | LocatedFieldPlan | null, LocateOp>((arg) => {
    const isShadowRoot = (node: Node): node is ShadowRoot => node.nodeType === 11 && "host" in node;
    const collectDeep = (root: Document | ShadowRoot): Element[] => {
      const out: Element[] = [];
      for (const el of root.querySelectorAll("*")) {
        out.push(el);
        if (el.shadowRoot) out.push(...collectDeep(el.shadowRoot));
        if (el.tagName === "IFRAME") {
          try { const doc = (el as HTMLIFrameElement).contentDocument; if (doc) out.push(...collectDeep(doc)); } catch { continue; }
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
    const visible = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && (el.ownerDocument.defaultView ?? window).getComputedStyle(el).visibility !== "hidden";
    };
    const hintOf = (el: HTMLInputElement) =>
      `${el.labels?.[0]?.textContent ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.placeholder} ${el.name} ${el.id} ${el.getAttribute("autocomplete") ?? ""}`;
    const buttonText = (b: HTMLElement) => {
      const own = b.textContent || (b.tagName === "INPUT" ? (b as HTMLInputElement).value : "") || b.getAttribute("aria-label") || "";
      if (own.trim() !== "") return own.trim();
      const root = b.getRootNode();
      return isShadowRoot(root) ? (root.host.textContent || root.host.getAttribute("aria-label") || "").trim() : "";
    };
    const findSubmit = (form: HTMLFormElement | null, btns: readonly HTMLElement[], fallbackRe: RegExp): HTMLElement | null => {
      const raw = form?.querySelector<HTMLElement>('button[type="submit"], input[type="submit"], button:not([type="button"]), [type="submit"]') ?? btns.find((b) => fallbackRe.test(buttonText(b))) ?? null;
      return raw?.shadowRoot?.querySelector<HTMLElement>('button, input[type="submit"]') ?? raw;
    };
    const elementPoint = (el: HTMLElement, shouldScroll = true): LocatedFieldPoint => {
      if (shouldScroll) el.scrollIntoView({ block: "center", inline: "center" });
      const rect = el.getBoundingClientRect();
      const inp = el.tagName === "INPUT" ? (el as HTMLInputElement) : null;
      const centerInp = inp !== null && (inp.type === "checkbox" || inp.type === "radio");
      let pointX = inp && !centerInp ? rect.left + Math.min(rect.width * 0.35, 64) : rect.left + rect.width / 2;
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
        if (shouldScroll && typeof parentWin.scrollBy === "function" && viewHeight > 0 && (targetTop < 24 || targetTop > viewHeight - 24)) {
          parentWin.scrollBy(0, targetTop - viewHeight / 2);
          fRect = frameEl.getBoundingClientRect();
        }
        pointX += fRect.left;
        pointY += fRect.top;
        win = parentWin;
      }
      return { x: pointX, y: pointY, ...(inp ? { hint: hintOf(inp), inputType: inp.type, valueLength: inp.value.length } : {}) };
    };

    const all = collectDeep(document);
    const nonTextTypes = new Set(["radio", "checkbox", "submit", "button", "reset", "file", "hidden", "image"]);
    const inputs = all.filter((el): el is HTMLInputElement =>
      el.tagName === "INPUT" && !nonTextTypes.has((el as HTMLInputElement).type.toLowerCase()) && visible(el) && !(el as HTMLInputElement).disabled && !(el as HTMLInputElement).readOnly);
    const buttons = all.filter((el): el is HTMLElement =>
      el.nodeType === 1 && (el.tagName === "BUTTON" || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "submit") || el.getAttribute("role") === "button") && visible(el));

    const isOtpHint = (h: string) =>
      /\b(code|otp|verify|verification|token|mfa|2fa|one[- ]time)\b/iu.test(h) &&
      !/\b(?:zip|postal|area|promo|coupon|security|country|sort|access|discount|referral)[\s-]*code\b/iu.test(h) &&
      (/\b(?:code|otp|token|mfa|2fa|one[- ]time|passcode|pin)\b/iu.test(h) ||
        !/\b(?:routing|account|e-?mail|password|card|checking|savings|phone|address|name)\b/iu.test(h));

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
      const hasPasswordField = inputs.some((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      const isLoginScreen = /\/(?:identity|login|logon|signin|sign-in|auth|authentication)\b/iu.test(`${location.pathname}${location.hash}`) || /\b(?:sign\s+in|log\s+in|account\s+sign[- ]in)\b/iu.test(combinedText);
      const hasLoginIdentifierInput = !hasPasswordField && isLoginScreen && inputs.some((el) => (el.type === "email" || el.type === "text") && /\b(?:email|user\s*name|user\s*id|login)\b/iu.test(hintOf(el))) && buttons.some((b) => /^(?:next|continue|sign\s*in|log\s*in)$/iu.test(buttonText(b)));
      const hasPasswordInput = hasPasswordField || hasLoginIdentifierInput;
      const hasOtpInput = inputs.some((el) => el.type !== "password" && isOtpHint(hintOf(el)) && el.value.trim() === "");
      const hasRouting = inputs.some((el) => /\brouting\b/iu.test(hintOf(el)));
      const hasCardInput = inputs.some((el) => ((/\b(card\s*number|cardnumber|cc-number)\b/iu.test(hintOf(el)) && !/\b(?:optional|only\s+if)\b/iu.test(hintOf(el)) && !hasRouting) || (el.type === "password" && /\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)))) && el.value.trim() === "");
      const hasAccountLookupInput = !hasRouting && inputs.some((el) => /\b(?:account|customer)\s*(?:number|no\.?|id|#)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder|bank|checking|savings)\b/iu.test(hintOf(el)) && el.value.trim() === "") && inputs.some((el) => /\b(?:zip|postal|dob|birth|last\s*name)\b/iu.test(hintOf(el)));
      const hasMfaHeading = /\b(?:confirm\s+your\s+identity|verify\s+your\s+identity|two[- ]step|2[- ]step|multi[- ]factor|sign\s+into\s+our\s+mobile\s+app|choose\s+how\s+to\s+confirm|notification\s+to\s+your\s+registered)\b/iu.test(combinedText);
      const hasMfaControl = /\b(?:try\s+a\s+different\s+method|get\s+a\s+text|get\s+an?\s+(?:email|code)|send\s+(?:a\s+)?(?:verification\s+)?(?:text|code)|sign\s+in\s+on\s+registered)\b/iu.test(combinedText);
      return {
        hasCaptcha,
        hasPasswordInput,
        hasOtpInput,
        hasMfaChallenge: !hasPasswordInput && !hasOtpInput && hasMfaHeading && hasMfaControl,
        hasMbiInput: inputs.some((el) => /\b(mbi|medicare|beneficiary)\b/iu.test(hintOf(el)) && el.value.trim() === ""),
        hasBankInput: inputs.some((el) => /\brouting\b|\b(?:bank|checking|savings)\s+account\b/iu.test(hintOf(el)) && el.value.trim() === ""),
        hasCardInput,
        hasFileInput: all.some((el) => el.tagName === "INPUT" && (el as HTMLInputElement).type === "file" && ((el as HTMLInputElement).files?.length ?? 0) === 0),
        hasAccountLookupInput,
        hasZipInput: !hasRouting && !hasCardInput && inputs.some((el) => /\bzip(?:\s*code)?\b/iu.test(hintOf(el)) && el.value.trim() === ""),
        hasOAuthFlow: /\/(?:oauth|authorize|signin\/chooser|consent)\b/iu.test(location.pathname) && (hasPasswordInput || /\b(?:choose an account|wants access to your|sign in with)\b/iu.test(combinedText)),
        url: location.href,
      };
    }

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
      const normText = (raw: string) => raw.toLowerCase().replace(/(\d),(?=\d{3}\b)/gu, "$1").replace(/\s+/gu, " ").replace(/[.!?:]+$/u, "").trim();
      const wantedNorm = normText(wanted);
      const norm = (el: HTMLElement) => normText(controlLabel(el));
      const hasWordPhrase = (haystack: string, needle: string): boolean => {
        if (!needle) return false;
        let idx = haystack.indexOf(needle);
        while (idx !== -1) {
          const before = idx === 0 ? "" : haystack[idx - 1] ?? "";
          const after = haystack[idx + needle.length] ?? "";
          if (!/[a-z0-9]/u.test(before) && !/[a-z0-9]/u.test(after)) return true;
          idx = haystack.indexOf(needle, idx + 1);
        }
        return false;
      };
      const topModal = all.filter((el): el is HTMLElement => el.nodeType === 1 && visible(el) && (el.getAttribute("role") === "alertdialog" || (el.getAttribute("role") === "dialog" && el.getAttribute("aria-modal") === "true") || (el.tagName === "DIALOG" && (el as HTMLDialogElement).open))).at(-1);
      if (/\b(?:box|input|field|textbox|search\s*bar)\b/iu.test(wantedNorm) && !/\bcheck\s*box\b/iu.test(wantedNorm)) {
        const fieldKey = wantedNorm.replace(/^(?:the\s+)?/u, "").replace(/\b(?:box|input|field|textbox|bar)\b/gu, "").trim();
        const textboxes = all.filter((el): el is HTMLElement => el.nodeType === 1 && visible(el) && ((el.tagName === "INPUT" && !nonTextTypes.has((el as HTMLInputElement).type.toLowerCase())) || el.tagName === "TEXTAREA" || el.getAttribute("role") === "textbox" || el.getAttribute("role") === "searchbox"));
        const boxMatch = fieldKey ? textboxes.find((el) => hasWordPhrase(normText(hintOf(el as HTMLInputElement)), fieldKey)) : textboxes[0];
        if (boxMatch) return elementPoint(boxMatch);
        if (/\b(?:input|field|textbox|search\s*bar)\b/iu.test(wantedNorm)) return null;
      }
      const wantedClean = wantedNorm.replace(/^(?:the\s+)/u, "").replace(/\s+(?:link|button|tab|option|check\s*box|box|toggle|switch)$/u, "").trim() || wantedNorm;
      const stop = new Set(["the", "a", "an", "to", "for", "of", "on", "in", "it", "my", "your", "this", "that", "is", "are", "and", "or", "with"]);
      const toks = wantedClean.split(/[^a-z0-9]+/u).filter((t) => t.length >= 2 && !stop.has(t));
      const matchInPool = (pool: readonly HTMLElement[]): HTMLElement | undefined => {
        let hit = pool.find((el) => norm(el) === wantedClean) ?? pool.find((el) => hasWordPhrase(norm(el), wantedClean)) ?? pool.find((el) => { const n = norm(el); return n.length >= 6 && hasWordPhrase(wantedClean, n); });
        if (!hit && toks.length >= 2) hit = pool.find((el) => (el.tagName === "LABEL" || (el.tagName === "INPUT" && ((el as HTMLInputElement).type === "checkbox" || (el as HTMLInputElement).type === "radio")) || /^(?:checkbox|radio|switch)$/u.test(el.getAttribute("role") ?? "")) && toks.every((t) => hasWordPhrase(norm(el), t)));
        if (!hit && /\b(?:check\s*box|box|authorize|authorization|agree|terms|consent|acknowledge|certify|attest)\b/iu.test(wantedNorm)) {
          const darkBoxRe = /\b(?:auto\s*-?\s*pay|subscribe|marketing|promotional|newsletter|upgrade|protection|roadside|umbrella|green\s+energy|express)\b/iu;
          const safeUnchecked = pool.filter((el): el is HTMLInputElement => el.tagName === "INPUT" && (el as HTMLInputElement).type === "checkbox" && !(el as HTMLInputElement).checked && !(el as HTMLInputElement).disabled && (!darkBoxRe.test(norm(el)) || darkBoxRe.test(wantedNorm)));
          const reqBoxes = safeUnchecked.filter((el) => el.required);
          hit = safeUnchecked.find((el) => /\b(?:authorize|authorization|agree|terms|consent|acknowledge|confirm|certify|accept)\b/iu.test(norm(el))) ?? (reqBoxes.length === 1 ? reqBoxes[0] : safeUnchecked.length === 1 ? safeUnchecked[0] : undefined);
        }
        return hit;
      };
      const modalPool = topModal ? clickables.filter((el) => topModal.contains(el)) : [];
      const match = (modalPool.length > 0 ? matchInPool(modalPool) : undefined) ?? matchInPool(clickables) ?? all.find((el): el is HTMLElement => el.nodeType === 1 && el.tagName.includes("-") && visible(el) && normText(el.textContent || "") === wantedClean);
      if (!match) return null;
      const labelCtrl = match.tagName === "LABEL" ? (match as HTMLLabelElement).control : null;
      const labelControl = labelCtrl && labelCtrl.nodeType === 1 && visible(labelCtrl) ? labelCtrl : null;
      return elementPoint(labelControl ?? match.shadowRoot?.querySelector<HTMLElement>('button, a, [role="button"], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"]') ?? match);
    }

    if (arg.mode === "locate_submit") {
      const pw = inputs.find((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      const loginUser = inputs.find((el) => (el.type === "email" || el.type === "text") && /\b(?:email|user\s*name|user\s*id|login)\b/iu.test(hintOf(el)));
      const otp = inputs.find((el) => el.type !== "password" && isOtpHint(hintOf(el)));
      const anchor = arg.kind === "password" ? (pw ?? loginUser) : arg.kind === "otp" ? otp : (pw ?? otp ?? inputs[0]);
      const form = anchor ? enclosingForm(anchor) : null;
      const btn = findSubmit(form, buttons, /\b(sign in|log in|login|logon|verify|confirm|submit|continue|next|search|find|look\s*up|lookup)\b/iu);
      return btn ? elementPoint(btn) : null;
    }

    const rawFields: { role: string; el: HTMLInputElement }[] = [];
    const addInput = (role: string, el: HTMLInputElement | undefined) => { if (el) rawFields.push({ role, el }); };
    const targeting = arg.onlyRole !== undefined;
    const findField = (re: RegExp, skip?: HTMLInputElement) => inputs.find((el) => el !== skip && re.test(hintOf(el)) && (targeting || el.value.trim() === ""));

    if (arg.kind === "password") {
      const pw = inputs.find((el) => el.type === "password" && !/\b(?:cvv|cvc|csc|security\s*code)\b/iu.test(hintOf(el)));
      if (pw) {
        addInput("username", inputs.find((el) => el !== pw && (el.type === "email" || el.type === "text" || el.type === "tel") && (targeting || el.value.trim() === "")));
        if (targeting || pw.value.trim() === "") addInput("password", pw);
      } else {
        const isLogin = /\/(?:identity|login|logon|signin|sign-in|auth|authentication)\b/iu.test(`${location.pathname}${location.hash}`) || /\b(?:sign\s+in|log\s+in)\b/iu.test((document.body?.innerText || "").slice(0, 2000));
        if (isLogin) addInput("username", inputs.find((el) => (el.type === "email" || el.type === "text") && /\b(?:email|user\s*name|user\s*id|login)\b/iu.test(hintOf(el))));
      }
    } else if (arg.kind === "otp") {
      const otp = inputs.find((el) => el.type !== "password" && isOtpHint(hintOf(el)));
      if (!otp) return { fields: [] };
      addInput("otp", otp);
    } else if (arg.kind === "card") {
      const card = inputs.find((el) => /\b(card\s*number|cardnumber|cc-number)\b/iu.test(hintOf(el)));
      if (!card) return { fields: [] };
      addInput("number", card);
      addInput("exp", inputs.find((el) => /\b(exp|expiry|expiration)\b/iu.test(hintOf(el))));
      addInput("cvv", inputs.find((el) => /\b(cvv|cvc|security\s*code)\b/iu.test(hintOf(el))));
      addInput("name", findField(/\b(name\s*on\s*card|cardholder)\b/iu));
    } else if (arg.kind === "bank") {
      const routings = inputs.filter((el) => /\brouting\b/iu.test(hintOf(el)));
      const explicitAccts = inputs.filter((el) => /\b(?:(?:bank|checking|savings)\s+account|(?:re-?type|confirm|re-?enter|verify)\s+(?:your\s+)?(?:bank\s+|checking\s+)?account)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder)\b/iu.test(hintOf(el)));
      if (routings.length === 0 && explicitAccts.length === 0) return { fields: [] };
      const acctInputs = routings.length > 0 ? inputs.filter((el) => /\b(?:account|checking)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder)\b/iu.test(hintOf(el)) && !/(?<!re-?)\baccount\s+type\b/iu.test(hintOf(el))) : explicitAccts;
      for (const r of routings) addInput("routing", r);
      for (const acct of acctInputs) addInput("account", acct);
      addInput("name", findField(/\b(name|holder)\b/iu));
      for (const em of inputs.filter((el) => (el.type === "email" || /\be-?mail\b/iu.test(hintOf(el))) && (targeting || el.value.trim() === ""))) addInput("email", em);
      addInput("zip", findField(/\b(?:zip|postal)\b/iu));
    } else if (arg.kind === "mbi") {
      const mbi = inputs.find((el) => /\b(mbi|medicare|beneficiary)\b/iu.test(hintOf(el)));
      if (!mbi) return { fields: [] };
      addInput("mbi", mbi);
      addInput("name", findField(/\b(?:full\s+(?:legal\s+)?name|legal\s+name|beneficiary\s+name|your\s+name)\b/iu, mbi));
      addInput("dob", findField(/\b(?:dob|date\s+of\s+birth|birth\s*date)\b/iu, mbi));
      addInput("zip", findField(/\bzip\b/iu, mbi));
    } else {
      const acct = inputs.find((el) => /\b(?:account|customer)\s*(?:number|no\.?|id|#)\b/iu.test(hintOf(el)) && !/\b(?:routing|name|holder|bank|checking|savings)\b/iu.test(hintOf(el)) && (targeting || el.value.trim() === ""));
      if (acct) {
        addInput("accountNumber", acct);
        addInput("zip", findField(/\bzip\b/iu));
        addInput("dob", findField(/\b(?:dob|birth)\b/iu));
        addInput("lastName", findField(/\blast\s*name\b/iu));
      } else {
        const zipOnly = findField(/\bzip(?:\s*code)?\b/iu);
        if (!zipOnly) return { fields: [] };
        addInput("zip", zipOnly);
      }
    }

    if (targeting) {
      const matching = rawFields.filter((f) => f.role === arg.onlyRole);
      const chosen = matching[arg.onlyRoleOrdinal ?? 0];
      return chosen ? { fields: [{ role: chosen.role, point: elementPoint(chosen.el, true) }] } : { fields: [] };
    }
    return { fields: rawFields.map((f) => ({ role: f.role, point: elementPoint(f.el, false) })) };
  }, op);
}

export async function inspectFrameSignals(target: EvalTargetLike): Promise<FrameSignals | null> {
  const inspected = await locateInFrame(target, { mode: "inspect" }).catch(() => null);
  return inspected && typeof inspected === "object" && "hasCaptcha" in inspected ? inspected : null;
}

export async function getEmbeddedFrameOffset(page: HumanUiPageLike, inEmbeddedIframe: boolean): Promise<{ readonly left: number; readonly top: number } | null> {
  if (!inEmbeddedIframe) return { left: 0, top: 0 };
  const frameRect = await page.evaluate(() => {
    const el = document.querySelector<HTMLIFrameElement>("iframe[data-page]");
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  if (!frameRect || frameRect.width <= 0 || frameRect.height <= 0) return null;
  return { left: frameRect.left, top: frameRect.top };
}

export async function clickLocatedPoint(args: {
  readonly page: HumanUiPageLike;
  readonly point: LocatedFieldPoint | null | undefined;
  readonly inEmbeddedIframe: boolean;
  readonly humanMode: boolean;
}): Promise<boolean> {
  if (!args.point) return false;
  const offset = await getEmbeddedFrameOffset(args.page, args.inEmbeddedIframe);
  if (!offset) return false;
  await glideAndClickPoint(args.page, offset.left + args.point.x, offset.top + args.point.y, args.humanMode);
  return true;
}

async function clearAndTypeRealKeyboard(args: {
  readonly page: HumanUiPageLike;
  readonly point: LocatedFieldPoint;
  readonly value: string;
  readonly inEmbeddedIframe: boolean;
  readonly humanMode: boolean;
}): Promise<boolean> {
  if (!args.page.keyboard || !args.value) return false;
  const clicked = await clickLocatedPoint({
    page: args.page,
    point: args.point,
    inEmbeddedIframe: args.inEmbeddedIframe,
    humanMode: args.humanMode,
  });
  if (!clicked) return false;
  await args.page.waitForTimeout(args.humanMode ? 100 : 25);
  if ((args.point.valueLength ?? 0) > 0 && typeof args.page.keyboard.press === "function") {
    const selectAllKey = process.platform === "darwin" ? "Meta+a" : "Control+a";
    await args.page.keyboard.press(selectAllKey);
    await args.page.keyboard.press("Backspace");
  }
  await args.page.keyboard.type(args.value, { delay: args.humanMode ? 45 : 5 });
  return true;
}

export type RealKeyboardEntryPayload =
  | { readonly kind: "password"; readonly email: string; readonly username?: string; readonly password: string }
  | { readonly kind: "otp"; readonly code: string }
  | { readonly kind: "mbi"; readonly mbi: string; readonly zip: string; readonly name?: string; readonly dob?: string }
  | {
      readonly kind: "bank";
      readonly routing: string;
      readonly account: string;
      readonly name: string;
      readonly email?: string;
      readonly zip?: string;
    }
  | { readonly kind: "card"; readonly number: string; readonly exp: string; readonly cvv: string; readonly name: string }
  | {
      readonly kind: "account_lookup";
      readonly accountNumber: string;
      readonly zip?: string;
      readonly dob?: string;
      readonly lastName?: string;
    };

export async function typeFieldsWithRealKeyboard(args: {
  readonly page: HumanUiPageLike;
  readonly target: EvalTargetLike;
  readonly payload: RealKeyboardEntryPayload;
  readonly inEmbeddedIframe: boolean;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly submitAfter?: boolean;
}): Promise<boolean> {
  const located = await locateInFrame(args.target, { mode: "locate_fields", kind: args.payload.kind }).catch(() => null);
  if (!located || !("fields" in located) || located.fields.length === 0) return false;

  const valueFor = (role: string, pt: LocatedFieldPoint): string => {
    const p = args.payload;
    if (p.kind === "password") {
      if (role === "password") return p.password;
      const uHint = pt.hint ?? "";
      const wantsEmail = pt.inputType === "email" || /\bemail\b/iu.test(uHint);
      const wantsUsername = /\b(?:user\s*name|user\s*id|login)\b/iu.test(uHint) && !wantsEmail;
      return wantsUsername ? p.username || p.email : wantsEmail ? p.email || p.username || "" : p.username || p.email;
    }
    if (p.kind === "otp") return role === "otp" ? p.code : "";
    if (p.kind === "card") {
      if (role === "number") return p.number;
      if (role === "exp") return p.exp;
      if (role === "cvv") return p.cvv;
      if (role === "name") return p.name;
      return "";
    }
    if (p.kind === "bank") {
      if (role === "routing") return p.routing;
      if (role === "account") return p.account;
      if (role === "name") return p.name;
      if (role === "email") return p.email ?? "";
      if (role === "zip") return p.zip ?? "";
      return "";
    }
    if (p.kind === "mbi") {
      if (role === "mbi") return p.mbi;
      if (role === "name") return p.name ?? "";
      if (role === "dob") return p.dob ?? "";
      if (role === "zip") return p.zip;
      return "";
    }
    if (role === "accountNumber") return p.accountNumber;
    if (role === "zip") return p.zip ?? "";
    if (role === "dob") return p.dob ?? "";
    if (role === "lastName") return p.lastName ?? "";
    return "";
  };

  let typedAny = false;
  const roleSeen = new Map<string, number>();
  for (const field of located.fields) {
    const ord = roleSeen.get(field.role) ?? 0;
    roleSeen.set(field.role, ord + 1);
    const val = valueFor(field.role, field.point);
    if (!val) continue;
    const freshPlan = await locateInFrame(args.target, {
      mode: "locate_fields",
      kind: args.payload.kind,
      onlyRole: field.role,
      onlyRoleOrdinal: ord,
    }).catch(() => null);
    const freshPoint =
      freshPlan && "fields" in freshPlan && freshPlan.fields[0]
        ? freshPlan.fields[0].point
        : field.point;
    const ok = await clearAndTypeRealKeyboard({
      page: args.page,
      point: freshPoint,
      value: val,
      inEmbeddedIframe: args.inEmbeddedIframe,
      humanMode: args.humanMode,
    });
    if (ok) {
      typedAny = true;
      if (args.humanMode) {
        await humanDwell(args.page, args.recorder, scaledDwellMs(300, args.dwellMs));
      }
    }
  }
  if (!typedAny) return false;

  if (args.submitAfter) {
    await humanDwell(args.page, args.recorder, scaledDwellMs(500, args.dwellMs));
    const submitPt = (await locateInFrame(args.target, {
      mode: "locate_submit",
      kind: args.payload.kind === "password" ? "password" : args.payload.kind === "otp" ? "otp" : "generic",
    }).catch(() => null)) as LocatedFieldPoint | null;
    if (submitPt && "x" in submitPt) {
      await clickLocatedPoint({
        page: args.page,
        point: submitPt,
        inEmbeddedIframe: args.inEmbeddedIframe,
        humanMode: args.humanMode,
      });
    } else if (typeof args.page.keyboard?.press === "function") {
      await args.page.keyboard.press("Enter");
    }
    await args.page.waitForTimeout(450);
  }
  return true;
}

export async function attachFileWithLocator(target: EvalTargetLike, sampleFilePath: string | undefined): Promise<boolean> {
  if (!sampleFilePath || !existsSync(sampleFilePath)) return false;
  const fileInput = target.locator('input[type="file"]').first();
  if ((await fileInput.count()) > 0 && typeof fileInput.setInputFiles === "function") {
    await fileInput.setInputFiles(sampleFilePath);
    return true;
  }
  return false;
}

async function clickIfVisibleWithDwell(args: {
  readonly page: HumanUiPageLike;
  readonly locator: HumanUiLocatorLike;
  readonly humanMode: boolean;
  readonly dwellTargetMs: number;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<boolean> {
  if ((await args.locator.count()) === 0 || !(await args.locator.isVisible().catch(() => false))) {
    return false;
  }
  await glideAndClickLocator(args.page, args.locator, args.humanMode, 10_000);
  if (args.dwellTargetMs > 0) {
    await humanDwell(args.page, args.recorder, scaledDwellMs(args.dwellTargetMs, args.dwellMs));
  }
  return true;
}

async function openGraceEmailSurface(args: {
  readonly page: HumanUiPageLike;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<boolean> {
  const { page, humanMode, dwellMs, recorder } = args;
  const tap = (locator: HumanUiLocatorLike, dwellTargetMs = 900) =>
    clickIfVisibleWithDwell({ page, locator, humanMode, dwellTargetMs, dwellMs, ...(recorder ? { recorder } : {}) });
  const directOpenBtn = page.getByRole("button", { name: "Open Grace Email", exact: true }).first();
  if (await tap(directOpenBtn)) return true;
  const signInHelpBtn = page.getByRole("button", { name: /Sign-in help/iu }).first();
  if (await tap(signInHelpBtn, 0)) {
    await page.waitForTimeout(300);
    if (await tap(directOpenBtn)) return true;
  }
  const emailCard = page.locator('[data-home-card="email"] button').first();
  if (await tap(emailCard)) return true;
  const railHome = page.getByRole("button", { name: "Home", exact: true }).first();
  if (await tap(railHome, 0)) {
    await emailCard.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
    if (await tap(emailCard)) return true;
  }
  return false;
}

async function returnFromGraceEmailToBrowser(args: {
  readonly page: HumanUiPageLike;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
}): Promise<void> {
  const { page, humanMode, dwellMs, recorder } = args;
  await clickIfVisibleWithDwell({
    page,
    locator: page.getByRole("button", { name: "Close Email", exact: true }).first(),
    humanMode,
    dwellTargetMs: 0,
    dwellMs,
  });
  const internetBtn = page.getByRole("button", { name: "Internet", exact: true }).first();
  await internetBtn.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
  await clickIfVisibleWithDwell({
    page,
    locator: internetBtn,
    humanMode,
    dwellTargetMs: 700,
    dwellMs,
    ...(recorder ? { recorder } : {}),
  });
  await waitForBrowserFrameReady(page, false, 15_000);
  await page.waitForTimeout(250);
}

const emailChromeButtonPattern =
  "^(?:Inbox|Sent|Drafts|Trash|Outbox)(?:\\s+\\d+)?$|^(?:New email|Load more|Back to|Close Email|Move to Trash|Reply|Forward|Delete|Check again|Go to Account|Go to Email & calendar|Ask Grace|Connect your email|All inboxes)$";

function findInboxEmailRowBox(args: {
  readonly patternSource: string;
  readonly chromePattern: string;
  readonly scrollIntoView: boolean;
}): { readonly x: number; readonly y: number } | null {
  const re = new RegExp(args.patternSource, "iu");
  const chromeRe = new RegExp(args.chromePattern, "iu");
  const sensitive = document.querySelector('section[data-sensitive="true"]');
  if (!sensitive) return null;
  const rows = Array.from(sensitive.querySelectorAll<HTMLButtonElement>("button")).filter((b) => {
    if (b.closest("nav") || b.hasAttribute("aria-current")) return false;
    const text = (b.innerText || "").trim();
    return text.length > 4 && !chromeRe.test(text);
  });
  const el = rows.find((b) => re.test(b.innerText || "")) ?? rows[0];
  if (!el) return null;
  if (args.scrollIntoView) el.scrollIntoView({ block: "center", inline: "center" });
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

async function waitForEmailInboxRows(page: HumanUiPageLike, timeoutMs = 10_000): Promise<boolean> {
  return page
    .waitForFunction(
      findInboxEmailRowBox,
      { patternSource: ".", chromePattern: emailChromeButtonPattern, scrollIntoView: false },
      { timeout: timeoutMs },
    )
    .then(() => true)
    .catch(() => false);
}

async function openMatchingEmailRow(page: HumanUiPageLike, preferenceRe: RegExp, humanMode: boolean): Promise<boolean> {
  const rowBox = await page.evaluate(findInboxEmailRowBox, {
    patternSource: preferenceRe.source,
    chromePattern: emailChromeButtonPattern,
    scrollIntoView: true,
  });
  if (!rowBox) return false;
  await glideAndClickPoint(page, rowBox.x, rowBox.y, humanMode);
  await page.waitForFunction(
    () => {
      const back = Array.from(document.querySelectorAll("button")).find((b) => /^Back to /iu.test((b.innerText || "").trim()));
      return Boolean(back);
    },
    undefined,
    { timeout: 10_000 },
  ).catch(() => undefined);
  return true;
}

export async function waitForBrowserFrameReady(
  page: HumanUiPageLike,
  requireHttpsAddress = false,
  timeoutMs = 30_000,
): Promise<boolean> {
  return page
    .waitForFunction(
      (needsHttps: boolean) => {
        const frame = document.querySelector<HTMLIFrameElement>("iframe[data-page]");
        const addr = document.querySelector<HTMLInputElement>('input[aria-label="Address"]');
        const rect = frame?.getBoundingClientRect();
        const tabSpinner = document.querySelector('section[aria-label="Internet"] [role="tab"] svg.animate-spin');
        const addrOk = needsHttps
          ? Boolean(addr && addr.value.startsWith("https://") && !addr.value.includes("/enter/episode-"))
          : !addr || !addr.value.includes("/enter/episode-");
        return Boolean(frame && !frame.hidden && rect && rect.width > 200 && rect.height > 200 && addrOk && !tabSpinner);
      },
      requireHttpsAddress,
      { timeout: timeoutMs },
    )
    .then(() => true)
    .catch(() => false);
}

export async function readEmailOtpViaGraceEmail(args: {
  readonly page: HumanUiPageLike;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly onCapture?: (name: string) => Promise<void>;
}): Promise<string | undefined> {
  const opened = await openGraceEmailSurface(args);
  if (!opened) return undefined;
  let code: string | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const hasRows = await waitForEmailInboxRows(args.page, 6_000);
    if (hasRows) {
      await args.onCapture?.("email_2fa_inbox.png");
      const openedRow = await openMatchingEmailRow(
        args.page,
        /\b(?:verification|security\s+code|one[- ]time|confirm\s+your\s+identity|sign[\s-]*in\s+code|passcode|otp|code)\b/iu,
        args.humanMode,
      );
      if (openedRow) {
        await humanDwell(args.page, args.recorder, scaledDwellMs(900, args.dwellMs));
        await args.onCapture?.("email_2fa_message.png");
        const bodyText = await args.page.evaluate(() => {
          const sensitive = document.querySelector<HTMLElement>('section[data-sensitive="true"]');
          return (sensitive?.innerText || "").trim();
        });
        const match = /\b(\d{6})\b/u.exec(bodyText);
        if (match?.[1]) {
          code = match[1];
          break;
        }
        const backBtn = args.page.getByRole("button", { name: /^Back to /iu }).first();
        if ((await backBtn.count()) > 0 && await backBtn.isVisible().catch(() => false)) {
          await glideAndClickLocator(args.page, backBtn, args.humanMode, 5_000);
        }
      }
    }
    await args.page.waitForTimeout(1_200);
    await returnFromGraceEmailToBrowser(args);
    await openGraceEmailSurface(args);
  }
  await returnFromGraceEmailToBrowser(args);
  return code;
}

export async function openBillerPortalViaGraceEmail(args: {
  readonly page: HumanUiPageLike;
  readonly siteName?: string;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly onCapture?: (name: string) => Promise<void>;
}): Promise<boolean> {
  const opened = await openGraceEmailSurface(args);
  if (!opened) return false;
  const hasRows = await waitForEmailInboxRows(args.page, 12_000);
  if (!hasRows) return false;
  await args.onCapture?.("01_email_inbox.png");
  await humanDwell(args.page, args.recorder, scaledDwellMs(1000, args.dwellMs));

  const siteTokens = (args.siteName ?? "")
    .split(/[^A-Za-z0-9]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);
  const matcher =
    siteTokens.length > 0
      ? new RegExp(siteTokens.join("|"), "iu")
      : /\b(?:statement|bill|payment|account|due|welcome|notice|reminder|invoice|chase)\b/iu;
  const rowOpened = await openMatchingEmailRow(args.page, matcher, args.humanMode);
  if (!rowOpened) return false;
  await humanDwell(args.page, args.recorder, scaledDwellMs(1000, args.dwellMs));
  await args.onCapture?.("01b_email_opened.png");

  const mailLink = args.page.locator('section[data-sensitive="true"] [role="link"], section[data-sensitive="true"] a[href^="https://"]').first();
  if ((await mailLink.count()) === 0 || !(await mailLink.isVisible().catch(() => false))) {
    return false;
  }
  await glideAndClickLocator(args.page, mailLink, args.humanMode, 10_000);
  await args.page.waitForTimeout(350);

  const confirmOpenBtn = args.page.getByRole("button", { name: "Open in Browser", exact: true }).first();
  if ((await confirmOpenBtn.count()) > 0 && await confirmOpenBtn.isVisible().catch(() => false)) {
    await humanDwell(args.page, args.recorder, scaledDwellMs(600, args.dwellMs));
    await glideAndClickLocator(args.page, confirmOpenBtn, args.humanMode, 10_000);
  }

  return waitForBrowserFrameReady(args.page, false, 30_000);
}

export async function replyToEmailViaGraceEmail(args: {
  readonly page: HumanUiPageLike;
  readonly senderHint?: string;
  readonly replyText: string;
  readonly humanMode: boolean;
  readonly dwellMs: number;
  readonly recorder?: WallClockVideoRecorder;
  readonly onCapture?: (name: string) => Promise<void>;
}): Promise<boolean> {
  const { page, senderHint, replyText, humanMode, dwellMs, recorder, onCapture } = args;
  const emailSection = page.locator('section[data-sensitive="true"]').first();
  if ((await emailSection.count()) === 0 || !(await emailSection.isVisible().catch(() => false))) {
    const opened = await openGraceEmailSurface(args);
    if (!opened) return false;
  }
  const textarea = page.locator('section[data-sensitive="true"] textarea').first();
  if ((await textarea.count()) === 0 || !(await textarea.isVisible().catch(() => false))) {
    const replyBtn = page.locator('section[data-sensitive="true"]').getByRole("button", { name: "Reply", exact: true }).first();
    if ((await replyBtn.count()) === 0 || !(await replyBtn.isVisible().catch(() => false))) {
      const hasRows = await waitForEmailInboxRows(page, 10_000);
      if (!hasRows) return false;
      const matcher = senderHint ? new RegExp(senderHint.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "iu") : /.+/u;
      const rowOpened = await openMatchingEmailRow(page, matcher, humanMode);
      if (!rowOpened) return false;
      await humanDwell(page, recorder, scaledDwellMs(700, dwellMs));
    }
    await onCapture?.("email_reply_message.png");
    const visibleReplyBtn = page.locator('section[data-sensitive="true"]').getByRole("button", { name: "Reply", exact: true }).first();
    if ((await visibleReplyBtn.count()) === 0 || !(await visibleReplyBtn.isVisible().catch(() => false))) {
      return false;
    }
    await glideAndClickLocator(page, visibleReplyBtn, humanMode, 10_000);
    await humanDwell(page, recorder, scaledDwellMs(700, dwellMs));
  }
  const composeBox = page.locator('section[data-sensitive="true"] textarea').first();
  await composeBox.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
  if ((await composeBox.count()) === 0 || !(await composeBox.isVisible().catch(() => false))) {
    return false;
  }
  await glideAndTypeLocator({
    page,
    locator: composeBox,
    text: replyText,
    charDelayMs: humanMode ? 30 : 0,
    humanMode,
    timeout: 10_000,
  });
  await humanDwell(page, recorder, scaledDwellMs(600, dwellMs));
  await onCapture?.("email_reply_composed.png");

  const reviewBtn = page.locator('section[data-sensitive="true"]').getByRole("button", { name: "Review email", exact: true }).first();
  if ((await reviewBtn.count()) > 0 && await reviewBtn.isVisible().catch(() => false)) {
    await glideAndClickLocator(page, reviewBtn, humanMode, 10_000);
    await humanDwell(page, recorder, scaledDwellMs(600, dwellMs));
    const confirmSend = page.locator('section[data-sensitive="true"]').getByRole("button", { name: "Confirm and send", exact: true }).first();
    await confirmSend.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
    if ((await confirmSend.count()) === 0 || !(await confirmSend.isVisible().catch(() => false))) {
      return false;
    }
    await glideAndClickLocator(page, confirmSend, humanMode, 10_000);
  } else {
    const sendBtn = page.locator('section[data-sensitive="true"]').getByRole("button", { name: "Send", exact: true }).first();
    await sendBtn.waitFor({ state: "visible", timeout: 10_000 }).catch(() => undefined);
    if ((await sendBtn.count()) === 0 || !(await sendBtn.isVisible().catch(() => false))) {
      return false;
    }
    await glideAndClickLocator(page, sendBtn, humanMode, 10_000);
  }
  await page.waitForFunction(
    () => {
      const sensitive = document.querySelector<HTMLElement>('section[data-sensitive="true"]');
      if (!sensitive) return true;
      const hasTextarea = Boolean(sensitive.querySelector("textarea"));
      return !hasTextarea || /gmail accepted your email/iu.test(sensitive.innerText || "");
    },
    undefined,
    { timeout: 12_000 },
  ).catch(() => undefined);
  await page.waitForTimeout(500);
  await onCapture?.("email_reply_sent.png");
  return true;
}
