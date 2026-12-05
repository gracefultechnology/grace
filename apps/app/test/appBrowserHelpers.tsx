import { Effect, ManagedRuntime, Option, Schema } from "effect";
import { act } from "react";
import { expect, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { openingLine } from "../gen/app__conversation.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import type { EmbeddedAgent } from "../src/agentPlugin.ts";
import { personSays } from "../src/agentTurn.ts";
import { application } from "../src/app.vibe";
import { Conversation } from "../src/conversation.vibe";
import type { PasswordVault } from "../src/passwords.vibe";
import type { SurfacePlugin } from "../src/surfacePlugin.ts";
import { fixtureListener, mount, tabletView } from "./screen.tsx";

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

export const deviceAgent = (model?: (history: readonly Said[], text: string) => Promise<string>) => {
  const listeners = new Map<string, (input: unknown) => void>();
  const requests: Parameters<EmbeddedAgent["requestStream"]>[0][] = [];
  const stopped: string[] = [];
  const created: { id: string; roomId: string }[] = [];
  const refused: string[] = [];
  const rooms = new Map<string, Said[]>();
  const end = (id: string, status: number) => listeners.get("streamEnd")?.({ id, status });
  const agent: EmbeddedAgent = {
    getStatus: () => Promise.resolve({ state: "running" }),
    request: ({ path, body }) => {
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
      } else if (model !== undefined) {
        const history = rooms.get(room.id) ?? [];
        void model(history.slice(-23), said.value.text).then((fullText) => {
          history.push({ role: "user", content: said.value.text }, { role: "assistant", content: fullText });
          listeners.get("streamData")?.({ id: input.id, data: JSON.stringify({ type: "done", fullText }) });
          end(input.id, 200);
        }, () => end(input.id, 502));
      }
      return Promise.resolve({ id: input.id });
    },
    abort: () => Promise.resolve({ aborted: true }),
    addListener: fixtureListener(listeners),
  };
  const answer = (index: number, reply: object) => act(() => {
    const { id } = requests[index];
    listeners.get("streamData")?.({ id, data: JSON.stringify({ type: "done", fullText: JSON.stringify(reply) }) });
    end(id, 200);
    return Promise.resolve();
  });
  return { agent, requests, answer, listeners, stopped, created, refused };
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

const fillField = (field: Locator, text: string): PromiseLike<void> => act(() => field.fill(text));

export async function pressBack() {
  const event = new Event("hardware-back", { cancelable: true });
  await act(() => { window.dispatchEvent(event); return Promise.resolve(); });
  return event.defaultPrevented;
}

export async function askForPrivateSignIn(native: ReturnType<typeof fakePlugin>, request: string, enter = fillField) {
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace" })));
  const message = page.getByRole("textbox", { name: "Message to Grace" });
  await expect.poll(async () => { await native.route(); return message.query() !== null; }).toBe(true);
  await enter(message, request);
  await act(() => userEvent.click(page.getByRole("button", { name: "Send", exact: true })));
}

export async function signInPrivately(native: ReturnType<typeof fakePlugin>, enter = fillField, platform: Extract<Parameters<typeof application>[2], { native: boolean }> = { native: false }, deliverAfterEmptyPoll?: () => Promise<void>) {
  let finishFirstLaunch: (() => void) | undefined;
  const firstAppLaunch = new Promise<void>((resolve) => { finishFirstLaunch = resolve; });
  const openApp = platform.openPrivateVerificationApp;
  const runtime = ManagedRuntime.make(application(native.plugin, undefined, openApp ? {
    ...platform,
    openPrivateVerificationApp: async (choice) => {
      if (choice.app === "email") await firstAppLaunch;
      await openApp(choice);
    },
  } : platform));
  const workspaceState = () => runtime.runSync(Effect.flatMap(Effect.service(Workspaces), (machine) => machine.get()));
  const browserState = () => workspaceState().browser;
  await mount(runtime);
  await askForPrivateSignIn(native, "use a saved password", enter);
  await expect.element(page.getByText("Open a secure website first.")).toBeVisible();
  expect(native.calls("createSurface")).toEqual([]);
  await enter(page.getByRole("textbox", { name: "Address" }), "https://utility.example/normal");
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.poll(() => native.calls("createSurface").length).toBe(1);
  await native.route();
  await native.started("tab-1");
  await native.report("tab-1", "https://utility.example/normal", 100);
  const signInHelp = page.getByRole("button", { name: "Sign-in help" });
  await expect.element(signInHelp).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Private sign-in", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByText("Ask Grace to use a saved password.")).toBeVisible();
  await askForPrivateSignIn(native, "fill my password", enter);
  await expect.poll(() => native.calls("createSurface")[1]).toMatchObject({
    url: "https://utility.example", purpose: "manual-sign-in", storage: "isolated", process: "isolated",
  });
  expect(native.calls("createSurface")[1]).not.toHaveProperty("profileKey");
  const verified = { pageError: null, securityBlocked: false };
  const finishPrivateVisit = async (url: string, canGoBack: boolean, canGoForward: boolean) => {
    await native.started("tab-2", url);
    await native.report("tab-2", url, 100, { ...verified, canGoBack, canGoForward });
  };
  await native.route();
  await finishPrivateVisit("https://utility.example", false, false);
  await expect.poll(async () => {
    await native.route();
    return browserState().tabs.find((tab) => tab.id === 2)?.load;
  }).toBe("Loaded");
  const address = page.getByRole("textbox", { name: "Private website address" });
  await expect.element(address).toHaveAccessibleDescription("Encrypted connection");
  await enter(address, "https://utility.example/enter/sample?ref=one-time");
  await expect.element(address).toHaveAccessibleDescription("");
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.poll(() => native.calls("navigate").at(-1)).toMatchObject({
    url: "https://utility.example/enter/sample?ref=one-time", id: "tab-2",
  });
  const back = page.getByRole("button", { name: "Back", exact: true });
  const waitForBack = (enabled: boolean) => expect.poll(async () => {
    await native.route();
    return back.query()?.matches(":enabled");
  }).toBe(enabled);
  await finishPrivateVisit("https://utility.example/enter/sample?ref=one-time", true, false);
  await waitForBack(true);
  await expect.element(address).toHaveValue("https://utility.example");
  expect(await pressBack()).toBe(true);
  await expect.poll(() => native.calls("goBack").at(-1)?.id).toBe("tab-2");
  await finishPrivateVisit("https://utility.example", false, true);
  await waitForBack(false);
  await act(() => userEvent.click(page.getByRole("button", { name: "Forward", exact: true })));
  await expect.poll(() => native.calls("goForward").at(-1)?.id).toBe("tab-2");
  await finishPrivateVisit("https://utility.example/account?ref=one-time", true, false);
  await expect.element(address).toHaveAccessibleDescription("Encrypted connection");
  const state = JSON.stringify(browserState());
  expect(state).not.toContain("one-time");
  expect(browserState().recent).toEqual(["https://utility.example/normal"]);
  const visit = () => ({ workspace: workspaceState(), navigations: native.calls("navigate"), surfaces: native.calls("createSurface") });
  let before = visit();
  const help = page.getByRole("region", { name: "Sign-in help" });
  const { tap, routeTo } = routedControls(native);
  await tap(signInHelp);
  await routeTo(help);
  const watchMail = help.getByRole("button", { name: "Watch for new mail" });
  const openConnectedInbox = help.getByRole("button", { name: "Open Grace Email" });
  if (deliverAfterEmptyPoll) {
    const checkMailAndReturn = async (subject: RegExp) => {
      await tap(openConnectedInbox);
      await routeTo(page.getByRole("heading", { name: "Inbox", exact: true }));
      await expect.element(page.getByRole("button", { name: subject })).toBeVisible();
      await tap(page.getByRole("button", { name: "Home", exact: true }));
      await tap(page.getByRole("button", { name: "Internet", exact: true }));
      await routeTo(address);
      await expect.element(address).toHaveValue("https://utility.example");
      expect(workspaceState().plan).toEqual(before.workspace.plan);
      expect(browserState().selected).toBe(before.workspace.browser.selected);
      expect(visit().surfaces).toEqual(before.surfaces);
      expect(visit().navigations).toEqual(before.navigations);
      await tap(signInHelp);
      await routeTo(help);
      await expect.element(help.getByRole("status")).not.toBeInTheDocument();
      before = visit();
    };
    await checkMailAndReturn(/Already delivered to Grace Email/);
    await tap(watchMail);
    await expect.element(help.getByRole("status")).toHaveTextContent("Watching for new mail in your connected inbox.");
    await tap(help.getByRole("button", { name: "Stop watching" }));
    await expect.element(help.getByRole("status")).not.toBeInTheDocument();
    await tap(watchMail);
    await expect.element(help.getByRole("status")).toHaveTextContent("Watching for new mail in your connected inbox.");
    await deliverAfterEmptyPoll();
    await expect.poll(() => help.getByRole("status").query()?.textContent, { timeout: 12000 }).toBe("New mail arrived");
    expect(visit()).toEqual(before);
    await checkMailAndReturn(/Ordinary inbox arrival/);
  } else {
    await expect.element(openConnectedInbox).not.toBeInTheDocument();
    await expect.element(watchMail).not.toBeInTheDocument();
  }
  const openMessages = help.getByRole("button", { name: "Open messages" });
  if (openApp) {
    const openEmail = help.getByRole("button", { name: "Open email app" });
    await tap(openEmail);
    await expect.element(openEmail).toBeDisabled();
    await expect.element(openMessages).toBeDisabled();
    await act(() => { finishFirstLaunch?.(); return firstAppLaunch; });
    await expect.element(help.getByRole("status")).toMatchTextContent("Back or the app switcher");
    expect(visit()).toEqual(before);
  }
  await tap(openMessages);
  await expect.element(help.getByRole("status")).toMatchTextContent("couldn’t open");
  await expect.element(help.getByText(/another device/)).toBeVisible();
  await expect.element(address).toBeVisible();
  expect(visit()).toEqual(before);
  await tap(help.getByRole("button", { name: "Dismiss" }));
  await expect.element(help).not.toBeInTheDocument();
  await tap(signInHelp);
  await expect.element(help.getByRole("status")).not.toBeInTheDocument();
  await native.started("tab-2");
  await expect.poll(async () => { await native.route(); return help.query(); }).toBeNull();
  await expect.element(signInHelp).not.toBeInTheDocument();
  await native.report("tab-2", "https://utility.example", 100, verified);
  await routeTo(signInHelp);
  await expect.element(help).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Ask Grace" })).not.toBeInTheDocument();
  await act(() => userEvent.click(page.getByRole("button", { name: "Close Private sign-in", exact: true })));
  await askForPrivateSignIn(native, "sign me in to pay my bill", enter);
  await expect.poll(() => native.calls("createSurface").at(-1)).toMatchObject({
    id: "tab-3", url: "https://utility.example", purpose: "manual-sign-in", storage: "isolated", process: "isolated",
  });
  expect(browserState().recent).toEqual(["https://utility.example/normal"]);
  return browserState;
}
