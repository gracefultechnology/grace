import { Effect, ManagedRuntime, Option, Schema } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, vi } from "vitest";
import { type Locator, cdp, page, userEvent } from "vitest/browser";
import { openingLine } from "../gen/app__conversation.ts";
import type { EmbeddedAgent } from "../src/agentPlugin.ts";
import { personSays } from "../src/agentTurn.ts";
import { application } from "../src/app.vibe";
import { Conversation } from "../src/conversation.vibe";
import type { PasswordVault } from "../src/passwords.vibe";
import type { SurfacePlugin, WebsiteFieldPlugin } from "../src/surfacePlugin.ts";
import { fixtureListener, tabletView } from "./screen.tsx";

export const hello = () => openingLine(false, new Date().getHours());

type Call = { method: string; options: Record<string, unknown>; graceShown: boolean };

type Sent = Record<string, unknown> & { graceShown: boolean };

const hostNavigation = ["navigate", "goBack", "goForward", "reloadSurface"];

export const graceWindow = () => document.querySelector<HTMLElement>("section[aria-label='Grace']");

export function fakePlugin(controlPage?: (options: Record<string, unknown>) => unknown, autoRoute = false, readPage?: (options: Record<string, unknown>) => unknown) {
  const calls: Call[] = [];
  const android: { allows: boolean; verdict?: Promise<void> } = { allows: true };
  const privateSignIn = { allows: true };
  const held = { starts: false };
  const starts: (() => void)[] = [];
  const unanswered: (() => void)[] = [];
  const purges: ((clean: boolean) => void)[] = [];
  const listeners = new Map<string, (event: unknown) => void>();
  const plugin = new Proxy({}, {
    get: (_, method: string) => (options: Record<string, unknown>, listener?: (event: unknown) => void) => {
      if (method === "addListener") {
        listeners.set(options as unknown as string, listener!);
        return Promise.resolve({ remove: () => Promise.resolve() });
      }
      calls.push({ method, options, graceShown: graceWindow() !== null });
      if (method === "createSurface" && options.purpose === "manual-sign-in" && !privateSignIn.allows) {
        return Promise.reject(new Error("Android private WebView unavailable"));
      }
      if (method === "readPage" && readPage) return Promise.resolve(readPage(options));
      if (method === "controlPage" && controlPage) return Promise.resolve(controlPage(options));
      if (method === "answerSitePermission") {
        const outcome = options.grant !== true ? "denied" : android.allows ? "granted" : "android-refused";
        return Promise.resolve(android.verdict).then(() => ({ granted: outcome === "granted", outcome }));
      }
      if (method === "purgeProfiles") return new Promise((resolve) => purges.push((clean) => resolve({ purged: 1, clean })));
      if (hostNavigation.includes(method)) {
        const start = () => publish("pageStarted", { id: options.id, url: options.url ?? "" });
        return Promise.resolve().then(() => held.starts ? void starts.push(start) : start());
      }
      return method === "setOcclusionRects" && !autoRoute ? new Promise<void>((resolve) => unanswered.push(resolve)) : Promise.resolve();
    },
  }) as SurfacePlugin;
  const publish = (event: string, fields: Record<string, unknown>) => {
    const { owner, session, epoch } = calls.find((c) => c.method === "createSurface")!.options;
    listeners.get(event)!({ owner, session, epoch, ...fields });
  };
  const emit = (event: string, fields: Record<string, unknown>) => act(() => Promise.resolve(publish(event, fields)));
  return {
    plugin,
    android,
    privateSignIn,
    held,
    start: () => act(() => Promise.resolve(starts.splice(0).at(-1)?.())),
    calls: (method: string): Sent[] => calls.filter((c) => c.method === method).map((c) => ({ ...c.options, graceShown: c.graceShown })),
    log: () => calls.map((c) => [c.method, c.options.id]),
    route: () => act(() => { unanswered.splice(0).forEach((resolve) => resolve()); return Promise.resolve(); }),
    unanswered: () => unanswered.length,
    report: (id: string, url: string, progress: number, state: Record<string, unknown> = {}) => emit("navigationChanged", { id, exists: true, currentUrl: url, progress, ...state }),
    ask: (event: string, fields: Record<string, unknown>) => emit(event, fields),
    started: (id: string, url = "") => emit("pageStarted", { id, url }),
    crashed: (id: string) => emit("surfaceCrashed", { id }),
    purged: (clean: boolean) => act(() => { purges.shift()!(clean); return Promise.resolve(); }),
  };
}

export function fakeWebsiteField(native: ReturnType<typeof fakePlugin>) {
  const listeners = new Map<string, (event: unknown) => void>();
  const field = { supported: true, focused: false, changes: 0 };
  const expected: unknown[] = [];
  const tell = (focused: boolean) => {
    if (field.focused !== focused) field.changes++;
    field.focused = focused;
    const { owner, session, epoch, id } = native.calls("createSurface")[0];
    listeners.get("websiteFieldChanged")!({ owner, session, epoch, id, focused });
  };
  const websiteField: WebsiteFieldPlugin = {
    expectWebsite: (website) => { expected.push([website.id, native.calls("createSurface").length]); return Promise.resolve(); },
    websiteField: ({ id }) => Promise.resolve(id === "tab-1" ? { ...field } : { supported: false, focused: true, changes: 0 }),
    addListener: (event, listener) => {
      listeners.set(event, listener as (event: unknown) => void);
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  };
  const focus = (focused: boolean) => act(() => { tell(focused); return Promise.resolve(); });
  return { websiteField, field, expected, tell, focus };
}

export const shown = (locator: Locator) => locator.query()?.checkVisibility({ visibilityProperty: true }) ?? false;

export const foregroundVault = {
  available: true, locked: false, unlockRemainingMs: null, unlockSeconds: 0, biometric: false, custody: "device-unlocked",
  autofill: { supported: true, selected: "this-app" },
} satisfies Awaited<ReturnType<PasswordVault["status"]>>;

export async function visitExampleSite(native: ReturnType<typeof fakePlugin>) {
  await act(() => userEvent.type(page.getByRole("textbox", { name: "Address" }), "example.org{Enter}"));
  await expect.poll(async () => { await native.route(); return native.calls("createSurface").at(-1)?.id; }).toBe("tab-1");
  await native.started("tab-1");
  await native.report("tab-1", "https://example.org/", 100);
}

export function routedControls(native: Pick<ReturnType<typeof fakePlugin>, "route">) {
  const routeTo = (target: Locator) => expect.poll(async () => { await native.route(); return shown(target); }, { timeout: 10000 }).toBe(true);
  const tap = async (target: Locator) => {
    await vi.waitFor(async () => {
      await native.route();
      await userEvent.click(target, { trial: true, timeout: 250 });
    }, { timeout: 10_000 });
    await userEvent.click(target, { timeout: 10_000 });
    await act(() => Promise.resolve());
  };
  return { routeTo, tap };
}

export async function cloudReadPlan(native: ReturnType<typeof fakePlugin>, cloud: string, secret: string) {
  const runtime = ManagedRuntime.make(application(native.plugin, undefined, { url: cloud, key: secret }));
  const view = tabletView(runtime);
  await view.render();
  const checkStep = () => runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.checkGuidedRead()));
  const requestHelp = () => runtime.runPromise(Effect.flatMap(Conversation, (conversation) => conversation.help("connectEmail")));
  return { ...routedControls(native), dispose: view.dispose, checkStep, requestHelp };
}

export const sentTurn = (body: unknown) => {
  const text = typeof body === "object" && body !== null && "text" in body && typeof body.text === "string" ? body.text : "";
  const at = text.lastIndexOf(personSays + " ");
  const said = at < 0 ? Option.none() : Schema.decodeUnknownOption(Schema.fromJsonString(Schema.String))(text.slice(at + personSays.length + 1));
  return { text, shown: at < 0 ? "" : text.slice(0, at).trim(), said: Option.getOrUndefined(said) };
};

const routeBody = Schema.decodeUnknownOption(Schema.Struct({ text: Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(32768)) }), { onExcessProperty: "error" });

type Said = { role: "user" | "assistant"; content: string };

export const deviceAgent = (model?: (history: readonly Said[], text: string) => Promise<string>, recognizer = true) => {
  const listeners = new Map<string, (input: unknown) => void>();
  const requests: Parameters<EmbeddedAgent["requestStream"]>[0][] = [];
  const stopped: string[] = [];
  const warmed: string[] = [];
  const piiToggles: boolean[] = [];
  const heardReports: { path: string; body: unknown }[] = [];
  const created: { id: string; roomId: string }[] = [];
  const refused: string[] = [];
  const busy = { turns: 0 };
  const rooms = new Map<string, Said[]>();
  const end = (id: string, status: number) => listeners.get("streamEnd")?.({ id, status });
  const agent: EmbeddedAgent = {
    getStatus: () => Promise.resolve({ state: "running" }),
    request: ({ path, body }) => {
      if (path === "/api/privacy/local-pii") {
        const enabled = typeof body === "object" && body !== null && "enabled" in body && body.enabled === true;
        piiToggles.push(enabled);
        return Promise.resolve({ status: enabled && !recognizer ? 503 : 200, data: { enabled, loaded: enabled && recognizer, available: recognizer } });
      }
      if (path === "/api/turns/warm") {
        warmed.push(path);
        return Promise.resolve({ status: 202, data: { started: true } });
      }
      if (path.endsWith("/heard")) {
        heardReports.push({ path, body });
        return Promise.resolve({ status: 200, data: { ok: true } });
      }
      if (path.startsWith("/api/turns/")) {
        stopped.push(path);
        return Promise.resolve({ status: 200, data: {} });
      }
      expect({ path, body }).toEqual({ path: "/api/conversations", body: {} });
      const conversation = { id: `conversation-${created.length + 1}`, roomId: `room-${created.length + 1}` };
      created.push(conversation);
      rooms.set(conversation.id, []);
      return Promise.resolve({ status: 201, data: { conversation } });
    },
    requestStream: (input) => {
      requests.push(input);
      const room = created.find(({ id }) => input.path === `/api/conversations/${id}/messages/stream`);
      const said = routeBody(input.body);
      if (room === undefined || Option.isNone(said)) {
        refused.push(input.path);
        end(input.id, room === undefined ? 404 : 400);
      } else if (busy.turns > 0) {
        busy.turns--;
        end(input.id, 429);
      } else if (model !== undefined) {
        const history = rooms.get(room.id) ?? [];
        void model(history.slice(-23), said.value.text).then((fullText) => {
          history.push({ role: "user", content: said.value.text }, { role: "assistant", content: fullText });
          listeners.get("streamData")?.({ id: input.id, data: JSON.stringify({ type: "done", fullText, messageId: `msg-${requests.length}` }) });
          end(input.id, 200);
        }, () => end(input.id, 502));
      }
      return Promise.resolve({ id: input.id });
    },
    abort: () => Promise.resolve({ aborted: true }),
    addListener: fixtureListener(listeners),
  };
  const answer = (index: number, reply: object, messageId?: string) => act(() => {
    const { id } = requests[index];
    listeners.get("streamData")?.({ id, data: JSON.stringify({ type: "done", fullText: JSON.stringify(reply), ...(messageId === undefined ? {} : { messageId }) }) });
    end(id, 200);
    return Promise.resolve();
  });
  return { agent, requests, answer, listeners, stopped, warmed, piiToggles, heardReports, created, refused, busy };
};

export const askForPasswords = async () => {
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace" })));
  await act(() => userEvent.type(page.getByRole("textbox", { name: "Message to Grace" }), "show my password"));
  await act(() => userEvent.click(page.getByRole("button", { name: "Send", exact: true })));
};

export async function revealAndEditPassword(isShown: () => boolean) {
  expect(isShown()).toBe(false);
  await act(() => userEvent.click(page.getByRole("button", { name: "Show password" })));
  await expect.poll(isShown).toBe(true);
  await act(() => userEvent.click(page.getByRole("button", { name: "Edit", exact: true })));
  await expect.element(page.getByText("New account", { exact: true })).toBeVisible();
}

export async function pressBack() {
  const event = new Event("hardware-back", { cancelable: true });
  await act(() => { window.dispatchEvent(event); return Promise.resolve(); });
  return event.defaultPrevented;
}

export async function tabletReturnHarness(
  patterns: readonly string[],
  fetchReply: (path: string, input: RequestInfo | URL, init: RequestInit | undefined, network: typeof window.fetch) => Promise<Response>,
) {
  const original = location.href;
  const saved = ["grace-device-sign-in", "grace-tablet-visit"].map((key) => [key, sessionStorage.getItem(key)] as const);
  const went: string[] = [];
  const browser = cdp();
  const captureReturn = async ({ request, requestId }: { request: { url: string }; requestId: string }) => {
    went.push(request.url);
    await browser.send("Fetch.fulfillRequest", { requestId, responseCode: 204 });
  };
  browser.on("Fetch.requestPaused", captureReturn);
  await browser.send("Fetch.enable", { patterns: patterns.map((urlPattern) => ({ urlPattern })) });
  const network = window.fetch.bind(window);
  const service = vi.spyOn(window, "fetch").mockImplementation((input, init) => {
    const path = typeof input === "string" ? new URL(input, location.href).pathname : "";
    return fetchReply(path, input, init, network);
  });
  const runtimes: { dispose: () => Promise<void> }[] = [];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  onTestFinished(async () => {
    service.mockRestore();
    browser.off("Fetch.requestPaused", captureReturn);
    await browser.send("Fetch.disable");
    await act(() => { root.unmount(); return Promise.resolve(); });
    for (const one of runtimes) await one.dispose();
    host.remove();
    history.replaceState(null, "", original);
    for (const [key, value] of saved) if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value);
  });
  return { original, went, runtimes, root };
}
