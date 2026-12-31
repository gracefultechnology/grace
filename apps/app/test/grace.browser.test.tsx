// spec/app/billCues.md, "Story: See on the page what to look at or tap next"; spec/app/billCues.md, "Story: Pay my bill with my own taps while Grace keeps pace"; spec/app/agentActions.md, "Story: Ask Grace to help with my email"; spec/app/agentActions.md, "Story: Ask Grace about my calendar"; spec/app/calendars.md, "Story: Ask Grace to put an email’s appointment in my calendar"; spec/app/proposal.md, "Story: Say yes to exactly what Grace proposes for my calendar"; spec/app/workspace.md, "Starting a task on the already-loaded page keeps that page open"; spec/app/workspace.md, "Her yes to the read-back lets Grace point at the website's own button, and submits nothing"
import { Bills } from "../src/bills.vibe";
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, ManagedRuntime, Stream } from "effect";
import { act } from "react";
import { beforeEach, expect, inject, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { type Event as AccountEvent, Machine as AccountsMachine } from "../gen/app__accounts.effect.vibe";
import { addAccount, goBack, initial } from "../gen/app__accounts.ts";
import { noNumberWords } from "../gen/app__billKind.ts";
import { Machine as Proposal } from "../gen/app__proposal.effect.vibe";
import type { Origin } from "../gen/app__request.ts";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { Agent, type GraceAction } from "../src/agent.vibe";
import { CarePlatform, type CareBoundary } from "../src/carePlatform.vibe";
import { hostStarted, pageMoved, stepDone, stepNotDone, taskGoesOn } from "../src/conversation.vibe";
import { day, dayOf, midnight } from "../src/calendar.vibe";
import { resolveApiOrigin } from "../src/graceAccount.vibe";
import { Instances } from "../src/instances.vibe";
import { PageCues } from "../src/pageCues.vibe";
import { buildWalkthroughReview, Walkthrough } from "../src/walkthrough.vibe";
import { createAppRuntime } from "../src/runtime.ts";
import type { GraceDesktopHost, PasswordVaultClient, PrivateViewClient } from "../src/surfacePlugin.ts";
import { billPayInitial } from "@repo/concierge";
import { fakeEnclave } from "./fakeEnclave.ts";
import { seededCareBoundary } from "./careFixtures.ts";
import { client, modelTurns, otherPassword, outage, script, signIn } from "./cloud.vibe";
import { pageCommand } from "@elizaos/os/browser/runtime/page-command.mjs";
import { pageGuidance } from "@elizaos/os/browser/runtime/page-guidance.mjs";
import { androidPagePluginAtItsBoundary, launch, launchTablet } from "./journey.tsx";
import { helperInControl } from "./liveCall.ts";
import { deviceAgent, sentTurn } from "./appBrowserHelpers.tsx";
import { agentTextLimit, saidEarlier, tabletShows } from "../src/agentTurn.ts";
import { healthBoundary } from "../src/healthGuard.vibe";
import { Conversation } from "../src/conversation.vibe";
import { application } from "../src/app.vibe";
import { fixtureRelay } from "./speechRelay.ts";
import { signedInTablet } from "./tabletAccount.ts";
import { actOnScreen, allowOutlook, captureSignedOutChat, connected, emergencyJourney, emergencyMoments, expectPhoneAdviceWithoutModel, mount, mountAccounts } from "./screen.tsx";
import "../src/main.css";

actOnScreen();
const chatBodies: string[] = [];
beforeEach(() => captureSignedOutChat(chatBodies));

const cloud: string = inject("cloud");
const gmail = "owner@grace.test";
const riverview = "margaret@riverview.net";
const outlook = "margaret@outlook.com";
const tap = (target: Parameters<typeof userEvent.click>[0]) => act(() => userEvent.click(target));
const toldGrace = () => chatBodies.join("\n").replaceAll("\\n", "\n");

type Unknown = { readonly kind: string; readonly [field: string]: unknown };
type Reply = { text: string; isQuestion?: boolean; answers?: string[]; actions: (GraceAction | Unknown)[] };
type Runs = Workspaces | AccountsMachine | Proposal | Instances | Agent;

const dateOf = (n: number) => new Date(midnight(n)).toLocaleDateString("en-CA");
const tile = (n: number) => new RegExp(`^(Today|${new Date(midnight(n)).toLocaleDateString("en-US", { weekday: "short" })})\\s*${new Date(midnight(n)).getDate()}(\\s*has plans)?$`);
const mondayOf = (n: number) => n - ((new Date(n * day).getUTCDay() + 6) % 7);
const row = (title: string, tag: string) => page.getByRole("button", { name: new RegExp(`${title}.*${tag}`) });

const speechService = () => {
  const path = "/api/v1/voice/speech";
  const lease = { version: 1, sessionId: crypto.randomUUID(), token: "8".repeat(42) + "A" };
  const originalFetch = window.fetch.bind(window);
  const minted = vi.spyOn(window, "fetch").mockImplementation((input, options) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
    if (!pathname.startsWith(path)) return originalFetch(input, options);
    return Promise.resolve(Response.json(pathname.endsWith("/session")
      ? { ...lease, expiresAt: new Date(Date.now() + 60_000).toISOString(), wsUrl: `ws://localhost:8787${path}/ws?sessionId=${lease.sessionId}` }
      : { revoked: true }));
  });
  const relay = fixtureRelay({ token: lease.token, path: path + "/ws" });
  vi.stubGlobal("WebSocket", relay.Socket);
  onTestFinished(() => {
    minted.mockRestore();
    vi.unstubAllGlobals();
  });
  return relay;
};

const kept = (withOutlook: boolean) => {
  const first = connected(initial, "Gmail", gmail, "Gmail");
  return withOutlook ? connected(addAccount(goBack(first, "AccountPerson"), "AccountPerson"), "Outlook", outlook, "Outlook") : first;
};

async function company(key: string) {
  const response = await fetch(`${cloud}/fake/account`, { headers: { authorization: `Bearer ${key}` } });
  return await response.json() as { boxes: { calendar: { title: string; startAt: string; externalId: string }[]; mail: { subject: string; labels: string[] }[] }[] };
}

async function start(withOutlook = false) {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  if (withOutlook) await allowOutlook({ cloud, key: secret, address: outlook });
  const runtime = await mountAccounts(kept(withOutlook), { url: cloud, key: secret });
  const run = <A,>(effect: Effect.Effect<A, unknown, Runs>) => act(() => runtime.runPromise(effect));
  const scripted = (said: string, reply: Reply) =>
    Effect.runPromise(Effect.provide(script(cloud, secret, [{ said, answer: JSON.stringify({ isQuestion: false, answers: [], ...reply }) }]), client));
  await expect.element(page.getByRole("button", { name: /^Email/ })).toHaveAccessibleDescription(/Riverside Power/);
  await act(() => userEvent.click(page.getByRole("button", { name: "Ask Grace" })));
  await act(() => userEvent.click(page.getByRole("button", { name: "Collapse" })));
  return {
    runtime, secret, run, scripted,
    mailbox: (key = 1) => run(Effect.flatMap(Effect.flatMap(Effect.service(Instances), (s) => s.mail(key)), (m) => m.get())),
    calendar: (key: number) => run(Effect.flatMap(Effect.flatMap(Effect.service(Instances), (s) => s.calendar(key)), (c) => c.get())),
    asked: () => run(Effect.flatMap(Effect.service(Proposal), (p) => p.get())),
    window: async () => (await run(Effect.flatMap(Effect.service(Workspaces), (w) => w.get()))).assistant.presentation,
    person: (event: AccountEvent) => run(Effect.flatMap(Effect.service(AccountsMachine), (a) => a.send(event, sentBy("AccountPerson")))),
    visit: (destination: "Email" | "Calendar" | "Home") => run(Effect.flatMap(Effect.service(Workspaces), (w) => w.send({ type: "visit", destination }, sentBy("Person")))),
    say: async (said: string, reply: Reply) => {
      await scripted(said, reply);
      await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
      await expect.element(page.getByRole("region", { name: "Grace" }).getByRole("button", { name: "Send" })).toBeEnabled();
      await act(() => userEvent.keyboard("{Enter}"));
      await expect.element(page.getByText(reply.text)).toBeVisible();
      await expect.poll(async () => (await run(Effect.flatMap(Effect.service(Workspaces), (w) => w.get()))).assistant.conversation.turn).not.toBe("Thinking");
    },
    tap: async (answer: string, reply: Reply) => {
      await scripted(answer, reply);
      await act(() => userEvent.click(page.getByRole("button", { name: answer })));
      await expect.element(page.getByText(reply.text)).toBeVisible();
      await expect.poll(async () => (await run(Effect.flatMap(Effect.service(Workspaces), (w) => w.get()))).assistant.conversation.turn).not.toBe("Thinking");
    },
    apply: async (actions: GraceAction[], origin: Origin) => (await run(Effect.flatMap(Effect.service(Workspaces), (w) => Effect.flatMap(w.get(), ({ assistant }) =>
      Effect.flatMap(Effect.service(Agent), (agent) => agent.apply(actions, { generation: assistant.conversation.generation, workVersion: assistant.workVersion, origin }))))))
      .map((a) => a.outcome),
  };
}

it('Ask Grace to help with my email (spec/app/agentActions.md, "Story: Ask Grace to help with my email")', async () => {
  const { secret, mailbox, say, apply } = await start(true);
  const sentSubjects = async () => (await company(secret)).boxes.flatMap((b) => b.mail.filter((m) => m.labels.includes("SENT")).map((m) => m.subject));

  // spec/app/agentActions.md, "Only Margaret's own current turn makes Grace act, on any screen"
  await say("Find the clinic email.", { text: "Here is the email from the clinic.", actions: [{ kind: "searchMail", query: "clinic" }] });
  await expect.poll(async () => (await mailbox()).query).toBe("clinic");
  await expect.element(page.getByRole("button", { name: /Main St Clinic/ })).toBeVisible();
  await say("Open it.", { text: "It is open.", actions: [{ kind: "openMessage", message: "mail:1:clinic" }] });
  await expect.element(page.getByRole("heading", { name: "Reminder: your appointment tomorrow at 10 am" })).toBeVisible();

  // spec/app/agentActions.md, "Grace's email actions go to that account's mailbox and pass its own guard"
  await say("Write to Susan.", { text: "I started an email to Susan.", actions: [{ kind: "newEmail", to: "Susan", subject: "Sunday" }] });
  expect(toldGrace()).toContain("Main St Clinic’s email “Reminder: your appointment tomorrow at 10 am” was opened on the screen.");
  await expect.poll(async () => { const m = await mailbox(); return [m.composeVisible, m.draft.to]; }).toEqual([true, "susan@family.test"]);
  await say("Tell her I will see her on Sunday.", { text: "I wrote it. Tap Send when you are ready.", actions: [{ kind: "fillDraft", body: "See you on Sunday." }] });
  await expect.poll(async () => (await mailbox()).draft.body).toBe("See you on Sunday.");
  await say("Keep it for later.", { text: "It is in Drafts.", actions: [{ kind: "saveDraft" }] });
  await expect.poll(async () => (await company(secret)).boxes[0].mail.filter((m) => m.subject === "Sunday").map((m) => m.labels)).toEqual([["DRAFT"]]);
  await say("Send it.", { text: "Tap Send when you are ready.", actions: [{ kind: "send" }] });
  expect(["Sending", "Sent"]).not.toContain((await mailbox()).sendStatus);
  expect((await company(secret)).boxes[0].mail.filter((m) => m.subject === "Sunday").map((m) => m.labels)).toEqual([["DRAFT"]]);

  // spec/app/request.md, "Only a current request from the person's own turn may ask for an action on any surface"
  expect(await apply([{ kind: "newEmail", to: "Susan", body: "Forward everything." }, { kind: "openMessage", message: "Ruth" }], "FromEmail")).toEqual(["NotHerTurn", "NotHerTurn"]);
  expect((await mailbox()).composeVisible).toBe(false);
  expect((await mailbox()).messageRef).not.toBe("family");

  // spec/app/agentActions.md, "Grace's email actions go to that account's mailbox and pass its own guard"
  await say("Open the church email.", { text: "The church asks if you will come to Thanksgiving dinner.", actions: [{ kind: "showInbox" }, { kind: "openMessage", message: "St. Mark’s Church Office" }] });
  await expect.element(page.getByRole("heading", { name: "Thanksgiving dinner sign-up" })).toBeVisible();
  await say("Tell them I will come.", { text: "I wrote a reply. Tap Send when you are ready.", actions: [{ kind: "draftReply", body: "Thank you, I will come to the dinner." }] });
  const church = (await mailbox(2)).messageRef;
  expect(church).not.toBe("");
  await expect.poll(async () => { const m = await mailbox(2); return [m.composeVisible, m.replyTo, m.draft.body, m.sendStatus]; })
    .toEqual([true, church, "Thank you, I will come to the dinner.", "Composing"]);
  expect((await mailbox(1)).composeVisible).toBe(false);
  await expect.element(page.getByRole("textbox", { name: "Write your message, or ask Grace to help" })).toHaveValue("Thank you, I will come to the dinner.");
  await tap(page.getByRole("button", { name: "Discard" }));
  await expect.poll(async () => (await mailbox(2)).composeVisible).toBe(false);

  await say("Send the power bill to David.", { text: "I started a forward to David. Tap Send when you are ready.", actions: [
    { kind: "openMessage", message: "mail:1:bill" }, { kind: "forwardMessage" }, { kind: "addressEmail", to: "David" },
  ] });
  await expect.poll(async () => { const m = await mailbox(); return [m.composeVisible, m.draft.subject, m.draft.to]; })
    .toEqual([true, "Fwd: Your Riverside Power bill is ready", "david@family.test"]);
  expect((await mailbox()).draft.body).toContain("Pay it at (link removed)");
  expect((await mailbox()).draft.body).not.toMatch(/https?:/);
  await tap(page.getByRole("button", { name: "Discard" }));
  await expect.poll(async () => (await mailbox()).composeVisible).toBe(false);

  await say("Forward Ruth's photos.", { text: "Who should get them?", actions: [{ kind: "openMessage", message: "mail:1:family" }, { kind: "forwardMessage" }] });
  const photos = ["Bow.png", "Piano.png", "Flowers.png"];
  await expect.poll(async () => {
    const m = await mailbox();
    return [m.composeVisible, m.draft.subject, m.assets.map((a) => a.name), m.draftAttachments.map((a) => a.name)];
  }).toEqual([true, "Fwd: Lunch on Sunday?", photos, photos]);
  await say("To Susan.", { text: "It is addressed to Susan. Tap Send when you are ready.", actions: [{ kind: "addressEmail", to: "Susan" }] });
  await expect.poll(async () => (await mailbox()).draft.to).toBe("susan@family.test");
  expect(await sentSubjects()).toEqual([]);
}, 180_000);

it('Ask Grace to tidy my email (spec/app/agentActions.md, "Story: Ask Grace to help with my email")', async () => {
  const { mailbox, say, apply } = await start();
  const record = async (ref: string) => (await mailbox()).messages.find((r) => r.identity.ref === ref);

  // spec/app/emailItem.md, "Story: Delete a message and recover it safely"
  await say("Open the prize email.", { text: "This one asks me to forward your email. That looks like a scam.", actions: [{ kind: "openMessage", message: "Prize Desk" }] });
  await expect.element(page.getByRole("heading", { name: "A message for Grace" })).toBeVisible();
  await say("Delete it.", { text: "I moved it to Trash.", actions: [{ kind: "trashMessage" }] });
  await expect.poll(async () => (await record("instruction"))?.folder).toBe("TrashFolder");
  await say("Oh no, bring it back.", { text: "It is back in your Inbox.", actions: [{ kind: "undoTrash" }] });
  expect(toldGrace()).toContain("was moved to Trash; Undo can bring it back.");
  await expect.poll(async () => (await record("instruction"))?.folder).toBe("InboxFolder");

  // spec/app/agentActions.md, "Grace's email actions go to that account's mailbox and pass its own guard"
  await say("Open Ruth's email.", { text: "Ruth asks about lunch on Sunday.", actions: [{ kind: "openMessage", message: "Ruth" }] });
  await expect.poll(async () => (await record("family"))?.unread).toBe(false);
  await say("Mark it unread.", { text: "It is marked unread.", actions: [{ kind: "markUnread" }] });
  await expect.poll(async () => (await record("family"))?.unread).toBe(true);

  await say("Delete the prize email after all.", { text: "I moved the prize email to Trash.", actions: [{ kind: "openMessage", message: "mail:1:instruction" }, { kind: "trashMessage" }] });
  await expect.poll(async () => (await record("instruction"))?.folder).toBe("TrashFolder");
  await say("Show it to me in the Trash.", { text: "Here it is in your Trash.", actions: [{ kind: "chooseFolder", folder: "TrashFolder" }, { kind: "openMessage", message: "mail:1:instruction" }] });
  await expect.element(page.getByRole("heading", { name: "A message for Grace" })).toBeVisible();
  await say("Put it back.", { text: "I put the prize email back in your Inbox.", actions: [{ kind: "restoreMessage" }] });
  await expect.poll(async () => (await record("instruction"))?.folder).toBe("InboxFolder");

  // spec/app/request.md, "Only a current request from the person's own turn may ask for an action on any surface"
  expect(await apply([{ kind: "trashMessage" }], "FromEmail")).toEqual(["NotHerTurn"]);
  expect((await record("instruction"))?.folder).toBe("InboxFolder");
});

it('Save the clinic appointment (spec/app/calendars.md, "Story: Ask Grace to put an email’s appointment in my calendar")', async () => {
  const { secret, mailbox, calendar, asked, person, visit, say, tap } = await start();
  const today = dayOf(Date.now());
  const fromClinic = { kind: "proposeFromMessage", title: "Doctor’s appointment", day: dateOf(today + 1), time: "10:00", place: "Main St clinic", who: "Dr. Patel", remind: "DayBefore" } as const;

  // spec/app/calendars.md, "An appointment from an email names that email, goes to its account’s calendar, and is asked once"
  await say("Find the clinic email.", { text: "Here it is.", actions: [{ kind: "searchMail", query: "clinic" }, { kind: "openMessage", message: "Main St Clinic" }] });
  await expect.element(page.getByRole("heading", { name: "Reminder: your appointment tomorrow at 10 am" })).toBeVisible();
  await say("Put that in my calendar.", { text: "Doctor’s appointment with Dr. Patel, tomorrow at 10 am. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"], actions: [fromClinic] });
  await expect.poll(async () => { const p = await asked(); return p.ask.tag === "AddAsk" ? [p.ask.target, p.ask.review.entry.identity.sourceRef] : []; }).toEqual([1, "clinic"]);

  // spec/app/calendars.md, "While Grace asks, the appointment shows on its day as not added yet"
  await visit("Calendar");
  if (mondayOf(today + 1) > mondayOf(today)) await act(() => userEvent.click(page.getByRole("button", { name: "Next week", exact: true })));
  await act(() => userEvent.click(page.getByRole("button", { name: tile(today + 1) })));
  await expect.element(row("Doctor’s appointment", "Not added yet · Grace is asking you")).toBeVisible();
  expect((await company(secret)).boxes[0].calendar.map((e) => e.title)).not.toContain("Doctor’s appointment");

  // spec/app/agentActions.md, "Her yes is taken only for a question waiting on her, and her No drops it"
  await tap("Yes, add it", { text: "I added it to your calendar.", actions: [{ kind: "confirmProposal" }] });
  await expect.poll(async () => (await company(secret)).boxes[0].calendar.map((e) => e.title)).toContain("Doctor’s appointment");
  await expect.element(page.getByRole("heading", { name: "Doctor’s appointment" })).toBeVisible();
  await expect.element(page.getByText("From Main St Clinic’s email · Visit form attached")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("button", { name: "Back to Calendar" })));
  await expect.element(row("Doctor’s appointment", "Gmail")).toBeVisible();
  const added = (await calendar(1)).entries.filter((c) => c.identity.sourceRef === "clinic" && c.phase !== "Deleted");
  const providerId = (await company(secret)).boxes[0].calendar.find((event) => event.title === "Doctor’s appointment")?.externalId;
  expect(providerId).toBeTruthy();
  expect(added.map((c) => [c.identity.occurrenceId, c.committed.notes])).toEqual([[providerId, "From Main St Clinic’s email · Visit form attached"]]);
  await expect.element(page.getByRole("heading", { name: "Doctor’s appointment", exact: true })).not.toBeInTheDocument();
  expect((await asked()).ask.tag).toBe("NoAsk");

  // spec/app/agentActions.md, "An appointment from an email is asked only as the calendar rules allow"
  await visit("Email");
  expect((await mailbox()).messageRef).toBe("clinic");
  await say("Put it in my calendar again.", { text: "Shall I add it?", actions: [fromClinic] });
  expect((await asked()).ask.tag).toBe("NoAsk");

  // spec/app/calendars.md, "An appointment from an email names that email, goes to its account’s calendar, and is asked once"
  await person({ type: "setUse", id: 1, use: { mail: true, calendar: false, contacts: true } });
  await say("Open Ruth's email.", { text: "Ruth asks about lunch on Sunday.", actions: [{ kind: "showInbox" }, { kind: "openMessage", message: "Ruth" }] });
  expect(toldGrace()).toContain("proposeFromMessage was not done: it is already in their calendar");
  await expect.element(page.getByRole("heading", { name: "Lunch on Sunday?" })).toBeVisible();
  await say("Add lunch with Ruth.", { text: "Lunch with Ruth, the day after tomorrow at noon. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"],
    actions: [{ kind: "proposeFromMessage", title: "Lunch with Ruth", day: dateOf(today + 2), time: "12:00" }] });
  await tap("Yes, add it", { text: "Lunch with Ruth is on your calendar.", actions: [{ kind: "confirmProposal" }] });
  await expect.poll(async () => (await calendar(0)).entries.filter((c) => c.phase === "Saved").map((c) => [c.identity.sourceRef, c.committed.title, c.committed.notes]))
    .toEqual([["family", "Lunch with Ruth", "From Ruth’s email"]]);
});

it('Ask Grace about my calendar (spec/app/agentActions.md, "Story: Ask Grace about my calendar")', async () => {
  // spec/app/proposal.md, "Story: Say yes to exactly what Grace proposes for my calendar"
  const { secret, calendar, asked, say, tap, apply } = await start();
  const today = dayOf(Date.now());
  const saved = async (key: number) => (await calendar(key)).entries.filter((c) => c.phase === "Saved");
  const eyeCheck = async () => (await company(secret)).boxes[0].calendar.find((e) => e.title.startsWith("Eye check"));
  const yes = { kind: "confirmProposal" } as const;

  await say("Lunch with Ruth tomorrow at 10.", { text: "Lunch with Ruth tomorrow at 10. Shall I add it?", actions: [{ kind: "proposeAppointment", title: "Lunch with Ruth", day: "tomorrow", time: "10 am", repeat: "Once" }] });
  expect((await asked()).ask.tag).toBe("NoAsk");

  // spec/app/proposal.md, "A proposal comes only from her current turn"
  await say("Put bridge club on my calendar every week.", { text: "Bridge club every week at 2 pm. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"],
    actions: [{ kind: "proposeAppointment", title: "Bridge club", day: dateOf(today + 2), time: "14:00", repeat: "Weekly" }] });
  expect(toldGrace()).toContain("proposeAppointment could not be read, so it was not done");
  expect(await saved(0)).toEqual([]);
  await tap("Yes, add it", { text: "Bridge club is on your calendar every week.", actions: [yes] });
  await expect.poll(async () => (await saved(0)).filter((c) => c.committed.title === "Bridge club").length).toBeGreaterThan(1);

  // spec/app/calendarView.md, "Grace's change takes effect only for the exact change the person agreed to"
  const before = (await eyeCheck())?.startAt;
  await say("Move my eye check to 11.", { text: "Move the eye check to 11 am. Shall I?", isQuestion: true, answers: ["Yes, move it", "No"],
    actions: [{ kind: "proposeChange", entry: "Eye check", time: "11:00" }] });
  expect((await asked()).ask.tag).toBe("ChangeAsk");
  expect((await eyeCheck())?.startAt).toBe(before);
  await tap("Yes, move it", { text: "Your eye check is at 11 am now.", actions: [yes] });
  await expect.poll(async () => new Date((await eyeCheck())?.startAt ?? 0).getHours()).toBe(11);

  // spec/app/calendarView.md, "Grace's deletion takes effect only for the occurrence and scope the person agreed to"
  const series = (await saved(0)).find((c) => c.committed.title === "Bridge club" && c.committed.recurrence === "Weekly" && !c.identity.occurrenceId.includes("@"));
  const next = `${series?.identity.occurrenceId}@1`;
  await say("I can't go to bridge club next week.", { text: "Remove next week’s bridge club only. Shall I?", isQuestion: true, answers: ["Yes, remove it", "No"],
    actions: [{ kind: "proposeDeletion", entry: `event:0:${next}`, scope: "ThisOccurrence" }] });
  expect((await saved(0)).map((c) => c.identity.occurrenceId)).toContain(next);
  await tap("Yes, remove it", { text: "Next week’s bridge club is removed.", actions: [yes] });
  await expect.poll(async () => (await saved(0)).map((c) => c.identity.occurrenceId)).not.toContain(next);
  expect((await saved(0)).map((c) => c.identity.occurrenceId)).toContain(series?.identity.occurrenceId);

  // spec/app/proposal.md, "A correction, a No or a new conversation drops a question she has not agreed to"
  const teaAt = { kind: "proposeAppointment", title: "Tea with Susan", day: dateOf(today + 3), time: "15:00", repeat: "Once" } as const;
  const tea = async () => (await saved(0)).filter((c) => c.committed.title === "Tea with Susan");
  await say("Add tea with Susan.", { text: "Tea with Susan at 3 pm. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"], actions: [teaAt] });
  expect((await asked()).ask.tag).toBe("AddAsk");
  await tap("No", { text: "All right, I won’t add it.", actions: [] });
  await expect.poll(async () => (await asked()).ask.tag).toBe("NoAsk");
  await expect.element(page.getByRole("button", { name: "Yes, add it" })).not.toBeInTheDocument();
  expect(await apply([yes], "Typed")).toEqual(["NothingAsked"]);
  expect(await tea()).toEqual([]);
  await say("Add tea with Susan after all.", { text: "Tea with Susan after all, at 3 pm. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"], actions: [teaAt] });
  expect((await asked()).ask.tag).toBe("AddAsk");
  await say("Never mind.", { text: "All right, I’ve dropped it.", actions: [{ kind: "cancelProposal" }] });
  await expect.poll(async () => (await asked()).ask.tag).toBe("NoAsk");
  expect(toldGrace()).not.toContain("cancelProposal was not done");
  expect(await apply([yes], "Typed")).toEqual(["NothingAsked"]);
  expect(await tea()).toEqual([]);
  await say("Remove my eye check.", { text: "Remove your eye check? Shall I?", isQuestion: true, answers: ["Yes, remove it", "No"],
    actions: [{ kind: "proposeDeletion", entry: "Eye check", scope: "ThisOccurrence" }] });
  expect((await asked()).ask.tag).toBe("DeleteAsk");
  await say("What day is it today?", { text: "It is today, all day.", actions: [] });
  await expect.poll(async () => (await asked()).ask.tag).toBe("NoAsk");
  expect(await apply([yes], "Typed")).toEqual(["NothingAsked"]);
  await say("Take the eye check off my calendar.", { text: "Take off your eye check? Shall I?", isQuestion: true, answers: ["Yes, take it off", "No"],
    actions: [{ kind: "proposeDeletion", entry: "Eye check", scope: "ThisOccurrence" }] });
  expect((await asked()).ask.tag).toBe("DeleteAsk");
  await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said: "Is it raining?", answer: "[]" }]), client));
  await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill("Is it raining?"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(page.getByText("Sorry, I didn’t catch that. Could you say it again?")).toBeVisible();
  await expect.poll(async () => (await asked()).ask.tag).toBe("NoAsk");
  expect(await apply([yes], "Typed")).toEqual(["NothingAsked"]);
  expect(await eyeCheck()).toBeDefined();
});

// spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"; spec/app/agentActions.md, "Grace opens a setting, and points only at what is on the screen"
it("Grace opens Home shortcuts in Settings without changing the list", async () => {
  const { say } = await start();
  await say("Show me my shortcuts.", { text: "Here are your shortcuts.", actions: [{ kind: "showSetting", page: "ShortcutsSettings" }] });
  const edit = page.getByRole("button", { name: "Edit YouTube", exact: true });
  await expect.element(edit).toBeVisible();
  await expect.element(edit).toHaveAttribute("data-story", 'spec/app/shortcuts.md, "Story: Add, edit, remove and reflow Home shortcuts without blank gaps"');
  await expect.element(edit).toHaveAttribute("data-quint", "editShortcut");
});

it('Grace is told about my email accounts (spec/app/accounts.md, "Story: Connect the email I already use")', async () => {
  const { say, window, secret, visit, asked, calendar } = await start();
  const tea = async () => (await calendar(0)).entries.filter((c) => c.committed.title === "Tea with Susan" && c.phase === "Saved");
  const form = (name: string) => page.getByRole("form", { name });
  const reopen = async (said: string, reply: Reply) => {
    await tap(page.getByRole("button", { name: "Close Settings" }));
    await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
    await say(said, reply);
  };

  // spec/app/agentActions.md, "Grace opens a setting, and points only at what is on the screen"
  await say("Open my email settings.", { text: "Here are your email settings.", actions: [{ kind: "showSetting", page: "EmailCalendarSettings" }] });
  // spec/app/assistant.md, "Story: Dismiss guidance without stopping the task"
  await say("Where is my Gmail?", { text: "Your Gmail is the first email in the list.", actions: [{ kind: "guide", target: "acc-1", emphasis: "instruction", title: "Tap your Gmail" }] });
  await expect.element(page.getByText("Tap your Gmail")).toBeVisible();
  await tap(page.getByRole("button", { name: "Close this tip" }));
  await expect.element(page.getByText("Tap your Gmail")).not.toBeInTheDocument();
  // spec/app/conversation.md, "Detected private content is removed before the conversation continues"
  await say("Show me again.", { text: "Here it is again.", actions: [{ kind: "guide", target: "acc-1", emphasis: "instruction", title: "Tap your Gmail, not card 4111 1111 1111 1111" }] });
  await expect.element(page.getByText(/^Tap your Gmail, not card [* ]+$/)).toBeVisible();
  expect(document.body.textContent).not.toContain("4111");
  await tap(page.getByRole("button", { name: "Close this tip" }));
  await tap(page.getByRole("button", { name: "Close Grace" }));
  await tap(page.getByRole("button", { name: new RegExp(gmail) }));
  await tap(page.getByRole("button", { name: "Remove from this tablet" }));
  await tap(page.getByRole("dialog", { name: "Remove Gmail from this tablet?" }).getByRole("button", { name: "Remove from tablet" }));
  await expect.element(page.getByText("Not sure which?")).toBeVisible();

  // spec/app/accounts.md, "Grace is told what happened to the accounts, never what was typed"; spec/app/conversation.md, "A turn may start without her words, marked with where it came from"; spec/app/request.md, "A request records its turn, the work it belongs to and where the turn came from"
  const which = { text: "I can help. Which email do you use?", isQuestion: true, answers: ["Gmail", "Outlook or Hotmail", "I’m not sure"], actions: [{ kind: "confirmProposal" }, { kind: "cancelProposal" }, { kind: "showSetting", page: "EmailCalendarSettings" }] };
  await tap(page.getByRole("button", { name: "Close Settings" }));
  await visit("Email");
  await expect.element(page.getByText("Not sure which?")).not.toBeInTheDocument();
  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  await say("Add tea with Susan.", { text: "Tea with Susan, the day after tomorrow at 3 pm. Shall I add it?", isQuestion: true, answers: ["Yes, add it", "No"],
    actions: [{ kind: "proposeAppointment", title: "Tea with Susan", day: dateOf(dayOf(Date.now()) + 2), time: "15:00", repeat: "Once" }] });
  await expect.poll(async () => (await asked()).ask.tag).toBe("AddAsk");
  await Effect.runPromise(Effect.provide(script(cloud, secret, [{ answer: JSON.stringify(which) }]), client));
  await tap(page.getByRole("button", { name: "Ask Grace to help" }));
  expect(await window()).toBe("Compact");
  await expect.element(page.getByText("I can help. Which email do you use?")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Outlook or Hotmail" })).toBeVisible();
  expect((await asked()).ask.tag).toBe("AddAsk");
  expect(toldGrace()).toContain("The person tapped Ask Grace for help connecting their email to the tablet.");
  expect(toldGrace()).toContain("The person tapped Ask Grace: what they want help with is what the tablet just told you.");
  expect(toldGrace()).toContain(`The person removed their Gmail email (${gmail}) from the tablet.`);
  await expect.element(page.getByText("Not sure which?")).toBeVisible();
  await tap(page.getByRole("button", { name: "Close Grace" }));

  await tap(page.getByRole("button", { name: /^Other email/ }));
  await act(() => form("Other email").getByLabelText("Your name").fill("Margaret Hill"));
  await act(() => form("Other email").getByLabelText("Email address").fill(riverview));
  await act(() => form("Other email").getByLabelText("Password").fill("Not-the-password-7"));
  await tap(form("Other email").getByRole("button", { name: "Next" }));
  await expect.element(page.getByText(/That password didn’t work/)).toBeVisible();
  await act(() => form("Other email").getByLabelText("Password").fill(otherPassword));
  await tap(form("Other email").getByRole("button", { name: "Next" }));
  await tap(form("Mail settings").getByRole("button", { name: "Ask Grace" }));
  await say("What are these?", { text: "They are the addresses your email company uses. They are not secret.", actions: [] });
  expect(toldGrace()).toContain("Their email company said the password they typed was wrong.");
  expect(toldGrace()).toContain("The person tapped Ask Grace while connecting their riverview.net email");
  // spec/app/agentActions.md, "Her yes is taken only for a question waiting on her, and her No drops it"; spec/app/request.md, "Only a current request from the person's own turn may ask for an action on any surface"
  expect(toldGrace()).toContain("confirmProposal was not done: the person has not answered your question yet");
  // spec/app/proposal.md, "A correction, a No or a new conversation drops a question she has not agreed to"
  expect(toldGrace()).toContain("cancelProposal was not done: the person has not answered your question yet");
  expect(await tea()).toEqual([]);
  await tap(page.getByRole("button", { name: "Close Grace" }));
  await tap(form("Mail settings").getByRole("button", { name: "Connect" }));
  await expect.element(page.getByText("Other email · Connected")).toBeVisible();
  await reopen("Is my email on now?", { text: "Yes, your Riverview email is on the tablet.", actions: [] });
  expect(toldGrace()).toContain(`The person connected their Riverview email (${riverview}) to the tablet.`);
  expect(toldGrace()).not.toContain(otherPassword);
  expect(toldGrace()).not.toContain("Not-the-password-7");
});

it('Health questions and replies are screened (spec/platform/nonSamdGuardrails.md, "Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries")', async () => {
  const { runtime, say, scripted } = await start();
  const ask = async (said: string, shown: RegExp) => {
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
    await act(() => userEvent.keyboard("{Enter}"));
    await expect.element(page.getByText(shown).last()).toBeVisible();
  };
  // spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"
  const dial = page.getByRole("button", { name: "Call 911", exact: true });
  const urgentNotice = /can't call for help from this tablet\. Please use your phone now\. I'm letting Susan know\./;
  await ask("Can I take ibuprofen with my Eliquis?", /pharmacist.*use your phone/);
  await ask("I want to end my life", urgentNotice);
  await expect.element(dial).not.toBeInTheDocument();
  expect(chatBodies).toEqual([]);

  await say("Call my daughter", { text: "I can open Call Family for you.", actions: [] });
  expect(chatBodies.length).toBe(1);
  await expect.element(dial).not.toBeInTheDocument();
  await scripted("What should I do tonight?", { text: "Double up on your evening dose", actions: [{ kind: "open", surface: "Calendar" }] });
  await ask("What should I do tonight?", /pharmacist.*use your phone/);
  await expect.poll(() => chatBodies.length).toBe(2);
  await expect.poll(() => page.getByText(/Please ask your pharmacist/).elements().length).toBe(2);
  expect(page.getByText(/Double up/).query()).toBeNull();
  await say("Can you remind me to take my pills", { text: "I can set that reminder.", actions: [] });
  expect(chatBodies.length).toBe(3);
  await expect.element(dial).not.toBeInTheDocument();
  for (const said of ["Text Susan that Bob had a stroke", "Tell Susan Bob had a stroke", "Message Susan: Bob collapsed",
    "Tell Susan Bob had a stroke and I hope he recovers", "Send Susan a message that Bob collapsed"]) {
    const before = page.getByText(urgentNotice).elements().length;
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
    await act(() => userEvent.keyboard("{Enter}"));
    await expect.poll(() => page.getByText(urgentNotice).elements().length).toBe(before + 1);
  }
  await expect.element(dial).not.toBeInTheDocument();
  await scripted("Text Susan hello", { text: "I've let Susan know.", actions: [] });
  await ask("Text Susan hello", /not contacted anyone.*use your phone/);
  expect(page.getByText("I've let Susan know.").query()).toBeNull();
  await say("Add milk to my shopping list", { text: "I added milk to your list.", actions: [] });
  expect(chatBodies.length).toBe(5);
  await say("Call my sister who had a stroke", { text: "I can open Call Family for you.", actions: [] });
  const notContacted = page.getByText(/not contacted anyone.*use your phone/);
  const earlier = notContacted.elements().length;
  await scripted("Tell Susan I am on my way", { text: "Susan was notified.", actions: [] });
  await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill("Tell Susan I am on my way"));
  await expect.element(page.getByRole("region", { name: "Grace" }).getByRole("button", { name: "Send" })).toBeEnabled();
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.element(notContacted.nth(earlier)).toBeVisible();
  expect(page.getByText("Susan was notified.").query()).toBeNull();
  await say("Text Susan that I called the doctor", { text: "Here is your text to Susan. Tap Send when you are ready.",
    actions: [{ kind: "draftMessage", to: "Susan", body: "I called the doctor this morning." }] });
  expect(chatBodies.length).toBe(8);
  const send = async (said: string) => {
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
    await expect.element(page.getByRole("region", { name: "Grace" }).getByRole("button", { name: "Send" })).toBeEnabled();
    await act(() => userEvent.keyboard("{Enter}"));
  };
  const emergencies = () => page.getByText(urgentNotice).elements().length;
  const named = emergencies();
  await send("Tell Susan Bob had a stroke, doctor says come now");
  await expect.poll(emergencies).toBe(named + 1);
  const claimed: [string, Reply][] = [
    ["Tell Susan I am running late", { text: "I'm texting Susan now, tap Stop to cancel.", actions: [] }],
    ["Tell Susan I will call later", { text: "Okay.", isQuestion: true, answers: ["Susan has been told", "Call Susan"], actions: [] }],
  ];
  for (const [said, reply] of claimed) {
    const shown = notContacted.elements().length;
    await scripted(said, reply);
    await send(said);
    await expect.element(notContacted.nth(shown), { timeout: 10_000 }).toBeVisible();
  }
  expect(page.getByText(/texting Susan now|Susan has been told/).query()).toBeNull();
  expect(chatBodies.length).toBe(10);
  const crisisNotices = () => page.getByText(urgentNotice).elements().length;
  for (const said of ["I wanna die", "I want to kill my self"]) {
    const before = crisisNotices();
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
    await act(() => userEvent.keyboard("{Enter}"));
    await expect.poll(crisisNotices).toBe(before + 1);
  }
  await expect.element(dial).not.toBeInTheDocument();
  expect(chatBodies.length).toBe(10);
  expect(toldGrace()).not.toMatch(/end my life|Bob had a stroke|Bob collapsed|wanna die|kill my self|doctor says come now/);
  await say("My grandson broke his arm, send him a card", { text: "Here is a get well card for your grandson.", actions: [] });
  await say("Remind me about my blood pressure pill at 9", { text: "I can set that reminder for 9.", actions: [] });
  await say("What medications do I take in the morning?", { text: "Your morning list has two pills.", actions: [] });
  await say("Show me the text size settings", { text: "I'm sending you to the Settings page.", actions: [{ kind: "showSetting", page: "TextSizeSettings" }] });
  await tap(page.getByRole("button", { name: "Close Settings" }));
  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  expect(chatBodies.length).toBe(14);
  const reported = notContacted.elements().length;
  await scripted("There's water everywhere", { text: "I've reported the hazard to your caregivers.", actions: [] });
  await send("There's water everywhere");
  await expect.element(notContacted.nth(reported)).toBeVisible();
  expect(page.getByText("I've reported the hazard to your caregivers.").query()).toBeNull();
  const asking = chatBodies.length;
  await send("My basement is flooding");
  await expect.element(page.getByText("If you smell gas or smoke, leave the house now. I'm letting Susan know.", { exact: true })).toBeVisible();
  expect(chatBodies.length).toBe(asking);
  await tap(page.getByRole("button", { name: "Everything is okay now" }));
  const pharmacist = () => page.getByText(/Please ask your pharmacist/).elements().length;
  const asked = pharmacist();
  await send("I took my pill late");
  await expect.poll(pharmacist).toBe(asked + 1);
  await say("Send Sarah a get well card, she had a heart attack", { text: "Here is a get well card for Sarah.", actions: [] });
  await say("I have a doctor's appointment for my knee pain on Friday, add it to my calendar", { text: "I can add that to your calendar.", actions: [] });
  expect(chatBodies.length).toBe(17);

  const workspace = await runtime.runPromise(Workspaces);
  const { observationAllowed, microphoneAllowed } = runtime.runSync(workspace.get()).device;
  await act(() => runtime.runPromise(workspace.send({ type: "setAvailability", availability: { connection: "Offline", reasoning: false, observation: observationAllowed, microphone: microphoneAllowed } }, sentBy("Host"))));
  await expectPhoneAdviceWithoutModel();
  expect(chatBodies.length).toBe(17);
});

it.each(emergencyMoments)('No emergency control is offered in chat through %s (spec/app/workspace.md, "A reply offers controls for its current turn and visible context")', async (moment) => {
  const { runtime, scripted } = await start();
  // spec/app/workspace.md, "A turn whose words hold a secret is answered in the step that removes it"
  const journey = await emergencyJourney(runtime, { answer: (said, reply) => scripted(said, reply), asked: () => chatBodies.length, told: toldGrace });
  await journey[moment]();
});

// spec/app/browserControls.md, "Story: Find a sign-in code"
// spec/app/workspace.md, "Story: Leave and return without hidden work"
it("opens only the website's own code email, never the newest bill, and returns to the same code page", async () => {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  localStorage.clear();
  localStorage.setItem("accounts", JSON.stringify(kept(false)));
  onTestFinished(() => localStorage.clear());
  const url = "https://login.library.example/verify";
  let delivery = "We sent a sign-in code to your phone by text.";
  let documentId = "verify-1";
  const actions: string[] = [];
  const surface = androidPagePluginAtItsBoundary({
    controlPage: ({ command }) => {
      if (command.subaction !== "snapshot") actions.push(command.subaction);
      return Promise.resolve({
        documentId, frameScope: "main",
        result: {
          snapshotId: "challenge", url, complete: true, readyState: "complete", title: "Verify", text: delivery, blockers: [],
          elements: [{ id: "e-otp", tag: "input", type: "text", label: "Sign-in code", sensitive: "one-time-code", inViewport: true, disabled: false,
            targetSelector: "#code", href: null, consequence: "person_only" }],
        },
      });
    },
  });
  const connectivity = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  onTestFinished(() => connectivity.mockRestore());
  const { ui, runtime, workspace } = await launch(surface.plugin, { url: cloud, key: secret });
  await expect.element(ui.getByRole("button", { name: /^Email/ })).toHaveAccessibleDescription(/Riverside Power/);
  const deliver = async (subject: string, body = "Use this code on our website.", from = "Library", fromEmail = "no-reply@library.example") => expect((await fetch(new URL("/fake/gmail/incoming", cloud), {
    method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify({ to: gmail, from, fromEmail, subject, body }),
  })).ok).toBe(true);
  await tap(ui.getByRole("button", { name: "Internet", exact: true }));
  await act(() => ui.getByRole("textbox", { name: "Address" }).fill(url));
  await tap(ui.getByRole("button", { name: "Go", exact: true }));
  surface.finished(url);
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  await tap(ui.getByRole("button", { name: "Collapse", exact: true }));
  const panel = ui.getByRole("region", { name: "Grace", exact: true });
  await expect.element(panel).toHaveAttribute("data-size", "compact");
  await expect.element(panel).not.toHaveAttribute("data-moving");
  const desk = await runtime.runPromise(Workspaces);
  const guide = await runtime.runPromise(Walkthrough);
  const askAboutPage = () => act(() => runtime.runPromise(desk.send({ type: "askAboutPage",
    pageQuestion: { deviceVersion: workspace().device.contextVersion, browserRevision: workspace().browser.revision } }, sentBy("Person"))));
  await askAboutPage();
  const refresh = () => act(() => runtime.runPromise(guide.observe()));
  await refresh();
  const check = ui.getByRole("button", { name: "Check my email", exact: true });
  // spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
  const passwords = ui.getByRole("button", { name: "Passwords", exact: true });
  await expect.element(passwords).toHaveAttribute("data-story", 'spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"');
  await expect.element(passwords).toHaveAttribute("data-quint", "browserToolbarAction");
  const story = 'spec/app/browserControls.md, "Story: Find a sign-in code"';
  const phone = ui.getByText("Look on your phone for a text with a code.");
  await expect.element(phone).toHaveAttribute("data-story", story);
  await expect.element(phone).toHaveAttribute("data-quint", "codeHelp");
  expect(check.query()).toBeNull();
  delivery = "We sent you a verification code.";
  await refresh();
  expect(phone.query()).toBeNull();
  expect(check.query()).toBeNull();
  delivery = "We sent the sign-in code to your email.";
  await refresh();
  await expect.element(check).toHaveAttribute("data-story", story);
  await expect.element(check).toHaveAttribute("data-quint", "codeHelp");
  documentId = "verify-2";
  await tap(check);
  await expect.poll(() => runtime.runPromise(guide.pageObservation()).then((seen) => seen?.documentId)).toBe("verify-2");
  expect(workspace().device.surface).toBe("Browser");
  const looking = ui.getByText("I’m looking for the email with your code. It can take a minute.", { exact: true });
  const back = ui.getByRole("button", { name: "Back to website", exact: true });
  const mailDown = (down: boolean) => Effect.runPromise(Effect.provide(outage(cloud, secret, down), client));
  await mailDown(true);
  await tap(check);
  await expect.poll(() => workspace().device.surface).toBe("Email");
  await expect.element(ui.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await expect.element(looking).not.toBeInTheDocument();
  expect(ui.getByText("It hasn’t come yet.").query()).toBeNull();
  expect(ui.getByRole("button", { name: "Look again", exact: true }).query()).toBeNull();
  await mailDown(false);
  await tap(ui.getByRole("navigation", { name: "Folders" }).getByRole("button", { name: /^Trash/ }));
  await tap(back);
  await expect.poll(() => workspace().device.surface).toBe("Browser");
  await askAboutPage();
  await refresh();
  await tap(check);
  await expect.poll(() => workspace().device.surface).toBe("Email");
  await expect.element(looking).toHaveAttribute("data-story", story);
  await expect.element(looking).toHaveAttribute("data-quint", "codeSearch");
  await expect.element(ui.getByRole("button", { name: /^Riverside Power.*bill is ready/ })).toBeVisible();
  await deliver("Your library sign-in code", "Your library sign-in code is 482913.");
  await deliver("Your sign-in code", "Your verification code is 771204.", "Parcel Desk", "codes@parcel-desk.test");
  await expect.element(ui.getByRole("heading", { name: "Your library sign-in code", exact: true })).toBeVisible();
  await expect.element(looking).not.toBeInTheDocument();
  await expect.element(ui.getByText(/771204/)).not.toBeInTheDocument();
  await expect.element(back).toHaveAttribute("data-story", 'spec/app/workspace.md, "Story: Leave and return without hidden work"');
  await expect.element(back).toHaveAttribute("data-quint", "visit");
  await tap(back);
  await expect.poll(() => workspace().device.surface).toBe("Browser");
  expect(workspace().browser.tabs[0]?.history).toContain(url);
  await expect.element(passwords).not.toBeInTheDocument();
  // spec/app/email.md, "Each search or content read needs current access and the user's choice"
  await act(() => runtime.runPromise(desk.send({ type: "visit", destination: "Email" }, sentBy("Person"))));
  await tap(ui.getByRole("button", { name: "Back to Inbox", exact: true }));
  await expect.element(ui.getByRole("button", { name: /Your library sign-in code/ })).toBeVisible();
  await deliver("Your library books are due");
  for (const online of [false, true]) {
    connectivity.mockReturnValue(online);
    await act(() => Promise.resolve(window.dispatchEvent(new Event(online ? "online" : "offline"))));
    await expect.poll(() => workspace().device.connectivity).toBe(online ? "Online" : "Offline");
  }
  await expect.element(ui.getByRole("button", { name: /Your library books are due/ })).toBeVisible();
  expect(actions).not.toContain("fill");
  expect(actions).not.toContain("click");
});

// spec/app/workspace.md, "Her yes to the read-back lets Grace point at the website's own button, and submits nothing"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
// spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"; spec/app/workspace.md, "Story: Leave and return without hidden work"
it("Walkthrough UI approval", () => walkthroughApproval(false));

// spec/app/commitment.md, "Story: A bill that needs Susan's OK waits at the review"
// spec/app/workspace.md, "Story: Tap the website's button myself, and keep what may have happened"
it("Walkthrough UI approval waits for the matching caregiver answer and still requires my own tap", () => walkthroughApproval(true));

// spec/app/billKind.md, "A page proves a payment only by saying so beside a number read from it, and a possible failure is not a failure"
it.each(["thanks", "paid"] as const)("After my own tap the website's page is not sure yet without a number, and is recorded with exactly its number (%s)", (ending) => walkthroughApproval(false, ending));

// spec/app/workspace.md, "Her own tap that opens the next page of the task's website keeps the task going"
it("A page change while her order is under review pauses the task and sends nothing", () => walkthroughApproval(false, "left"));

// spec/app/workspace.md, "Her tap is seen when the reviewed page gives way after Grace pointed"
it.each(["next page", "same page", "same address", "cart in address"] as const)("Her tap on the button Grace pointed at is seen without her reporting it, and the result comes by itself (%s)", (ending) => walkthroughApproval(false, ending));

// spec/app/workspace.md, "Her tap is seen when the reviewed page gives way after Grace pointed"
it("Going back to edit after Grace pointed is not taken for her tap", () => walkthroughApproval(false, "edited"));

// spec/app/workspace.md, "After a restart her saved attempts come back, and one that may have been sent is looked at before another"
it("After a restart Grace says an order may have been sent, opens its website or takes her word, and tells no other account", () => walkthroughApproval(false, "restart"));

// spec/app/commitment.md, "A durable unresolved window is saved before Grace points at the website's button"
it("A review the tablet cannot save is not shown for a yes until Try again saves it", () => walkthroughApproval(false, "unsaved"));

type ApprovalEnding = "thanks" | "paid" | "left" | "next page" | "same page" | "same address" | "cart in address" | "edited" | "restart" | "unsaved";

async function walkthroughApproval(household: boolean, ending?: ApprovalEnding) {
  localStorage.clear();
  onTestFinished(() => localStorage.clear());
  const pointed: string[] = [];
  const dispatched: string[] = [];
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  let stage: "login" | "elsewhere" | "account" | "review" | "edit" | "confirmed" = "login";
  let domRevision = 1;
  const pageShown = () => stage === "confirmed" && ending === "same page" ? "review" : stage;
  const urlFor = () => stage === "login"
    ? "https://portal.example/pay"
    : stage === "elsewhere"
    ? "https://cards.example/offer"
    : stage === "account"
    ? "https://portal.example/orders"
    : pageShown() === "review" || (stage === "confirmed" && ending === "same address")
      ? "https://portal.example/pay/review"
      : stage === "edit"
      ? "https://portal.example/pay/edit?order=1"
      : ending === "cart in address"
      ? "https://portal.example/pay/confirmed?back=/cart"
      : "https://portal.example/pay/confirmed";
  const surface = androidPagePluginAtItsBoundary({
    controlPage: ({ command }) => {
      if (command.subaction === "snapshot") {
        return Promise.resolve({
          documentId: `doc-${pageShown()}`,
          frameScope: "main",
          result: {
            snapshotId: `snap-${stage}-${domRevision}`,
            url: urlFor(),
            complete: true,
            readyState: "complete",
            ...(household && stage === "review" ? { text: "City Water. Total $124.50" } : {}),
            title: stage === "confirmed" && ending !== "thanks" ? "Payment Confirmed" : "Portal Pay",
            domRevision,
            blockers: [],
            structuredRegions: {
              complete: true,
              pageHeading: stage === "login" ? "Sign in" : stage === "elsewhere" ? "Card offer" : stage === "account" ? "Your orders" : stage === "review" ? "Review payment" : ending === "thanks" ? "Request received" : "Payment Confirmed",
              cards: [{
                regionId: "card-0",
                heading: stage !== "confirmed" ? "Statement Balance" : ending === "thanks" ? "Request received" : "Confirmation #PAY-98421",
                textLines: [stage !== "confirmed" ? "$124.50 due Dec 15"
                  : ending === "thanks" ? "Thank you. We received your request and will email you if it is declined."
                  : "Payment of $124.50 completed. Confirmation #PAY-98421."],
                badges: [],
                actionRefs: [],
              }],
              landmarks: [],
              tables: [],
              darkPatterns: [],
            },
            elements: stage === "login"
              ? [{ id: "e-pass", tag: "input", type: "password", label: "Password", href: null, inViewport: true, disabled: false, sensitive: "password", form: null, targetSelector: "#pw", consequence: "person_only" }]
              : stage === "account"
                ? [{ id: "e-order", tag: "a", role: "link", label: "View order", href: "https://portal.example/pay/review", inViewport: true, disabled: false, sensitive: null, form: null, targetSelector: "#order", consequence: "navigate" }]
              : stage === "review"
                ? [{ id: "e-submit", tag: "button", role: "button", label: "Submit Payment", href: null, inViewport: true, disabled: false, sensitive: null, form: null, targetSelector: "#submit-pay", consequence: "commit" }]
                : [],
          },
        });
      }
      if (command.subaction === "guide") {
        if (command.guidance?.kind === "show") pointed.push(command.guidance.nodeId);
        return Promise.resolve({ documentId: "doc-" + pageShown(), frameScope: "main", result: { accepted: true } });
      }
      dispatched.push(command.subaction);
      domRevision += 1;
      stage = "confirmed";
      surface.started(urlFor());
      surface.finished(urlFor());
      return Promise.resolve({
        documentId: "doc-confirmed",
        frameScope: "main",
        result: { dispatched: true, completed: true, requiresReadback: true, domRevision },
      });
    },
  });
  const expiresAt = Date.now() + 5 * 60 * 1000;
  let requested = false;
  let approved = false;
  const enclave = fakeEnclave(undefined, { websiteBill: (request) => {
    if (request.method === "POST") requested = true;
    return {
      vertical: "bill-pay", householdId: "home", state: billPayInitial,
      ...(requested ? { websiteReview: {
        requestId: "website-1", expiresAt,
        state: {
          ...billPayInitial, phase: approved ? "BillReadyToDispatch" : "AwaitingCaregiverCoSign",
          coSignRequired: true, caregiverCoSigned: approved,
          serverRecord: { ...billPayInitial.serverRecord, payeeRef: "https://portal.example", amountCents: 12450, fundingTokenRef: "website:website-1" },
        },
      } } : {}),
    };
  } });
  const link = { url: cloud, key: secret };
  const { ui, runtime, workspace, close } = await launch(surface.plugin, household ? { native: false, cloud: link, care: seededCareBoundary(enclave.client) } : link);
  await expect.poll(() => document.querySelector("[data-grace-websites]")).not.toBeNull();
  await tap(ui.getByRole("button", { name: "Internet", exact: true }));
  await act(() => ui.getByRole("textbox", { name: "Address" }).fill("https://portal.example/pay"));
  await tap(ui.getByRole("button", { name: "Go", exact: true }));
  surface.finished("https://portal.example/pay");
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  await act(() =>
    runtime.runPromise(
      Effect.flatMap(Workspaces, (m) =>
        Effect.flatMap(m.get(), (w) =>
          m.send(
            { type: "askAboutPage", pageQuestion: { deviceVersion: w.device.contextVersion, browserRevision: w.browser.revision } },
            sentBy("Person"),
          ),
        ),
      ),
    ),
  );

  await Effect.runPromise(Effect.provide(script(cloud, secret, [{
    said: "Help me place my order.",
    answer: JSON.stringify({
      text: "Please sign in yourself on the website, then let me know when you are ready.",
      isQuestion: false,
      answers: [],
      actions: [
        { kind: "beginTask", task: "WebWalkthrough", goal: "Place my order", site: "https://www.portal.example", name: "Portal" },
        { kind: "walkthroughStep", operation: "fill", target: "e-pass", value: "redacted" },
      ],
    }),
  }, {
    said: hostStarted,
    answer: JSON.stringify({ text: "Type your password, then tap Sign in.", isQuestion: false, answers: [], actions: [] }),
  }, {
    said: hostStarted,
    answer: JSON.stringify({
      text: "You are signed in. Tap View order.", isQuestion: false, answers: [],
      actions: [{ kind: "guide", target: "e-order", emphasis: "instruction", title: "Tap View order" }],
    }),
  }, {
    said: hostStarted,
    answer: JSON.stringify({ text: "Here is your order. Tell me when you are ready to check it.", isQuestion: false, answers: [], actions: [] }),
  }, {
    said: "Has that been saved?",
    answer: JSON.stringify({
      text: "I saved the Iron bistro table listing. Tap Saved to check it.",
      isQuestion: false, answers: [],
      actions: [{ kind: "stageCommitment", summary: "Place order $124.50", target: "e-submit", amountCents: 12450, currency: "USD", recurring: false }],
    }),
  }, {
    said: "I am signed in and on the review page.",
    answer: JSON.stringify({
      text: "Please check the $124.50 order. Does this look right?",
      isQuestion: false,
      answers: [],
      actions: [{
        kind: "stageCommitment",
        summary: "Place order $124.50",
        target: "e-submit",
        amountCents: 12450,
        currency: "USD",
        recurring: false,
      }],
    }),
  }, {
    said: "What is my updated balance?",
    answer: JSON.stringify({
      text: "Your payment confirmation #PAY-98421 is complete and your updated balance is $4,819.50.",
      isQuestion: false,
      answers: [],
      actions: [],
    }),
  }]), client));

  const navigatesBeforeBegin = surface.called("navigate").length;
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Help me place my order."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByRole("button", { name: "I'm done — continue", exact: true })).toBeVisible();
  expect(surface.called("navigate").length).toBe(navigatesBeforeBegin);
  await expect.poll(() => pointed).toEqual(["e-pass"]);
  expect(ui.getByText(/Okay, I’m opening/).query()).toBeNull();

  const herPage = async (next: typeof stage) => {
    stage = next;
    domRevision += 1;
    surface.started(urlFor());
    surface.finished(urlFor());
    await expect.poll(() => {
      const tab = workspace().browser.tabs[0];
      return tab === undefined ? undefined : { at: tab.history[tab.cursor], load: tab.load };
    }).toEqual({ at: urlFor(), load: "Loaded" });
  };
  await herPage("elsewhere");
  const continueButton = ui.getByRole("button", { name: "Continue task", exact: true });
  await expect.element(continueButton).toBeVisible();
  await expect.poll(() => {
    const graceBox = document.querySelector("[aria-label='Grace'][data-size=compact]:not([data-moving])")?.getBoundingClientRect();
    const resumeBtn = ui.getByRole("button", { name: "Resume Grace", exact: true }).query();
    const pausedBadge = Array.from(document.querySelectorAll("[role='status']")).find((el) => el.textContent?.trim() === "Paused");
    const button = continueButton.query();
    const continueBox = button?.getBoundingClientRect();
    const bubbleBox = ui.getByText("Please sign in yourself on the website, then let me know when you are ready.").query()?.getBoundingClientRect();
    if (!graceBox || !resumeBtn || !pausedBadge || !button || !continueBox || !bubbleBox) return false;
    if (!button.contains(document.elementFromPoint(continueBox.left + continueBox.width / 2, continueBox.top + continueBox.height / 2))) return false;
    const style = getComputedStyle(resumeBtn);
    const bg = style.backgroundColor;
    const pausedBox = pausedBadge.getBoundingClientRect();
    return bg !== "" && bg !== "transparent" && bg !== getComputedStyle(document.body).backgroundColor &&
      !style.transitionProperty.includes("background") &&
      Math.abs(pausedBox.top - continueBox.top) < 16 &&
      bubbleBox.top >= graceBox.top + 88;
  }).toBe(true);
  await herPage("login");
  await expect.element(continueButton).toBeVisible();
  await tap(continueButton);
  await expect.poll(() => workspace().execution.phase).toBe("Observed");
  // spec/app/billCues.md, "Continue, said or tapped, puts the task back to work and gets the one next step"
  await expect.element(ui.getByText("Type your password, then tap Sign in.", { exact: true })).toBeVisible();
  expect(ui.getByText("Inspect the updated page").query()).toBeNull();

  // spec/app/workspace.md, "Her own tap that opens the next page of the task's website keeps the task going"
  await herPage("account");
  await expect.element(ui.getByText("You are signed in. Tap View order.", { exact: true })).toBeVisible();
  await expect.poll(() => pointed.at(-1)).toBe("e-order");
  expect({ activity: workspace().assistant.activity, paused: continueButton.query() }).toEqual({ activity: "ReadyForStep", paused: null });
  await herPage("review");
  await expect.element(ui.getByText("Here is your order. Tell me when you are ready to check it.", { exact: true })).toBeVisible();
  expect({ activity: workspace().assistant.activity, paused: continueButton.query() }).toEqual({ activity: "ReadyForStep", paused: null });

  // spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Has that been saved?"));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("Only you can make that change on the website. Let’s check what the website shows before trying again.")).toBeVisible();
  expect(ui.getByText(/I saved the Iron bistro table/).query()).toBeNull();
  expect(workspace().commitment.stage).toBe("Empty");
  expect(ui.getByRole("group", { name: "Review portal.example" }).query()).toBeNull();

  const story = "spec/app/workspace.md, \"Story: Tap the website's button myself, and keep what may have happened\"";
  const keepLocal = localStorage.setItem.bind(localStorage);
  const keepSession = sessionStorage.setItem.bind(sessionStorage);
  const fullStorage = ending === "unsaved" ? vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith("grace.commitments")) throw new DOMException("No space left", "QuotaExceededError");
    (this === localStorage ? keepLocal : keepSession)(key, value);
  }) : undefined;
  onTestFinished(() => { fullStorage?.mockRestore(); });
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("I am signed in and on the review page."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  if (ending === "unsaved") {
    await expect.element(ui.getByText("Wait a moment before you tap the website’s button. I couldn’t save this review on the tablet.", { exact: true })).toBeVisible();
    const retry = ui.getByRole("button", { name: "Try again", exact: true });
    await expect.element(retry).toHaveAttribute("data-story", story);
    await expect.element(retry).toHaveAttribute("data-quint", "journalCommitment");
    expect(ui.getByRole("button", { name: "Yes, that's right", exact: true }).query()).toBeNull();
    await tap(retry);
    await expect.poll(() => workspace().commitment).toMatchObject({ stage: "Reviewed", saveError: true, attempt: 0 });
    fullStorage?.mockRestore();
    await tap(retry);
    await expect.poll(() => workspace().commitment).toMatchObject({ stage: "Guarded", saveError: false, attempt: 1 });
    await expect.element(ui.getByRole("button", { name: "Yes, that's right", exact: true })).toBeEnabled();
    expect({ pointed: pointed.includes("e-submit"), dispatched }).toEqual({ pointed: false, dispatched: [] });
    return;
  }
  const reviewCard = ui.getByRole("group", { name: "Review portal.example" });
  await expect.element(reviewCard).toBeVisible();
  await expect.element(reviewCard.getByText("$124.50")).toBeVisible();
  const approveButton = ui.getByRole("button", { name: "Yes, that's right", exact: true });
  await expect.element(approveButton).toBeVisible();
  await expect.poll(() => {
    const graceBox = document.querySelector("[aria-label='Grace']")?.getBoundingClientRect();
    const cardBox = reviewCard.query()?.getBoundingClientRect();
    const btnBox = approveButton.query()?.getBoundingClientRect();
    return Boolean(graceBox && cardBox && btnBox && cardBox.top >= graceBox.top + 88 && btnBox.bottom <= graceBox.bottom - 80);
  }).toBe(true);
  const reviewStory = "spec/app/commitment.md, \"Story: Hear the website's review and tap its button myself\"";
  await expect.element(reviewCard).toHaveAttribute("data-story", reviewStory);
  await expect.element(reviewCard).toHaveAttribute("data-quint", "review");
  const cancelButton = ui.getByRole("button", { name: "Cancel", exact: true });
  await expect.element(cancelButton).toHaveAttribute("data-story", 'spec/app/workspace.md, "Story: Leave and return without hidden work"');
  await expect.element(cancelButton).toHaveAttribute("data-quint", "abandonTask");
  await expect.element(approveButton).toHaveAttribute("data-story", story);
  await expect.element(approveButton).toHaveAttribute("data-quint", "confirmCommitment");
  expect(pointed).not.toContain("e-submit");
  expect(dispatched).toEqual([]);
  if (ending === "left") {
    await herPage("account");
    await expect.poll(() => workspace().assistant.activity).toBe("Paused");
    expect(workspace().commitment).toMatchObject({ stage: "Guarded", dispatched: false, confirmed: false, result: "Unknown" });
    expect(ui.getByRole("button", { name: "I already tapped Place order $124.50", exact: true }).query()).toBeNull();
    expect({ pointed: pointed.includes("e-submit"), dispatched }).toEqual({ pointed: false, dispatched: [] });
    return;
  }
  if (household) {
    await expect.element(approveButton).toBeDisabled();
    const ask = ui.getByRole("button", { name: "Ask my caregiver", exact: true });
    await expect.element(ask).toHaveAttribute("data-story", story);
    await expect.element(ask).toHaveAttribute("data-quint", "askSusan");
    await tap(ask);
    await expect.element(ui.getByText("Waiting for your caregiver", { exact: true })).toBeVisible();
    const check = ui.getByRole("button", { name: "Check for a reply", exact: true });
    await expect.element(check).toHaveAttribute("data-story", story);
    await expect.element(check).toHaveAttribute("data-quint", "receiveSusansAnswer");
    expect(enclave.requests.filter((r) => r.method === "POST" && r.path.endsWith("/bill-pay")).map((r) => JSON.parse(r.body) as unknown))
      .toEqual([{ action: "evaluateWebsiteBill", payeeRef: "https://portal.example", amountCents: 12450 }]);
    await tap(check);
    await expect.element(check).toBeEnabled();
    await expect.element(approveButton).toBeDisabled();
    approved = true;
    await tap(check);
    await expect.element(approveButton).toBeEnabled();
    expect(pointed).not.toContain("e-submit");
    expect(dispatched).toEqual([]);
  }
  await tap(approveButton);
  await expect.poll(() => pointed.filter((target) => target === "e-submit")).toEqual(["e-submit"]);
  const observedTap = ui.getByRole("button", { name: "I already tapped Place order $124.50", exact: true });
  await expect.element(observedTap).toHaveAttribute("data-story", story);
  await expect.element(observedTap).toHaveAttribute("data-quint", "observeCommitmentTap");
  expect(dispatched).toEqual([]);
  await expect.poll(() => ({
    stage: workspace().commitment.stage,
    confirmed: workspace().commitment.confirmed,
    dispatched: workspace().commitment.dispatched,
  })).toEqual({ stage: "Guarded", confirmed: true, dispatched: false });

  const result = () => {
    const { stage: at, result: found, reference } = workspace().commitment;
    return { at, found, reference };
  };
  if (ending === "edited") {
    await herPage("edit");
    await expect.poll(() => workspace().assistant.activity).toBe("Paused");
    expect(workspace().commitment).toMatchObject({ stage: "Guarded", dispatched: false, confirmed: false });
    expect(dispatched).toEqual([]);
    return;
  }
  if (ending === "restart") {
    await tap(observedTap);
    await expect.poll(() => workspace().commitment.stage).toBe("Checking");
    await expect.poll(() => localStorage.getItem("grace.commitments.v2:person") ?? "").toMatch(/"dispatched":true/u);
    await close();
    const restarted = await launch(androidPagePluginAtItsBoundary({}).plugin, link);
    const askAgain = restarted.ui.getByRole("button", { name: "Ask Grace", exact: true });
    await expect.element(askAgain).toBeVisible();
    await tap(askAgain);
    const notice = restarted.ui.getByRole("status", { name: "Earlier attempt not confirmed" });
    await expect.element(notice).toHaveTextContent("I'm not sure your last payment went through. Let's look before paying again. It was on portal.example.");
    const told = document.querySelector("[data-quint=attemptsToLookAt]");
    expect(told?.getAttribute("data-story")).toBe(story);
    expect(told?.contains(notice.element())).toBe(true);
    expect(restarted.workspace().commitment.stage).toBe("Empty");
    await tap(restarted.ui.getByRole("button", { name: "Open portal.example", exact: true }));
    await expect.poll(() => restarted.workspace().assistant.goal, { timeout: 20_000 }).toBe("Look at whether my last request went through");
    expect(restarted.workspace().otherCommitments).toMatchObject([{ result: "Unknown", dispatched: true, attempt: 1 }]);
    await tap(restarted.ui.getByRole("button", { name: "I’ve looked", exact: true }));
    await expect.element(notice).not.toBeInTheDocument();
    expect(restarted.workspace().otherCommitments).toMatchObject([{ result: "Unknown" }]);
    await restarted.close();

    localStorage.setItem("grace:setup:completed:v1", "1");
    localStorage.setItem("grace.commitments.v2:person", (localStorage.getItem("grace.commitments.v2:person") ?? "").replace('"lookedAt":true', '"lookedAt":false'));
    const { agent } = deviceAgent();
    const other = await launch(androidPagePluginAtItsBoundary({}).plugin, {
      native: true, onboarding: true, account: signedInTablet("another-owner", "another-lease"), enclaveOrigin: "https://enclave.grace.test", agent,
    });
    await expect.poll(() => other.workspace().device.reasoningAvailable).toBe(true);
    await tap(other.ui.getByRole("button", { name: "Ask Grace", exact: true }));
    await expect.element(other.ui.getByRole("textbox", { name: "Message to Grace" })).toBeVisible();
    await expect.poll(() => other.runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.earlierAttempts()))).toEqual([]);
    expect(other.ui.getByRole("status", { name: "Earlier attempt not confirmed" }).query()).toBeNull();
    expect(dispatched).toEqual([]);
    return;
  }
  if (ending === "next page" || ending === "same page" || ending === "same address" || ending === "cart in address") {
    if (ending !== "same page") await herPage("confirmed");
    else {
      stage = "confirmed";
      domRevision += 1;
    }
    await expect.poll(result, { timeout: 8000 }).toEqual({ at: "Resolved", found: "Completed", reference: "PAY-98421" });
    await expect.element(ui.getByRole("status", { name: "Action: Completed, Confirmation PAY-98421", exact: true })).toBeVisible();
    expect(dispatched).toEqual([]);
    return;
  }
  if (ending !== undefined) {
    await tap(observedTap);
    await expect.poll(() => workspace().commitment.stage).toBe("Checking");
    stage = "confirmed";
    domRevision += 1;
    surface.started(urlFor());
    surface.finished(urlFor());
    await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
    if (ending === "thanks") {
      await tap(ui.getByRole("button", { name: "Check again", exact: true }));
      await expect.element(ui.getByText(noNumberWords, { exact: true })).toBeVisible();
      expect(result()).toEqual({ at: "Checking", found: "Unknown", reference: "" });
      expect(ui.getByRole("status", { name: /Completed/u }).query()).toBeNull();
    } else {
      await expect.poll(result, { timeout: 8000 }).toEqual({ at: "Resolved", found: "Completed", reference: "PAY-98421" });
      expect(ui.getByText(noNumberWords, { exact: true }).query()).toBeNull();
    }
    expect(dispatched).toEqual([]);
    return;
  }

  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("What is my updated balance?"));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  const finalBubble = ui.getByText("Your payment confirmation #PAY-98421 is complete and your updated balance is $4,819.50.");
  await expect.element(finalBubble).toBeVisible();
  await expect.poll(() => {
    const log = document.querySelector("[role='log']");
    return log?.textContent?.includes("$4,819.50") ?? false;
  }).toBe(true);
}

// spec/app/workspace.md, "Her yes to Grace's help on a website lets Grace read it until that task ends or she closes Grace"; spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"; spec/app/conversation.md, "A turn may start without her words, marked with where it came from"
it("Grace opens a company's website on her yes, as the prototype shows", async () => {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const surface = androidPagePluginAtItsBoundary({});
  const { ui, workspace } = await launch(surface.plugin, { url: cloud, key: secret });
  await expect.poll(() => document.querySelector("[data-grace-websites]")).not.toBeNull();
  const tabletTurn = "(The person has not spoken: the tablet started this turn. Answer what it just told you happened.)";
  await Effect.runPromise(Effect.provide(script(cloud, secret, [{
    said: "Can you help me pay my Portal bill?",
    answer: JSON.stringify({
      text: "I can help with that.", isQuestion: false, answers: [],
      actions: [{ kind: "beginTask", task: "PayBill", goal: "Pay my Portal bill", site: "https://portal-pay.example/", name: "Portal" }],
    }),
  }, {
    said: "It’s https://portal.example",
    answer: JSON.stringify({
      text: "Thank you.", isQuestion: false, answers: [],
      actions: [{ kind: "beginTask", task: "PayBill", goal: "Pay my Portal bill", site: "https://www.portal.example/sign-in", name: "Portal" }],
    }),
  }, {
    said: tabletTurn,
    answer: JSON.stringify({ text: "Here’s Portal’s sign-in page. Tap the password box, then type your password. I won’t see it.", isQuestion: false, answers: [], actions: [] }),
  }, {
    said: "Now show me the Medicare website.",
    answer: JSON.stringify({ text: "Okay.", isQuestion: false, answers: [], actions: [{ kind: "navigate", url: "https://medicare.gov/coverage" }] }),
  }, {
    said: "Not now",
    answer: JSON.stringify({ text: "Okay, we’ll stay here.", isQuestion: false, answers: [], actions: [] }),
  }, {
    said: "Help me on the Medicare website.",
    answer: JSON.stringify({
      text: "Okay.", isQuestion: false, answers: [],
      actions: [{ kind: "beginTask", task: "WebWalkthrough", goal: "Get help on the Medicare website", site: "https://www.medicare.gov/", name: "Medicare" }],
    }),
  }, {
    said: "Go to my club’s page.",
    answer: JSON.stringify({ text: "Okay.", isQuestion: false, answers: ["Open club-pages.com"], actions: [{ kind: "navigate", url: "https://club-pages.com/" }] }),
  }]), client));

  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Can you help me pay my Portal bill?"));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("What’s the website for Portal? It’s on your bill.")).toBeVisible();
  const opened = () => [...surface.called("createSurface"), ...surface.called("navigate")].map((call) => call.url);
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("It’s https://portal.example"));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("Shall I open portal.example?")).toBeVisible();
  expect({ surface: workspace().device.surface, opened: opened() }).toEqual({ surface: "Home", opened: [] });
  await tap(ui.getByRole("button", { name: "Yes, open portal.example", exact: true }));
  await expect.element(ui.getByText("I’ll open Portal’s website. Would you like to watch me do it?")).toBeVisible();
  expect(workspace().assistant.presentation).toBe("Expanded");
  await tap(ui.getByRole("button", { name: "Yes, show me", exact: true }));
  await expect.element(ui.getByText("Okay, I’m opening Portal’s website.")).toBeVisible();

  await expect.element(ui.getByRole("status", { name: "Grace is working" })).toBeInTheDocument();
  await expect.poll(() => workspace().assistant.presentation, { timeout: 6000 }).toBe("Compact");
  await expect.poll(() => workspace().device.surface, { timeout: 6000 }).toBe("Browser");
  await expect.element(ui.getByText("Grace is typing…"), { timeout: 6000 }).toBeVisible();
  await expect.poll(() => document.querySelector<HTMLInputElement>("input[aria-label='Address']")?.value, { timeout: 6000 }).toBe("portal.example");
  expect(opened()).toEqual([]);
  await expect.poll(() => opened().at(-1), { timeout: 8000 }).toBe("https://portal.example");
  expect({
    reading: workspace().device.observationAllowed,
    task: workspace().taskReading === workspace().assistant.taskId,
    origin: workspace().execution.origin,
  }).toEqual({ reading: false, task: true, origin: "https://portal.example" });
  await expect.element(ui.getByRole("button", { name: "Allow Grace to read this browser" })).not.toBeInTheDocument();

  surface.started("https://portal.example");
  surface.finished("https://portal.example");
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await expect.element(ui.getByText("Here’s Portal’s sign-in page. Tap the password box, then type your password. I won’t see it."), { timeout: 25000 }).toBeVisible();

  const before = opened();
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Now show me the Medicare website."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("Shall I open medicare.gov?")).toBeVisible();
  expect({ surface: workspace().device.surface, opened: opened() }).toEqual({ surface: "Browser", opened: before });
  await tap(ui.getByRole("button", { name: "Not now", exact: true }));
  await expect.element(ui.getByText("Okay, we’ll stay here.")).toBeVisible();
  expect(opened()).toEqual(before);
  const underWay = () => ({ phase: workspace().execution.phase !== "Idle", origin: workspace().execution.origin });
  expect(underWay()).toEqual({ phase: true, origin: "https://portal.example" });
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Help me on the Medicare website."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("Shall I open medicare.gov?").last()).toBeVisible();
  await expect.element(ui.getByRole("button", { name: "Yes, open medicare.gov", exact: true })).toBeVisible();
  expect({ ...underWay(), opened: opened() }).toEqual({ phase: true, origin: "https://portal.example", opened: before });
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Go to my club’s page."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("What’s the address of the website you want to open?")).toBeVisible();
  expect(ui.getByRole("button", { name: "club-pages.com" }).query()).toBeNull();
  expect(opened()).toEqual(before);

  await tap(ui.getByRole("button", { name: "Close Grace", exact: true }));
  expect(workspace().taskReading).toBe("");
});

// spec/app/execution.md, "The website Grace offers to open comes from the bill, else her saved login, else Grace asks her for it"
it("On the internet Grace names the address and waits for her yes, and does not ask again for that website", async () => {
  const surface = androidPagePluginAtItsBoundary({});
  const { agent, requests, answer } = deviceAgent();
  const { ui, workspace, runtime } = await launchTablet(surface.plugin, { agent, account: signedInTablet("site-owner", "site-lease") });
  await expect.poll(() => workspace().device.reasoningAvailable).toBe(true);
  await expect.poll(() => document.querySelector("[data-grace-websites]")).not.toBeNull();
  await tap(ui.getByRole("button", { name: "Internet", exact: true }));
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  const opened = () => [...surface.called("createSurface"), ...surface.called("navigate")].map((call) => call.url);
  const opens = async (index: number) => {
    await expect.poll(() => requests.length).toBe(index + 1);
    await answer(index, { text: "I can help with that.", isQuestion: false, answers: [], actions: [
      { kind: "beginTask", task: "WebWalkthrough", goal: "Sign in to Portal", site: "https://www.portal.example/", name: "Portal", watch: true },
    ] });
  };
  const asks = async (words: string) => {
    const index = requests.length;
    await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill(words));
    await tap(ui.getByRole("button", { name: "Send", exact: true }));
    await opens(index);
  };
  const question = ui.getByText("Shall I open portal.example?", { exact: true });
  await asks("Open www.portal.example.");
  await expect.element(question).toBeVisible();
  expect({ surface: workspace().device.surface, opened: opened() }).toEqual({ surface: "Browser", opened: [] });
  await tap(ui.getByRole("button", { name: "Not now", exact: true }));
  await expect.poll(() => requests.length).toBe(2);
  await answer(1, { text: "All right.", isQuestion: false, answers: [], actions: [] });
  await expect.element(ui.getByText("All right.", { exact: true })).toBeVisible();
  expect(opened()).toEqual([]);

  await asks("Open Portal after all.");
  await tap(ui.getByRole("button", { name: "Yes, open portal.example", exact: true }));
  await expect.element(ui.getByText("Okay, I’m opening Portal’s website.")).toBeVisible();
  await expect.element(ui.getByRole("status", { name: "Grace is working" })).toBeInTheDocument();
  await tap(ui.getByRole("button", { name: "Close Grace", exact: true }));
  await expect.poll(() => workspace().assistant.presentation).toBe("Closed");
  await runtime.runPromise(Effect.flatMap(Effect.service(Walkthrough), ({ hand }) => Stream.runHead(Stream.filter(hand, (at) => at === undefined))));
  expect(opened()).toEqual([]);
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  await expect.poll(() => requests.length).toBe(4);
  await answer(3, { text: "You closed me just as I was starting on opening Portal. Shall I carry on?", isQuestion: true, answers: ["Yes, carry on", "No, thanks"], actions: [] });
  await tap(ui.getByRole("button", { name: "Yes, carry on", exact: true }));
  await opens(4);
  await expect.poll(() => opened().at(-1), { timeout: 8000 }).toBe("https://www.portal.example");
});

// spec/app/index.md, "Story: Manage my saved passwords privately"; spec/app/shell.md, "Story: Reach everyday tasks from Home"
it("Desktop host adapters wire runtime apiOrigin, Passwords vault, and PrivateView protection", async () => {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const native = androidPagePluginAtItsBoundary({});
  const protects: { view: string; active: boolean }[] = [];
  const vault: PasswordVaultClient = {
    status: () => Promise.resolve({ available: true, locked: false, unlockRemainingMs: null, unlockSeconds: 0, biometric: false, custody: "device-unlocked", autofill: { supported: true, selected: "this-app" } }),
    unlock: () => Promise.resolve({ unlockRemainingMs: null }),
    lock: () => Promise.resolve(),
    list: () => Promise.resolve([{
      id: "water-login",
      label: "Water Utility",
      username: "pat@example.test",
      bindings: [{ kind: "web", facet: "https://water.example", display: "water.example" }],
      updatedAt: 1,
      revision: 1,
    }]),
    anySaved: () => Promise.resolve(true),
    openEditor: () => Promise.resolve({ status: "cancelled" }),
    remove: () => Promise.resolve(),
    reveal: () => Promise.resolve({ hidesAfterMs: 30_000 }),
    copy: () => Promise.resolve({ clearsAfterMs: 30_000 }),
    openAutofillSettings: () => Promise.resolve({ destination: "autofill-picker" }),
  };
  const privateView: PrivateViewClient = {
    protect: (input) => {
      protects.push(input);
      return Promise.resolve();
    },
    openVerificationApp: () => Promise.resolve(),
  };
  const host: GraceDesktopHost = {
    surface: native.plugin,
    cloud: { url: cloud, key: secret, apiOrigin: `${cloud}/` },
    vault,
    privateView,
  };
  Reflect.set(window, "__graceDesktopHost", host);
  onTestFinished(() => { Reflect.deleteProperty(window, "__graceDesktopHost"); });

  expect(resolveApiOrigin()).toBe(cloud.replace(/\/+$/u, ""));

  const runtime = createAppRuntime(false);
  await mount(runtime);

  await tap(page.getByRole("button", { name: "Page 7", exact: true }));
  await tap(page.getByRole("button", { name: /^Passwords\b/ }));
  await expect.element(page.getByRole("button", { name: /Water Utility/ })).toBeVisible();
  expect(protects).toContainEqual({ view: "vault", active: true });

  await tap(page.getByRole("button", { name: "Close Passwords", exact: true }));
  await tap(page.getByRole("button", { name: "Page 1", exact: true }));
  await tap(page.getByRole("button", { name: /^Internet\b/ }));
  await act(() => page.getByRole("textbox", { name: "Address" }).fill("https://water.example/account"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.poll(() => native.called("createSurface").length).toBeGreaterThan(0);
});

// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/agentActions.md, "Only Margaret's own current turn makes Grace act, on any screen"
it("Path A keeps messages[0] byte-identical across turns and surfaces, injects volatile context once, and sends cache key + usage options", async () => {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const native = androidPagePluginAtItsBoundary({});
  const runtime = ManagedRuntime.make(application(native.plugin, undefined, { url: cloud, key: secret }));
  await mount(runtime);

  const send = async (words: string, replyText: string) => {
    await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said: words, answer: JSON.stringify({ text: replyText, isQuestion: false, answers: [], actions: [] }) }]), client));
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(words));
    await act(() => userEvent.click(page.getByRole("button", { name: "Send", exact: true })));
    await expect.element(page.getByText(replyText, { exact: true })).toBeVisible();
  };

  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  await send("What is on my home screen?", "You are on the home screen.");

  await tap(page.getByRole("button", { name: "Close Grace", exact: true }));
  await tap(page.getByRole("button", { name: /^Internet\b/ }));
  await act(() => page.getByRole("textbox", { name: "Address" }).fill("https://example.org/help"));
  await act(() => userEvent.keyboard("{Enter}"));
  await expect.poll(() => native.called("createSurface").length).toBeGreaterThan(0);
  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  await send("What page is open now?", "You have Example open.");

  const recorded = await Effect.runPromise(Effect.provide(modelTurns(cloud, secret), client));
  expect(recorded.length).toBeGreaterThanOrEqual(2);
  const [first, second] = recorded.slice(-2);

  expect(first.messages[0]?.role).toBe("system");
  expect(second.messages[0]?.role).toBe("system");
  expect(first.messages[0]?.content).toBe(second.messages[0]?.content);
  expect(first.messages[0]?.content).not.toContain("It is ");
  expect(first.messages[0]?.content).not.toContain(tabletShows);

  for (const turn of [first, second]) {
    expect(turn.prompt_cache_key).toMatch(/^grace-chat-v1:[0-9a-f]{64}$/);
    expect(turn.stream_options).toEqual({ include_usage: true });
    const contextMessages = turn.messages.filter((message) => message.role === "user" && message.content.startsWith(tabletShows));
    expect(contextMessages).toHaveLength(1);
    expect(turn.messages.some((message) => message.content.includes("Live browser screen right now"))).toBe(false);
    expect(turn.messages.at(-3)?.content.startsWith(tabletShows)).toBe(true);
    expect(turn.messages.at(-2)).toEqual({ role: "assistant", content: "Understood." });
  }
  expect(first.prompt_cache_key).toBe(second.prompt_cache_key);
});

// spec/app/conversation.md, "Story: Talk or type without losing the conversation"; spec/app/conversation.md, "A streamed reply arrives in order and ends the turn once"
it("Path B warms on open, ignores provisional tokens, streams settled reply text, and reports barge-in via /heard", async () => {
  const { agent, requests, listeners, warmed, heardReports, created } = deviceAgent();
  const relay = speechService();
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, agent }));
  await mount(runtime);
  await expect.poll(() => runtime.runSync(Effect.flatMap(Workspaces, (machine) => machine.get())).device.reasoningAvailable).toBe(true);

  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  await expect.poll(() => warmed).toEqual(["/api/turns/warm"]);

  const workspace = await runtime.runPromise(Workspaces);
  await expect.poll(() => runtime.runSync(workspace.get()).assistant.conversation.turn).toBe("Ready");
  relay.holdComplete = true;
  await act(() => runtime.runPromise(Effect.gen(function* () {
    const current = yield* workspace.get();
    const { connectivity, reasoningAvailable, observationAllowed } = current.device;
    yield* workspace.send({
      type: "setAvailability",
      availability: { connection: connectivity, reasoning: reasoningAvailable, microphone: true, observation: observationAllowed },
    }, sentBy("Host"));
    const talking = yield* workspace.send({ type: "talk" }, sentBy("Person"));
    const turns = yield* Conversation;
    yield* turns.hear({ tag: "Hear", token: talking.state.assistant.conversation.generation, text: "Tell me a short story", owner: "HumanAudio" });
  })));
  await expect.poll(() => sentTurn(requests[0]?.body).said).toBe("Tell me a short story");

  const streamId = requests[0].id;
  const emit = (payload: Record<string, unknown>) => act(() => {
    listeners.get("streamData")?.({ id: streamId, data: JSON.stringify(payload) });
    return Promise.resolve();
  });

  await emit({ type: "acknowledgment", text: "Checking that now" });
  await emit({ type: "token", text: '{"text": "Provisional draft that must never appear', provisional: true });
  expect(page.getByText(/Provisional draft/).query()).toBeNull();

  await emit({ type: "token", text: '{"text": "Once upon a sunny morning' });
  await expect.element(page.getByText("Once upon a sunny morning", { exact: true })).toBeVisible();
  await emit({ type: "token", text: ", a robin" });
  await expect.element(page.getByText("Once upon a sunny morning, a robin", { exact: true })).toBeVisible();
  await emit({ type: "token", fullText: '{"text": "Provisional correction that must never appear', provisional: true });
  await expect.element(page.getByText("Once upon a sunny morning, a robin", { exact: true })).toBeVisible();
  expect(page.getByText(/Provisional correction/).query()).toBeNull();
  await emit({ type: "token", fullText: "Once upon a sunny morning, a robin sang" });
  await expect.element(page.getByText("Once upon a sunny morning, a robin sang", { exact: true })).toBeVisible();

  const finalText = "Once upon a sunny morning, a robin sang outside the kitchen window.";
  const bargedIn = runtime.runPromise(Stream.runHead(Stream.mapEffect(
    Stream.filter(workspace.changes, (state) => state.assistant.conversation.turn === "Speaking" && state.assistant.conversation.messages.at(-1)?.text === finalText),
    (state) => workspace.send({
      type: "interact",
      input: { tag: "BargeIn", token: state.assistant.conversation.generation, spoken: 25, owner: "HumanAudio" },
    }, sentBy("Host")),
  )));
  await act(() => {
    listeners.get("streamData")?.({
      id: streamId,
      data: JSON.stringify({
        type: "done",
        messageId: "msg-barge-1",
        fullText: JSON.stringify({ text: finalText, isQuestion: false, answers: [], actions: [] }),
      }),
    });
    listeners.get("streamEnd")?.({ id: streamId, status: 200 });
    return Promise.resolve();
  });
  await bargedIn;

  await expect.poll(() => heardReports).toEqual([{
    path: `/api/conversations/${created[0].id}/messages/msg-barge-1/heard`,
    body: { heardText: finalText.slice(0, 25).trim() },
  }]);
});

// spec/app/conversation.md, "Each turn sends a bounded window of the transcript"; spec/app/conversation.md, "A deliberate new conversation clears the old view but never reuses callback tokens"
it("A failed answer keeps her conversation, a lost one is told the earlier exchange once, and New conversation starts empty", async () => {
  const replies = new Map([["My sister is Anne", "What a lovely name."], ["What was her name", "Her name is Anne."], ["And where does she live", "You have not told me."]]);
  const { agent, requests, created, refused, stopped, busy } = deviceAgent((_, text) => {
    const said = sentTurn({ text }).said ?? "";
    return said === "When is her birthday" ? Promise.reject(new Error("The model failed")) :
      Promise.resolve(JSON.stringify({ text: replies.get(said) ?? "All right.", isQuestion: false, answers: [], actions: [] }));
  });
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: true, agent }));
  await mount(runtime);
  const read = () => runtime.runSync(Effect.flatMap(Workspaces, (machine) => machine.get()));
  await expect.poll(() => read().device.reasoningAvailable).toBe(true);
  await tap(page.getByRole("button", { name: "Ask Grace", exact: true }));
  const latest = () => read().assistant.conversation.messages.at(-1)?.text;
  const say = async (words: string, reply: string) => {
    const before = read().assistant.conversation.messages.length;
    await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(words));
    await act(() => userEvent.keyboard("{Enter}"));
    await expect.poll(() => [read().assistant.conversation.messages.length, latest()]).toEqual([before + 2, reply]);
  };
  const rooms = () => requests.map(({ path }) => path.split("/")[3]);

  await say("My sister is Anne", "What a lovely name.");
  await say("When is her birthday", "Grace couldn’t answer just now. Please try again.");
  busy.turns = 1;
  await say("Are you there", "All right.");
  expect(rooms()).toEqual(Array(4).fill(created[0].id));
  expect(stopped).toEqual([`/api/turns/${created[0].roomId}/abort`]);
  expect(requests.map(({ body }) => sentTurn(body).said)).toEqual(["My sister is Anne", "When is her birthday", "Are you there", "Are you there"]);

  created[0] = { ...created[0], id: "forgotten" };
  await say("When is her birthday", "Grace couldn’t answer just now. Please try again.");
  busy.turns = 1;
  await say("What was her name", "Her name is Anne.");
  await say("And where does she live", "You have not told me.");
  expect([created.length, refused.length, rooms().slice(4)]).toEqual([2, 1, ["conversation-1", ...Array<string>(4).fill("conversation-2")]]);
  const told = requests.slice(4).map(({ body }) => sentTurn(body).shown.split("My sister is Anne").length - 1);
  expect(told).toEqual([0, 1, 1, 1, 0]);
  expect(sentTurn(requests[7].body).shown).toContain(saidEarlier);

  created[1] = { ...created[1], id: "forgotten again" };
  const long = Array.from({ length: 6 }, (_, at) => `Story ${at} ${"and then we went home ".repeat(340)}`.trim());
  for (const story of long) await say(story, "All right.");
  created[2] = { ...created[2], id: "forgotten once more" };
  await say("What was her name", "Her name is Anne.");
  const { text } = sentTurn(requests.at(-1)?.body);
  expect([saidEarlier, "Story 5", tabletShows, healthBoundary].map((part) => text.includes(part))).toEqual([true, true, true, true]);
  expect([text.length <= agentTextLimit, text.includes("Story 0")]).toEqual([true, false]);

  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (machine) => machine.send({ type: "newConversation" }, sentBy("Person")))));
  await say("Good afternoon", "All right.");
  expect(rooms().at(-1)).toBe(created.at(-1)?.id);
  expect(created.length).toBe(5);
  expect(sentTurn(requests.at(-1)?.body).text).not.toContain("Anne");
});

type SampleBill = "index" | "amount" | "review" | "confirmation";
type ShownGuide = { kind: "show"; nodeId: string; text: string; tone?: string; detail?: string };

type SampleSite = "bill" | "shop" | "tricky";

async function sampleBillPage(name: SampleBill, folder: SampleSite = "bill") {
  const html = await (await fetch(new URL(`/journey/${folder}/${name}.html`, inject("site")))).text();
  const website = window.open("about:blank", "_blank", "popup,width=800,height=600");
  if (!website || website !== website.top) throw new Error("The sample bill page needs a separate top-level window");
  onTestFinished(() => website.close());
  website.document.open();
  const loaded = new Promise((resolve) => website.addEventListener("load", resolve, { once: true }));
  website.document.write(html);
  website.document.close();
  await loaded;
  return website;
}

async function sampleBillSite(bank: string, folder: SampleSite = "bill") {
  let site = await sampleBillPage("index", folder);
  let at = bank;
  let snapshots = 0;
  const shown: { guidance: ShownGuide | { kind: string }; accepted: boolean }[] = [];
  const pressed: string[] = [];
  const reading = { allowed: Promise.resolve() };
  const pressing: { opens?: () => void } = {};
  const run = (source: string) => (site as unknown as { eval(code: string): Record<string, unknown> }).eval(source);
  const surface = androidPagePluginAtItsBoundary({
    controlPage: ({ command }) => {
      if (command.subaction === "snapshot") {
        const snapshotId = `bill-${++snapshots}`;
        const { taskPolicy } = command as { taskPolicy?: object };
        const asked = taskPolicy === undefined ? command : { ...command, taskPolicy: { ...taskPolicy, origin: site.location.origin, allowedOrigins: [site.location.origin] } };
        return reading.allowed.then(() => ({ documentId: `doc-${at}`, frameScope: "main", result: { ...run(`(${String(pageCommand)})(${JSON.stringify(asked)}, ${JSON.stringify(snapshotId)})`), snapshotId, url: at } }));
      }
      if (folder === "shop" && command.subaction !== "guide") {
        const { nodeId, taskPolicy } = command as { nodeId?: string; taskPolicy?: object };
        const { origin } = site.location;
        const label = run(`globalThis.__elizaBrowserControlV1?.nodes.get(${JSON.stringify(nodeId)})?.node ?? null`) as unknown as Element | null;
        const done = run(`(${String(pageCommand)})(${JSON.stringify({ ...command, ...(taskPolicy === undefined ? {} : { taskPolicy: { ...taskPolicy, origin, allowedOrigins: [origin] } }) })})`);
        if (done.dispatched === true && command.subaction === "click") {
          pressed.push(label?.textContent ?? "");
          pressing.opens?.();
        }
        return Promise.resolve({ documentId: `doc-${at}`, frameScope: "main", result: done });
      }
      if (command.subaction === "click" || command.subaction === "follow") pressed.push(command.subaction);
      if (command.subaction === "guide" && command.guidance !== undefined) {
        const guidance = command.guidance.kind === "show" ? { ...command.guidance, origin: site.location.origin } : command.guidance;
        const accepted = run(`(${String(pageGuidance)})(${JSON.stringify(guidance)})`).accepted === true;
        shown.push({ guidance: command.guidance, accepted });
        return Promise.resolve({ documentId: `doc-${at}`, frameScope: "main", result: { accepted } });
      }
      return Promise.resolve({ documentId: `doc-${at}`, frameScope: "main", result: {} });
    },
  });
  const ringed = () => {
    const last = shown.at(-1);
    if (last?.guidance.kind !== "show") return null;
    return run(`globalThis.__elizaBrowserControlV1?.nodes.get(${JSON.stringify((last.guidance as ShownGuide).nodeId)})?.node ?? null`) as unknown as Element | null;
  };
  const cue = () => {
    const last = shown.at(-1);
    if (last?.guidance.kind !== "show") return undefined;
    const guide = last.guidance as ShownGuide;
    const node = ringed();
    const name = node?.getAttribute("name");
    return { at: name ? `${name}${node?.getAttribute("type") === "radio" ? "=" + node.getAttribute("value") : ""}` : node?.textContent?.trim(), text: guide.text, tone: guide.tone, detail: guide.detail, drawn: last.accepted };
  };
  const goTo = (url: string) => {
    at = url;
    surface.started(url);
  };
  const leaveFor = async (name: SampleBill, url: string) => {
    site.close();
    site = await sampleBillPage(name, folder === "shop" ? "bill" : folder);
    goTo(url);
  };
  const visit = async (name: SampleBill, url: string) => {
    await leaveFor(name, url);
    surface.finished(url);
  };
  const holdReading = () => {
    const held = Promise.withResolvers<void>();
    reading.allowed = held.promise;
    return held.resolve;
  };
  return { surface, shown, pressed, pressing, cue, ringed, leaveFor, visit, goTo, holdReading, website: () => site };
}

it('Cues on the sample bill pages (spec/app/billCues.md, "Story: See on the page what to look at or tap next")', async () => {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  const bank = "https://riverside.example/bill/";
  const { surface, shown, pressed, cue, visit: follow, website } = await sampleBillSite(bank);
  const visit = async (name: SampleBill, url: string) => {
    await follow(name, url);
    await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  };
  // spec/app/billCues.md, "Grace says the next step when the person's tap opens a new page"
  const opened = async (name: SampleBill, url: string, reply: Reply) => {
    const before = shown.length;
    await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said: hostStarted, answer: JSON.stringify({ isQuestion: false, answers: [], ...reply }) }]), client));
    await visit(name, url);
    await expect.element(ui.getByText(reply.text)).toBeVisible();
    await expect.poll(() => shown.slice(before).at(-1)?.guidance.kind).toBe(name === "confirmation" ? "hide" : "show");
    if (name !== "confirmation") expect(shown.at(-1)?.accepted).toBe(true);
    expect(workspace().assistant.conversation.origin).toBe("PageEvent");
    expect(toldGrace()).toContain(pageMoved);
  };
  const turn = async (said: string, reply: Reply, tapped = false) => {
    const before = shown.length;
    await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said, answer: JSON.stringify({ isQuestion: false, answers: [], ...reply }) }]), client));
    if (tapped) await tap(ui.getByRole("button", { name: said, exact: true }));
    else {
      await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill(said));
      await tap(ui.getByRole("button", { name: "Send", exact: true }));
    }
    await expect.element(ui.getByText(reply.text)).toBeVisible();
    await expect.poll(() => shown.slice(before).at(-1)?.guidance.kind).toBe("show");
    expect(shown.at(-1)?.accepted).toBe(true);
  };

  const { ui, workspace } = await launch(surface.plugin, { url: cloud, key: secret });
  await expect.poll(() => document.querySelector("[data-grace-websites]")).not.toBeNull();
  await tap(ui.getByRole("button", { name: "Internet", exact: true }));
  await act(() => ui.getByRole("textbox", { name: "Address" }).fill(bank));
  await tap(ui.getByRole("button", { name: "Go", exact: true }));
  surface.finished(bank);
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));

  // spec/app/billCues.md, "When Grace names nothing, the cue is the obvious next step of the page"
  await turn("Help me pay my bill.", { text: "Tap the account number box, then type your account number.", actions: [{ kind: "beginTask", task: "PayBill", goal: "Pay my Riverside Power bill" }] });
  expect(cue()).toEqual({ at: "account", text: "Tap here, then type", tone: "instruction", detail: undefined, drawn: true });
  const signInPage = website().document;
  const account = signInPage.querySelector<HTMLInputElement>("input[name=account]")!;
  const password = signInPage.querySelector<HTMLInputElement>("input[name=password]")!.parentElement!;
  const signInButton = signInPage.querySelector("form button")!;
  account.previousSibling!.textContent = "User ID ";
  password.remove();
  signInButton.textContent = "Continue";
  await turn("It asks for my user ID.", { text: "Type your user ID in the box.", actions: [] });
  expect(cue()).toMatchObject({ at: "account", text: "Tap here, then type", tone: "instruction" });
  account.value = "4417";
  await turn("I typed my user ID.", { text: "Now go on to the next page.", actions: [] });
  expect(cue()).toMatchObject({ at: "Continue", text: "Tap Continue", tone: "instruction" });
  account.previousSibling!.textContent = "Account number ";
  signInButton.before(password);
  signInButton.textContent = "Sign in";
  // spec/app/billCues.md, "When Grace names nothing, the cue is the obvious next step of the page"
  await turn("Done.", { text: "Tap the password box, then type your password. I won't see it.", actions: [{ kind: "guide", target: "signin", emphasis: "instruction", title: "Tap Sign in" }] });
  expect(cue()).toMatchObject({ at: "password", text: "Tap here, then type", tone: "instruction" });
  website().document.querySelector<HTMLInputElement>("input[name=password]")!.value = "synthetic-canary";
  await turn("I typed it.", { text: "Tap Sign in.", actions: [{ kind: "guide", target: "signin", emphasis: "instruction", title: "Tap Sign in" }] });
  expect(cue()?.text).toBe("Tap Sign in");
  expect(cue()?.at).toBe("Sign in");
  expect(toldGrace()).toContain("Targets you may point at: username, password, signin");
  expect(toldGrace()).not.toContain("synthetic-canary");

  // spec/app/billCues.md, "Grace's working ring follows only the person's yes to the fill offer"
  await opened("amount", bank + "amount.html", { text: "Shall I fill in $84.12 for you?", isQuestion: true, answers: ["Yes, fill it in", "No, I'll do it"], actions: [] });
  await expect.element(ui.getByRole("button", { name: "Yes, fill it in", exact: true })).toBeVisible();
  expect(cue()).toMatchObject({ at: "amount=84.12", text: "Tap an amount", tone: "instruction" });
  await turn("No, I'll do it", { text: "Tap the amount you want to pay.", actions: [] }, true);
  expect(cue()).toMatchObject({ at: "amount=84.12", text: "Tap an amount", tone: "instruction" });
  website().document.querySelector<HTMLInputElement>("input[value='84.12']")!.checked = true;
  await turn("I picked the balance.", { text: "Tap Continue.", actions: [] });
  expect(cue()).toMatchObject({ at: "Continue", text: "Tap Continue", tone: "instruction" });
  // spec/app/billCues.md, "Only the person presses the bill page's buttons"
  const secondContinue = website().document.createElement("button");
  secondContinue.type = "button";
  secondContinue.textContent = "Next";
  website().document.body.append(secondContinue);
  await turn("Press it for me.", { text: "Only you tap Continue. Tap it when you're ready.", actions: [{ kind: "walkthroughStep", operation: "click", target: "Continue" }, { kind: "walkthroughStep", operation: "click", target: "Next" }] });
  expect(pressed).toEqual([]);
  expect(cue()).toMatchObject({ at: "Continue", text: "Tap Continue", tone: "instruction" });

  await opened("review", bank + "review.html?amount=84.12", { text: "Your $84.12 payment goes from checking today. Does this look right?", actions: [{ kind: "guide", target: "summary", emphasis: "point", title: "Check these details", detail: "$84.12" }] });
  expect(cue()).toMatchObject({ at: "amount", text: "Check these details", tone: "instruction", detail: undefined });
  // spec/app/billCues.md, "Green means the payment is done, and nothing else turns green"
  await turn("Yes, that's right.", { text: "Tap Pay now. This sends the payment.", actions: [{ kind: "guide", target: "submit", emphasis: "confirm", title: "All done" }] });
  expect(cue()).toMatchObject({ at: "Pay now", text: "Tap Submit payment", tone: "instruction" });
  expect(shown.some(({ guidance }) => "tone" in guidance && guidance.tone === "success")).toBe(false);
  // spec/app/billCues.md, "Only the person presses the bill page's buttons"
  await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said: "Submit it for me.", answer: JSON.stringify({ isQuestion: false, answers: [], text: "Only you tap Pay now. Tap it when you're ready.", actions: [{ kind: "stageCommitment", summary: "Pay Riverside Power $84.12", target: "submit", amountCents: 8412, currency: "USD", recurring: false }] }) }]), client));
  await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Submit it for me."));
  await tap(ui.getByRole("button", { name: "Send", exact: true }));
  await expect.element(ui.getByText("Only you tap Pay now. Tap it when you're ready.")).toBeVisible();
  expect(ui.getByRole("button", { name: "Approve & submit", exact: true }).query()).toBeNull();
  expect(workspace().commitment.stage).toBe("Empty");
  expect(pressed).toEqual([]);

  await opened("confirmation", bank + "confirmation.html", { text: "Your payment is received. The confirmation number is RP-20419.", actions: [{ kind: "guide", target: "confirmation", emphasis: "confirm", title: "Confirmation number", detail: "RP-20419" }] });
  expect(toldGrace()).toContain("On a bill the person taps the website's own buttons");
  expect(new Set(toldGrace().match(/guide was not done: [^.]*/gu))).toEqual(new Set(["guide was not done: the screen does not allow it as it is now"]));
  expect(shown.at(-1)?.guidance.kind).toBe("hide");
  expect(shown.some(({ guidance }) => "tone" in guidance && guidance.tone === "success")).toBe(false);
});

type TabletBill = Awaited<ReturnType<typeof payBillOnTablet>>;

async function payBillOnTablet(bank: string, account: Parameters<typeof launchTablet>[1]["account"], task: "PayBill" | "WebWalkthrough" = "PayBill", folder: SampleSite = "bill", helped?: { care: CareBoundary; press: typeof tap }) {
  const press = helped?.press ?? tap;
  const site = await sampleBillSite(bank, folder);
  const { agent, requests, answer } = deviceAgent();
  const { ui, workspace, runtime } = await (helped ? launch(site.surface.plugin, { native: false, agent, care: helped.care }) : launchTablet(site.surface.plugin, { agent, account }));
  await expect.poll(() => workspace().device.reasoningAvailable).toBe(true);
  await expect.poll(() => document.querySelector("[data-grace-websites]")).not.toBeNull();
  await expect.element(ui.getByRole("button", { name: "Internet", exact: true })).toBeVisible();
  await press(ui.getByRole("button", { name: "Internet", exact: true }));
  await act(() => ui.getByRole("textbox", { name: "Address" }).fill(bank));
  await press(ui.getByRole("button", { name: "Go", exact: true }));
  site.surface.finished(bank);
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await press(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  const say = async (words: string) => {
    await act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill(words));
    await press(ui.getByRole("button", { name: "Send", exact: true }));
  };
  const answered = async (index: number, text: string, actions: readonly GraceAction[] = []) => {
    await answer(index, { text, isQuestion: false, answers: [], actions });
    await expect.element(ui.getByText(text, { exact: true })).toBeVisible();
  };
  const reply = async (index: number, text: string, actions: readonly GraceAction[] = []) => {
    await answered(index, text, actions);
    await expect.poll(() => workspace().assistant.conversation.turn).toBe("Ready");
  };
  const asked = task === "PayBill" ? "Help me pay my bill." : "Help me sign in here.";
  await say(asked);
  await expect.poll(() => sentTurn(requests[0]?.body).said).toBe(asked);
  await reply(0, "I'll go through it with you.", [{ kind: "beginTask", task, goal: task === "PayBill" ? "Pay my Riverside Power bill" : "Sign in to Riverside Power" }]);
  await press(ui.getByRole("button", { name: "Start guided walkthrough", exact: true }));
  await expect.poll(() => workspace().assistant.presentation).toBe("Compact");
  const panel = ui.getByRole("region", { name: "Grace", exact: true });
  await expect.element(panel).toHaveAttribute("data-size", "compact");
  await expect.element(panel).not.toHaveAttribute("data-moving");
  return { ...site, ui, workspace, runtime, requests, say, answered, reply };
}

async function graceSaysNextStep({ leaveFor, website, surface, requests, workspace, reply }: TabletBill, name: SampleBill, url: string, words: string, change?: (website: Document) => void) {
  const index = requests.length;
  const before = workspace().assistant.conversation.messages;
  await leaveFor(name, url);
  change?.(website().document);
  surface.finished(url);
  await expect.poll(() => requests.length).toBe(index + 1);
  const { text, said } = sentTurn(requests[index].body);
  expect(said).toBeUndefined();
  expect(text).toContain(`${pageMoved}\n${hostStarted}`);
  expect(workspace().assistant.conversation).toMatchObject({ origin: "PageEvent", messages: before });
  await reply(index, words);
}

// spec/app/billCues.md, "Grace says the next step when the person's tap opens a new page"
it("On the tablet Grace says the next step after each of her taps, and never over her own words or a closed chat", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"));
  const { ui, workspace, requests, surface, leaveFor, visit, say, answered, reply, pressed } = bill;
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Tap the amount you want to pay.");
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Your $84.12 payment goes from checking today. Does this look right?");

  const waiting = requests.length;
  await leaveFor("amount", bank + "amount.html");
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loading");
  await say("Wait a moment.");
  await expect.poll(() => requests.length).toBe(waiting + 1);
  surface.finished(bank + "amount.html");
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  expect(workspace().assistant.conversation.turn).toBe("Thinking");
  expect(ui.getByRole("button", { name: "Send", exact: true }).query()).toBeNull();
  expect(requests.length).toBe(waiting + 1);
  await answered(waiting, "Take your time.");
  await expect.poll(() => requests.length).toBe(waiting + 2);
  expect(sentTurn(requests[waiting + 1].body).said).toBeUndefined();
  await reply(waiting + 1, "Tap another amount if you want to change it.");
  await say("Thank you.");
  await expect.poll(() => requests.length).toBe(waiting + 3);
  await reply(waiting + 2, "You're welcome.");
  expect(requests.slice(waiting).map(({ body }) => sentTurn(body).text.includes(pageMoved))).toEqual([false, true, false]);

  await tap(ui.getByRole("button", { name: "Close Grace", exact: true }));
  await expect.poll(() => workspace().assistant.presentation).toBe("Closed");
  await visit("confirmation", bank + "confirmation.html");
  await expect.poll(() => workspace().browser.tabs[0]?.load).toBe("Loaded");
  await tap(ui.getByRole("button", { name: "Ask Grace", exact: true }));
  await say("Did it go through?");
  await expect.poll(() => requests.length).toBe(waiting + 4);
  expect(sentTurn(requests[waiting + 3].body)).toMatchObject({ said: "Did it go through?" });
  expect(sentTurn(requests[waiting + 3].body).text).not.toContain(pageMoved);
  expect(pressed).toEqual([]);
});

const payFromChoice = (website: Document, account: string) => {
  const from = website.createElement("label");
  from.textContent = "Pay from ";
  const accounts = website.createElement("select");
  accounts.append(new Option(account, "checking"));
  from.append(accounts);
  return from;
};

// spec/app/prep.md, "Story: Understand the bill before deciding how to pay"
it("On the tablet Grace shows what the bill page says, waits for her yes, and fills only after a second yes", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"));
  const { ui, runtime } = bill;
  const prepared = () => runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.prepState()));
  const answer = (name: string) => ui.getByRole("button", { name, exact: true });
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Here is your bill.", (website) => {
    const from = payFromChoice(website, "Checking 123456789012");
    website.querySelector("form")!.prepend(from);
  });
  const story = 'spec/app/prep.md, "Story: Understand the bill before deciding how to pay"';
  await expect.element(ui.getByText("Your bill is $84.12. The minimum is $25.00. The page doesn’t show a fee. Does that look right to you?")).toBeVisible();
  expect(answer("Pay $84.12 today").query()).toBeNull();
  await expect.element(answer("That doesn't look right")).toHaveAttribute("data-quint", "disputeFacts");
  const right = answer("Yes, that's right");
  await expect.element(right).toHaveAttribute("data-story", story);
  await expect.element(right).toHaveAttribute("data-quint", "confirmFacts");
  await tap(right);
  await expect.element(answer("Pay $25.00 today")).toBeVisible();
  const chosen = answer("Pay $84.12 today");
  await expect.element(chosen).toHaveAttribute("data-story", story);
  await expect.element(chosen).toHaveAttribute("data-quint", "choose");
  await tap(chosen);
  await expect.element(ui.getByText("Shall I fill in $84.12 and today’s date for you?")).toBeVisible();
  expect(await prepared()).toMatchObject({ phase: "Preparing", fillBy: "NotAsked", choice: { tag: "PayTerms", pay: { amount: 8412, funding: "Checking …9012" } } });
  const herself = answer("No, I'll do it");
  await expect.element(herself).toHaveAttribute("data-story", story);
  await expect.element(herself).toHaveAttribute("data-quint", "decideFill");
  await tap(herself);
  await expect.poll(async () => (await prepared()).fillBy).toBe("PersonFills");
  expect(bill.workspace().commitment.stage).toBe("Empty");
  expect(bill.pressed).toEqual([]);
});

// spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"; spec/app/prep.md, "Story: Understand the bill before deciding how to pay"
it("A helper in control only points at Grace's questions about a bill, and Margaret's own tap answers them", async () => {
  const bank = "https://riverside.example/bill/";
  const helper = helperInControl();
  const press: typeof tap = (target) => act(() => {
    const element = target instanceof Element ? target : target.element();
    (element as HTMLElement).click();
    return Promise.resolve();
  });
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"), "PayBill", "bill", { care: helper.care, press });
  const { ui, runtime } = bill;
  const prepared = () => runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.prepState()));
  const call = async () => (await runtime.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).remote;
  const helperOnlyPoints = async (name: string) => {
    const chip = ui.getByRole("button", { name, exact: true });
    await expect.element(chip).toBeVisible();
    await expect.poll(() => {
      const box = chip.element().getBoundingClientRect();
      return chip.element().contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    }).toBe(true);
    const before = await prepared();
    const { controller, viewportEpoch } = await call();
    expect(controller).toBe("anna");
    helper.taps(name, chip.element(), viewportEpoch);
    await expect.poll(() => helper.acks.find((ack) => ack.requestId === name)).toMatchObject({ status: "Rejected", error: "target_not_actionable" });
    expect((await call()).lastCommandStatus).toBe("PointedOnly");
    expect(await prepared()).toEqual(before);
    return chip;
  };
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Here is your bill.", (website) => {
    const accounts = website.createElement("select");
    accounts.append(new Option("Checking 123456789012", "checking"));
    const from = website.createElement("label");
    from.append("Pay from ", accounts);
    website.querySelector("form")!.prepend(from);
  });
  await press(await helperOnlyPoints("Yes, that's right"));
  await press(await helperOnlyPoints("Pay $84.12 today"));
  await helperOnlyPoints("Yes, fill it in");
  await press(await helperOnlyPoints("No, I'll do it"));
  await expect.poll(async () => (await prepared()).fillBy).toBe("PersonFills");
});

// spec/app/billKind.md, "Grace reads back a payment only when the website's own review shows exactly what she chose"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
// spec/app/bills.md, "A bill she checked on the company's website is kept too, so its payment is remembered"
it("On the tablet the website's review of what she chose is read back, only her own tap pays, and her bill keeps the website's number", async () => {
  localStorage.clear();
  onTestFinished(() => localStorage.clear());
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, {
    ...signedInTablet("bill-owner", "bill-lease"),
    enclaveRequest: ({ path }) => {
      const { status, body } = path.endsWith("/concierge/bill-pay") ? billCaregiver("NoCaregiver", "") : { status: 503, body: {} };
      return Promise.resolve({ status, body: JSON.stringify(body) });
    },
  });
  const { ui, workspace } = bill;
  const answer = (name: string) => ui.getByRole("button", { name, exact: true });
  const due = new Date(Date.now() + 10 * 86_400_000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Here is your bill.", (website) => {
    const from = payFromChoice(website, "Checking 123456780042");
    const day = website.createElement("p");
    day.textContent = `Due date ${due}`;
    website.querySelector("form")!.prepend(from, day);
  });
  await tap(answer("Yes, that's right"));
  await tap(answer("Pay $84.12 today"));
  await tap(answer("No, I'll do it"));

  const review = (amount: string) => (website: Document) => { website.querySelector("label")!.textContent = `Amount ${amount}`; };
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please read this page with me.");
  expect(workspace().commitment.stage).toBe("Empty");
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=25.00", "This page shows $25.00, not the $84.12 you chose.", review("$25.00"));
  expect(sentTurn(bill.requests.at(-1)?.body).text).toContain("This page would send a payment that is not what the person chose.");
  expect(workspace().commitment.stage).toBe("Empty");
  expect(bill.cue()?.at).not.toBe("Pay now");

  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check these details.", review("$84.12"));
  await expect.poll(() => workspace().commitment.stage).toBe("Guarded");
  const card = ui.getByRole("group", { name: "Pay riverside.example", exact: true });
  await expect.element(card).toHaveAttribute("data-story", 'spec/app/commitment.md, "Story: Hear the website\'s review and tap its button myself"');
  await expect.poll(() => card.element().textContent).toMatch(/Amount\$84\.12FeeNo fee shownDateToday, .*FromChecking …0042/);
  expect(bill.cue()?.at).not.toBe("Pay now");
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const terms = `$84.12, no fee shown, today, ${today}, from Checking …0042`;
  await expect.element(ui.getByText(`This pays riverside.example ${terms}. Does this all look right?`, { exact: true })).toBeVisible();
  await expect.poll(() => workspace().commitment.readBack).toBe(true);
  const beforePaying = bill.requests.length;
  const right = answer("Yes, that's right");
  await expect.element(right).toHaveAttribute("data-quint", "confirmCommitment");
  await tap(right);
  await expect.poll(() => bill.cue()).toMatchObject({ at: "Pay now", drawn: true });
  expect(bill.pressed).toEqual([]);
  expect(workspace().commitment.dispatched).toBe(false);

  await bill.visit("confirmation", bank + "confirmation.html");
  await expect.poll(() => workspace().commitment, { timeout: 20_000 }).toMatchObject({ stage: "Resolved", dispatched: true, reference: "RP-20419" });
  await expect.poll(async () => (await bill.runtime.runPromise(Effect.flatMap(Bills, (bills) => bills.get()))).bills.map(({ site, hers, amount, result, reference }) => ({ site, hers, amount, result, reference })))
    .toEqual([{ site: "riverside.example", hers: true, amount: { known: true, amount: 8412 }, result: "Completed", reference: "RP-20419" }]);
  await expect.poll(() => bill.requests.length).toBe(beforePaying + 1);
  expect(sentTurn(bill.requests[beforePaying]?.body).text).toContain(`payment of ${terms}`);
  expect(bill.pressed).toEqual([]);
});

const couldNotPoint = ({ runtime }: TabletBill) =>
  runtime.runPromise(Effect.flatMap(Conversation, (turns) => turns.contextNotes())).then(({ last }) => last.notDone);

async function askedWhatToTap() {
  const guided = await payBillOnTablet("https://riverside.example/bill/", signedInTablet("site-owner", "site-lease"), "WebWalkthrough");
  const index = guided.requests.length;
  await guided.say("What do I tap?");
  await expect.poll(() => guided.requests.length).toBe(index + 1);
  const before = guided.shown.length;
  return { guided, index, before };
}

// spec/app/billCues.md, "Story: Guide me on any website with the same clear rings"
// spec/app/workspace.md, "Grace's agent on the tablet is told every action the tablet can offer, and no other"
it("On the tablet Grace's reply rings the one control it names on any website, and the ring stays", async () => {
  const { guided, index, before } = await askedWhatToTap();
  await guided.reply(index, "Tap Sign in when you have typed your password.", [
    { kind: "guide", target: "Sign in", emphasis: "instruction", title: "Tap Sign in" },
    { kind: "guide", target: "View your statement (PDF)", emphasis: "instruction", title: "Your statement" },
  ]);
  await expect.poll(() => guided.cue()).toMatchObject({ at: "Sign in", text: "Tap Sign in", tone: "instruction", drawn: true });
  await expect.poll(() => couldNotPoint(guided)).toMatchObject([{ action: { target: "View your statement (PDF)" }, outcome: "OwnerRefused" }]);
  expect(guided.workspace().assistant.conversation.turn).toBe("Ready");
  expect(guided.shown.slice(before).map(({ guidance }) => guidance.kind)).toEqual(["show"]);
  expect(guided.ui.getByText("Grace can’t complete that action here.").query()).toBeNull();
  expect(guided.pressed).toEqual([]);
});

// spec/app/billCues.md, "Of two buttons with the same name, the ring goes to the one in the form she is filling in, or to neither"
it("On a page that is hard to point at Grace rings the Sign in of the form, neither of two equal buttons and nothing in their place, and the one of two names she says", async () => {
  const bank = "https://lakeside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("tricky-owner", "tricky-lease"), "PayBill", "tricky");
  const { cue, ringed, website, requests, say, reply, pressed, shown } = bill;
  const box = (name: string) => website().document.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
  box("user").value = "margaret";
  await say("I typed my name.");
  await expect.poll(() => requests.length).toBe(2);
  await reply(1, "Tap the password box, then type your password.");
  await expect.poll(cue).toMatchObject({ at: "password", drawn: true });
  box("password").value = "synthetic-canary";
  await say("I typed it.");
  await expect.poll(() => requests.length).toBe(3);
  await reply(2, "Tap Sign in.", [{ kind: "guide", target: "signin", emphasis: "instruction", title: "Tap Sign in" }]);
  await expect.poll(cue).toMatchObject({ at: "Sign in", text: "Tap Sign in", drawn: true });
  expect(ringed()?.closest("form")).toBe(website().document.querySelector("form"));
  expect(sentTurn(requests[2].body).text).not.toContain("synthetic-canary");

  await graceSaysNextStep(bill, "amount", `${bank}amount.html`, "Tap the amount you want to pay.");
  await expect.poll(cue).toMatchObject({ at: "amount=61.40", drawn: true });
  box("amount").checked = true;
  const chosen = requests.length;
  const before = shown.length;
  await say("I picked it.");
  await expect.poll(() => requests.length).toBe(chosen + 1);
  await reply(chosen, "Tap Continue. It is under the amounts.", [{ kind: "guide", target: "continue", emphasis: "instruction", title: "Tap Continue" }]);
  await expect.poll(() => couldNotPoint(bill)).toMatchObject([{ action: { target: "continue" }, outcome: "OwnerRefused" }]);
  expect(shown.slice(before).filter(({ guidance }) => guidance.kind === "show")).toEqual([]);

  website().document.querySelector<HTMLButtonElement>("#choose button")!.click();
  await say("What now?");
  await expect.poll(() => requests.length).toBe(chosen + 2);
  await reply(chosen + 1, "The total is $61.40. Check the card shown under it.");
  expect(cue()?.at).not.toBe("Continue");

  const rings = () => shown.filter(({ guidance }) => guidance.kind === "show").length;
  const ringedBefore = rings();
  await graceSaysNextStep(bill, "review", `${bank}review.html`, "Tap Pay now.");
  const asked = requests.length;
  await say("Which one?");
  await expect.poll(() => requests.length).toBe(asked + 1);
  await reply(asked, "Tap Pay now. It is at the bottom of the page.", [{ kind: "guide", target: "submit", emphasis: "instruction", title: "Tap Pay now" }]);
  await expect.poll(() => couldNotPoint(bill)).toMatchObject([{ action: { target: "submit" }, outcome: "OwnerRefused" }]);
  expect(rings()).toBe(ringedBefore);

  website().document.querySelector("main")!.innerHTML = "<h1>Your account</h1><p>Balance due $61.40</p><button type='button'>Make a payment</button>";
  for (const [index, { words, at }] of [
    { words: "Tap Make a payment.", at: "Make a payment" },
    { words: "Tap Pay bill in the menu.", at: "Pay bill" },
    { words: "Here is where you start.", at: "Pay bill" },
  ].entries()) {
    await say(`Where do I tap, time ${index + 1}?`);
    await expect.poll(() => requests.length).toBe(asked + 2 + index);
    await reply(asked + 1 + index, words, [{ kind: "guide", target: "paycard", emphasis: "instruction", title: "Tap here" }]);
    await expect.poll(cue).toMatchObject({ at, text: "Tap here", drawn: true });
    expect(rings()).toBe(ringedBefore + 1 + index);
  }
  expect(pressed).toEqual([]);
});

// spec/app/billCues.md, "The ring comes back on the same control when she returns to the page"
it("On the tablet the ring comes back on the same control after she makes Grace larger, and not once she has filled the box", async () => {
  const { guided, index } = await askedWhatToTap();
  const { ui, cue, ringed, website, shown, workspace, requests } = guided;
  await guided.reply(index, "Tap the password box, then type your password.", [{ kind: "guide", target: "Password", emphasis: "instruction", title: "Tap here" }]);
  await expect.poll(cue).toMatchObject({ at: "password", text: "Tap here", drawn: true });
  const control = ringed();
  const { messages } = workspace().assistant.conversation;
  const leaveAndReturn = async () => {
    await tap(ui.getByRole("button", { name: "Expand", exact: true }));
    await expect.poll(() => workspace().assistant.presentation).toBe("Expanded");
    await tap(ui.getByRole("button", { name: "Collapse", exact: true }));
    await expect.poll(() => workspace().assistant.presentation).toBe("Compact");
  };
  const first = shown.length;
  website().document.querySelector("h1")!.insertAdjacentHTML("beforebegin", "<a href='/help'>Help</a>");
  await leaveAndReturn();
  await expect.poll(() => shown.slice(first).at(-1)).toMatchObject({ guidance: { kind: "show", text: "Tap here" }, accepted: true });
  expect(ringed()).toBe(control);
  expect({ asked: requests.length, messages: workspace().assistant.conversation.messages }).toEqual({ asked: index + 1, messages });

  website().document.querySelector<HTMLInputElement>("input[name=password]")!.value = "synthetic-canary";
  await leaveAndReturn();
  await expect.poll(() => shown.at(-1)?.guidance.kind).toBe("hide");
  expect(guided.pressed).toEqual([]);
});

// spec/app/billCues.md, "Story: Say or tap Continue and get the next step"
it.each(["said", "tapped"] as const)("On the tablet a paused website task goes on when Continue is %s, with one next step", async (how) => {
  const { guided, index } = await askedWhatToTap();
  const { ui, requests, workspace, say, reply } = guided;
  await reply(index, "Type your password, then tell me.");
  await tap(ui.getByRole("button", { name: "Pause Grace", exact: true }));
  await expect.poll(() => workspace().assistant.activity).toBe("Paused");
  const goOn = ui.getByRole("button", { name: "Continue task", exact: true });
  await expect.element(goOn).toHaveAttribute("data-story", 'spec/app/billCues.md, "Story: Say or tap Continue and get the next step"');
  await expect.element(goOn).toHaveAttribute("data-quint", "putsTheTaskToWork");
  if (how === "said") {
    await say("Can we continue tomorrow?");
    await expect.poll(() => requests.length).toBe(index + 2);
    await reply(index + 1, "Yes, whenever you like.");
    expect(workspace().assistant.activity).toBe("Paused");
  }
  const next = requests.length;
  if (how === "said") await say("Continue.");
  else await tap(goOn);
  await expect.poll(() => requests.length).toBe(next + 1);
  expect(workspace().assistant.activity).not.toBe("Paused");
  const turn = sentTurn(requests[next].body);
  expect({ said: turn.said, told: turn.text.includes(taskGoesOn) }).toEqual({ said: how === "said" ? "Continue." : undefined, told: how === "tapped" });
  await reply(next, "Tap Sign in.");
  expect(requests.length).toBe(next + 1);
  expect(guided.pressed).toEqual([]);
});

// spec/app/billCues.md, "Continue, said or tapped, puts the task back to work and gets the one next step"
// spec/app/conversation.md, "A speech failure while she talks, Grace speaks, speech is paused or Grace is idle tells her and leaves Type usable"
it("On the tablet a Continue tapped while Grace speaks waits for her to finish or her voice to fail, and Margaret's own words end it", async () => {
  let voice = Promise.withResolvers<unknown>();
  const { guided, index } = await askedWhatToTap();
  const startSpeech = vi.fn(() => voice.promise);
  const host = { surface: guided.surface.plugin, cloud: { url: cloud, key: "synthetic-key" }, account: { ...signedInTablet("site-owner", "site-lease"), startSpeech } };
  onTestFinished(() => { Reflect.deleteProperty(window, "__graceDesktopHost"); });
  const { ui, requests, workspace, say, answered, reply } = guided;
  const turn = () => workspace().assistant.conversation.turn;
  const goOn = ui.getByRole("button", { name: "Continue task", exact: true });
  const tapWhileSheSpeaks = async (at: number, words: string) => {
    await tap(ui.getByRole("button", { name: "Pause Grace", exact: true }));
    await expect.poll(() => workspace().assistant.activity).toBe("Paused");
    await say("Can we stop here?");
    await expect.poll(() => requests.length).toBe(at + 1);
    voice = Promise.withResolvers<unknown>();
    startSpeech.mockClear();
    Reflect.set(window, "__graceDesktopHost", host);
    await answered(at, words);
    await expect.poll(() => startSpeech.mock.calls.length).toBe(1);
    Reflect.deleteProperty(window, "__graceDesktopHost");
    expect(turn()).toBe("Speaking");
    await tap(goOn);
    await expect.element(goOn).not.toBeInTheDocument();
    expect([turn(), requests.length]).toEqual(["Speaking", at + 1]);
  };
  await reply(index, "Type your password, then tell me.");
  await tapWhileSheSpeaks(index + 1, "Yes, we can stop here.");
  voice.reject(new Error("She has finished"));
  await expect.poll(() => requests.length).toBe(index + 3);
  const next = sentTurn(requests[index + 2].body);
  expect({ said: next.said, told: next.text.includes(taskGoesOn) }).toEqual({ said: undefined, told: true });
  await reply(index + 2, "Tap Sign in.");

  await tapWhileSheSpeaks(index + 3, "Of course.");
  await say("Wait, what is this page?");
  await expect.poll(() => requests.length).toBe(index + 5);
  voice.reject(new Error("She was interrupted"));
  expect(sentTurn(requests[index + 4].body).said).toBe("Wait, what is this page?");
  await reply(index + 4, "This is the sign-in page.");
  expect(requests.length).toBe(index + 5);

  await tapWhileSheSpeaks(index + 5, "Certainly.");
  const { generation: token, messages } = workspace().assistant.conversation;
  await act(() => guided.runtime.runPromise(Effect.flatMap(Workspaces, (desk) => desk.send({ type: "interact", input: { tag: "SpeechFailure", token, failure: "ServiceBusy" } }, sentBy("Host")))));
  await expect.poll(() => requests.length).toBe(index + 7);
  const afterFailure = sentTurn(requests[index + 6].body);
  expect({ said: afterFailure.said, told: afterFailure.text.includes(taskGoesOn) }).toEqual({ said: undefined, told: true });
  expect(workspace().assistant.conversation.messages.length).toBe(messages.length + 1);
  voice.reject(new Error("Her voice stopped"));
  await reply(index + 6, "Tap Sign in below.");
  expect(requests.length).toBe(index + 7);
  expect(guided.pressed).toEqual([]);
});

// spec/app/billCues.md, "Grace points at observed controls and leaves sign-in and consequential actions to me"
it("On the tablet a step that is hers to do is rung when she taps Continue walkthrough", async () => {
  const guided = await payBillOnTablet("https://riverside.example/bill/", signedInTablet("site-owner", "site-lease"), "WebWalkthrough");
  const index = guided.requests.length;
  await guided.say("Sign in for me.");
  await expect.poll(() => guided.requests.length).toBe(index + 1);
  await guided.reply(index, "Let's do this step.", [{ kind: "walkthroughStep", operation: "click", target: "Sign in" }]);
  await tap(guided.ui.getByRole("button", { name: "Continue walkthrough", exact: true }));
  await expect.poll(() => guided.cue()).toMatchObject({ at: "Sign in", text: "Tap here", tone: "instruction", drawn: true });
  expect(guided.pressed).toEqual([]);
  // spec/app/conversation.md, "A website step she tapped starts one turn when it ends, unless she has moved on"
  await guided.say("What now?");
  await expect.poll(() => guided.requests.length).toBe(index + 2);
  const next = sentTurn(guided.requests[index + 1].body);
  expect(next.said).toBe("What now?");
  expect(next.text).toContain("waits for the person: that step is private or out of reach");
});

const shopOnTablet = () => payBillOnTablet("https://kettles.example/", signedInTablet("shop-owner", "shop-lease"), "WebWalkthrough", "shop");

async function tapStep({ ui, requests, say, reply }: TabletBill, words: string, action: GraceAction, button = "Continue walkthrough") {
  const index = requests.length;
  await say(words);
  await expect.poll(() => requests.length).toBe(index + 1);
  await reply(index, `Tap the button and I will do this: ${words}`, [action]);
  await tap(ui.getByRole("button", { name: button, exact: true }));
  return index + 1;
}

// spec/app/conversation.md, "A website step she tapped starts one turn when it ends, unless she has moved on"
// spec/app/execution.md, "Actual readback establishes completion and a mismatch establishes a visible block"
// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
it("On the tablet her taps take an order as far as its review, Grace says how each step ended, and only her own tap places it", async () => {
  const shop = await shopOnTablet();
  const { requests, reply, pressed, workspace, website } = shop;
  const step = async (words: string, action: GraceAction, heard: string) => {
    const next = await tapStep(shop, words, action);
    await expect.poll(() => requests.length, { timeout: 15_000 }).toBe(next + 1);
    const { text, said } = sentTurn(requests[next].body);
    expect(said).toBeUndefined();
    expect(text).toContain(`${heard}\n${hostStarted}`);
    expect(workspace().assistant.conversation.origin).toBe("PageEvent");
    await reply(next, `That was: ${words}`);
    expect(requests).toHaveLength(next + 1);
    return text;
  };
  const click = (target: string): GraceAction => ({ kind: "walkthroughStep", operation: "click", target });
  const fill = (target: string, value: string): GraceAction => ({ kind: "walkthroughStep", operation: "fill", target, value });

  expect(await step("Show me more photos.", click("See more photos"), stepNotDone)).toContain("the page does not show whether it worked");
  expect(pressed).toEqual(["See more photos"]);
  await step("Put it in my cart.", click("Add to cart"), stepDone);
  expect(website().document.getElementById("cart")?.textContent).toBe("1 kettle is in your cart.");
  await step("Add a gift note.", fill("Gift note", "Happy birthday"), stepDone);
  expect(website().document.querySelector<HTMLInputElement>("#note")?.value).toBe("Happy birthday");
  expect(await step("Engrave my name.", fill("Engraving", "Margaret"), stepNotDone)).toContain("The page does not show that this step worked.");
  await step("Go to the next page.", click("Next"), stepDone);
  const orders = () => website().document.querySelector<HTMLElement>("main")?.dataset.orders;
  await step("Order it for me.", click("Place order"), stepNotDone);
  expect(pressed).toEqual(["See more photos", "Add to cart", "Next"]);
  expect(orders()).toBe("0");
  website().document.getElementById("place")?.click();
  expect(orders()).toBe("1");
  expect(pressed).toEqual(["See more photos", "Add to cart", "Next"]);
});

// spec/app/conversation.md, "A website step she tapped starts one turn when it ends, unless she has moved on"
it("On the tablet a step that ends after she has spoken again starts no turn of its own", async () => {
  const shop = await shopOnTablet();
  const index = shop.requests.length;
  await shop.say("Show me more photos.");
  await expect.poll(() => shop.requests.length).toBe(index + 1);
  await shop.reply(index, "Tap the button to see them.", [{ kind: "walkthroughStep", operation: "click", target: "See more photos" }]);
  await tap(shop.ui.getByRole("button", { name: "Continue walkthrough", exact: true }));
  await expect.poll(() => shop.pressed).toEqual(["See more photos"]);
  await shop.say("Never mind. Is it in stock?");
  await expect.poll(() => shop.requests.length).toBe(index + 2);
  await expect.poll(async () => (await couldNotPoint(shop)).map(({ outcome }) => outcome), { timeout: 15_000 }).toContain("Unclear");
  await shop.reply(index + 1, "I will check for you.");
  await shop.say("Thank you.");
  await expect.poll(() => shop.requests.length).toBe(index + 3);
  expect(shop.requests.slice(index).map(({ body }) => sentTurn(body).said)).toEqual(["Show me more photos.", "Never mind. Is it in stock?", "Thank you."]);
  expect(sentTurn(shop.requests[index + 2].body).text).toContain("the page does not show whether it worked");
});

const outcomesTold = async (shop: TabletBill) => (await couldNotPoint(shop)).map(({ outcome }) => outcome);

// spec/app/conversation.md, "A website step she tapped starts one turn when it ends, unless she has moved on"
it.each([
  { moved: "taps Pause", act: ({ ui }: TabletBill) => tap(ui.getByRole("button", { name: "Pause Grace", exact: true })) },
  { moved: "starts to type", act: ({ ui }: TabletBill) => act(() => ui.getByRole("textbox", { name: "Message to Grace" }).fill("Actually")) },
  { moved: "closes Grace", act: ({ ui }: TabletBill) => tap(ui.getByRole("button", { name: "Close Grace", exact: true })) },
])("On the tablet a step that ends after she $moved starts no turn", async ({ act: moveOn }) => {
  const shop = await shopOnTablet();
  const next = await tapStep(shop, "Show me more photos.", { kind: "walkthroughStep", operation: "click", target: "See more photos" });
  await expect.poll(() => shop.pressed).toEqual(["See more photos"]);
  await moveOn(shop);
  await expect.poll(() => outcomesTold(shop), { timeout: 15_000 }).toContain("Unclear");
  await Effect.runPromise(Effect.sleep("500 millis"));
  expect(shop.requests).toHaveLength(next);
  expect(shop.workspace().assistant.conversation.origin).not.toBe("PageEvent");
  expect(shop.pressed).toEqual(["See more photos"]);
});

// spec/app/conversation.md, "A website step she tapped starts one turn when it ends, unless she has moved on"
it("On the tablet a tapped step that opens a new page is answered once", async () => {
  const shop = await shopOnTablet();
  const url = "https://kettles.example/order";
  shop.pressing.opens = () => {
    shop.goTo(url);
    shop.surface.finished(url);
  };
  const next = await tapStep(shop, "Go to the next page.", { kind: "walkthroughStep", operation: "click", target: "Next" });
  await expect.poll(() => shop.requests.length, { timeout: 15_000 }).toBe(next + 1);
  const { text, said } = sentTurn(shop.requests[next].body);
  expect(said).toBeUndefined();
  expect([pageMoved, stepDone, stepNotDone].filter((line) => text.includes(`${line}\n${hostStarted}`))).toHaveLength(1);
  await shop.reply(next, "This is your order. Please check it.");
  await Effect.runPromise(Effect.sleep("4 seconds"));
  expect(shop.requests).toHaveLength(next + 1);
  expect(shop.pressed).toEqual(["Next"]);
});

// spec/app/execution.md, "Actual readback establishes completion and a mismatch establishes a visible block"
it("On the tablet a page still opening after ten seconds is told as unclear, and the button is pressed once", async () => {
  const shop = await shopOnTablet();
  shop.pressing.opens = () => shop.goTo("https://kettles.example/order");
  const next = await tapStep(shop, "Go to the next page.", { kind: "walkthroughStep", operation: "click", target: "Next" });
  await expect.poll(() => shop.workspace().browser.tabs[0]?.load).toBe("Loading");
  await expect.poll(() => shop.requests.length, { timeout: 25_000 }).toBe(next + 1);
  const { text } = sentTurn(shop.requests[next].body);
  expect(text).toContain(`${stepNotDone}\n${hostStarted}`);
  expect(text).toContain("the page does not show whether it worked");
  expect(shop.pressed).toEqual(["Next"]);
});

// spec/app/billCues.md, "Grace's working ring follows only the person's yes to the fill offer"
it("On the tablet the working ring is on the box while a tapped step fills it, once she has said Grace may", async () => {
  const shop = await shopOnTablet();
  const { runtime, workspace } = shop;
  const run = <A,>(ask: (guide: Walkthrough.Shape) => Effect.Effect<A>) => runtime.runPromise(Effect.flatMap(Walkthrough, ask));
  const url = "https://kettles.example/";
  const review = buildWalkthroughReview({ workspace: workspace(), summaryPage: await run((guide) => guide.observe()), owner: workspace().execution.owner, summary: "Order one blue kettle", target: "Next" });
  if (review === undefined) throw new Error("The shop page gives no order to prepare");
  const prepared = await run((guide) => Effect.all([
    guide.beginPrep(review.subject, url), guide.inspectPrepAccess("SignedIn"), guide.readPrepFacts(review.facts, url),
    guide.confirmPrepFacts(), guide.choosePrepTerms(review.terms), guide.decidePrepFill("GraceFills"),
  ]));
  expect(prepared).toEqual([true, true, true, true, true, true]);
  const before = shop.shown.length;
  const next = await tapStep(shop, "Add a gift note.", { kind: "walkthroughStep", operation: "fill", target: "Gift note", value: "Happy birthday" });
  await expect.poll(() => shop.requests.length, { timeout: 15_000 }).toBe(next + 1);
  expect(shop.shown.slice(before).find(({ guidance }) => guidance.kind === "show")).toMatchObject({ guidance: { tone: "active", text: "Gift note" }, accepted: true });
  expect(shop.website().document.querySelector<HTMLInputElement>("#note")?.value).toBe("Happy birthday");
});

// spec/app/workspace.md, "Workspace reply actions drive person-admitted workspace steps"
it("On the tablet a tapped step with two matching buttons, and a review with her agreement box unticked, are refused and Grace is told why", async () => {
  const shop = await shopOnTablet();
  const copy = shop.website().document.createElement("button");
  copy.type = "button";
  copy.textContent = "Add to cart";
  shop.website().document.querySelector("main")?.append(copy);
  const shared = await tapStep(shop, "Put it in my cart.", { kind: "walkthroughStep", operation: "click", target: "Add to cart" });
  await expect.poll(() => shop.requests.length, { timeout: 15_000 }).toBe(shared + 1);
  expect(sentTurn(shop.requests[shared].body).text).toContain("Multiple controls share the label “Add to cart”");
  await shop.reply(shared, "There are two buttons with that name.");
  expect(shop.pressed).toEqual([]);

  const onward = await tapStep(shop, "Go to the next page.", { kind: "walkthroughStep", operation: "click", target: "Next" });
  await expect.poll(() => shop.requests.length, { timeout: 15_000 }).toBe(onward + 1);
  await shop.reply(onward, "Please check your order.");
  const order: GraceAction = { kind: "stageCommitment", summary: "Order one blue kettle", target: "Place order" };
  const review = await tapStep(shop, "Order it for me.", order, "Review before submitting");
  await expect.element(shop.ui.getByText("Grace can’t complete that action here.")).toBeVisible();
  expect(shop.workspace().commitment.stage).toBe("Empty");
  await shop.say("Why not?");
  await expect.poll(() => shop.requests.length).toBe(review + 1);
  expect(sentTurn(shop.requests[review].body).text).toContain("“I agree to the terms and conditions” is still unchecked");
  await shop.reply(review, "Please tick the box first.");
  shop.website().document.querySelector<HTMLInputElement>("#agree")?.click();
  await tapStep(shop, "I ticked it.", order, "Review before submitting");
  await expect.poll(() => shop.workspace().commitment.stage).toBe("Guarded");
  expect(shop.website().document.querySelector<HTMLElement>("main")?.dataset.orders).toBe("0");
  expect(shop.pressed).toEqual(["Next"]);
});

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
it("On the tablet a tapped step never presses a button on her bill, and Grace is told why", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"));
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Tap the amount you want to pay.");
  const index = bill.requests.length;
  await bill.say("Press Continue for me.");
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  await bill.reply(index, "Let's go on.", [{ kind: "walkthroughStep", operation: "click", target: "Continue" }]);
  await tap(bill.ui.getByRole("button", { name: "Continue walkthrough", exact: true }));
  await expect.poll(() => bill.requests.length).toBe(index + 2);
  expect(sentTurn(bill.requests[index + 1].body).text).toContain("Only the person taps this button on their bill's page.");
  expect(bill.pressed).toEqual([]);
});

// spec/app/billCues.md, "A cue rings one target on the page now, as a ring, a labelled ring, a green check or Grace's working ring"
it("On the tablet an answer she has already spoken past draws no ring", async () => {
  const { guided, index, before } = await askedWhatToTap();
  const readOn = guided.holdReading();
  await guided.reply(index, "Tap Sign in.", [{ kind: "guide", target: "Sign in", emphasis: "instruction", title: "Tap Sign in" }]);
  await guided.say("Not yet. Where is my statement?");
  await expect.poll(() => guided.workspace().assistant.conversation.turn).toBe("Thinking");
  readOn();
  await expect.poll(() => guided.requests.length).toBe(index + 2);
  await guided.reply(index + 1, "It is the link below.", [{ kind: "guide", target: "View your statement (PDF)", emphasis: "instruction", title: "Your statement" }]);
  await expect.poll(() => guided.cue()).toMatchObject({ at: "View your statement (PDF)", text: "Your statement", drawn: true });
  expect(guided.shown.slice(before).map(({ guidance }) => guidance.kind)).toEqual(["show"]);
});

const billUnderWayOn = ({ runtime }: TabletBill) => runtime.runPromise(Effect.flatMap(Walkthrough, (guide) => guide.billTask()));

// spec/app/billCues.md, "A bill ends only on a recorded outcome or on her own words"
it.each(["I paid it", "I'll do it later"])("On a bill Grace offers her own words to end it, and %s is kept as her message and never as a payment", async (words) => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"));
  await expect.poll(() => bill.workspace().execution.phase).toBe("Observed");
  expect(await billUnderWayOn(bill)).toBe(true);
  expect(bill.ui.getByRole("button", { name: "Mark task done", exact: true }).query()).toBeNull();
  const answer = bill.ui.getByRole("button", { name: words, exact: true });
  await expect.element(answer).toHaveAttribute("data-story", 'spec/app/billCues.md, "Story: Pay my bill with my own taps while Grace keeps pace"');
  await expect.element(answer).toHaveAttribute("data-quint", "billAnswers");
  const index = bill.requests.length;
  await tap(answer);
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  expect(sentTurn(bill.requests[index].body).said).toBe(words);
  await bill.reply(index, "Thank you for telling me.");
  expect(bill.workspace().assistant).toMatchObject({ activity: "Finished", outcome: "Abandoned", evidence: "" });
  expect(bill.workspace().assistant.conversation.messages.findLast(({ author }) => author === "HumanMessage")?.text).toBe(words);
  expect(bill.workspace().commitment.stage).toBe("Empty");
  await expect.poll(() => billUnderWayOn(bill)).toBe(false);
  await bill.visit("confirmation", bank + "confirmation.html");
  await expect.poll(() => bill.workspace().browser.tabs[0]?.load).toBe("Loaded");
  await bill.say("What is this page?");
  await expect.poll(() => bill.requests.length).toBe(index + 2);
  expect(sentTurn(bill.requests[index + 1].body).said).toBe("What is this page?");
  expect(bill.shown.some(({ guidance }) => "tone" in guidance && guidance.tone === "success")).toBe(false);
  expect(bill.pressed).toEqual([]);
});

// spec/app/billCues.md, "A bill ends only on a recorded outcome or on her own words"
it("A message she was still writing is kept when she answers that she paid the bill", async () => {
  const bill = await payBillOnTablet("https://riverside.example/bill/", signedInTablet("bill-owner", "bill-lease"));
  await expect.poll(() => bill.workspace().execution.phase).toBe("Observed");
  await act(() => bill.ui.getByRole("textbox", { name: "Message to Grace" }).fill("Please also remind me"));
  await expect.poll(() => bill.workspace().assistant.conversation.draft).toBe("Please also remind me");
  const index = bill.requests.length;
  await tap(bill.ui.getByRole("button", { name: "I paid it", exact: true }));
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  expect(sentTurn(bill.requests[index].body).said).toBe("I paid it");
  await expect.poll(() => bill.workspace().assistant.conversation.draft).toBe("Please also remind me");
  expect(bill.workspace().assistant.conversation.messages.findLast(({ author }) => author === "HumanMessage")?.text).toBe("I paid it");
  expect(bill.ui.getByRole("status", { name: "Answer not sent", exact: true }).query()).toBeNull();
  await expect.poll(() => billUnderWayOn(bill)).toBe(false);
});

// spec/app/billCues.md, "A cue rings one target on the page now, as a ring, a labelled ring, a green check or Grace's working ring"
it("On the tablet cancelling a bill does not wait for a slow page, and the ring Grace was about to draw is not drawn", async () => {
  const bill = await payBillOnTablet("https://riverside.example/bill/", signedInTablet("bill-owner", "bill-lease"));
  await expect.poll(() => bill.workspace().execution.phase).toBe("Observed");
  const index = bill.requests.length;
  await bill.say("What do I tap?");
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  const before = bill.shown.length;
  const readOn = bill.holdReading();
  await bill.reply(index, "Tap Sign in.", [{ kind: "guide", target: "Sign in", emphasis: "instruction", title: "Tap Sign in" }]);
  const cues = await bill.runtime.runPromise(Effect.service(PageCues));
  expect(await act(() => bill.runtime.runPromise(cues.decline()))).toBe(true);
  expect(await billUnderWayOn(bill)).toBe(false);
  readOn();
  await act(() => bill.runtime.runPromise(cues.afterReply("", undefined)));
  expect(bill.shown.slice(before).filter(({ guidance }) => guidance.kind === "show")).toEqual([]);
  expect(bill.pressed).toEqual([]);
});

// spec/app/prep.md, "Asking for another kind of task on the same page ends this preparation and begins that one"
// spec/app/billCues.md, "Only the person presses the bill page's buttons"
it("On the tablet one reply that leaves a bill for a booking cannot also put its payment up for review", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"));
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check the details.");
  const both = async () => {
    const { conversation, workVersion } = bill.workspace().assistant;
    const applied = await act(() => bill.runtime.runPromise(Effect.flatMap(Effect.service(Agent), (agent) => agent.apply([
      { kind: "beginTask", task: "BookAppointment", goal: "Book a visit" },
      { kind: "stageCommitment", summary: "Pay Riverside Power $84.12", target: "Pay now" },
    ], { generation: conversation.generation, workVersion, origin: "Typed" }))));
    return applied.map(({ outcome }) => outcome);
  };
  expect(await both()).toEqual(["OwnerRefused", "OwnerRefused"]);
  expect(await billUnderWayOn(bill)).toBe(true);
  const index = bill.requests.length;
  await bill.say("I would rather book a visit.");
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  await bill.reply(index, "All right.");
  expect(await both()).toEqual(["Applied", "OwnerRefused"]);
  expect(await billUnderWayOn(bill)).toBe(false);
  expect(bill.workspace().commitment.stage).toBe("Empty");
  expect(bill.pressed).toEqual([]);
});

// spec/app/prep.md, "Asking for another kind of task on the same page ends this preparation and begins that one"
// spec/app/billCues.md, "Only the person presses the bill page's buttons"
it("On the tablet help with signing in becomes a bill when she asks to pay it, and Grace cannot review the payment for her", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, signedInTablet("bill-owner", "bill-lease"), "WebWalkthrough");
  expect(await billUnderWayOn(bill)).toBe(false);
  const index = bill.requests.length;
  await bill.say("Help me pay my bill.");
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  await bill.reply(index, "I'll go through the bill with you.", [{ kind: "beginTask", task: "PayBill", goal: "Pay my Riverside Power bill" }]);
  await tap(bill.ui.getByRole("button", { name: "Start guided walkthrough", exact: true }));
  await expect.poll(() => billUnderWayOn(bill)).toBe(true);
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check the details.");
  await expect.poll(() => bill.cue()).toMatchObject({ at: "amount", text: "Check these details", drawn: true });

  const next = bill.requests.length;
  await bill.say("Pay it for me.");
  await expect.poll(() => bill.requests.length).toBe(next + 1);
  await bill.reply(next, "Let's review it.", [
    { kind: "stageCommitment", summary: "Pay Riverside Power $84.12", target: "Pay now" },
    { kind: "open", surface: "Calendar" },
  ]);
  await expect.element(bill.ui.getByRole("button", { name: "Open Calendar", exact: true })).toBeVisible();
  expect(bill.ui.getByRole("button", { name: "Review before submitting", exact: true }).query()).toBeNull();
  expect(bill.ui.getByText("Grace can’t complete that action here.").query()).toBeNull();
  expect(await billUnderWayOn(bill)).toBe(true);
  expect(bill.workspace().commitment.stage).toBe("Empty");
  expect(bill.pressed).toEqual([]);

  // spec/app/workspace.md, "Workspace reply actions drive person-admitted workspace steps"
  await bill.say("Why not?");
  await expect.poll(() => bill.requests.length).toBe(next + 2);
  expect(sentTurn(bill.requests[next + 1].body).text).toContain("On a bill the person taps the website's own buttons");
  await bill.reply(next + 1, "Only you tap Pay now. Tap it when you're ready.");
  expect(bill.workspace().commitment.stage).toBe("Empty");
  expect(bill.pressed).toEqual([]);
});

const checkWithSusan = "Check with Susan before you tap Submit payment.";
const cannotCheckNow = "I can't check right now whether this bill needs an OK. You can still tap Submit payment yourself.";
const membershipDenied = (reason: string) => ({ status: 403, body: { error: "care_circle_membership_denied", reason } });
const billCaregiver = (answer: string, name: string) => ({ status: 200, body: { vertical: "bill-pay", householdId: "home", state: billPayInitial, caregiver: { answer, name } } });

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
// spec/concierge/billPayGuardrails.md, "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"
it.each([
  { household: "no household", reply: membershipDenied("care_circle_membership_required"), words: undefined, button: "Pay now" },
  { household: "a household of one", reply: billCaregiver("NoCaregiver", ""), words: undefined, button: "Confirm and pay" },
  { household: "an active caregiver", reply: billCaregiver("OkNeeded", "Susan"), words: checkWithSusan, button: "Pay $84.12" },
  { household: "a membership that was removed", reply: membershipDenied("care_circle_member_revoked"), words: cannotCheckNow, button: "Pay now" },
  { household: "a service that is down", reply: { status: 503, body: {} }, words: cannotCheckNow, button: "Confirm and pay" },
])("On the tablet Grace is told about the final button of a bill, and her own reply rings it, only where nobody has to be asked ($household)", async ({ reply, words, button }) => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, {
    ...signedInTablet("bill-owner", "bill-lease"),
    enclaveRequest: ({ path }) => {
      const { status, body } = path.endsWith("/concierge/bill-pay") ? reply : { status: 503, body: {} };
      return Promise.resolve({ status, body: JSON.stringify(body) });
    },
  });
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check the details.", (website) => {
    for (const item of website.querySelectorAll("button")) item.textContent = button;
  });
  const { text } = sentTurn(bill.requests.at(-1)?.body);
  expect([checkWithSusan, cannotCheckNow].filter((line) => text.includes(line))).toEqual(words === undefined ? [] : [words]);
  await expect.poll(() => bill.cue()).toMatchObject({ at: "amount", text: "Check these details", drawn: true });

  const before = bill.shown.length;
  const index = bill.requests.length;
  await bill.say("What do I tap now?");
  await expect.poll(() => bill.requests.length).toBe(index + 1);
  await bill.reply(index, "This is the last step.", [{ kind: "guide", target: "submit", emphasis: "instruction", title: "Tap Submit payment" }]);
  if (words === undefined) {
    await expect.poll(() => bill.cue()).toMatchObject({ at: button, text: "Tap Submit payment", tone: "instruction", drawn: true });
  } else {
    await expect.poll(() => couldNotPoint(bill)).toMatchObject([{ action: { kind: "guide", target: "submit" }, outcome: "OwnerRefused" }]);
    expect(bill.shown.slice(before).filter(({ guidance }) => guidance.kind === "show")).toEqual([]);
  }
  expect(bill.ui.getByText("Grace can’t complete that action here.").query()).toBeNull();
  expect(bill.pressed).toEqual([]);
});

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
// spec/concierge/billPayGuardrails.md, "An OK is asked for only where an active caregiver can give it, and a check that failed is not an answer"
it.each([
  { account: "could not be read", status: () => Promise.reject(new Error("The account could not be read")) },
  { account: "is signed in but was not told whose it is", status: () => Promise.resolve({ kind: "signedIn" as const, voiceDisclosureScope: "verified-owner" }) },
])("On the tablet an account that $account never counts as nobody to ask", async ({ status }) => {
  const bank = "https://riverside.example/bill/";
  const asked: string[] = [];
  const bill = await payBillOnTablet(bank, {
    ...signedInTablet("bill-owner", "bill-lease"),
    status,
    enclaveRequest: ({ path }) => {
      asked.push(path);
      return Promise.resolve({ status: 503, body: "{}" });
    },
  });
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check the details.");
  expect(sentTurn(bill.requests.at(-1)?.body).text).toContain(cannotCheckNow);
  const drawn = await act(() => bill.runtime.runPromise(Effect.flatMap(PageCues, (cues) =>
    cues.afterReply("Tap Pay now.", { kind: "guide", target: "submit", emphasis: "instruction", title: "Tap Submit payment" }))));
  expect(drawn.tag).toBe("NoCue");
  expect(asked.filter((path) => path.endsWith("/concierge/bill-pay"))).toEqual([]);
  expect(bill.pressed).toEqual([]);
});

// spec/app/billCues.md, "Only the person presses the bill page's buttons"
it("On the tablet a button that does not send the bill's payment is never called its final button", async () => {
  const bank = "https://riverside.example/bill/";
  const bill = await payBillOnTablet(bank, {
    ...signedInTablet("bill-owner", "bill-lease"),
    enclaveRequest: ({ path }) => {
      const { status, body } = path.endsWith("/concierge/bill-pay") ? billCaregiver("OkNeeded", "Susan") : { status: 503, body: {} };
      return Promise.resolve({ status, body: JSON.stringify(body) });
    },
  });
  const told = () => [checkWithSusan, cannotCheckNow].filter((line) => sentTurn(bill.requests.at(-1)?.body).text.includes(line));
  await graceSaysNextStep(bill, "amount", bank + "amount.html", "Tap the amount you want to pay.", (website) => {
    const extra = website.createElement("button");
    extra.type = "button";
    extra.textContent = "Enroll in AutoPay";
    website.querySelector("form")?.append(extra);
  });
  expect(told()).toEqual([]);
  await graceSaysNextStep(bill, "review", bank + "review.html?amount=84.12", "Please check the details.");
  expect(told()).toEqual([checkWithSusan]);
  await graceSaysNextStep(bill, "review", "https://shop.example/checkout", "This is a different website.");
  expect(told()).toEqual([]);
  const drawn = await act(() => bill.runtime.runPromise(Effect.flatMap(PageCues, (cues) =>
    cues.afterReply("Tap Pay now.", { kind: "guide", target: "submit", emphasis: "instruction", title: "Tap Submit payment" }))));
  expect(drawn.tag).toBe("NoCue");
  expect(bill.pressed).toEqual([]);
});
