// spec/app/accounts.md, "Story: Connect the email I already use"
// spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"
// spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"
// spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event"
import { Schema } from "effect";
import { createEmulatorControlClient, NAMESPACE_HEADER } from "vibestack/emulate";
import { afterAll, beforeAll, expect, test } from "vitest";
import { SEED_AUTH, startDevelopEmulators, type DevelopEmulators } from "../index.ts";

const connection = Schema.decodeUnknownSync(Schema.Struct({
  sessionId: Schema.NonEmptyString,
  pageUrl: Schema.NonEmptyString,
}));
const appointment = Schema.decodeUnknownSync(Schema.Struct({
  event: Schema.Struct({ externalId: Schema.NonEmptyString, etag: Schema.NonEmptyString }),
}));
const graph = Schema.decodeUnknownSync(Schema.Struct({
  value: Schema.Array(Schema.Struct({ id: Schema.NonEmptyString, subject: Schema.String })),
}));

let stack: DevelopEmulators;

beforeAll(async () => {
  stack = await startDevelopEmulators();
});

afterAll(async () => {
  await stack.stopAll();
});

const grants = Schema.decodeUnknownSync(Schema.Array(Schema.Struct({
  connectionId: Schema.NonEmptyString, identity: Schema.Struct({ email: Schema.NonEmptyString }),
})));

function client(provider: string, namespace: string) {
  const base = stack.graceCloud.origin;
  const ns = { [NAMESPACE_HEADER]: namespace };
  const root = `/calendar/${provider}`;
  const request = (path: string, method = "GET", body?: unknown, version?: string) =>
    fetch(`${base}/api/v1/eliza${path}`, {
      method, redirect: "error", signal: AbortSignal.timeout(5000),
      headers: {
        ...ns, authorization: `Bearer ${stack.defaultSessionToken}`,
        ...(version ? { "if-match": version } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const accounts = async () => grants(await (await request(`/mail/${provider}/accounts?side=owner`)).json());
  const start = async (loginHint: string) => {
    const response = await request(`/connections/${provider}/sessions`, "POST", { loginHint });
    const { sessionId, pageUrl } = connection(await response.json());
    const origin = provider === "outlook" ? stack.mailProviders.origin : provider === "google" ? stack.google.origin : base;
    expect(new URL(pageUrl).origin).toBe(origin);
    const path = `/connections/sessions/${sessionId}`;
    const decide = async (choice: "allow" | "refuse") => {
      const reply = await fetch(pageUrl, { method: "POST", headers: ns, body: new URLSearchParams({ choice }), redirect: "manual" });
      if (provider !== "outlook") return reply;
      expect(reply.status).toBe(303);
      const callback = new URL(reply.headers.get("location") ?? "");
      expect(callback.origin).toBe(base);
      return fetch(callback, { headers: ns, redirect: "error" });
    };
    return { path, pageUrl, decide };
  };
  const connect = async (address: string) => {
    if (provider === "other") {
      const linked = await request("/connections/other", "POST", {
        address, password: crypto.randomUUID(), incoming: "imap.other.example", outgoing: "smtp.other.example",
      });
      expect(await linked.json()).toMatchObject({ address, outcome: "allowed" });
    } else {
      const session = await start(address);
      expect((await session.decide("allow")).status).toBe(200);
      expect(await (await request(session.path)).json()).toMatchObject({ address, status: "allowed", granted: { calendar: true } });
    }
    const active = await accounts();
    expect(active).toMatchObject([{ identity: { email: address } }]);
    return active[0].connectionId;
  };
  return { start, connect, request, accounts, ns, root };
}

test.each(["outlook", "yahoo", "icloud", "aol"])(
  "%s waits for a real choice, honors refusal and rejects late approval after cancellation",
  async (provider) => {
    const namespace = `consent-${provider}`;
    const { request, start, accounts, root } = client(provider, namespace);
    const session = await start(`member@${provider}.example`);
    const control = createEmulatorControlClient(stack.graceCloud.origin, namespace);
    const waiting = request(session.path);
    await expect.poll(async () => (await control.requests()).some((entry) => entry.path.endsWith(session.path))).toBe(true);
    expect(await accounts()).toEqual([]);
    expect((await request(root + "/feed")).status).toBe(409);
    expect((await request(root + "/events", "POST", { title: "Pending" })).status).toBe(409);
    expect((await session.decide("refuse")).status).toBe(200);
    expect(await (await waiting).json()).toEqual({ status: "refused" });
    expect(await accounts()).toEqual([]);
    const cancelled = await start(`other@${provider}.example`);
    expect((await request(cancelled.path, "DELETE")).status).toBe(200);
    expect((await cancelled.decide("allow")).status).toBe(409);
    expect(await (await request(cancelled.path)).json()).toEqual({ status: "cancelled" });
    expect((await request(root + "/feed")).status).toBe(409);
  },
);

test("reset releases pending approval without affecting the next connection", async () => {
  const namespace = "mail-calendar-reset";
  const { start, request, connect } = client("icloud", namespace);
  const session = await start("member@icloud.example");
  const waiting = request(session.path);
  const control = createEmulatorControlClient(stack.graceCloud.origin, namespace);
  await expect.poll(async () => (await control.requests()).some((entry) => entry.path.endsWith(session.path))).toBe(true);
  stack.resetAll(namespace);
  expect(await (await waiting).json()).toEqual({ status: "cancelled" });
  expect((await session.decide("allow")).status).toBe(404);
  await connect("member@icloud.example");
});

test("a cancelled Google sign-in cannot be reconnected by its delayed callback", async () => {
  const { request, start, ns } = client("google", "cancel-google");
  expect((await request("/google/disconnect", "POST")).status).toBe(200);
  const session = await start("");
  const login = await fetch(session.pageUrl, { headers: ns, redirect: "manual" });
  const callback = new URL(login.headers.get("location") ?? "");
  expect(callback.origin).toBe(stack.graceCloud.origin);
  expect((await request(session.path, "DELETE")).status).toBe(200);
  expect((await fetch(callback, { headers: ns, redirect: "error" })).status).toBe(409);
  expect(await (await request(session.path)).json()).toEqual({ status: "cancelled" });
  expect((await request("/google/calendar/feed")).status).toBe(409);
});

test.each(["google", "outlook", "yahoo", "other"])("ending a %s connection by its id leaves none, and only that id ends it", async (provider) => {
  // spec/app/accounts.md, "Removing an email also ends Grace’s access to it at its company"
  const { request, connect } = client(provider, `end-${provider}`);
  const root = provider === "google" ? "/google" : `/mail/${provider}`;
  const held = async () => grants(await (await request(`${root}/accounts?side=owner`)).json());
  const grantId = provider === "google" ? (await held())[0].connectionId : await connect(`member@${provider}.example`);
  const end = async (grant: string) => (await request(`${root}/disconnect`, "POST", { grantId: grant })).status;
  expect(await end("another")).toBe(404);
  expect((await held()).map((grant) => grant.connectionId)).toEqual([grantId]);
  expect(await end(grantId)).toBe(200);
  expect(await end(grantId)).toBe(provider === "google" ? 200 : 404);
  const left: unknown = await (await request(`${root}/accounts?side=owner`)).json();
  expect(Schema.decodeUnknownSync(Schema.Array(Schema.Struct({ connected: Schema.Boolean })))(left).some((grant) => grant.connected)).toBe(false);
});

test.each(["outlook", "icloud", "aol", "other"])(
  "%s preserves appointment reminders, rejects stale changes and keeps mailbox calendars separate",
  async (provider) => {
    const { ns, root, request, connect } = client(provider, `calendar-${provider}`);
    const isolated = client(provider, `calendar-${provider}-separate`);
    const address = `member@${provider}.example`;
    if (provider === "other") {
      const denied = await request("/connections/other", "POST", { address, password: SEED_AUTH.passwordTriggers.refused });
      expect(await denied.json()).toMatchObject({ outcome: "passwordRefused" });
      expect((await request(root + "/feed")).status).toBe(409);
    }
    const grantId = await connect(address);
    await isolated.connect(address);
    const feed = `${root}/feed?timeMin=2098-07-12T00:00:00Z&timeMax=2098-07-13T00:00:00Z`;
    const initial = {
      title: "Book club", location: "Library", startAt: "2098-07-12T13:00:00Z", endAt: "2098-07-12T14:00:00Z",
      timeZone: "America/New_York", reminders: { useDefault: true },
    };
    expect((await fetch(stack.graceCloud.origin + "/api/v1/eliza" + feed, { headers: ns, redirect: "error" })).status).toBe(401);
    expect((await request(feed + "&grantId=wrong")).status).toBe(409);
    expect((await request(root + "/events", "POST", { ...initial, grantId: "wrong" })).status).toBe(409);
    const created = await request(`${root}/events`, "POST", { ...initial, grantId });
    expect(created.status).toBe(201);
    const { externalId, etag } = appointment(await created.json()).event;
    expect(created.headers.get("etag")).toBe(etag);
    const path = `${root}/events/${encodeURIComponent(externalId)}`;
    const original = await request(path);
    expect(original.status).toBe(200);
    expect(await original.json()).toMatchObject({
      event: { externalId, etag, title: initial.title, timezone: initial.timeZone, reminders: initial.reminders },
    });

    expect((await request(path.replace(root, "/calendar/yahoo"))).status).toBe(409);
    const switched = await connect(`alternate@${provider}.example`);
    expect(switched).not.toBe(grantId);
    expect((await request(`${path}?grantId=${grantId}`)).status).toBe(409);
    expect((await request(path)).status).toBe(404);
    expect((await request(path, "DELETE", undefined, etag)).status).toBe(404);
    expect(await (await request(feed)).json()).toMatchObject({ events: [] });
    const renewed = await connect(address);
    expect((await request(`${path}?grantId=${renewed}`)).status).toBe(200);
    expect((await isolated.request(path)).status).toBe(404);
    const otherFeed = await isolated.request(feed);
    expect(await otherFeed.json()).toMatchObject({ events: [] });
    expect((await isolated.request(path, "DELETE", undefined, etag)).status).toBe(404);
    const independent = { ...initial, title: "Separate appointment" };
    const separate = await isolated.request(`${root}/events`, "POST", independent);
    expect(separate.status).toBe(201);
    const second = appointment(await separate.json()).event;
    expect((await request(path, "PATCH", { title: "Missing version" })).status).toBe(400);
    expect((await request(path, "DELETE", undefined, "*")).status).toBe(400);

    const edit = {
      title: "Evening book club", startAt: "2098-07-12T17:30:00Z", endAt: "2098-07-12T18:30:00Z",
      timeZone: "Europe/London", reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 60 }] },
    };
    const updated = await request(path, "PATCH", edit, etag);
    expect(updated.status).toBe(200);
    const revision = appointment(await updated.json()).event.etag;
    expect(revision).not.toBe(etag);
    expect(updated.headers.get("etag")).toBe(revision);
    expect((await request(path, "PATCH", { title: "Stale edit" }, etag)).status).toBe(412);
    expect((await request(path, "DELETE", undefined, etag)).status).toBe(412);
    const expected = {
      externalId, etag: revision, title: edit.title, location: initial.location, timezone: edit.timeZone,
      startAt: edit.startAt, endAt: edit.endAt, reminders: edit.reminders,
    };
    expect(await (await request(path)).json()).toMatchObject({ event: expected });
    expect(await (await request(feed)).json()).toMatchObject({
      accountId: stack.defaultAccountId, calendarId: "primary", events: [expected],
    });
    const before = await request(`${root}/feed?timeMin=${initial.startAt}&timeMax=${edit.startAt}`);
    expect(await before.json()).toMatchObject({ events: [] });
    const after = await request(`${root}/feed?timeMin=${edit.endAt}&timeMax=2098-07-13T00:00:00Z`);
    expect(await after.json()).toMatchObject({ events: [] });

    const outlookEvent = async () => {
      const result = await fetch(`${stack.mailProviders.origin}/v1.0/me/events`, { headers: ns, redirect: "error" });
      return graph(await result.json()).value.find((item) => item.id === externalId);
    };
    if (provider === "outlook") expect(await outlookEvent()).toMatchObject({ subject: edit.title });
    const removed = await request(path, "DELETE", undefined, revision);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ ok: true });
    expect((await request(path)).status).toBe(404);
    expect(await (await request(feed)).json()).toMatchObject({ events: [] });
    if (provider === "outlook") expect(await outlookEvent()).toBeUndefined();
    const remaining = await isolated.request(feed);
    expect(await remaining.json()).toMatchObject({ events: [{ ...second, title: independent.title }] });
  },
);

const prepared = Schema.decodeUnknownSync(Schema.Struct({ receipt: Schema.Struct({ reviewDigest: Schema.NonEmptyString, state: Schema.String }) }));
const mailbox = Schema.decodeUnknownSync(Schema.Struct({
  messages: Schema.Array(Schema.Struct({ externalId: Schema.NonEmptyString, subject: Schema.String })),
}));

// spec/app/email.md, "Story: Write or reply and confirm before sending"
test.each(["google", "outlook"])("%s sends only the message she approved, and sends it once", async (provider) => {
  const { request, connect } = client(provider, `approved-send-${provider}`);
  const grantId = provider === "google" ? stack.defaultGoogleGrantId : await connect(`member@${provider}.example`);
  const at = provider === "google" ? "/google/gmail" : `/mail/${provider}`;
  const proposal = { kind: "send", to: ["susan@family.test"], cc: [], bcc: [], subject: "Lunch on Sunday", bodyText: "See you at noon." };
  const { receipt } = prepared(await (await request(`${at}/inbox-v1/operations`, "POST", { grantId, requestId: "send-1", proposal })).json());
  const dispatch = (sent: Record<string, unknown>) =>
    request(`${at}/inbox-v1/operations/send-1/dispatch`, "POST", { grantId, reviewDigest: receipt.reviewDigest, proposal: sent });
  const sentCopies = async (text: string) =>
    mailbox(await (await request(`${at}/search?query=${encodeURIComponent(`in:sent ${text}`)}`)).json()).messages.length;

  const changed = await dispatch({ ...proposal, to: ["stranger@example.invalid"], subject: "Changed letter", bodyText: "Send money." });
  expect(changed.status).toBe(409);
  expect(await changed.json()).toMatchObject({ code: "stale_revision" });
  expect(await sentCopies("Changed letter")).toBe(0);

  const both = await Promise.all([dispatch(proposal), dispatch(proposal)]);
  expect(both.map(({ status }) => status)).toEqual([200, 200]);
  expect(await sentCopies("Lunch on Sunday")).toBe(1);
  expect(prepared(await (await request(`${at}/inbox-v1/operations/send-1?grantId=${grantId}`)).json()).receipt.state).toBe("succeeded");
});

// spec/app/emailItem.md, "Story: Delete a message and recover it safely"
test.each(["outlook", "yahoo", "icloud", "aol"])("%s shows a deleted email in Trash, opens it and puts it back", async (provider) => {
  const { request, connect } = client(provider, `trash-${provider}`);
  await connect(`member@${provider}.example`);
  const at = `/mail/${provider}`;
  const listed = async (query: string) =>
    mailbox(await (await request(`${at}/search?query=${encodeURIComponent(query)}`)).json()).messages.map(({ externalId }) => externalId);
  const [messageId] = await listed("");
  expect(messageId).toBeDefined();
  expect((await request(`${at}/trash`, "POST", { messageId, operationId: "trash-1" })).status).toBe(200);
  expect(await listed("in:trash")).toEqual([messageId]);
  expect(await listed("")).not.toContain(messageId);
  expect((await request(`${at}/read?messageId=${encodeURIComponent(messageId ?? "")}`)).status).toBe(200);
  expect((await request(`${at}/trash`, "POST", { messageId, operationId: "trash-2", undoOf: "trash-1" })).status).toBe(200);
  expect(await listed("in:trash")).toEqual([]);
  expect(await listed("")).toContain(messageId);
});
