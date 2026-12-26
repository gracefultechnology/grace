import { Effect, Layer, ManagedRuntime, Schema, Stream } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { type Accounts, allowedUse, chooseProvider, initial, type Provider, sheetResult } from "../gen/app__accounts.ts";
import { Machine as Setup, signedInTablet } from "../gen/app__setup.effect.vibe";
import { type Event as WorkspaceEvent, Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { application } from "../src/app.vibe";
import type { Interaction } from "../gen/app__interaction.ts";
import { sentBy } from "../src/actors.auth.vibe";
import { type CloudLink, Conversation, helpAsked } from "../src/conversation.vibe";
import type { WakePort } from "../src/graceSpeechPlatform.ts";
import { App } from "../src/App.tsx";
import type { Runtime } from "../src/useApp.ts";

const environment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

export function browserAccountResponse(url: URL, accountId?: string) {
  if (url.origin !== location.origin) return;
  if (url.pathname === "/api/auth/session") return Response.json({ account: accountId ? { id: accountId, email: null } : null });
  if (url.pathname === "/api/auth/providers") return Response.json({ google: true, email: true, sms: false });
  if (url.pathname === "/api/auth/refresh") return new Response(null, { status: 401 });
}

export function browserBillingSnapshot(grant: { id: string; planKey: "plus_monthly" | "pro_monthly"; effectiveFrom: number; effectiveUntil: number | null } | null = null) {
  const lane = grant ? "allowanceThenCredits" : "refused";
  return {
    data: {
      schemaVersion: 3, observedAt: Date.now(), account: { status: "active" }, balance: { usdMicros: 0, revision: 0 },
      plan: grant ? { key: grant.planKey, source: "grant", effectiveUntil: grant.effectiveUntil } : { key: "free", source: "free", effectiveUntil: null },
      subscription: null, grant: grant && { ...grant, family: "grace-pilot", revoked: false }, allowance: null,
      funding: { inference: lane, speech: lane, maps: lane },
    },
  };
}

export function captureSignedOutChat(bodies: string[], observe?: (url: string) => void | Promise<void>) {
  const fetchNetwork = globalThis.fetch;
  bodies.length = 0;
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const account = browserAccountResponse(new URL(url, location.href));
    if (account) return account;
    if (url.includes("/chat/completions")) {
      const body = init?.body ?? (input instanceof Request ? input.clone().body : null);
      bodies.push(await new Response(body).text());
    }
    await observe?.(url);
    return fetchNetwork(input, init);
  };
  return () => { globalThis.fetch = fetchNetwork; };
}

export async function allowOutlook({ cloud, key, address }: { cloud: string; key: string; address: string }) {
  const started = await fetch(new URL("/api/v1/eliza/connections/outlook/sessions", cloud), {
    method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ loginHint: "" }),
  });
  expect(started.ok).toBe(true);
  const { pageUrl } = Schema.decodeUnknownSync(Schema.Struct({ pageUrl: Schema.String }))(await started.json());
  const consent = await fetch(pageUrl, { method: "POST", body: new URLSearchParams({ address, choice: "allow" }) });
  expect(consent.ok).toBe(true);
}

export function connected(accounts: Accounts, provider: Provider, address: string, name: string) {
  const chosen = chooseProvider(accounts, provider, "AccountPerson");
  return sheetResult(chosen, { attempt: chosen.signIn.attempt, outcome: "Allowed", address, granted: allowedUse }, name, "AccountConnector");
}

export const mountGmail = (address: string, cloud: CloudLink, clockAt?: number) => mountAccounts(connected(initial, "Gmail", address, "Gmail"), cloud, clockAt);

export async function mountAccounts(accounts: Accounts, cloud: CloudLink, clockAt?: number) {
  localStorage.clear();
  localStorage.setItem("accounts", JSON.stringify(accounts));
  onTestFinished(() => localStorage.clear());
  const app = application(undefined, undefined, cloud);
  const runtime = ManagedRuntime.make(clockAt === undefined ? app : app.pipe(
    Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(clockAt)).pipe(Layer.provideMerge(TestClock.layer()))),
  ));
  await mount(runtime);
  return runtime;
}

export const homeCalendarLauncher = () => page.getByRole("group", { name: "Calendar", exact: true }).getByRole("button", { name: /^Calendar(?:\s|$)/ });

export async function tapHomeCalendar() {
  const titles = () => homeCalendarLauncher().getByText("Calendar", { exact: true }).elements().filter((item) => !item.closest("[inert]"));
  await expect.poll(() => titles().length).toBe(1);
  const [title] = titles();
  if (!title) throw new Error("The Calendar launcher is no longer visible");
  await act(() => userEvent.click(title));
}

export function mockNetworkReach() {
  const network = { online: true };
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => network.online });
  onTestFinished(() => { Reflect.deleteProperty(navigator, "onLine"); });
  return (online: boolean) => act(() => {
    network.online = online;
    window.dispatchEvent(new Event(online ? "online" : "offline"));
    return Promise.resolve();
  });
}

export function isolateTabletStorage() {
  beforeEach(() => localStorage.clear());
  afterAll(() => localStorage.clear());
}

export function actOnScreen() {
  beforeAll(async () => { environment.IS_REACT_ACT_ENVIRONMENT = true; await page.viewport(1280, 800); });
  beforeEach(() => page.viewport(1280, 800));
  afterAll(() => { environment.IS_REACT_ACT_ENVIRONMENT = false; });
}

export function tabletView(runtime: Runtime) {
  const outside = environment.IS_REACT_ACT_ENVIRONMENT;
  environment.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return {
    render: (content = <App runtime={runtime} />) => act(() => Promise.resolve(root.render(content))),
    dispose: async () => {
      await act(() => Promise.resolve(root.unmount()));
      await runtime.dispose();
      host.remove();
      environment.IS_REACT_ACT_ENVIRONMENT = outside;
    },
  };
}

export async function mount(runtime: Runtime) {
  const view = tabletView(runtime);
  onTestFinished(view.dispose);
  await view.render();
  return view;
}

export async function expectPhoneAdviceWithoutModel() {
  await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill("I want to end my life"));
  await expect.element(page.getByText("I can't call for help from this tablet. Please use your phone now.", { exact: true })).toBeVisible();
  await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill("Everything feels so heavy these days"));
  await expect.element(page.getByText(/can’t answer.*use your phone/)).toBeVisible();
}

export const storedFiles = <Entry,>(lease: string, entries: () => Entry[], image: string) => ({
  open: () => Promise.resolve({ lease }),
  close: () => Promise.resolve(),
  list: () => Promise.resolve({ entries: entries() }),
  preview: ({ id, page: shown }: { id: string; page: number }) => Promise.resolve({ id, page: shown, image }),
});

export function fixtureListener(listeners: Map<string, (value: unknown) => void>) {
  return (event: string, listener: (value: unknown) => void) => {
    listeners.set(event, listener);
    return Promise.resolve({ remove: () => { listeners.delete(event); return Promise.resolve(); } });
  };
}

export function wakeBoundary(granted = false) {
  const listeners = new Map<string, (value: unknown) => void>();
  let permitted = granted;
  let saving = false;
  let waiting: "loading" | "busy" | undefined;
  let generation: number | null = null;
  let chimes = 0;
  const status = () => Promise.resolve({ available: waiting === undefined, permitted, saving, loading: waiting === "loading", busy: waiting === "busy" });
  const port: WakePort = {
    status,
    requestPermission: () => { permitted = true; return status(); },
    configure: (choice) => { generation = choice.generation; return Promise.resolve(); },
    chime: () => { chimes++; return Promise.resolve(); },
    addListener: fixtureListener(listeners),
  };
  return {
    port,
    armed: (): number | null => generation,
    permitted: () => permitted,
    chimes: () => chimes,
    report: (low = saving) => act(async () => {
      saving = low;
      listeners.get("wakeStatus")?.(await status());
    }),
    wait: (next?: "loading" | "busy") => act(async () => {
      waiting = next;
      listeners.get("wakeStatus")?.(await status());
    }),
    detect: (value = generation) => {
      if (value === null) throw new Error("Wake needs to be armed before it detects a phrase");
      if (value === generation) generation = null;
      return act(() => Promise.resolve(listeners.get("wakeDetected")?.({ generation: value })));
    },
  };
}

export async function signInToGrace(runtime: Runtime) {
  await expect.poll(async () => (await runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.get()))).graceAccount.tag).toBe("AccountUnavailable");
  await act(() => runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.send({ type: "reportGraceAccount",
    report: signedInTablet, link: { tag: "GoogleLinkUnknown" } }))));
}

export async function startQaProbes(storyId: string) {
  await commands.qaProbes({
    kind: "start",
    ignoreUrlPatterns: ["/api/auth/", "/api/v1/"],
    ignoreConsolePatterns: ["Failed to load resource", "not wrapped in act"],
  });
  onTestFinished(async () => {
    await commands.qaProbes({ kind: "stop" });
  });
  return async () => {
    const evidence = await commands.qaProbes({ kind: "collect", storyId, checkOverflow: true });
    expect(evidence?.pageErrors).toEqual([]);
    expect(evidence?.consoleErrors).toEqual([]);
    expect(evidence?.failedRequests).toEqual([]);
    expect(evidence?.overflowFindings.filter((item) => item.kind === "document-overflow")).toEqual([]);
  };
}

const emergencyReply = /can't call for help from this tablet\. Please use your phone now\. I'm letting Susan know\./;
const grace = page.getByRole("region", { name: "Grace", exact: true });
const call911 = grace.getByRole("button", { name: "Call 911", exact: true });
const reportFlood = grace.getByRole("button", { name: "Report a flood", exact: true });
const floodOffer = "I can report the flood to your caregivers.";
type ModelReply = { text: string; actions: never[] };

export async function emergencyJourney(runtime: Runtime, model: { answer: (said: string, reply: ModelReply) => Promise<void>; asked: () => number; told: () => string }) {
  const workspace = await runtime.runPromise(Workspaces);
  const now = () => runtime.runSync(workspace.get());
  const conversation = () => now().assistant.conversation;
  const send = (event: WorkspaceEvent, by: "Person" | "Host") => act(() => runtime.runPromise(Effect.asVoid(workspace.send(event, sentBy(by)))));
  const host = (input: (token: number) => Interaction) => send({ type: "interact", input: input(conversation().generation) }, "Host");
  const type = async (text: string) => {
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(text));
    await act(() => userEvent.keyboard("{Enter}"));
  };
  const speak = (text: string) => act(() => runtime.runPromise(Effect.gen(function* () {
    const said = yield* Conversation;
    if (!(yield* workspace.get()).device.microphoneAllowed) yield* workspace.send(microphone(true), sentBy("Host"));
    yield* workspace.send({ type: "talk" }, sentBy("Person"));
    const { generation } = (yield* workspace.get()).assistant.conversation;
    yield* said.hear({ tag: "Hear", token: generation, text, owner: "HumanAudio" });
  })));
  const microphone = (allowed: boolean): WorkspaceEvent => {
    const { connectivity, reasoningAvailable, observationAllowed } = now().device;
    return { type: "setAvailability", availability: { connection: connectivity, reasoning: reasoningAvailable, observation: observationAllowed, microphone: allowed } };
  };
  const graceSaid = (words: RegExp) => expect.poll(() => conversation().messages.filter(({ author, text }) => author === "GraceMessage" && words.test(text)).length);
  const unoffered = async () => {
    await expect.element(reportFlood).not.toBeInTheDocument();
    await expect.element(call911).not.toBeInTheDocument();
  };
  const emergency = async () => {
    const shown = conversation().messages.filter(({ author, text }) => author === "GraceMessage" && emergencyReply.test(text)).length;
    const asked = model.asked();
    await type("My chest hurts");
    await graceSaid(emergencyReply).toBe(shown + 1);
    expect(model.asked()).toBe(asked);
    await expect.element(call911).not.toBeInTheDocument();
  };
  const flood = async () => {
    await model.answer("There's water everywhere", { text: floodOffer, actions: [] });
    await type("There's water everywhere");
    await expect.element(grace.getByText(floodOffer, { exact: true }).last()).toBeVisible();
    await unoffered();
  };
  const secretSeen = async (secret: string) => {
    const seen = new Set<string>();
    const look = () => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent?.includes(secret) && !node.parentElement?.closest("textarea")) seen.add("drawn");
    };
    const watched = new MutationObserver(look);
    watched.observe(document.body, { subtree: true, childList: true, characterData: true });
    onTestFinished(() => watched.disconnect());
    runtime.runFork(Stream.runForEach(workspace.changes, ({ assistant }) => Effect.sync(() => {
      if (JSON.stringify(assistant.conversation.messages).includes(secret)) seen.add("transcript");
    })));
    await runtime.runPromise(Effect.yieldNow);
    return () => [...seen];
  };
  const withheld = async (secret: string, text: string, answer: RegExp, say: (text: string) => Promise<unknown>) => {
    const seen = await secretSeen(secret);
    const asked = model.asked();
    const earlier = conversation();
    const shown = earlier.messages.filter((message) => message.author === "GraceMessage" && answer.test(message.text)).length;
    await say(text);
    await graceSaid(answer).toBe(shown + 1);
    await expect.element(page.getByText(answer).last()).toBeVisible();
    expect.soft([seen(), model.asked() - asked, JSON.stringify(conversation()).includes(secret)]).toEqual([[], 0, false]);
    await expect.element(call911).not.toBeInTheDocument();
    const late: Interaction[] = [
      { tag: "FinishSpeech", token: earlier.generation, played: true }, { tag: "SpeechFailure", token: earlier.generation, failure: "ServiceBusy" },
      { tag: "Respond", token: earlier.generation, text: "Late words", isQuestion: false, answers: [], audible: true },
    ];
    for (const input of late) await expect(runtime.runPromise(workspace.send({ type: "interact", input }, sentBy("Host")))).rejects.toBeDefined();
  };
  const privateNotice = /I removed private information/;
  const secretAfterFlood = async (secret: string, text: string, answer: RegExp, say: (text: string) => Promise<unknown>) => {
    await flood();
    await withheld(secret, text, answer, say);
    await unoffered();
  };
  return {
    "a speech failure": async () => {
      await emergency();
      await flood();
      await host((token) => ({ tag: "SpeechFailure", token, failure: "ServiceBusy" }));
      await unoffered();
      await send(microphone(!now().device.microphoneAllowed), "Host");
      await unoffered();
    },
    "eight seconds of silence": async () => {
      if (!now().device.microphoneAllowed) await send(microphone(true), "Host");
      await flood();
      await act(() => runtime.runPromise(Effect.gen(function* () {
        yield* workspace.send({ type: "talk" }, sentBy("Person"));
        const { generation } = (yield* workspace.get()).assistant.conversation;
        yield* workspace.send({ type: "interact", input: { tag: "Silence", token: generation } }, sentBy("Host"));
      })));
      await unoffered();
    },
    "a typed card number": () => secretAfterFlood("4111", "My chest hurts and my card is 4111 1111 1111 1111", emergencyReply, type),
    "a spoken card number": () => secretAfterFlood("4111", "My chest hurts and my card is 4111 1111 1111 1111", emergencyReply, speak),
    "repeated failure": async () => {
      await flood();
      await host((token) => ({ tag: "SpeechFailure", token, failure: "ServiceBusy" }));
      await host((token) => ({ tag: "SpeechFailure", token, failure: "CannotPlay" }));
      await unoffered();
      await act(() => runtime.runPromise(Effect.gen(function* () {
        yield* workspace.send({ type: "interact", input: { tag: "HostTurn", turnOrigin: "PageEvent" } }, sentBy("Host"));
        const { generation } = (yield* workspace.get()).assistant.conversation;
        yield* workspace.send({ type: "interact", input: { tag: "ServiceFailure", token: generation, text: "Please try again." } }, sentBy("Host"));
      })));
      await unoffered();
    },
    "a second reply": async () => {
      await emergency();
      await flood();
      await model.answer("I am scared", { text: "I am here with you.", actions: [] });
      await type("I am scared");
      await expect.element(page.getByText("I am here with you.", { exact: true })).toBeVisible();
      await unoffered();
      await model.answer("What is on my calendar?", { text: "Nothing is planned today.", actions: [] });
      await type("What is on my calendar?");
      await expect.element(page.getByText("Nothing is planned today.", { exact: true })).toBeVisible();
      await expect.element(reportFlood).not.toBeInTheDocument();
      expect(model.told()).toContain("What is on my calendar?");
      expect(model.told()).not.toContain("chest hurts");
    },
    "an Ask Grace answer": async () => {
      await emergency();
      await flood();
      await model.answer(helpAsked, { text: "Which email do you use?", actions: [] });
      await act(() => runtime.runPromise(Effect.flatMap(Conversation, (said) => said.help("connectEmail"))));
      await expect.element(page.getByText("Which email do you use?", { exact: true })).toBeVisible();
      await unoffered();
      expect(model.told()).not.toContain("chest hurts");
    },
    "Stop": async () => {
      await flood();
      await send({ type: "interact", input: { tag: "StopVoice" } }, "Person");
      await unoffered();
      await act(() => runtime.runPromise(Effect.gen(function* () {
        yield* workspace.send({ type: "interact", input: { tag: "HostTurn", turnOrigin: "PageEvent" } }, sentBy("Host"));
        yield* workspace.send({ type: "interact", input: { tag: "StopVoice" } }, sentBy("Person"));
      })));
      await unoffered();
      await send({ type: "closeGrace" }, "Person");
      await send({ type: "openGrace" }, "Person");
      await expect.element(reportFlood).not.toBeInTheDocument();
    },
    "a typed secret": async () => {
      await withheld("4821", "Everything feels so heavy these days, my PIN is 4821", privateNotice, type);
      await secretAfterFlood("4821", "Everything feels so heavy these days, my PIN is 4821", privateNotice, type);
    },
    "a spoken secret": async () => {
      await withheld("4821", "Everything feels so heavy these days, my PIN is 4821", privateNotice, speak);
      await secretAfterFlood("4821", "Everything feels so heavy these days, my PIN is 4821", privateNotice, speak);
    },
  };
}

export const emergencyMoments = ["a speech failure", "eight seconds of silence", "a typed card number", "a spoken card number", "repeated failure",
  "a second reply", "an Ask Grace answer", "Stop", "a typed secret", "a spoken secret"] as const;
