// spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"; spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event"; spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"
import { sentBy } from "../src/actors.auth.vibe";
import { Effect, Layer, ManagedRuntime, Schema, Stream } from "effect";
import { TestClock } from "effect/testing";
import { act } from "react";
import { expect, inject, it, onTestFinished, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import type { Machine as AccountsMachine } from "../gen/app__accounts.effect.vibe";
import { approveSave, create, initial as newEntry, noDetails, noIdentity, noReminder, save } from "../gen/app__calendar.ts";
import { Machine as Intentions } from "../gen/app__intents.effect.vibe";
import { Machine as Notices } from "../gen/app__notices.effect.vibe";
import { lifetimeMs, type Offer } from "../gen/app__notices.ts";
import { type Ask, type Event as ProposalEvent, Machine as Proposal } from "../gen/app__proposal.effect.vibe";
import { proposalOf } from "../gen/app__proposal.ts";
import { consent, type Request } from "../gen/app__request.ts";
import { Machine as Setup } from "../gen/app__setup.effect.vibe";
import { Machine as Workspaces } from "../gen/app__workspace.effect.vibe";
import { CalendarNews, day, dayOf, hour, longDate, midnight, timeLabel } from "../src/calendar.vibe";
import { instant } from "../src/calendarWindow.vibe";
import { NoticeHost, Reply } from "../src/notices.vibe";
import { Instances } from "../src/instances.vibe";
import { application } from "../src/app.vibe";
import { CarePlatform } from "../src/carePlatform.vibe";
import { Agent } from "../src/agent.vibe";
import { LaterThings } from "../src/laterThings.vibe";
import { Reply as GraceReply } from "../src/reply.schema.ts";
import { advertiseReminderOverrides, client, expire, modelTurns, offsetAt, outage, script, signIn } from "./cloud.vibe";
import { actOnScreen, homeCalendarLauncher, isolateTabletStorage, mockNetworkReach, mount, mountGmail, tabletView, tapHomeCalendar } from "./screen.tsx";
import { builtInCalendar, seededCareBoundary, setTabletOnline } from "./careFixtures.ts";
import { fakeEnclave } from "./fakeEnclave.ts";
import { alarmReceiver, type AlarmSchedule, googleTabletAccount } from "./tabletAccount.ts";
import "../src/main.css";

actOnScreen();
isolateTabletStorage();

const journey = 240_000;
const atCloud = { timeout: 20_000 };

const cloud = inject("cloud");
const gmail = "owner@grace.test";
const click = (name: string | RegExp) => act(() => userEvent.click(page.getByRole("button", { name, exact: true })));
const dayChoice = (n: number) => {
  const ahead = n - dayOf(Date.now());
  const d = new Date(midnight(n));
  const short = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (ahead === 0) return `Today · ${short}`;
  if (ahead === 1) return `Tomorrow · ${short}`;
  if (ahead > 1 && ahead < 7) return `${d.toLocaleDateString("en-US", { weekday: "long" })} · ${short}`;
  return longDate(n);
};
const row = (title: string, tag?: string) => page.getByRole("button", { name: new RegExp(`${title}${tag ? `.*${tag}` : ""}`) });
const mondayOf = (n: number) => n - ((new Date(n * day).getUTCDay() + 6) % 7);
const ringed = (title: string, mark: string) => page.getByRole("group", { name: mark }).getByRole("button", { name: new RegExp(title) });
const picked = (name: string) => expect.element(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
const monthTitle = (n: number, ahead: number) => { const d = new Date(midnight(n)); return new Date(d.getFullYear(), d.getMonth() + ahead, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }); };
const tile = (n: number, plans = "(\\s*has plans)?") => new RegExp(`^(Today|${new Date(midnight(n)).toLocaleDateString("en-US", { weekday: "short" })})\\s*${new Date(midnight(n)).getDate()}${plans}$`);

async function company(key: string) {
  const response = await fetch(new URL("/fake/account", cloud), { headers: { authorization: `Bearer ${key}` } });
  const { boxes } = await response.json() as { boxes: { calendar: { externalId: string; title: string; startAt: string; etag: string; reminders?: { useDefault: boolean; overrides?: { method: string; minutes: number }[] } }[] }[] };
  return boxes[0].calendar;
}
const atCompany = async (key: string, id: string, init: { method: "PATCH" | "DELETE"; body?: object }) => {
  const etag = (await company(key)).find((e) => e.externalId === id)?.etag ?? "";
  return fetch(new URL(`/api/v1/eliza/google/calendar/events/${encodeURIComponent(id)}`, cloud), {
    method: init.method, headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "If-Match": etag },
    ...init.body === undefined ? {} : { body: JSON.stringify(init.body) },
  });
};
const toldGrace = async (key: string) => (await Effect.runPromise(Effect.provide(modelTurns(cloud, key), client))).map((t) => t.context).join("\n");
const marked = (title: string, tag: string) => page.getByRole("button", { name: new RegExp(`Important\\s*${title}.*${tag}`) });

const selectedGmailCalendar = Effect.flatMap(Effect.flatMap(Effect.service(Instances), (s) => s.calendar(1)), (c) => c.get());
const held = async (key: string) => (await company(key)).filter((e) => e.title !== "Joan’s birthday").map((e) => ({ title: e.title, startAt: Date.parse(e.startAt) }));

async function start({ down = false, clockAt, overrides = false }: { down?: boolean; clockAt?: number; overrides?: boolean } = {}) {
  const { secret } = await Effect.runPromise(Effect.provide(signIn(cloud), client));
  if (overrides) await Effect.runPromise(Effect.provide(advertiseReminderOverrides(cloud, secret), client));
  const [eye] = await company(secret);
  const reachable = (up: boolean) => Effect.runPromise(Effect.provide(outage(cloud, secret, !up), client));
  if (down) await reachable(false);
  const eyeAt = Date.parse(eye.startAt);
  const eyeDay = dayOf(eyeAt);
  const runtime = await mountGmail(gmail, { url: cloud, key: secret }, clockAt);
  const run = <A,>(effect: Effect.Effect<A, unknown, Workspaces | AccountsMachine | Proposal | Instances | Notices | NoticeHost>) => act(() => runtime.runPromise(effect));
  const card = page.getByRole("group", { name: "Calendar", exact: true });
  const proposal = (event: ProposalEvent, by: "Grace" | "Person" | "Host") => run(Effect.flatMap(Effect.service(Proposal), (p) => p.send(event, sentBy(by))));
  const ask = async (question: Ask) => {
    const turn = Math.max((await run(Effect.flatMap(Effect.service(Proposal), (p) => p.get()))).generation, 0) + 1;
    const spoken: Request = { generation: turn, workVersion: 1, origin: "Spoken" };
    await proposal({ type: "propose", ask: question, request: spoken, now: spoken }, "Grace");
    return turn;
  };
  return {
    secret, eye: eye.externalId, eyeAt, eyeDay, card, run, reachable,
    say: async (said: string, text: string, actions: unknown[]) => {
      await Effect.runPromise(Effect.provide(script(cloud, secret, [{ said, answer: JSON.stringify({ text, isQuestion: false, answers: [], actions }) }]), client));
      await act(() => page.getByRole("textbox", { name: "Message to Grace" }).fill(said));
      await act(() => userEvent.keyboard("{Enter}"));
      await expect.element(page.getByText(text).first()).toBeVisible();
    },
    ask, proposal,
    agree: async (question: Ask, shows?: () => Promise<unknown>) => {
      const turn = await ask(question);
      await shows?.();
      const asked = await run(Effect.flatMap(Effect.service(Proposal), (p) => p.get()));
      const tapped: Request = { generation: turn + 1, workVersion: 1, origin: "Tapped" };
      await proposal({ type: "agree", given: consent(tapped, asked.spent + 1, proposalOf(asked)), now: tapped }, "Person");
    },
    toEyeWeek: async () => {
      await tapHomeCalendar();
      await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
      for (let i = (mondayOf(eyeDay) - mondayOf(dayOf(Date.now()))) / 7; i > 0; i--) await click("Next week");
      await act(() => userEvent.click(page.getByRole("button", { name: tile(eyeDay) })));
    },
    switchAccountUse: async (on: boolean, name: "Calendar" | "Email" = "Calendar") => {
      await click("Settings");
      await act(() => userEvent.click(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Email & calendar" })));
      await act(() => userEvent.click(page.getByRole("button", { name: new RegExp(gmail) })));
      const selection = page.getByRole("switch", { name, exact: true });
      await act(() => userEvent.click(selection));
      await expect.element(selection).toHaveAttribute("aria-checked", String(on));
      await click("Close Settings");
    },
  };
}

it('Browse (spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives")', async () => {
  // spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
  const { secret, eye, eyeDay, card, run, reachable, agree, say, toEyeWeek, switchAccountUse } = await start({ down: true });
  const eyePreview = card.getByRole("button", { name: /Eye check with Dr\. Patel/ });
  const lifecycle = (lifecycle: "SleepDevice" | "WakeDevice") => run(Effect.flatMap(Effect.service(Workspaces), (w) => w.send({ type: "changeLifecycle", lifecycle }, sentBy("Host"))));

  // spec/app/calendars.md, "Home and the sleep screen show the next saved appointments"; spec/app/calendars.md, "Home’s calendar card says who needs to sign in, Last updated only while it can’t update, and otherwise what is planned"
  await expect.element(homeCalendarLauncher()).toHaveAccessibleName("Calendar Nothing planned");
  await expect.element(page.getByText("Ask Grace to add to your calendar.")).toBeVisible();
  await expect.element(eyePreview).not.toBeInTheDocument();
  await reachable(true);
  await tapHomeCalendar();
  await click("Close Calendar");
  await expect.element(eyePreview).toBeVisible();
  // spec/app/handoffs.md, "Story: Open an event from Home"
  // spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
  await expect.element(eyePreview).toHaveAttribute("data-story", 'spec/app/handoffs.md, "Story: Open an event from Home"');
  await expect.element(eyePreview).toHaveAttribute("data-quint", "openHomeEvent");
  await act(() => userEvent.click(eyePreview));
  await expect.element(page.getByText("Riverside Clinic")).toBeVisible();
  expect((await run(selectedGmailCalendar)).selectedId).toBe(eye);
  await click("Back to Calendar");
  await click("Close Calendar");
  await lifecycle("SleepDevice");
  await expect.element(page.getByText(/Joan’s birthday,/)).toBeVisible();
  await act(() => userEvent.click(page.getByText("Touch the screen to wake it")));
  await expect.element(page.getByText(/Joan’s birthday,/)).not.toBeInTheDocument();

  // spec/app/calendarView.md, "Navigation clears detail and only accepts a validated calendar interval"; spec/app/calendars.md, "Tags show only when an email’s calendar is on"
  await toEyeWeek();
  await expect.element(row("Eye check with Dr\\. Patel", "Gmail")).toBeVisible();
  await act(() => userEvent.click(page.getByRole("radio", { name: "Month" })));
  const eyeCell = page.getByRole("button", { name: new RegExp(`^${new Date(midnight(eyeDay)).getDate()}\\s*Eye check`) });
  await expect.element(page.getByRole("heading", { name: monthTitle(eyeDay, 0) })).toBeVisible();
  await click("Next month");
  await expect.element(page.getByRole("heading", { name: monthTitle(eyeDay, 1) })).toBeVisible();
  await click("Previous month");
  await click("Previous month");
  await expect.element(page.getByRole("heading", { name: monthTitle(eyeDay, -1) })).toBeVisible();
  await click("Next month");
  await expect.element(eyeCell).toHaveAttribute("aria-pressed", "true");
  await act(() => userEvent.click(eyeCell));
  const selectedEye = row("Eye check with Dr\\. Patel", "Gmail");
  await expect.element(selectedEye).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"');
  await expect.element(selectedEye).toHaveAttribute("data-quint", "visibleEntries");
  await act(() => userEvent.click(selectedEye));
  await expect.element(page.getByText("Riverside Clinic")).toBeVisible();
  await click("Back to Calendar");

  // spec/app/calendarView.md, "Navigation clears detail and only accepts a validated calendar interval"; spec/app/calendarView.md, "Coming up lists saved events after the selected day"
  await click("Today");
  await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: tile(dayOf(Date.now())) })).toHaveAttribute("aria-pressed", "true");
  await expect.element(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect.element(row("Joan’s birthday")).toBeVisible();
  await expect.element(row("Eye check with Dr\\. Patel")).not.toBeInTheDocument();

  // spec/app/calendars.md, "A switched-off account’s appointments and reminders show nowhere, to her or to Grace"; spec/app/calendars.md, "The connect banner shows until an email’s calendar is on or she says Not now"
  await click("Close Calendar");
  await switchAccountUse(false);
  await expect.element(eyePreview).not.toBeInTheDocument();
  await toEyeWeek();
  await expect.element(page.getByText("Connect your email to keep your calendar up to date")).toBeVisible();
  await expect.element(row("Eye check with Dr\\. Patel")).not.toBeInTheDocument();
  await click("Connect email");
  await expect.element(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Email & calendar" })).toHaveAttribute("aria-current", "page");
  await expect.element(page.getByRole("switch", { name: "Calendar" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: new RegExp(gmail) })).toBeVisible();
  await click("Close Settings");
  await click("Not now");
  await expect.element(page.getByText("Connect your email to keep your calendar up to date")).not.toBeInTheDocument();
  await click("Close Calendar");
  await expect.element(eyePreview).not.toBeInTheDocument();
  await switchAccountUse(true);
  await expect.element(eyePreview).toBeVisible();

  // spec/app/calendars.md, "While Grace asks, the appointment shows on its day as not added yet"; spec/app/calendarView.md, "Coming up lists saved events after the selected day"; spec/app/proposal.md, "An agreed question stays exactly as agreed until the calendar answers"
  await toEyeWeek();
  await expect.element(row("Eye check with Dr\\. Patel", "Gmail")).toBeVisible();
  const gmailView = await run(selectedGmailCalendar);
  const startAt = midnight(eyeDay) + 15 * hour;
  const entry = {
    identity: { owner: gmailView.owner, calendarId: gmailView.calendarId, occurrenceId: "clinic-visit", sourceRef: "clinic", sourceAccount: 1, kind: "Appointment" as const, billRef: "", billOrigin: "", billAccount: "" },
    details: {
      title: "Doctor’s appointment", location: "Main St clinic", participant: "Dr. Patel", notes: "From the clinic’s email · Visit form attached",
      startAt, endAt: startAt + hour, timezone: gmailView.timezone, allDay: false, seriesId: "", recurrence: "Once" as const, reminderEnabled: true, leadTime: day, important: true, reminder: noReminder,
    },
  };
  await Effect.runPromise(Effect.provide(outage(cloud, secret, false, "createResponse"), client));
  await click("Previous week");
  await agree({ tag: "AddAsk", target: 1, review: { entry, calendarGeneration: gmailView.generation, displayTimezone: gmailView.timezone } },
    async () => {
      await expect.element(page.getByRole("button", { name: tile(eyeDay) })).toHaveAttribute("aria-pressed", "true");
      await expect.element(row("Doctor’s appointment", "Not added yet · Grace is asking you")).toBeVisible();
      await click("Previous week");
      await act(() => userEvent.click(page.getByRole("button", { name: tile(mondayOf(eyeDay) - 7) })));
      await expect.element(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
      await expect.element(row("Eye check with Dr\\. Patel", "Gmail")).toBeVisible();
      await expect.element(row("Doctor’s appointment")).not.toBeInTheDocument();
      await click("Next week");
      await act(() => userEvent.click(page.getByRole("button", { name: tile(eyeDay) })));
    });
  await expect.element(page.getByText("This wasn’t saved. Press Save to try again.")).toBeVisible();
  await click("Save");
  await expect.poll(async () => (await company(secret)).map((e) => e.title), atCloud).toEqual(["Eye check with Dr. Patel", "Joan’s birthday", "Doctor’s appointment"]);
  await expect.element(page.getByText("Saved to your calendar", { exact: true })).toBeVisible();
  await expect.element(ringed("Doctor’s appointment", "Done")).toBeVisible();
  const [stored] = (await run(selectedGmailCalendar)).entries.filter((e) => e.committed.title === entry.details.title && e.phase === "Saved");
  expect(stored?.identity.occurrenceId).toBe((await company(secret)).find((e) => e.title === entry.details.title)?.externalId);
  expect(stored?.identity.occurrenceId).not.toBe(entry.identity.occurrenceId);
  await act(() => userEvent.click(row("Doctor’s appointment", "Gmail")));
  await expect.element(page.getByText("From the clinic’s email · Visit form attached")).toBeVisible();
  await click("Back to Calendar");
  // spec/app/calendar.md, "Creation binds a unique occurrence and editing changes only its draft"
  await expect.element(marked("Doctor’s appointment", "Gmail")).toBeVisible();

  // spec/app/agentActions.md, "Grace opens a setting, and points only at what is on the screen"
  await click("Ask Grace");
  await expect.element(page.getByRole("button", { name: "Collapse", exact: true })).toBeVisible();
  await click("Collapse");
  await say("Which one is my eye check?", "This one is your eye check.", [{ kind: "guide", target: `event:1:${eye}`, emphasis: "instruction", title: "Your eye check" }]);
  await expect.element(ringed("Eye check with Dr\\. Patel", "Your eye check")).toBeVisible();
  await click("Close this tip");
  await expect.element(page.getByRole("group", { name: "Your eye check" })).not.toBeInTheDocument();
  // spec/app/agentActions.md, "Grace only asks about a calendar that shows, with a question that calendar would take"
  await say("Make my eye check every week.", "Let me see.", [{ kind: "proposeChange", entry: `event:1:${eye}`, repeat: "Weekly" }]);
  expect((await run(Effect.flatMap(Effect.service(Proposal), (p) => p.get()))).ask.tag).toBe("NoAsk");
  await expect.element(row("Eye check with Dr\\. Patel", "Not added yet")).not.toBeInTheDocument();
  await say("Why not?", "Only appointments on this tablet can repeat.", []);
  expect(await toldGrace(secret)).toContain("proposeChange was not done: only appointments kept On this tablet can repeat or stop repeating");
  expect(await toldGrace(secret)).toContain("Only appointments On this tablet can repeat");
  await click("Close Grace");

  const original = (await run(selectedGmailCalendar)).entries.find((e) => e.identity.sourceRef === entry.identity.sourceRef && e.phase === "Saved");
  if (!original) throw new Error("The added appointment has no saved source");
  expect(original.identity.sourceAccount).toBe(1);
  await click("Close Calendar");
  const events = new URL("/api/v1/eliza/google/calendar/events", cloud);
  const headers = { authorization: `Bearer ${secret}`, "content-type": "application/json" };
  const removed = await atCompany(secret, original.identity.occurrenceId, { method: "DELETE" });
  expect(removed.ok).toBe(true);
  const created = await fetch(events, { method: "POST", headers: { ...headers, "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({
    title: entry.details.title, location: "West clinic", startAt: new Date(startAt).toISOString(),
    endAt: new Date(startAt + hour).toISOString(), timeZone: gmailView.timezone,
  }) });
  expect(created.status).toBe(201);
  const { event: replacement } = await created.json() as { event: { externalId: string } };
  expect(replacement.externalId).not.toBe(original.identity.occurrenceId);
  await toEyeWeek();
  await expect.poll(async () => (await run(selectedGmailCalendar)).entries.some((e) => e.identity.occurrenceId === replacement.externalId && e.phase === "Saved"), atCloud).toBe(true);
  await expect.element(ringed("Doctor’s appointment", "Done")).not.toBeInTheDocument();
  await expect.element(page.getByRole("heading", { name: "Doctor’s appointment", exact: true })).not.toBeInTheDocument();
  await act(() => userEvent.click(row("Doctor’s appointment", "Gmail")));
  await expect.element(page.getByText("West clinic")).toBeVisible();
  await expect.element(page.getByText("No reminder")).toBeVisible();
  await expect.element(page.getByText("Dr. Patel", { exact: true })).not.toBeInTheDocument();
  const selected = await run(selectedGmailCalendar);
  expect(selected.entries.find((e) => e.identity.occurrenceId === selected.selectedId)?.identity).toMatchObject({
    occurrenceId: replacement.externalId, sourceRef: "", sourceAccount: 0,
  });

  const openedProvider = vi.spyOn(window, "open");
  onTestFinished(() => { openedProvider.mockRestore(); });
  await click("Close Calendar");
  await switchAccountUse(false, "Email");
  await Effect.runPromise(Effect.provide(expire(cloud, secret, gmail), client));
  await tapHomeCalendar();
  await click("Close Calendar");
  const signInBanner = page.getByRole("status").filter({ hasText: "Gmail needs you to sign in" });
  await expect.element(signInBanner, atCloud).toBeVisible();
  // spec/app/calendars.md, "Home’s calendar card says who needs to sign in, Last updated only while it can’t update, and otherwise what is planned"
  await expect.element(homeCalendarLauncher()).toHaveAccessibleName(/^Calendar Gmail needs you to sign in/);
  await expect.element(eyePreview).toBeVisible();
  await switchAccountUse(false);
  await expect.element(signInBanner).not.toBeInTheDocument();
  await switchAccountUse(true);
  await act(() => userEvent.click(signInBanner.getByRole("button", { name: "Sign in", exact: true })));
  const pendingSignIn = page.getByRole("dialog", { name: "Gmail sign-in page" });
  await expect.element(pendingSignIn).toBeVisible();
  await expect.poll(() => openedProvider.mock.calls.length, atCloud).toBe(1);
  await act(() => commands.googleConsent(String(openedProvider.mock.calls[0][0]), gmail));
  await expect.element(pendingSignIn).not.toBeInTheDocument();
  await expect.element(page.getByRole("switch", { name: "Email", exact: true })).not.toBeChecked();
  await click("Close Settings");
  await expect.element(homeCalendarLauncher(), atCloud).toHaveAccessibleName(/^Calendar (Today|Nothing today)$/);
  await expect.element(signInBanner).not.toBeInTheDocument();
}, journey);

const edit = async (title: string, repeats: string) => {
  await click("Edit");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), title));
  await act(() => userEvent.click(page.getByRole("radio", { name: repeats })));
  await click("Save");
};
const selectedDay = (n: number) => page.getByRole("heading", { name: new Date(midnight(n)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) });
const dated = (n: number) => page.getByText(`${new Date(midnight(n)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · 10 am to 11 am`);
const opensOn = async (title: string, n: number) => {
  await act(() => userEvent.click(row(title).first()));
  await expect.element(dated(n)).toBeVisible();
  await click("Back to Calendar");
};

it('Ask Grace to add to my calendar from Home (spec/app/calendars.md, "Home’s calendar card says who needs to sign in, Last updated only while it can’t update, and otherwise what is planned")', async () => {
  const { card, run } = await start({ down: true });
  const offer = card.getByRole("button", { name: "Ask Grace to add to your calendar." });
  await expect.element(homeCalendarLauncher()).toHaveAccessibleName("Calendar Nothing planned");
  await act(() => userEvent.click(offer));
  await expect.element(page.getByRole("region", { name: "Grace" })).toBeVisible();
  expect((await run(Effect.flatMap(Effect.service(Workspaces), (w) => w.get()))).device.surface).toBe("Home");
});

it('Add, change and delete on the tablet (spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event")', async () => {
  const { eyeDay, toEyeWeek, run, agree, ask, proposal } = await start();
  const tablet = () => run(Effect.flatMap(builtInCalendar, (c) => c.get()));
  await toEyeWeek();

  // spec/app/calendars.md, "Calendar turns to the day of Grace’s question and of what was just added, but never past an edit"; spec/app/calendarView.md, "The form opens its Day or its Time list, one at a time"
  await click("Add");
  await click("Change Day");
  await expect.element(page.getByRole("button", { name: longDate(eyeDay), exact: true })).toBeVisible();
  await click("Change Time");
  await expect.element(page.getByRole("button", { name: longDate(eyeDay), exact: true })).not.toBeInTheDocument();
  await click("10 am");
  const lead = await tablet();
  const hairAt = midnight(eyeDay + 14) + 9 * hour;
  await ask({ tag: "AddAsk", target: 0, review: {
    entry: {
      identity: { owner: lead.owner, calendarId: lead.calendarId, occurrenceId: "grace-hair", sourceRef: "", sourceAccount: 0, kind: "Appointment", billRef: "", billOrigin: "", billAccount: "" },
      details: {
        title: "Hair appointment", location: "", participant: "", notes: "", startAt: hairAt, endAt: hairAt + hour, timezone: lead.timezone, allDay: false,
        seriesId: "", recurrence: "Once", reminderEnabled: false, leadTime: 0, important: false, reminder: noReminder,
      },
    },
    calendarGeneration: lead.generation, displayTimezone: lead.timezone,
  } });
  await expect.element(page.getByRole("textbox", { name: "What" })).toBeVisible();
  await click("Back to Calendar");
  await expect.element(page.getByRole("button", { name: tile(eyeDay + 14) })).toHaveAttribute("aria-pressed", "true");
  await expect.element(row("Hair appointment", "Not added yet · Grace is asking you")).toBeVisible();
  await proposal({ type: "withdraw", interruption: "Cancellation" }, "Host");
  await expect.element(row("Hair appointment")).not.toBeInTheDocument();
  await click("Previous week");
  await click("Previous week");
  await act(() => userEvent.click(page.getByRole("button", { name: tile(eyeDay) })));

  // spec/app/calendarView.md, "Owned occurrence actions preserve one identity and one reminder lifecycle"
  await click("Add");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Lunch with Joan"));
  await click("Back to Calendar");
  await expect.element(selectedDay(eyeDay)).toBeVisible();
  await expect.element(row("Lunch with Joan")).not.toBeInTheDocument();
  expect((await tablet()).entries.filter((c) => c.hasSaved)).toEqual([]);

  // spec/app/calendarView.md, "Saving a repeating event updates its whole series through the same form"; spec/app/calendars.md, "Grace is told what changed in a calendar, and being told authorizes nothing"
  await click("Add");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Bridge club"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Every week" })));
  // spec/app/calendar.md, "Creation binds a unique occurrence and editing changes only its draft"
  await act(() => userEvent.click(page.getByRole("switch", { name: "Important" })));
  await click("Save");
  await expect.element(page.getByText("Saved to your calendar")).toBeVisible();
  await expect.element(marked("Bridge club", "On this tablet").first()).toBeVisible();
  await expect.element(ringed("Bridge club", "Done").first()).toBeVisible();
  await click("Next week");
  await expect.element(page.getByRole("button", { name: tile(eyeDay + 7, "\\s*has plans") })).toBeVisible();
  await expect.element(marked("Bridge club", "On this tablet").first()).toBeVisible();
  await click("Add");
  await click("Change Day");
  await picked(longDate(eyeDay + 7));
  await click("Back to Calendar");

  await act(() => userEvent.click(row("Bridge club").first()));
  await edit("Bridge night", "Every week");
  // spec/app/calendars.md, "Calendar turns to the day of Grace’s question and of what was just added, but never past an edit"
  await expect.element(dated(eyeDay)).toBeVisible();
  await click("Back to Calendar");
  await click("Previous week");
  await opensOn("Bridge night", eyeDay);

  // spec/app/calendarView.md, "Saving a repeating event updates its whole series through the same form"; spec/app/proposal.md, "An agreed question stays exactly as agreed until the calendar answers"
  const tabletView = await tablet();
  // spec/app/calendar.md, "Story: Keep repeating entries distinct"
  const second = tabletView.entries.find((c) => c.committed.title === "Bridge night" && c.identity.occurrenceId.endsWith("@1"));
  if (second === undefined) throw new Error("the second Bridge night is not on the tablet");
  const details = { ...second.committed, location: "The club house" };
  await agree({ tag: "ChangeAsk", target: 0, review: { id: second.identity.occurrenceId, details, committedRevision: second.revision, calendarGeneration: tabletView.generation } });
  await expect.element(page.getByText("The club house")).toBeVisible();
  await click("Back to Calendar");
  await opensOn("Bridge night", eyeDay);
  await click("Next week");
  await opensOn("Bridge night", eyeDay + 7);
  await click("Previous week");

  // spec/app/calendarView.md, "The deletion question binds its selected occurrence and explicit scope"
  await click("Next week");
  await act(() => userEvent.click(row("Bridge night").first()));
  await click("Delete");
  await click("Delete only this one");
  await expect.element(page.getByRole("button", { name: tile(eyeDay + 7, "") })).toBeVisible();
  await click("Next week");
  await act(() => userEvent.click(row("Bridge night").first()));
  const retainedId = (await tablet()).selectedId;
  await edit("Bridge night", "Never");
  await expect.poll(async () => (await tablet()).entries.filter((entry) => entry.phase === "Saved" && entry.committed.title === "Bridge night").map((entry) => entry.identity.occurrenceId)).toEqual([retainedId]);
  await expect.element(page.getByText("Doesn’t repeat")).toBeVisible();
  const bridgeNights = async () => (await tablet()).entries.filter((entry) => entry.phase === "Saved" && entry.committed.title === "Bridge night");
  const stoppedAt = dayOf((await bridgeNights())[0].committed.startAt);
  await edit("Bridge night", "Every week");
  await expect.poll(async () => (await bridgeNights()).map((entry) => dayOf(entry.committed.startAt)).sort((a, b) => a - b).slice(0, 4)).toEqual([0, 7, 14, 21].map((later) => stoppedAt + later));
  expect((await tablet()).entries.find((entry) => entry.identity.occurrenceId === second.identity.occurrenceId)?.phase).toBe("Deleted");
  await edit("Bridge night", "Never");
  await expect.poll(async () => (await bridgeNights()).map((entry) => entry.identity.occurrenceId)).toEqual([retainedId]);
  await click("Back to Calendar");
  await click("Previous week");
  await click("Previous week");
  await expect.poll(() => row("Bridge night").elements().length).toBe(1);
  await act(() => userEvent.click(row("Bridge night").first()));
  await click("Delete");
  await click("Keep it");
  await expect.element(page.getByRole("button", { name: "Delete it" })).not.toBeInTheDocument();
  await click("Back to Calendar");
  await expect.element(row("Bridge night")).toBeVisible();
  await act(() => userEvent.click(row("Bridge night").first()));
  await click("Delete");
  await click("Delete it");
  await expect.element(page.getByText("Deleted Bridge night")).toBeVisible();
  await expect.element(row("Bridge night")).not.toBeInTheDocument();

  await click("Today");
  await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
  const { owner, calendarId, timezone, window } = await tablet();
  const firstDay = dayOf(window.fromTime);
  const seriesId = "tablet-standing-visit";
  const startAt = midnight(firstDay - 1 - 1001 * 7) + 10 * hour;
  const incoming = save(approveSave(create(newEntry, {
    owner, calendarId, occurrenceId: seriesId, sourceRef: "", sourceAccount: 0,
    kind: "Appointment", billRef: "", billOrigin: "", billAccount: "",
  }, {
    title: "Standing visit", location: "", participant: "", notes: "", startAt, endAt: startAt + 2 * day,
    timezone, allDay: false, seriesId, recurrence: "Weekly", reminderEnabled: false, leadTime: 0, important: false, reminder: noReminder,
  }, "CalendarUser"), 1, "CalendarUser"), 1, true, "CalendarStore");
  await run(Effect.flatMap(builtInCalendar, (calendar) => calendar.send({
    type: "publishOccurrence", incoming, seriesVersion: 0, scheduleVerified: true,
  }, sentBy("ViewStore"))));
  await act(() => userEvent.click(page.getByRole("button", { name: tile(firstDay) })));
  await act(() => userEvent.click(row("Standing visit", "On this tablet").first()));
  const firstOccurrence = `${seriesId}@1001`;
  await expect.poll(async () => {
    const view = await tablet();
    const selected = view.entries.find((entry) => entry.identity.occurrenceId === view.selectedId);
    return [view.selectedId, dayOf(selected?.committed.startAt ?? 0), (selected?.committed.endAt ?? 0) > midnight(firstDay)];
  }).toEqual([firstOccurrence, firstDay - 1, true]);
  await click("Delete");
  await click("Delete only this one");
  await expect.poll(async () => (await tablet()).entries.find((entry) => entry.identity.occurrenceId === firstOccurrence)?.phase).toBe("Deleted");
  await click("Next week");
  await act(() => userEvent.click(page.getByRole("button", { name: tile(firstDay + 7) })));
  await act(() => userEvent.click(row("Standing visit", "On this tablet").first()));
  await expect.poll(async () => (await tablet()).selectedId).toBe(`${seriesId}@1002`);
  await click("Back to Calendar");
  await click("Previous week");
  expect((await tablet()).entries.some((entry) => entry.identity.occurrenceId === firstOccurrence && entry.phase !== "Deleted")).toBe(false);
}, journey);

// spec/app/calendarView.md, "An email account's calendar is asked to keep only what its company keeps"
// spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"
it("A direct Google feed without advertised override support keeps a reminder on the tablet", async () => {
  const { secret, eye, toEyeWeek, run } = await start();
  await toEyeWeek();
  await act(() => userEvent.click(row("Eye check with Dr\\. Patel", "Gmail")));
  const original = (await company(secret)).find((event) => event.externalId === eye);
  expect(original).toBeDefined();
  const denied = await atCompany(secret, eye, { method: "PATCH", body: { reminders: { useDefault: false, overrides: [] } } });
  expect(denied.status).toBe(400);
  expect((await company(secret)).find((event) => event.externalId === eye)).toEqual(original);
  await click("Edit");
  await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
  await click("Save");
  await expect.element(page.getByText("Reminder 1 hour before")).toBeVisible();
  await click("Close Calendar");
  expect((await atCompany(secret, eye, { method: "PATCH", body: { title: "Eye check in room 2" } })).ok).toBe(true);
  await toEyeWeek();
  await act(() => userEvent.click(row("Eye check in room 2", "Gmail")));
  await expect.element(page.getByText("Reminder 1 hour before")).toBeVisible();
  const item = (await run(selectedGmailCalendar)).entries.find((entry) => entry.identity.occurrenceId === eye);
  expect(item?.committed).toMatchObject({ reminderEnabled: true, leadTime: hour });
  expect((await company(secret)).find((event) => event.externalId === eye)?.reminders).toEqual(original?.reminders);
}, journey);

it('Change and delete an appointment from email (spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event")', async () => {
  const { secret, eye, eyeAt: scheduled, eyeDay, toEyeWeek, run } = await start({ overrides: true });
  const eyeAt = scheduled + 7 * 60_000 + 12_345;
  const shifted = await atCompany(secret, eye, { method: "PATCH", body: { startAt: new Date(eyeAt).toISOString(), endAt: new Date(eyeAt + hour / 2).toISOString() } });
  expect(shifted.ok).toBe(true);
  const titles = async () => (await held(secret)).map((e) => e.title);
  await toEyeWeek();
  // spec/app/calendarView.md, "Owned occurrence actions preserve one identity and one reminder lifecycle"
  await act(() => userEvent.click(row("Eye check with Dr\\. Patel")));
  // spec/app/calendar.md, "Creation binds a unique occurrence and editing changes only its draft"
  await click("Edit");
  await click("Change Time");
  await picked(timeLabel(eyeAt));
  await click(timeLabel(eyeAt));
  await click("Change Day");
  await picked(longDate(eyeDay));
  await click(longDate(eyeDay));
  expect((await run(selectedGmailCalendar)).entries.find((e) => e.identity.occurrenceId === eye)?.draft.startAt).toBe(eyeAt);
  await click("Back to Calendar");
  // spec/app/calendarView.md, "An email account's calendar is asked to keep only what its company keeps"
  await click("Edit");
  await expect.element(page.getByRole("radio", { name: "Every week" })).not.toBeInTheDocument();
  await click("Back to Calendar");
  // spec/app/calendarView.md, "A change at the company names the revision it read and never overwrites a newer one"
  const newer = "Gmail has a newer version of this appointment, so the tablet didn’t change it. This is how it is now.";
  const unversioned = async () => {
    const remembered = await run(selectedGmailCalendar);
    localStorage.setItem("calendar/1", JSON.stringify({
      ...remembered,
      entries: remembered.entries.map((entry) => entry.identity.occurrenceId === eye ? { ...entry, version: "" } : entry),
    }));
  };
  await unversioned();
  await edit("Eye check before the tablet has a revision", "Never");
  await expect.element(page.getByText("Doesn’t repeat")).toBeVisible();
  await expect.poll(titles, atCloud).toEqual(["Eye check before the tablet has a revision"]);
  await expect.element(page.getByText(newer)).not.toBeInTheDocument();
  await edit("Eye check at Riverside", "Never");
  await expect.element(page.getByText("Doesn’t repeat")).toBeVisible();
  await expect.poll(() => held(secret), atCloud).toEqual([{ title: "Eye check at Riverside", startAt: eyeAt }]);
  // spec/app/calendars.md, "Story: See every calendar together and know where each appointment lives"
  await click("Edit");
  await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
  await click("Save");
  await expect.poll(async () => (await company(secret)).find((event) => event.externalId === eye)?.reminders, atCloud)
    .toEqual({ useDefault: false, overrides: [{ method: "popup", minutes: 60 }] });
  await expect.element(page.getByText("Reminder 1 hour before")).toBeVisible();
  await click("Close Calendar");
  const changed = await atCompany(secret, eye, { method: "PATCH", body: { reminders: { useDefault: false, overrides: [] } } });
  expect(changed.ok).toBe(true);
  await toEyeWeek();
  await expect.poll(async () => (await run(selectedGmailCalendar)).entries.find((item) => item.identity.occurrenceId === eye)?.committed.reminderEnabled, atCloud).toBe(false);
  await act(() => userEvent.click(row("Eye check at Riverside", "Gmail")));
  await expect.element(page.getByText("No reminder")).toBeVisible();
  expect((await atCompany(secret, eye, { method: "PATCH", body: { title: "Eye check in room 4" } })).ok).toBe(true);
  await edit("Eye check at the front desk", "Never");
  await expect.element(page.getByText(newer)).toBeVisible();
  await expect.element(page.getByRole("heading", { name: "Eye check in room 4" })).toBeVisible();
  expect(await titles()).toEqual(["Eye check in room 4"]);
  await click("Back to Calendar");
  await click("Next week");
  await expect.element(row("Eye check in room 4")).not.toBeInTheDocument();
  await click("Previous week");
  await act(() => userEvent.click(row("Eye check in room 4", "Gmail")));
  await expect.element(page.getByText(newer)).not.toBeInTheDocument();
  expect((await atCompany(secret, eye, { method: "PATCH", body: { title: "Eye check in room 5" } })).ok).toBe(true);
  await click("Delete");
  await click("Delete it");
  await expect.element(page.getByText(newer)).toBeVisible();
  await expect.element(page.getByRole("heading", { name: "Eye check in room 5" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Delete it" })).not.toBeInTheDocument();
  expect(await titles()).toEqual(["Eye check in room 5"]);
  await unversioned();
  await click("Delete");
  await click("Delete it");
  await expect.element(row("Eye check in room 5")).not.toBeInTheDocument();
  await expect.poll(titles, atCloud).toEqual([]);

  await click("Today");
  await act(() => userEvent.click(row("Joan’s birthday")));
  const birthday = async () => (await run(selectedGmailCalendar)).entries.find((entry) => entry.identity.occurrenceId === "birthday")?.committed;
  const before = await birthday();
  expect(before?.allDay).toBe(true);
  expect((await atCompany(secret, "birthday", { method: "PATCH", body: { location: "Garden room" } })).ok).toBe(true);
  await edit("Birthday at the library", "Never");
  await expect.element(page.getByText(newer)).toBeVisible();
  await expect.element(page.getByRole("heading", { name: "Joan’s birthday" })).toBeVisible();
  await expect.element(page.getByText("Garden room")).toBeVisible();
  expect(await birthday()).toEqual({ ...before, location: "Garden room" });
}, journey);

it('Delete one occurrence, then its series (spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event")', async () => {
  const { secret, eyeDay, toEyeWeek, run } = await start();
  // spec/app/calendarView.md, "Saving a repeating event updates its whole series through the same form"; spec/app/calendar.md, "Story: Add and correct an appointment or bill reminder"
  const gmailView = await run(selectedGmailCalendar);
  const physioAt = midnight(eyeDay) + 14 * hour;
  const created = await fetch(new URL("/api/v1/eliza/google/calendar/events", cloud), {
    method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({
      title: "Physio", location: "Riverside Clinic", startAt: new Date(physioAt).toISOString(), endAt: new Date(physioAt + hour).toISOString(), timeZone: gmailView.timezone,
      recurrence: ["RRULE:FREQ=WEEKLY"], reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
    }),
  });
  expect(created.status).toBe(201);
  const { event: physio } = await created.json() as { event: { externalId: string } };
  const physios = async () => (await company(secret)).filter((e) => e.externalId === physio.externalId) as { title: string; cancelled?: string[] }[];
  await toEyeWeek();
  await act(() => userEvent.click(row("Physio", "Gmail").first()));
  await expect.element(page.getByText("Repeats every week")).toBeVisible();
  await expect.element(page.getByText("Reminder 30 minutes before")).toBeVisible();

  // spec/app/calendarView.md, "An email account's calendar is asked to keep only what its company keeps"
  await click("Edit");
  await expect.element(page.getByRole("radio", { name: "Never" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("radio", { name: "30 minutes before" })).toHaveAttribute("aria-checked", "true");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Physio with Sam"));
  await click("Save");
  await expect.element(page.getByText("Reminder 30 minutes before")).toBeVisible();
  await expect.element(page.getByText("Repeats every week")).toBeVisible();
  await expect.poll(async () => (await physios()).map((e) => e.title), atCloud).toEqual(["Physio with Sam"]);
  await click("Back to Calendar");

  // spec/app/calendarView.md, "The deletion question binds its selected occurrence and explicit scope"
  await click("Next week");
  await act(() => userEvent.click(row("Physio with Sam", "Gmail").first()));
  await expect.element(page.getByText(`${new Date(midnight(eyeDay + 7)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · 2 pm to 3 pm`)).toBeVisible();
  await click("Delete");
  await click("Delete only this one");
  await expect.element(page.getByRole("button", { name: tile(eyeDay + 7, "") })).toBeVisible();
  await expect.element(page.getByText(/has a newer version/)).not.toBeInTheDocument();
  // spec/app/calendar.md, "Story: Keep repeating entries distinct"
  const nextWeek = new Date(physioAt + 7 * day).toISOString().replace(/[-:]|\.\d+/g, "");
  await expect.poll(async () => (await physios()).map((e) => e.cancelled), atCloud).toEqual([[`${physio.externalId}_${nextWeek}`]]);
  await click("Previous week");
  await expect.element(row("Physio with Sam", "Gmail").first()).toBeVisible();
  // spec/app/calendarView.md, "A repeating appointment renamed at the company stays one repeating appointment"
  expect((await atCompany(secret, physio.externalId, { method: "PATCH", body: { title: "Physio in the pool" } })).ok).toBe(true);
  await click("Close Calendar");
  await toEyeWeek();
  await click("Next week");
  await click("Next week");
  await act(() => userEvent.click(row("Physio in the pool", "Gmail").first()));
  await expect.element(page.getByText("Repeats every week")).toBeVisible();
  await click("Delete");
  await click("Delete every one");
  await expect.element(row("Physio in the pool")).not.toBeInTheDocument();
  await expect.poll(physios, atCloud).toEqual([]);
  await click("Previous week");
  await click("Previous week");
  await expect.element(row("Physio in the pool")).not.toBeInTheDocument();

  // spec/app/calendarView.md, "An email account's calendar is asked to keep only what its company keeps"
  const zone = "America/New_York";
  const dateThere = (at: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(at);
  const wall = (at: number) => `${new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(at)} ${new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at)}`;
  const tenThere = (at: number) => { const ten = Date.parse(`${dateThere(at)}T10:00:00Z`); return ten - offsetAt(ten - offsetAt(ten, zone), zone); };
  let changedAt = eyeDay * day;
  while (offsetAt(changedAt - day, zone) === offsetAt(changedAt, zone)) changedAt -= day;
  const choirAt = tenThere(changedAt - 2 * day);
  const choirCreated = await fetch(new URL("/api/v1/eliza/google/calendar/events", cloud), {
    method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ title: "Choir", location: "", startAt: new Date(choirAt).toISOString(), endAt: new Date(choirAt + hour).toISOString(), timeZone: zone, recurrence: ["RRULE:FREQ=WEEKLY"] }),
  });
  expect(choirCreated.status).toBe(201);
  const { event: choir } = await choirCreated.json() as { event: { externalId: string } };
  const choirs = async () => (await run(selectedGmailCalendar)).entries
    .filter((e) => e.phase === "Saved" && e.committed.seriesId === choir.externalId && e.committed.startAt > Date.now() && e.committed.startAt < Date.now() + 28 * day)
    .map((e) => wall(e.committed.startAt));
  await click("Close Calendar");
  await toEyeWeek();
  const choirDay = Array.from({ length: 7 }, (_, i) => mondayOf(eyeDay) + i).find((n) => new Date(midnight(n)).getDay() === new Date(choirAt).getDay()) ?? eyeDay;
  await act(() => userEvent.click(page.getByRole("button", { name: tile(choirDay) })));
  await act(() => userEvent.click(row("Choir", "Gmail").first()));
  await expect.element(page.getByText("Repeats every week")).toBeVisible();
  await expect.poll(async () => new Set(await choirs())).toEqual(new Set([wall(choirAt)]));
  await click("Edit");
  const anchored = (await run(selectedGmailCalendar)).entries.find((e) => e.phase === "Editing")?.draft.startAt ?? 0;
  let movedTo = dayOf(anchored) + 2;
  while (movedTo < dayOf(Date.now())) movedTo += 7;
  await click("Change Day");
  await click(dayChoice(movedTo));
  await click("Save");
  const expected = wall(tenThere(midnight(movedTo) + 12 * hour));
  await expect.poll(async () => wall(Date.parse((await company(secret)).find((e) => e.externalId === choir.externalId)?.startAt ?? "")), atCloud).toBe(expected);
  await click("Close Calendar");
  await toEyeWeek();
  await expect.poll(async () => new Set(await choirs()), atCloud).toEqual(new Set([expected]));
}, journey);

it('See a due reminder (spec/app/calendarView.md, "Story: See a due reminder and open its event")', async () => {
  // spec/app/notices.md, "Story: See what is waiting on me"
  const today = dayOf(Date.now());
  const now = midnight(today) + 6 * hour;
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const { card, run } = await start({ clockAt: now });
  const reach = mockNetworkReach();
  // spec/app/calendarView.md, "A shown reminder appears on Home or as a notice and See details opens its event"; spec/app/calendars.md, "Home and the sleep screen show the next saved appointments"
  const addToday = async (title: string, time: string) => {
    await click("Add");
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), title));
    await click("Change Day");
    await click(dayChoice(today));
    await click("Change Time");
    await click(time);
    await act(() => userEvent.click(page.getByRole("radio", { name: "Day before" })));
    await click("Save");
    await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect.element(row(title, "On this tablet")).toBeVisible();
  };
  const reminded = (title: string) => page.getByRole("status").filter({ hasText: title });
  const expireToast = (offer: Offer) => run(TestClock.adjust(lifetimeMs(offer)));
  await tapHomeCalendar();
  await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await addToday("Pill pickup", "7 am");
  await expireToast("NoOffer");
  await addToday("Tea with Joan", "8 am");
  await click("Close Calendar");
  await expireToast("NoOffer");
  await expect.element(reminded("2 appointments coming up")).toBeVisible();
  await expect.element(reminded("First: Pill pickup")).toBeVisible();
  await expect.element(homeCalendarLauncher()).toHaveAccessibleName("Calendar Today");
  // spec/app/notices.md, "Story: Hear about an appointment wherever I am"
  const due = () => run(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (x) => x.reminders)));
  const beforeClose = await due();
  expect(beforeClose).toHaveLength(2);
  // spec/app/notices.md, "One waiting notice shows, for the first cause in Camilla's order, then what waits on her answer"
  const goOffline = async () => {
    await reach(false);
    await expect.poll(async () => {
      await run(TestClock.adjust("1 second"));
      return run(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (state) => state.online)));
    }).toBe(false);
  };
  await goOffline();
  await expect.element(reminded("2 appointments coming up")).toBeVisible();
  await expect.element(page.getByText("No internet right now")).not.toBeInTheDocument();
  // spec/app/notices.md, "Coming back online is told once, in a notice"
  await reach(true);
  await expect.poll(() => run(Effect.flatMap(Effect.service(Notices), (n) => Effect.map(n.get(), (state) => state.online)))).toBe(true);
  const reconnected = page.getByRole("status").filter({ hasText: "Back online" });
  await expect.element(reconnected).not.toBeInTheDocument();
  await expireToast("NoOffer");
  await expect.element(reminded("2 appointments coming up")).toBeVisible();
  await act(() => userEvent.click(reminded("2 appointments coming up").getByRole("button", { name: "Close" })));
  expect(await due()).toEqual(beforeClose);
  await expect.element(reminded("2 appointments coming up")).not.toBeInTheDocument();
  await expect.element(reconnected).not.toBeInTheDocument();
  await goOffline();
  await expect.element(page.getByRole("status").filter({ hasText: "No internet right now" })).toBeVisible();
  await reach(true);
  await expect.element(reconnected).toBeVisible();
  await expireToast("NoOffer");
  await expect.element(reconnected).not.toBeInTheDocument();
  await tapHomeCalendar();
  await act(() => userEvent.click(row("Tea with Joan", "On this tablet")));
  await expect.element(page.getByText(/8 am to 9 am/)).toBeVisible();
  await expect.element(page.getByText(/^Reminder day before/)).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Snooze", exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Dismiss", exact: true })).not.toBeInTheDocument();
  await click("Back to Calendar");
  await click("Close Calendar");
  await expect.element(page.getByRole("button", { name: "See details" })).not.toBeInTheDocument();
  // spec/app/calendar.md, "Time only makes an enabled reminder eligible and never executes the task"
  expect(await due()).toEqual(beforeClose);
  await run(Effect.flatMap(Effect.service(NoticeHost), (host) => host.reply(Reply.Dismiss({ reminder: beforeClose[0] }))));
  await expect.poll(due).toEqual([beforeClose[1]]);
  await run(TestClock.adjust("50 minutes"));
  await tapHomeCalendar();
  await click("Close Calendar");
  await click("See details");
  await expect.element(page.getByText(/7 am to 8 am/)).toBeVisible();
  await click("Back to Calendar");
  await click("Close Calendar");
  await expect.element(page.getByRole("button", { name: "See details" })).not.toBeInTheDocument();
  await expect.element(reminded("Pill pickup")).not.toBeInTheDocument();
  // spec/app/calendars.md, "Home’s calendar card says who needs to sign in, Last updated only while it can’t update, and otherwise what is planned"
  await tapHomeCalendar();
  vi.setSystemTime(midnight(today) + 10 * hour);
  await click("Close Calendar");
  await expect.element(homeCalendarLauncher()).toHaveAccessibleName("Calendar Nothing today");
  await expect.element(card.getByRole("button", { name: /Joan’s birthday/ })).toBeVisible();
  // spec/app/calendar.md, "Story: See a reminder and choose what to do"
  await tapHomeCalendar();
  await addToday("Haircut", "11 am");
  await click("Close Calendar");
  await expireToast("NoOffer");
  await expect.element(reminded("Haircut")).toBeVisible();
  expect(await due()).toHaveLength(3);
  await run(TestClock.adjust("5 hours"));
  await expect.element(reminded("Haircut")).toBeVisible();
  expect(await due()).toHaveLength(1);
  await run(TestClock.adjust("20 minutes"));
  await expect.element(reminded("Haircut")).not.toBeInTheDocument();
  expect(await due()).toEqual([]);
}, journey);

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/calendars.md, "Story: See today's reminders at a glance on Home"; spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"
it("A one-time reminder belongs to its day and wakes with Reminders closed, without writing to Google", async () => {
  const today = dayOf(Date.now());
  const now = instant(today, 8 * 60);
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const { secret, run, switchAccountUse } = await start({ clockAt: now });
  const before = await company(secret);
  await switchAccountUse(false);
  await click("Page 2");
  await click(/^Reminders\b/);
  await expect.element(page.getByRole("region", { name: "Reminders", exact: true })).toBeVisible();
  await click("Add");
  await act(() => userEvent.fill(page.getByLabelText("What"), "Water the orchids"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Once" })));
  await act(() => userEvent.fill(page.getByLabelText("Time", { exact: true }), "08:01"));
  await click("Save reminder");
  const upcoming = page.getByRole("region", { name: "Today", exact: true });
  await expect.element(upcoming.getByRole("button", { name: "Water the orchids Once at 08:01", exact: true })).toBeVisible();
  expect(upcoming.element().textContent.match(/08:01/g)).toHaveLength(1);
  await click("Close Reminders");
  await click("Page 1");
  await tapHomeCalendar();
  const summary = page.getByRole("button", { name: /^Reminders\b/ });
  await expect.element(summary).toHaveAttribute("data-story", 'spec/app/calendars.md, "Story: See today\'s reminders at a glance on Home"');
  await expect.element(summary).toHaveAttribute("data-quint", "reminderRow");
  await expect.element(summary).toHaveTextContent("Reminders 0 of 1 done · Next: Water the orchids at 8:01 am");
  await click("Next week");
  await expect.element(summary).not.toBeInTheDocument();
  await click("Today");
  await expect.element(summary).toBeVisible();
  await click("Close Calendar");
  const due = page.getByRole("dialog", { name: "Water the orchids" });
  await expect.element(due).not.toBeInTheDocument();
  await run(TestClock.adjust("1 minute"));
  await expect.element(due).toBeVisible();
  const later = due.getByRole("button", { name: "Later" });
  await expect.element(later).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: See a reminder and choose what to do"');
  await expect.element(later).toHaveAttribute("data-quint", "snooze");
  await act(() => userEvent.click(later));
  await run(TestClock.adjust("14 minutes"));
  await expect.element(due).not.toBeInTheDocument();
  await run(TestClock.adjust("1 minute"));
  await expect.element(due).toBeVisible();
  const done = due.getByRole("button", { name: "I did it" });
  await expect.element(done).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"');
  await expect.element(done).toHaveAttribute("data-quint", "markDone");
  await act(() => userEvent.click(done));
  await expect.element(due).not.toBeInTheDocument();
  await switchAccountUse(true);
  await tapHomeCalendar();
  await expect.element(summary).toHaveTextContent("Reminders All done");
  expect(await company(secret)).toEqual(before);
}, journey);

function localReminderClock(minute = 8 * 60) {
  const today = dayOf(Date.now());
  const now = instant(today, minute);
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const open = (at = now) => ManagedRuntime.make(application(undefined).pipe(
    Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(at)).pipe(Layer.provideMerge(TestClock.layer()))),
  ));
  return { open, now };
}

// spec/app/calendars.md, "A reminder Grace is asking about shows in Today as not added yet, and counts for nothing until it is saved"; spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
it("Grace offers a dated reminder for review and keeps only a confirmed weekday plan", async () => {
  const { open, now } = localReminderClock();
  const runtime = open();
  const view = tabletView(runtime);
  onTestFinished(view.dispose);
  await view.render();
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const ask = async (fields: Record<string, unknown>) => {
    const { actions } = Schema.decodeUnknownSync(GraceReply)(JSON.stringify({
      text: "Shall I add this reminder?", actions: [{ kind: "addReminder", title: "Bring library books", ...fields }],
    }));
    const { assistant } = await runtime.runPromise(Effect.flatMap(Workspaces, (w) => w.get()));
    return act(() => runtime.runPromise(Effect.flatMap(Agent, (agent) => agent.apply(actions, {
      generation: assistant.conversation.generation, workVersion: assistant.workVersion, origin: "Typed",
    }))));
  };
  expect(await ask({ startDate: "2031-02-29" })).toEqual([]);
  expect(await ask({ recurrence: "OnDays" })).toMatchObject([{ outcome: "OwnerRefused" }]);
  expect(await ask({})).toMatchObject([{ outcome: "Applied" }]);
  await expect.element(page.getByText("Not added yet · Grace is asking you")).toBeVisible();
  const draft = (await runtime.runPromise(care.snapshot())).reminderDraft;
  expect(draft).toMatchObject({ recurrence: "Once", timeLabel: "9:00 am", tellFamily: false });
  await click("No");
  expect(await runtime.runPromise(care.snapshot())).toMatchObject({ reminders: [], reminderDraft: null });
  expect(await ask({ startDate: "2032-02-29", timeLabel: "14:15", recurrence: "OnDays", days: [1, 4], notes: "At the front desk" })).toMatchObject([{ outcome: "Applied" }]);
  expect((await runtime.runPromise(care.snapshot())).reminders).toEqual([]);
  const yes = page.getByRole("button", { name: "Yes, add it", exact: true });
  await expect.element(yes).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"');
  await expect.element(yes).toHaveAttribute("data-quint", "validReminder");
  await act(() => userEvent.click(yes));
  await expect.element(yes).not.toBeInTheDocument();
  expect(await runtime.runPromise(care.snapshot())).toMatchObject({
    reminderDraft: null, reminders: [{ title: "Bring library books", timeLabel: "14:15", startDate: "2032-02-29", recurrence: "OnDays", days: [1, 4], notes: "At the front desk" }],
  });
  const others = page.getByRole("region", { name: "Other reminders" });
  await expect.element(others.getByText("Bring library books")).toBeVisible();

  // spec/app/calendar.md, "An occurrence not answered within the hour is missed, and the family hears only of one they asked to"
  const read = async (title: string, on = runtime) => (await on.runPromise(Effect.flatMap(CarePlatform, (platform) => platform.snapshot()))).reminders.find((item) => item.title === title);
  await click("Add");
  await act(() => userEvent.fill(page.getByLabelText("What"), "Feed the cat"));
  await act(() => userEvent.fill(page.getByLabelText("Time", { exact: true }), "7 am"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Once" })));
  await expect.element(page.getByText("That time has passed. Choose a later one.")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Save reminder" })).toBeDisabled();
  await act(() => userEvent.click(page.getByRole("radio", { name: "Every day" })));
  await click("Save reminder");
  await expect.element(others.getByText(/^Every day at 7:00 am/)).toBeVisible();
  expect(await read("Feed the cat")).toMatchObject({ timeLabel: "7:00 am", outcome: "Upcoming" });
  const plannedDay = (days: number) => new Date((dayOf(now) + days) * day).toISOString().slice(0, 10);
  expect(await ask({ timeLabel: "7:00 am", startDate: plannedDay(0) })).toMatchObject([{ outcome: "OwnerRefused" }]);
  await ask({ timeLabel: "7:00 am" });
  await expect.element(page.getByText(`Once at 7:00 am · ${plannedDay(1)}`)).toBeVisible();
  await click("No");
  expect((await runtime.runPromise(care.snapshot())).reminderDraft).toBeNull();

  const nap = { title: "Rest a while", recurrence: "Daily" as const, tellFamily: false };
  await act(() => runtime.runPromise(care.addTabletReminder({ ...nap, timeLabel: "8:01 am" })));
  vi.setSystemTime(now + 60_000);
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(async () => (await read(nap.title))?.outcome).toBe("Reminded");
  const id = (await read(nap.title))?.id ?? "";
  await act(() => runtime.runPromise(care.markReminderDone(id)));
  await act(() => runtime.runPromise(care.editTabletReminder(id, { ...nap, timeLabel: "8:00 am" })));
  expect(await read(nap.title)).toMatchObject({ timeLabel: "8:00 am", outcome: "Done" });
  await view.dispose();
  for (const [minutes, cat] of [[180, "Upcoming"], [23 * 60, "Reminded"]] as const) {
    vi.setSystemTime(now + minutes * 60_000);
    const later = open(now + minutes * 60_000);
    const opened = tabletView(later);
    onTestFinished(opened.dispose);
    await opened.render();
    await expect.poll(async () => (await read("Feed the cat", later))?.outcome).toBe(cat);
    expect((await read(nap.title, later))?.outcome).toBe(minutes === 180 ? "Done" : "Upcoming");
    await opened.dispose();
  }
}, 60_000);

// spec/app/intents.md, "Story: Come back to something I asked for"
it("A bill kept for later waits in Reminders, and its due sheet names the website on its button, which opens the website and answers nothing", async () => {
  const { open } = localReminderClock();
  const runtime = open();
  const view = tabletView(runtime);
  onTestFinished(view.dispose);
  await view.render();
  const list = page.getByRole("region", { name: "Things for later" });
  const bill = list.getByRole("group", { name: "Pay the water bill" });
  const later = await runtime.runPromise(Effect.service(LaterThings));
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  await runtime.runPromise(Effect.flatMap(Setup, (setup) => setup.send({ type: "reportGraceService",
    report: { tag: "GraceSignedOut", google: false, emailCode: false, smsCode: false }, link: { tag: "GoogleLinkUnknown" } })));
  await runtime.runPromise(Effect.flatMap(Intentions, (machine) => Stream.runHead(Stream.filter(machine.changes, (n) => n.owner !== ""))));
  const put = await act(() => runtime.runPromise(Effect.all([
    later.keep({ task: "PayBill", title: "Pay the water bill", site: "https://water.example", timeLabel: "8:01 am" }),
    later.keep({ task: "WebWalkthrough", title: "Order the cat food", site: "https://shop.example" }),
    later.keep({ task: "WebWalkthrough", title: "Check the garden club", site: "garden.invalid" }),
  ])));
  expect(put).toEqual([true, true, true]);
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (w) => w.send({ type: "visit", destination: "Reminders" }, sentBy("Person")))));
  await expect.element(bill.getByText(/^water\.example · .* at 8:01 am$/)).toBeVisible();
  const catFood = list.getByRole("group", { name: "Order the cat food" });
  await expect.element(catFood.getByText("shop.example · No reminder", { exact: true })).toBeVisible();
  const garden = list.getByRole("group", { name: "Check the garden club" });
  await expect.element(garden.getByText("garden.invalid · No reminder", { exact: true })).toBeVisible();
  await act(() => userEvent.click(garden.getByRole("button", { name: "Remove" })));
  await expect.element(garden).not.toBeInTheDocument();
  const remove = catFood.getByRole("button", { name: "Remove" });
  await expect.element(remove).toHaveAttribute("data-story", 'spec/app/intents.md, "Story: Come back to something I asked for"');
  await expect.element(remove).toHaveAttribute("data-quint", "removeThing");
  await act(() => userEvent.click(remove));
  await expect.element(catFood).not.toBeInTheDocument();
  await click("Close Reminders");
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  const due = page.getByRole("dialog", { name: "Pay the water bill" });
  const openIt = due.getByRole("button", { name: "Open water.example", exact: true });
  await expect.element(openIt).toHaveAttribute("data-story", 'spec/app/intents.md, "Story: Come back to something I asked for"');
  await expect.element(openIt).toHaveAttribute("data-quint", "openThing");
  await act(() => userEvent.click(openIt));
  await expect.element(due.getByText("Grace couldn’t open that website now. It stays on your list.")).toBeVisible();
  await act(() => runtime.runPromise(Effect.flatMap(Workspaces, (w) => w.send({
    type: "setAvailability", availability: { connection: "Online", reasoning: true, microphone: false, observation: false },
  }, sentBy("Host")))));
  await act(() => userEvent.click(openIt));
  await expect.element(due).not.toBeInTheDocument();
  await expect.poll(() => runtime.runPromise(Effect.map(Effect.flatMap(Workspaces, (w) => w.get()), (w) => [w.device.surface, w.assistant.goal]))).toEqual(["Browser", "Pay the water bill"]);
  expect((await runtime.runPromise(care.snapshot())).reminders).toMatchObject([{ title: "Pay the water bill", outcome: "Reminded" }]);
  expect((await runtime.runPromise(Effect.flatMap(Intentions, (machine) => machine.get()))).things).toMatchObject([{ title: "Pay the water bill", opened: true }]);
}, 60_000);

// spec/app/calendars.md, "Week and Month follow the tablet’s calendar, and every shown calendar fills the chosen days"
// spec/app/setup.md, "Story: Read the Google mail and calendar I connected"
it("Google and tablet calendars follow the same day beyond the initial 60 days, including offline and retry", async () => {
  const now = new Date(2027, 0, 7, 8).getTime();
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const target = dayOf(now) + 70;
  const accountId = "calendar-owner";
  const bridge = googleTabletAccount({ accountId, leaseVersion: "calendar-lease", email: gmail, connectionId: "calendar-google", connected: () => true });
  let offline = false;
  let title = "Checkup";
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    account: { ...bridge, readGoogle: (input) => {
      if (input.route !== "calendar/feed") return bridge.readGoogle(input);
      if (offline) return Promise.resolve({ status: 503, body: "{}" });
      const startAt = new Date(instant(target, 11 * 60)).toISOString();
      const endAt = new Date(instant(target, 12 * 60)).toISOString();
      const events = startAt < input.query.timeMax && endAt > input.query.timeMin
        ? [{ externalId: "clinic", title, location: "", description: "", startAt, endAt, isAllDay: false }] : [];
      return Promise.resolve({ status: 200, body: JSON.stringify({ accountId, events, nextPageToken: null }) });
    } },
  }));
  await mount(runtime);
  await expect.element(page.getByRole("button", { name: /^Email All caught up/ }), atCloud).toBeVisible();
  await tapHomeCalendar();
  await click("Add on this tablet");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Book circle"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "Every week" })));
  await click("Save");
  await expect.element(row("Book circle", "On this tablet").first()).toBeVisible();
  await act(() => userEvent.click(page.getByRole("radio", { name: "Month" })));
  await click("Next month");
  await expect.element(page.getByRole("heading", { name: "February 2027" })).toBeVisible();
  await click("Next month");
  const cell = page.getByRole("button", { name: /^18\s*Book circle/ });
  await expect.element(cell).toBeVisible();
  offline = true;
  await act(() => userEvent.click(cell));
  const warning = page.getByText(/Google Calendar couldn’t update/);
  await expect.element(warning).toBeVisible();
  await expect.element(selectedDay(target)).toBeVisible();
  await expect.element(row("Book circle", "On this tablet").first()).toBeVisible();
  await expect.element(row("Checkup", "Google")).toBeVisible();
  offline = false;
  title = "Updated checkup";
  await click("Try again");
  await expect.element(row(title, "Google")).toBeVisible();
  await expect.element(warning).not.toBeInTheDocument();
  await expect.element(row("Checkup", "Google")).not.toBeInTheDocument();
  await act(() => userEvent.click(row("Book circle", "On this tablet").first()));
  await expect.element(dated(target)).toBeVisible();
  const tablet = await runtime.runPromise(builtInCalendar);
  const state = await runtime.runPromise(tablet.get());
  expect(state.window.selectedDay).toBe(target);
  expect(state.entries.find((item) => item.identity.occurrenceId === state.selectedId)?.committed.startAt).toBe(instant(target, 10 * 60));
  expect(state.entries.every((item) => item.committed.title === "Book circle")).toBe(true);
}, journey);

// spec/app/calendarView.md, "Story: See a due reminder and open its event"
// spec/app/notices.md, "Story: Hear about an appointment wherever I am"
it("A built-in appointment survives restart and produces one notice, without a general reminder", async () => {
  const { open, now } = localReminderClock();
  const runtime = open();
  const initial = tabletView(runtime);
  const title = "Garden visit";
  try {
    await initial.render();
    await tapHomeCalendar();
    await click("Add");
    await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), title));
    await click("Change Time");
    await click("10 am");
    await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
    await click("Save");
    await expect.element(row(title), atCloud).toBeVisible();
    await expect.element(row(title)).not.toHaveAccessibleName(/On this tablet/);
    await click("Close Calendar");
    expect((await runtime.runPromise(Effect.flatMap(Notices, (m) => m.get()))).reminders).toEqual([]);
  } finally {
    await initial.dispose();
  }
  vi.setSystemTime(now + hour);
  const reopened = open(now + hour);
  const restored = tabletView(reopened);
  let active = restored;
  onTestFinished(() => active.dispose());
  await restored.render();
  const notice = page.getByRole("status").filter({ hasText: title });
  await expect.element(notice, atCloud).toBeVisible();
  const tablet = await reopened.runPromise(builtInCalendar);
  const [item] = (await reopened.runPromise(tablet.get())).entries;
  expect(item).toMatchObject({ identity: { owner: "tablet", calendarId: "tablet" }, committed: { title, startAt: now + 2 * hour, leadTime: hour }, reminder: "ReminderShown" });
  await act(() => reopened.runPromise(TestClock.adjust("1 minute")));
  const queue = () => reopened.runPromise(Effect.flatMap(Notices, (m) => m.get()));
  expect((await queue()).reminders).toHaveLength(1);
  expect(await reopened.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()))).toMatchObject({ reminders: [], dueReminderId: null });
  await click("See details");
  await expect.element(page.getByRole("heading", { name: title }), atCloud).toBeVisible();
  expect((await reopened.runPromise(tablet.get())).selectedId).toBe(item.identity.occurrenceId);
  await click("Close Calendar");
  await act(() => reopened.runPromise(TestClock.adjust("1 minute")));
  await expect.element(notice).not.toBeInTheDocument();
  expect((await queue()).reminders).toHaveLength(1);
  // spec/app/notices.md, "Only the calendar dismisses an appointment or a reminder, and then it is gone everywhere"
  await restored.dispose();
  const at = now + hour + 2 * 60_000;
  vi.setSystemTime(at);
  const resumed = open(at);
  active = tabletView(resumed);
  await active.render();
  const observed = () => resumed.runPromise(Effect.flatMap(Notices, (m) => m.get()));
  await expect.poll(async () => (await observed()).reminders, atCloud).toHaveLength(1);
  const latest = await observed();
  expect(latest.closedAppointments).toEqual(latest.reminders);
  await expect.element(notice).not.toBeInTheDocument();
  const storedKey = "notices/closed-appointments";
  expect(localStorage.getItem(storedKey)).toMatch(/^\["[a-f0-9]{64}"\]$/);
  await tapHomeCalendar();
  await act(() => userEvent.click(row(title)));
  await click("Edit");
  await click("Change Time");
  await click("11 am");
  await click("Save");
  await expect.poll(async () => (await observed()).reminders, atCloud).toEqual([]);
  expect((await observed()).closedAppointments).toEqual([]);
  expect(localStorage.getItem(storedKey)).toBeNull();
  await click("Close Calendar");
  await active.dispose();
  vi.setSystemTime(now + 2 * hour);
  active = tabletView(open(now + 2 * hour));
  await active.render();
  await expect.element(page.getByRole("status").filter({ hasText: title }), atCloud).toBeVisible();
}, journey);

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"
it.each([false, true])("A local reminder reaches Home at its deadline (restart %s)", async (restart) => {
  const { open, now } = localReminderClock();
  const runtime = open();
  const initial = tabletView(runtime);
  let active = initial;
  onTestFinished(() => active.dispose());
  await initial.render();
  const owner = await runtime.runPromise(Effect.service(CarePlatform));
  const title = "Water the ferns";
  const added = await act(() => runtime.runPromise(owner.addTabletReminder({
    title, timeLabel: "8:01 am", recurrence: "Daily", tellFamily: false,
  })));
  expect(added.reminders).toHaveLength(1);
  const current = restart ? open() : runtime;
  if (restart) {
    await initial.dispose();
    active = tabletView(current);
    await active.render();
  }
  const read = () => current.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  await expect.poll(async () => (await read()).reminders.map((item) => item.title)).toEqual([title]);
  expect((await read()).dueReminderId).toBeNull();
  const sheet = page.getByRole("dialog", { name: title });
  await expect.element(sheet).not.toBeInTheDocument();
  vi.setSystemTime(now + 60_000);
  await act(() => current.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(async () => (await read()).dueReminderId).toBe(added.reminders[0].id);
  await expect.element(sheet).toBeVisible();
}, 30_000);

async function reminderAtHalfPastEight(title: string) {
  const now = instant(dayOf(Date.now()), 8 * 60);
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  await act(() => runtime.runPromise(care.addTabletReminder({ title, timeLabel: "8:30 am", recurrence: "Daily", tellFamily: false })));
  const sheet = page.getByRole("dialog", { name: title });
  return { now, sheet };
}

// spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
it("A reminder due while the tablet slept shows as soon as Grace is on screen again", async () => {
  const { now, sheet } = await reminderAtHalfPastEight("Water the ivy");
  const shown = () => act(() => Promise.resolve(document.dispatchEvent(new Event("visibilitychange"))));
  await shown();
  await expect.element(sheet).not.toBeInTheDocument();
  vi.setSystemTime(now + 30 * 60_000);
  await shown();
  await expect.element(sheet).toBeVisible();
}, 30_000);

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"; spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"; spec/app/calendars.md, "Story: See today's reminders at a glance on Home"
it("The built-in calendar keeps separate same-time reminders after deletion and restart", async () => {
  const { open } = localReminderClock();
  const runtime = open();
  const initial = tabletView(runtime);
  try {
    await initial.render();
    const care = await runtime.runPromise(Effect.service(CarePlatform));
    const add = (title: string) => act(() => runtime.runPromise(care.addTabletReminder({
      title, timeLabel: "8:01 am", recurrence: "Daily", tellFamily: false,
    })));
    const first = await add("Remove me");
    const second = await add("Feed the cat");
    expect(first.reminders).toHaveLength(1);
    await act(() => runtime.runPromise(care.deleteTabletReminder(first.reminders[0].id)));
    const third = await add("Water the tulips");
    expect(new Set(third.reminders.map(({ id }) => id)).size).toBe(2);
    expect(third.reminders[0].id).toBe(second.reminders[1].id);
    await tapHomeCalendar();
    await expect.element(page.getByRole("button", { name: /^Reminders\b/ })).toHaveTextContent("Reminders 0 of 2 done · Next: Feed the cat at 8:01 am");
  } finally {
    await initial.dispose();
  }
  const reloaded = open();
  const after = tabletView(reloaded);
  onTestFinished(after.dispose);
  await after.render();
  await act(() => reloaded.runPromise(TestClock.adjust("1 minute")));
  const firstSheet = page.getByRole("dialog", { name: "Feed the cat" });
  await expect.element(firstSheet).toBeVisible();
  const skip = firstSheet.getByRole("button", { name: "Not today" });
  await expect.element(skip).toHaveAttribute("data-story", 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"');
  await expect.element(skip).toHaveAttribute("data-quint", "skipReminder");
  await act(() => userEvent.click(skip));
  const secondSheet = page.getByRole("dialog", { name: "Water the tulips" });
  await expect.element(secondSheet).toBeVisible();
  await act(() => userEvent.click(secondSheet.getByRole("button", { name: "I did it" })));
  await expect.element(secondSheet).not.toBeInTheDocument();
  const result = await reloaded.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(result.reminders.map((item) => item.outcome)).toEqual(["Skipped", "Done"]);
  expect(result.dueReminderId).toBeNull();
}, journey);

// spec/app/calendar.md, "Grace asks at the time, and once more half an hour later"; spec/app/notices.md, "Grace speaks only when the person asks, or to say the reminder on its sheet"
it("A quiet snooze survives midnight and restart and answers the original date", async () => {
  const { open, now } = localReminderClock(23 * 60 + 58);
  const runtime = open();
  const initial = tabletView(runtime);
  const title = "Wind down";
  const sheet = page.getByRole("dialog", { name: title });
  const today = new Date(dayOf(now) * day).toISOString().slice(0, 10);
  try {
    await initial.render();
    const owner = await runtime.runPromise(Effect.service(CarePlatform));
    await act(() => runtime.runPromise(Effect.flatMap(NoticeHost, (host) => host.setSpeakReminders(false))));
    await act(() => runtime.runPromise(owner.addTabletReminder({ title, timeLabel: "23:59", recurrence: "Once", tellFamily: false })));
    vi.setSystemTime(now + 60_000);
    await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
    await expect.element(sheet).toBeVisible();
    await act(() => userEvent.click(sheet.getByRole("button", { name: "Later" })));
    await expect.element(sheet).not.toBeInTheDocument();
    expect((await runtime.runPromise(owner.snapshot())).reminders[0]).toMatchObject({
      outcome: "Snoozed", snoozes: 1, outcomeDate: today, snoozedUntilIso: new Date(now + 16 * 60_000).toISOString(),
    });
  } finally {
    await initial.dispose();
  }
  const reboot = now + 15 * 60_000;
  vi.setSystemTime(reboot);
  const restored = open(reboot);
  const view = tabletView(restored);
  onTestFinished(view.dispose);
  await view.render();
  await expect.element(sheet).not.toBeInTheDocument();
  vi.setSystemTime(reboot + 60_000);
  await act(() => restored.runPromise(TestClock.adjust("1 minute")));
  await expect.element(sheet).toBeVisible();
  expect(await restored.runPromise(Effect.flatMap(Notices, (m) => m.get()))).toMatchObject({ speakReminders: false, spoken: 0 });
  await act(() => userEvent.click(sheet.getByRole("button", { name: "I did it" })));
  await expect.element(sheet).not.toBeInTheDocument();
  const final = await restored.runPromise(Effect.flatMap(CarePlatform, (care) => care.snapshot()));
  expect(final.reminders[0]).toMatchObject({ outcome: "Done", outcomeDate: today, history: { [today]: "Done" } });
}, 30_000);

// spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"; spec/app/notices.md, "A due appointment waits in the notice place, and reaches Android only on a tablet Grace does not manage"
it("A due reminder chimes once each time it asks, on a tablet Android says Grace manages, until she turns the chime off", async () => {
  const { now } = localReminderClock();
  const kept: boolean[] = [];
  let chimes = 0;
  let answers = false;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    display: { getDevice: () => answers ? Promise.resolve({ managed: true, lockTaskActive: false }) : Promise.reject(new Error("Android is starting")), setBrightness: () => Promise.resolve(), setVolume: () => Promise.resolve() },
    reminders: {
      ...alarmReceiver([]),
      chimeDue: () => { chimes += 1; return Promise.resolve(); },
      keepDueChime: ({ on }) => { kept.push(on); return Promise.resolve(); },
    },
  }).pipe(Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer())))));
  await mount(runtime);
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const notices = () => runtime.runPromise(Effect.flatMap(Notices, (m) => m.get()));
  const pass = async (minutes: number) => {
    vi.setSystemTime(Date.now() + minutes * 60_000);
    await act(() => runtime.runPromise(TestClock.adjust(`${minutes} minutes`)));
  };
  await expect.poll(() => kept).toEqual([true]);
  expect((await notices()).managed).toBe(false);
  answers = true;
  await pass(0.5);
  await expect.poll(async () => (await notices()).managed).toBe(true);
  const title = "Water the ferns";
  await act(() => runtime.runPromise(care.addTabletReminder({ title, timeLabel: "8:01 am", recurrence: "Once", tellFamily: false })));
  expect(chimes).toBe(0);
  await pass(1);
  const sheet = page.getByRole("dialog", { name: title });
  await expect.element(sheet).toBeVisible();
  await expect.poll(() => chimes).toBe(1);
  await pass(1);
  expect(chimes).toBe(1);
  await act(() => userEvent.click(sheet.getByRole("button", { name: "Later" })));
  await expect.element(sheet).not.toBeInTheDocument();
  expect(chimes).toBe(1);
  await pass(15);
  await expect.element(sheet).toBeVisible();
  await expect.poll(() => chimes).toBe(2);
  await act(() => userEvent.click(sheet.getByRole("button", { name: "I did it" })));

  await tapHomeCalendar();
  await act(() => userEvent.click(page.getByRole("button", { name: /^Reminders\b/ })));
  const chime = page.getByRole("switch", { name: "Play a chime for my reminders" });
  await expect.element(chime).toBeChecked();
  await expect.element(chime).toHaveAttribute("data-story", 'spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"');
  await expect.element(chime).toHaveAttribute("data-quint", "setChimeReminders");
  const aloud = page.getByRole("switch", { name: "Say my reminders out loud" });
  await expect.element(aloud).toHaveAttribute("data-story", 'spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"');
  await expect.element(aloud).toHaveAttribute("data-quint", "setSpeakReminders");
  await act(() => userEvent.click(chime));
  await expect.element(chime).not.toBeChecked();
  await expect.poll(() => kept).toEqual([true, false]);
  expect(localStorage.getItem("notices/reminder-chime")).toBe("off");
  const quiet = "Close the shed";
  await act(() => runtime.runPromise(care.addTabletReminder({ title: quiet, timeLabel: "8:20 am", recurrence: "Once", tellFamily: false })));
  await pass(3);
  await expect.element(page.getByRole("dialog", { name: quiet })).toBeVisible();
  expect(chimes).toBe(2);
}, 30_000);

// spec/app/calendar.md, "Grace asks at the time, and once more half an hour later"
// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
it("Android's alarm opens the due sheet, its notice stays until the sheet shows, and an answered reminder stays closed", async () => {
  const now = instant(dayOf(Date.now()), 8 * 60);
  vi.setSystemTime(now);
  onTestFinished(() => { vi.useRealTimers(); });
  const rings = new Set<() => void>();
  let cleared = 0;
  let unanswered = false;
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    reminders: {
      ...alarmReceiver([], rings),
      clearTabletDue: () => {
        if (unanswered) {
          unanswered = false;
          return Promise.reject(new Error("Android did not clear the notice"));
        }
        cleared += 1;
        return Promise.resolve();
      },
    },
  }));
  await mount(runtime);
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const notices = await runtime.runPromise(Effect.service(Notices));
  const cover = (blocked: boolean) => act(() => runtime.runPromise(notices.receive({ type: "cover", blocked }, sentBy("App"))));
  const ring = () => act(() => { rings.forEach((listener) => { listener(); }); return Promise.resolve(); });
  const title = "Water the moss";
  await expect.poll(() => cleared).toBeGreaterThan(0);
  const added = await act(() => runtime.runPromise(care.addTabletReminder({ title, timeLabel: "8:30 am", recurrence: "Daily", tellFamily: false })));
  const sheet = page.getByRole("dialog", { name: title });
  await expect.element(sheet).not.toBeInTheDocument();
  await cover(true);
  const before = cleared;
  vi.setSystemTime(now + 30 * 60_000);
  await ring();
  const read = () => runtime.runPromise(care.snapshot());
  await expect.poll(async () => (await read()).dueReminderId).toBe(added.reminders[0].id);
  await expect.element(sheet).not.toBeInTheDocument();
  expect(cleared).toBe(before);
  unanswered = true;
  await cover(false);
  await expect.element(sheet).toBeVisible();
  await expect.poll(() => unanswered).toBe(false);
  expect(cleared).toBe(before);
  await ring();
  await expect.poll(() => cleared).toBe(before + 1);
  await expect.element(sheet).toBeVisible();
  await act(() => userEvent.click(sheet.getByRole("button", { name: "I did it" })));
  await expect.element(sheet).not.toBeInTheDocument();
  await expect.poll(() => cleared).toBe(before + 2);
  await ring();
  await expect.poll(() => cleared).toBe(before + 3);
  await expect.element(sheet).not.toBeInTheDocument();
  expect((await read()).reminders[0].outcome).toBe("Done");
}, 30_000);

// spec/app/calendar.md, "Grace asks at the time, and once more half an hour later"
it("A reminder whose timer stood still is found within half a minute while Grace is on screen", async () => {
  const { now, sheet } = await reminderAtHalfPastEight("Water the palm");
  await expect.element(sheet).not.toBeInTheDocument();
  vi.setSystemTime(now + 30 * 60_000);
  await expect.element(sheet, { timeout: 40_000 }).toBeVisible();
}, 60_000);

// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
// spec/app/setup.md, "Household requests belong to the account signed in when they were asked"
// spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
it("An offline household keeps private alarm times during startup and refreshes after reconnecting", async () => {
  const { now } = localReminderClock();
  const schedules: AlarmSchedule[] = [];
  const account = "offline-owner";
  const householdId = "offline-household";
  const sharedVisit = {
    id: "tea", kind: "FamilyVisit", title: "Tea with Susan", place: "The garden",
    date: "2099-12-18", time: "15:00", author: "PrimaryCaregiver", graceTells: false, way: "NotChosen",
  };
  const reply = (body: object, status = 200) => Promise.resolve({ status, body: JSON.stringify(body) });
  let healthChecks = 0;
  let refused = 0;
  let revision = 1;
  let cleared = 0;
  const rings = new Set<() => void>();
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    enclaveOrigin: "https://enclave.grace.test",
    account: {
      ...googleTabletAccount({ accountId: account, leaseVersion: "first", email: gmail, connectionId: "offline-google", connected: () => false }),
      enclaveRequest: (request) => {
        if (request.path.endsWith("/health")) return ++healthChecks === 1
          ? reply({}, 503) : reply({ householdId, status: "ok", zoneMode: "two-zone-hipaa", enclaveHostZone: "zone-1-aws-alb" });
        if (request.path.endsWith("/companion/calendar")) return reply({
          householdId, area: "calendar", revision, data: { events: revision === 2 ? [sharedVisit] : [] },
        });
        if (request.path.endsWith("/reminders") && revision > 2) {
          refused += 1;
          return reply({}, 403);
        }
        if (request.path.endsWith("/reminders")) return reply({
          householdId, revision,
          reminders: revision === 2 ? [] : [{ id: "walk", title: "Walk in the park", timeIso: "9:15 am", recurrence: "Once" }],
        });
        return reply({ householdId });
      },
    },
    reminders: {
      ...alarmReceiver(schedules, rings),
      clearTabletDue: () => { cleared += 1; return Promise.resolve(); },
    },
  }).pipe(Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer())))));
  await mount(runtime);
  const owner = await runtime.runPromise(Effect.service(CarePlatform));
  const read = () => runtime.runPromise(owner.snapshot());
  const latest = () => schedules.filter((item) => item.account === account).at(-1);
  await expect.poll(async () => (await read()).syncDegraded).toBe(true);
  await expect.poll(latest).toEqual({ account, alarms: [], preservePlans: true });
  await tapHomeCalendar();
  await click("Add on this tablet");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Garden club"));
  await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
  await click("Save");
  const visit = { at: now + hour, weekly: false, fixed: true };
  await expect.poll(latest).toEqual({ account, alarms: [visit], preservePlans: true });
  expect(schedules.filter((item) => item.account === account).every((item) => item.preservePlans)).toBe(true);
  expect(cleared).toBe(0);
  await act(() => runtime.runPromise(TestClock.adjust("16 seconds")));
  await expect.poll(latest).toEqual({ account, alarms: [visit, { at: now + 75 * 60_000, weekly: false }, { at: now + 105 * 60_000, weekly: false }] });
  expect(healthChecks).toBe(2);
  expect((await read()).reminders[0].title).toBe("Walk in the park");
  await expect.poll(() => cleared).toBe(1);
  revision = 2;
  await act(() => { rings.forEach((listener) => { listener(); }); return Promise.resolve(); });
  await expect.poll(latest).toEqual({ account, alarms: [visit] });
  expect((await read()).reminders).toEqual([]);
  await expect.poll(async () => (await read()).companionEvents).toEqual([{ ...sharedVisit, householdId }]);
  revision = 3;
  await act(() => runtime.runPromise(TestClock.adjust("31 seconds")));
  await expect.poll(() => refused).toBe(1);
  await expect.poll(async () => (await read()).householdReach.status).toBe("HouseholdDenied");
  expect((await read()).companionEvents).toEqual([]);
  expect(latest()).toEqual({ account, alarms: [visit] });
  expect(JSON.stringify(schedules)).not.toMatch(/Garden club|Walk in the park|Tea with Susan/);
}, journey);

// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
it("schedules local Android notifications, replaces edits and cancels completed alarms without sending reminder text", async () => {
  const { now } = localReminderClock();
  const schedules: AlarmSchedule[] = [];
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: true,
    reminders: alarmReceiver(schedules),
  }).pipe(Layer.provideMerge(Layer.effectDiscard(TestClock.setTime(now)).pipe(Layer.provideMerge(TestClock.layer())))));
  const tablet = tabletView(runtime);
  onTestFinished(() => tablet.dispose());
  await tablet.render();
  const owner = await runtime.runPromise(Effect.service(CarePlatform));
  const input = { title: "Read the new book", notes: "Private book title", timeLabel: "08:01", recurrence: "Once" as const, tellFamily: false };
  const added = await act(() => runtime.runPromise(owner.addTabletReminder(input)));
  const id = added.reminders[0].id;
  const at = (minutes: number) => ({ at: now + minutes * 60_000, weekly: false });
  await expect.poll(() => schedules.at(-1)).toEqual({ account: "", alarms: [at(1), at(31)] });
  const visit = "Garden tour";
  await tapHomeCalendar();
  await click("Add");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), visit));
  await click("Change Time");
  await click("10 am");
  await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
  expect(schedules.at(-1)?.alarms).toEqual([at(1), at(31)]);
  await click("Save");
  await expect.element(row(visit)).toBeVisible();
  const scheduled = (minute: number) => [at(1), at(31), { ...at(minute), fixed: true }];
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual(scheduled(60));
  await act(() => userEvent.click(row(visit)));
  await click("Edit");
  await click("Change Time");
  await click("11 am");
  expect(schedules.at(-1)?.alarms).toEqual(scheduled(60));
  await click("Save");
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual(scheduled(120));
  await click("Edit");
  await act(() => userEvent.click(page.getByRole("radio", { name: "No", exact: true })));
  await click("Save");
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([at(1), at(31)]);
  await click("Edit");
  await act(() => userEvent.click(page.getByRole("radio", { name: "1 hour before" })));
  await click("Save");
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual(scheduled(120));
  await click("Delete");
  await click("Delete it");
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([at(1), at(31)]);
  expect(JSON.stringify(schedules)).not.toContain(visit);
  await click("Close Calendar");
  await act(() => runtime.runPromise(owner.editTabletReminder(id, { ...input, timeLabel: "08:03" })));
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([at(3), at(33)]);
  vi.setSystemTime(now + 180_000);
  await act(() => runtime.runPromise(TestClock.adjust("3 minutes")));
  await expect.element(page.getByRole("dialog", { name: input.title })).toBeVisible();
  await act(() => runtime.runPromise(owner.snoozeReminderLater(id)));
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([at(18), at(33)]);
  await act(() => runtime.runPromise(owner.markReminderDone(id)));
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([]);
  await act(() => runtime.runPromise(owner.deleteTabletReminder(id)));
  expect((await runtime.runPromise(owner.snapshot())).reminders).toHaveLength(0);
  const daily = await act(() => runtime.runPromise(owner.addTabletReminder({ ...input, recurrence: "Daily", timeLabel: "08:04" })));
  const dailyId = daily.reminders[0].id;
  await expect.poll(() => schedules.at(-1)?.alarms).toHaveLength(14);
  vi.setSystemTime(now + 240_000);
  await act(() => runtime.runPromise(TestClock.adjust("1 minute")));
  await expect.poll(() => schedules.at(-1)?.alarms[0]).toEqual(at(34));
  await act(() => runtime.runPromise(owner.markReminderDone(dailyId)));
  await expect.poll(() => schedules.at(-1)?.alarms).toHaveLength(14);
  const next = schedules.at(-1)?.alarms ?? [];
  expect(next.every((alarm) => alarm.weekly)).toBe(true);
  expect(new Set(next.map((alarm) => alarm.at)).size).toBe(14);
  expect(next[0].at).toBe(instant(dayOf(now) + 1, 8 * 60 + 4));
  await act(() => runtime.runPromise(owner.deleteTabletReminder(dailyId)));
  await expect.poll(() => schedules.at(-1)?.alarms).toEqual([]);
  expect(JSON.stringify(schedules)).not.toContain(input.title);
  expect(JSON.stringify(schedules)).not.toContain(input.notes);
}, 30_000);

// spec/app/calendar.md, "Story: Get to an appointment"
// spec/app/handoffs.md, "Story: Open an event from Home"
// spec/concierge/ridePlanning.md, "Story: See my ride on Home and on my calendar"
// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("An appointment offers an optional ride and its delete warning waits for the ride service", async () => {
  const enclave = fakeEnclave(undefined, { rideBooking: { result: {
    receipt: { tripRef: "outbound-trip" }, homeReceipt: { tripRef: "return-trip" },
  } } });
  const runtime = ManagedRuntime.make(application(undefined, undefined, {
    native: false, care: seededCareBoundary(enclave.client, { reminders: [] }),
  }));
  await mount(runtime);
  await setTabletOnline(runtime);
  await tapHomeCalendar();
  await click("Add");
  await act(() => userEvent.fill(page.getByRole("textbox", { name: "What" }), "Eye clinic"));
  await act(() => userEvent.fill(page.getByRole("textbox", { name: /^Where/ }), "24 Lake Road"));
  await click("Change Day");
  await click(dayChoice(dayOf(Date.now()) + 1));
  await click("Change Time");
  await click("10 am");
  await click("Save");
  await expect.element(row("Eye clinic")).toBeVisible();
  await click("Close Calendar");
  const fromHome = page.getByRole("group", { name: "Calendar", exact: true }).getByRole("button", { name: /Eye clinic/ });
  await expect.element(fromHome).toBeVisible();
  const tablet = await runtime.runPromise(builtInCalendar);
  const { owner, calendarId, generation, entries } = await runtime.runPromise(tablet.get());
  const appointment = entries.find((c) => c.committed.title === "Eye clinic");
  if (!appointment) throw new Error("Saved appointment missing from tablet");
  const { occurrenceId } = appointment.identity;
  const stale = { owner, calendarId, occurrenceId, generation, revision: appointment.revision + 1 };
  await act(() => runtime.runPromise(Effect.flatMap(CalendarNews, (news) => news.open(0, occurrenceId, "Occurrence", stale))));
  await expect.element(fromHome).toBeVisible();
  expect((await runtime.runPromise(tablet.get())).selectedId).toBe("");
  await act(() => userEvent.click(fromHome));
  const getRide = page.getByRole("button", { name: "Get a ride", exact: true });
  const own = page.getByRole("radio", { name: "I’ll get there myself" });
  const car = page.getByRole("radio", { name: "Car service" });
  const story = 'spec/app/calendar.md, "Story: Get to an appointment"';
  await expect.element(own).toHaveAttribute("data-story", story);
  await expect.element(own).toHaveAttribute("data-quint", "chooseGettingThere");
  await act(() => userEvent.click(own));
  await expect.element(getRide).not.toBeInTheDocument();
  await click("Close Calendar");
  await act(() => userEvent.click(fromHome));
  await expect.element(own).toHaveAttribute("aria-checked", "true");
  await act(() => userEvent.click(car));
  await expect.element(getRide).toHaveAttribute("data-story", story);
  await expect.element(getRide).toHaveAttribute("data-quint", "offersRide");
  await act(() => userEvent.click(getRide));
  await expect.element(page.getByRole("textbox", { name: "Destination" })).toHaveValue("24 Lake Road");
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const draft = await runtime.runPromise(care.snapshot());
  expect(draft.rideDraft).toMatchObject({ calendarRef: occurrenceId, destination: "24 Lake Road" });
  expect(draft.rides.rides).toHaveLength(0);
  await act(() => userEvent.click(page.getByRole("radio", { name: "Book ride home now" })));
  await click("Get a price");
  await expect.element(page.getByRole("button", { name: "Book ride", exact: true })).toBeVisible();
  const bookings = () => enclave.requests.filter((r) => r.path.endsWith("/rides") && r.body.includes('"bookRide"'));
  expect(bookings()).toHaveLength(0);
  await click("Close Rides");
  await act(() => userEvent.click(fromHome));
  await expect.element(getRide).toBeVisible();
  const booked = page.getByText("Ride booked", { exact: true });
  const warning = page.getByText(/You also have a ride booked/);
  await expect.element(booked).not.toBeInTheDocument();
  await click("Delete");
  await expect.element(page.getByRole("button", { name: "Delete it" })).toBeVisible();
  await expect.element(warning).not.toBeInTheDocument();
  await click("Keep it");
  await act(() => userEvent.click(getRide));
  await click("Book ride");
  await expect.element(page.getByText(/Driver: Elena/)).toBeVisible();
  expect(bookings()).toHaveLength(1);
  const accepted = (await runtime.runPromise(care.snapshot())).rides.rides;
  expect(accepted.map((ride) => ride.vendorRef)).toEqual(["outbound-trip", "return-trip"]);
  expect(accepted[0].calendarRef).toBe(occurrenceId);
  expect(accepted[0].pickupMin).toBeLessThan(accepted[1].pickupMin);
  await click("Close Rides");
  await act(() => userEvent.click(fromHome));
  await expect.element(booked).toBeVisible();
  await expect.element(getRide).not.toBeInTheDocument();
  await click("Delete");
  await expect.element(warning).toBeVisible();
  await click("Keep it");
  // spec/concierge/ridePlanning.md, "Story: The appointment moved"
  await click("Edit");
  await click("Change Time");
  await click("11 am");
  await click("Save");
  await expect.poll(async () => (await runtime.runPromise(care.snapshot())).rides.rides.map((r) => r.noLongerFits)).toEqual([true, true]);
  expect((await runtime.runPromise(care.snapshot())).rides.rides.map((r) => r.phase)).toEqual(accepted.map((r) => r.phase));
  expect(enclave.requests.some((r) => r.body.includes('"cancelRide"'))).toBe(false);
  const changed = page.getByRole("button", { name: "Appointment changed · Check ride" });
  await expect.element(changed).toHaveAttribute("data-story", 'spec/concierge/ridePlanning.md, "Story: The appointment moved"');
  await expect.element(changed).toHaveAttribute("data-quint", "mayNoLongerFit");
  await act(() => userEvent.click(changed));
  await expect.element(page.getByText("Your appointment changed. Check your ride before you travel.").first()).toBeVisible();
  await click("Close Rides");
  await act(() => userEvent.click(fromHome));
  await act(() => runtime.runPromise(care.cancelRide(accepted[0].id)));
  await expect.element(getRide).toBeVisible();
  await expect.element(booked).not.toBeInTheDocument();
  const cancellations = enclave.requests.filter((r) => r.path.endsWith("/rides") && r.body.includes('"cancelRide"'));
  expect(cancellations).toHaveLength(1);
  expect(JSON.parse(cancellations[0].body)).toMatchObject({ id: accepted[0].id });
  expect((await runtime.runPromise(care.snapshot())).rides.rides.map((ride) => ride.phase)).toEqual(["Cancelled", "Cancelled"]);
}, journey);

async function rideTablet(client: Parameters<typeof seededCareBoundary>[0], seed: Parameters<typeof seededCareBoundary>[1]) {
  const runtime = ManagedRuntime.make(application(undefined, undefined, { native: false, care: seededCareBoundary(client, seed) }));
  await mount(runtime);
  await setTabletOnline(runtime);
  return runtime;
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
// spec/concierge/ridePlanning.md, "Story: See my ride on Home and on my calendar"
it.each([
  { label: "no receipt", response: { ok: true } },
  { label: "pending reconciliation", response: { pending: true, reconciliationRequired: true, tripRef: "unconfirmed" } },
])("The tablet leaves a ride unbooked with $label", async ({ response }) => {
  let observed: Record<string, unknown> = {};
  let turnedDown = true;
  const enclave = fakeEnclave((r) => turnedDown && r.body.includes('"bookRide"') ? 422 : 200, { rideBooking: response, rideStatus: () => observed });
  const runtime = await rideTablet(enclave.client, { reminders: [], householdId: "household-1" });
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true }), atCloud).toBeEnabled();
  await click("Page 6");
  const launch = page.getByRole("button", { name: /^Rides\b/ });
  await expect.element(launch, atCloud).toBeEnabled();
  await act(() => userEvent.click(launch));
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const read = () => runtime.runPromise(care.snapshot());
  await expect.element(page.getByRole("region", { name: "Rides", exact: true }), atCloud).toBeVisible();
  const quote = page.getByRole("button", { name: "Check price" }).first();
  await expect.element(quote, atCloud).toBeEnabled();
  await act(() => userEvent.click(quote));
  await expect.poll(async () => (await read()).rides.rides.map((r) => r.phase), atCloud).toEqual(["Quoted"]);
  await expect.element(page.getByRole("button", { name: "Book ride", exact: true }), atCloud).toBeEnabled();
  await click("Book ride");
  await expect.element(page.getByText("Ride not booked. The ride service can’t take this ride."), atCloud).toBeVisible();
  expect((await read()).rides.rides).toMatchObject([{ phase: "Quoted", vendorRef: "" }]);
  await expect.element(page.getByRole("button", { name: "Check ride status" })).not.toBeInTheDocument();
  turnedDown = false;
  await click("Book ride");
  await expect.poll(() => enclave.requests.filter((r) => r.body.includes('"bookRide"')).length, atCloud).toBe(2);
  await expect.poll(async () => (await read()).rides.rides.map((r) => r.phase), atCloud).toEqual(["Requested"]);
  const snapshot = await read();
  expect(snapshot.rides.rides).toMatchObject([{ phase: "Requested", vendorRef: "", attempts: 1 }]);
  const check = page.getByRole("button", { name: "Check ride status" });
  await expect.element(check, atCloud).toBeVisible();
  await expect.element(page.getByText(/Driver: Elena/)).not.toBeInTheDocument();
  await expect.element(page.getByText("Booked", { exact: true })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Book ride", exact: true })).not.toBeInTheDocument();
  await expect.element(quote, atCloud).toBeDisabled();
  const [ride] = snapshot.rides.rides;
  await act(() => runtime.runPromise(care.bookRide(ride.id)));
  await act(() => runtime.runPromise(care.prepareAndQuoteRide({
    id: "duplicate", purpose: ride.purpose, destination: ride.destination, calendarRef: ride.calendarRef,
    whenMode: ride.whenMode, whenMin: ride.whenMin, provider: ride.quote.provider, returnMode: ride.returnMode, fareCents: ride.quote.fareCents,
  })));
  expect(enclave.requests.filter((r) => r.body.includes('"prepareRide"'))).toHaveLength(1);
  expect(enclave.requests.filter((r) => r.body.includes('"bookRide"'))).toHaveLength(2);
  // spec/concierge/ridePlanning.md, "Story: Ride day"
  await expect.element(check).toHaveAttribute("data-story", 'spec/concierge/ridePlanning.md, "Story: Ride day"');
  await expect.element(check).toHaveAttribute("data-quint", "canAcceptRequest");
  const state = { ...snapshot.rides, rides: [{ ...ride, vendorRef: "matched-receipt" }] };
  observed = { householdId: 2, state };
  await act(() => userEvent.click(check));
  await expect.poll(() => enclave.requests.some((r) => r.method === "GET" && r.path.endsWith("/rides"))).toBe(true);
  expect((await runtime.runPromise(care.snapshot())).rides.rides[0].vendorRef).toBe("");
  observed = { householdId: "household-1", state };
  await act(() => userEvent.click(check));
  await expect.poll(async () => (await read()).rides.rides[0].vendorRef, atCloud).toBe("matched-receipt");
  await expect.element(page.getByText("Booked", { exact: true }), atCloud).toBeVisible();
  expect(enclave.requests.filter((r) => r.body.includes('"bookRide"'))).toHaveLength(2);
}, journey);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("A ride the service never got can be booked again or cancelled, and so can the ride there when only the ride home was lost", async () => {
  let look: Record<string, unknown> = {};
  let checking = false;
  const enclave = fakeEnclave((r) => checking && r.body.includes('"cancelRide"') ? 409 : 200, {
    rideBooking: { pending: true, reconciliationRequired: true }, rideStatus: () => look,
  });
  const runtime = await rideTablet(enclave.client, { reminders: [], householdId: "household-1" });
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const read = async () => (await runtime.runPromise(care.snapshot())).rides;
  const posts = (action: string) => enclave.requests.filter((r) => r.path.endsWith("/rides") && r.body.includes(`"${action}"`)).map((r) => (JSON.parse(r.body) as { id: string }).id);
  const request = async (id: string, destination: string) => {
    await act(() => runtime.runPromise(care.prepareAndQuoteRide({
      id, destination, purpose: "Errand", calendarRef: "", whenMode: "Now", whenMin: 0, returnMode: "ReturnAt", fareCents: 1800, provider: "UberHealth",
    })));
    await act(() => runtime.runPromise(care.bookRide(id)));
  };
  const answer = async (notReceived: readonly string[], refs: Readonly<Record<string, string>> = {}) => {
    const state = await read();
    look = { householdId: "household-1", state: { ...state, rides: state.rides.map((r) => ({ ...r, vendorRef: refs[r.id] ?? r.vendorRef })) }, notReceived };
    await act(() => runtime.runPromise(care.checkRideRequest()));
  };
  const phases = async () => (await read()).rides.map((r) => [r.id, r.phase, r.vendorRef]);

  await request("library", "Library");
  await expect.element(page.getByRole("button", { name: "Page 6", exact: true }), atCloud).toBeEnabled();
  await click("Page 6");
  await act(() => userEvent.click(page.getByRole("button", { name: /^Rides\b/ })));
  const again = page.getByRole("button", { name: "Book ride", exact: true });
  await expect.element(page.getByText("Waiting for the ride service to confirm.").first(), atCloud).toBeVisible();
  await expect.element(again).not.toBeInTheDocument();
  await answer(["library", "library-home"]);
  await expect.element(page.getByText("The ride service didn’t get this request. No car is booked.").first()).toBeVisible();
  await expect.element(again.first()).toHaveAttribute("data-story", 'spec/concierge/ridePlanning.md, "Story: Book a ride"');
  await expect.element(again.first()).toHaveAttribute("data-quint", "bookRide");
  await expect.element(again.first()).toHaveAttribute("data-tablet-only", "true");
  const asked = await read();
  look = { householdId: "household-1", state: { ...asked, rides: asked.rides.map((r) => ({ ...r, vendorRef: `trip-${r.id}` })) }, notReceived: [] };
  await act(() => userEvent.click(again.first()));
  await expect.poll(phases, atCloud).toEqual([["library", "Requested", "trip-library"], ["library-home", "Requested", "trip-library-home"]]);
  expect(posts("bookRide")).toEqual(["library", "library"]);
  await expect.element(again).not.toBeInTheDocument();

  await request("park", "Park");
  checking = true;
  await answer([]);
  await act(() => runtime.runPromise(care.cancelRide("park")));
  expect((await phases()).slice(2)).toEqual([["park", "Requested", ""], ["park-home", "Requested", ""]]);
  checking = false;
  await answer(["park", "park-home"]);
  await act(() => runtime.runPromise(care.cancelRide("park")));
  expect((await phases()).slice(2)).toEqual([["park", "Cancelled", ""], ["park-home", "Cancelled", ""]]);

  await request("museum", "Museum");
  await answer(["museum-home"], { museum: "trip-museum" });
  const before = posts("cancelRide").length;
  await act(() => runtime.runPromise(care.cancelRide("museum")));
  expect((await phases()).slice(4)).toEqual([["museum", "Cancelled", "trip-museum"], ["museum-home", "Cancelled", ""]]);
  expect(posts("cancelRide").slice(before)).toEqual(["museum"]);
}, journey);

// spec/concierge/ridePlanning.md, "Story: The ride home"
// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("A ride home requires a new confirmed estimate and a separate tap, even after a failed quote", async () => {
  const outbound = fakeEnclave();
  const before = ManagedRuntime.make(application(undefined, undefined, {
    native: false, care: seededCareBoundary(outbound.client, { reminders: [] }),
  }));
  const owner = await before.runPromise(Effect.service(CarePlatform));
  const arrive = async () => {
    try {
      await before.runPromise(owner.prepareAndQuoteRide({
        id: "clinic-there", destination: "Main St Clinic", purpose: "MedicalAppointment", calendarRef: "eye-test",
        whenMode: "Now", whenMin: 20, returnMode: "ReturnWhenReady", fareCents: 1800, provider: "UberHealth",
      }));
      const { rides } = await before.runPromise(owner.bookRide("clinic-there"));
      expect(rides.rides).toMatchObject([{ phase: "DriverAssigned", returnMode: "ReturnWhenReady", rideHomeId: "" }]);
      return { ...rides, rides: [{ ...rides.rides[0], phase: "Arrived", endedAt: rides.clock }] };
    } finally {
      await before.dispose();
    }
  };
  const state = await arrive();
  let accepted = false;
  const enclave = fakeEnclave(undefined, {
    rideStatus: () => ({ householdId: "household-1", vertical: "rides", state }),
    ridePrice: (quote) => ({ ...quote, fareCents: accepted ? 2100 : 0, fareMaxCents: accepted ? 2300 : 0 }),
    rideBooking: { result: { receipt: { tripRef: "return-trip" } } },
  });
  const runtime = await rideTablet(enclave.client, { rides: undefined, reminders: [] });
  const care = await runtime.runPromise(Effect.service(CarePlatform));
  const read = async () => (await runtime.runPromise(care.snapshot())).rides.rides;
  const requests = (action: string) => enclave.requests.filter((r) => r.path.endsWith("/rides") && r.body.includes(`"action":"${action}"`));
  await expect.poll(read, atCloud).toMatchObject([{ id: "clinic-there", phase: "Arrived" }]);
  await click("Page 6");
  await act(() => userEvent.click(page.getByRole("button", { name: /^Rides\b/ })));
  const action = page.getByRole("button", { name: "Ready to go home" });
  const book = page.getByRole("button", { name: "Book ride", exact: true });
  const story = 'spec/concierge/ridePlanning.md, "Story: The ride home"';
  await expect.element(action, atCloud).toHaveAttribute("data-story", story);
  await expect.element(action).toHaveAttribute("data-quint", "triggerReadyToGoHome");
  await act(() => userEvent.click(action));
  await expect.poll(() => requests("quoteRide").length, atCloud).toBe(1);
  await expect.element(action, atCloud).not.toBeInTheDocument();
  await expect.element(book).not.toBeInTheDocument();
  await expect.element(page.getByText("Price unavailable", { exact: true }), atCloud).toBeVisible();
  await expect.element(page.getByText(/\$0\.00/)).not.toBeInTheDocument();
  expect(await read()).toMatchObject([
    { id: "clinic-there", rideHomeId: "clinic-there-home", phase: "Arrived" },
    { id: "clinic-there-home", phase: "Quoting", attempts: 0, pickup: "Main St Clinic", destination: "Home" },
  ]);
  expect(requests("bookRide")).toHaveLength(0);
  accepted = true;
  const price = page.getByRole("button", { name: "Check return price" });
  await expect.element(price).toHaveAttribute("data-story", 'spec/concierge/ridePlanning.md, "Story: Book a ride"');
  await expect.element(price).toHaveAttribute("data-quint", "quoteRide");
  await act(() => userEvent.click(price));
  await expect.element(page.getByText("Estimated price: $21.00 – $23.00"), atCloud).toBeVisible();
  await expect.element(action).not.toBeInTheDocument();
  await expect.element(price).not.toBeInTheDocument();
  expect(requests("triggerReadyToGoHome")).toHaveLength(1);
  expect(requests("quoteRide")).toHaveLength(2);
  expect(requests("bookRide")).toHaveLength(0);
  const [, home] = await read();
  expect(home).toMatchObject({ phase: "Quoted", attempts: 0, vendorRef: "", quote: { returnFareCents: 0, fareCents: 2100 } });
  expect(home.quote.quoteRef).not.toBe(state.rides[0].quote.quoteRef);
  await expect.element(book).toHaveAttribute("data-story", 'spec/concierge/ridePlanning.md, "Story: Book a ride"');
  await expect.element(book).toHaveAttribute("data-quint", "bookRide");
  await act(() => userEvent.click(book));
  await expect.poll(read, atCloud).toMatchObject([
    { id: "clinic-there", phase: "Arrived" },
    { id: "clinic-there-home", phase: "Requested", vendorRef: "return-trip", attempts: 1 },
  ]);
  await expect.element(action).not.toBeInTheDocument();
  await expect.element(book).not.toBeInTheDocument();
  expect(requests("bookRide")).toHaveLength(1);
  expect(JSON.parse(requests("bookRide")[0].body)).toMatchObject({ id: "clinic-there-home" });
}, 60_000);

// spec/app/calendarView.md, "Story: Open the bill behind a calendar entry"
// spec/app/handoffs.md, "Story: Start paying a bill from the bill itself"
// spec/app/handoffs.md, "Story: Return to the task and see its actual result"
it("A calendar bill shows its payment status and opens only its verified website without submitting", async () => {
  const runtime = ManagedRuntime.make(application(undefined));
  await mount(runtime);
  await setTabletOnline(runtime);
  await tapHomeCalendar();
  const tablet = await runtime.runPromise(builtInCalendar);
  const { owner, calendarId, timezone } = await runtime.runPromise(tablet.get());
  const startAt = midnight(dayOf(Date.now())) + 10 * hour;
  const billOrigin = "https://utility.example";
  await act(() => runtime.runPromise(tablet.send({
    type: "importBillOccurrence", scheduleVerified: true,
    entry: {
      identity: { ...noIdentity, owner, calendarId, occurrenceId: "water-dec", kind: "Bill", billRef: "invoice-dec", billOrigin, billAccount: "account-a", sourceRef: "water-message" },
      details: { ...noDetails, title: "Water bill", startAt, endAt: startAt + hour, timezone, seriesId: "water-cycle", recurrence: "Monthly" },
    },
    billEvidence: { owner, origin: billOrigin, account: "account-a", bill: "invoice-dec", sourceRef: "water-message", verified: true },
  }, sentBy("ViewStore"))));
  await act(() => userEvent.click(row("Water bill")));
  await expect.element(page.getByRole("status", { name: "Payment: Not checked yet" })).toBeVisible();
  await expect.element(page.getByRole("radiogroup", { name: "Getting there" })).not.toBeInTheDocument();
  const open = page.getByRole("button", { name: "Help me pay this bill" });
  await expect.element(open).toHaveAttribute("data-story", 'spec/app/handoffs.md, "Story: Start paying a bill from the bill itself"');
  await expect.element(open).toHaveAttribute("data-quint", "offersHelpToPay");
  const state = () => runtime.runSync(Effect.flatMap(Workspaces, (m) => m.get()));
  const before = state().commitment;
  await click("Delete");
  await expect.element(open).not.toBeInTheDocument();
  await click("Keep it");
  await act(() => userEvent.click(open));
  await expect.poll(() => state().device.surface).toBe("Browser");
  expect(state().browser.tabs.some((t) => URL.canParse(t.history[t.cursor]) && new URL(t.history[t.cursor]).origin === billOrigin)).toBe(true);
  expect(state().commitment).toEqual(before);
  // spec/app/calendar.md, "Story: Keep repeating entries distinct"
  const cycle = (await runtime.runPromise(tablet.get())).entries.filter((entry) => entry.committed.seriesId === "water-cycle");
  expect(cycle.map((entry) => entry.identity.billRef)).toEqual(["invoice-dec"]);
}, journey);

// spec/app/calendar.md, "Story: Keep repeating entries distinct"
// spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
it.each([
  {
    timezone: "America/New_York", anchor: "2026-03-01T05:00:00Z", start: "2026-03-08T05:00:00Z", end: "2026-03-09T04:00:00Z",
    localTime: "2026-03-01T07:30:00Z", nextValid: "2026-03-15T06:30:00Z",
  },
  {
    timezone: "Europe/Berlin", anchor: "2026-10-17T22:00:00Z", start: "2026-10-24T22:00:00Z", end: "2026-10-25T23:00:00Z",
    localTime: "2026-10-18T00:30:00Z", nextValid: "2026-10-25T00:30:00Z",
  },
])("The tablet keeps all-day local midnights and one valid weekly wall time in $timezone", async ({ timezone, anchor, start, end, localTime, nextValid }) => {
  const { open } = localReminderClock();
  const now = Date.parse(anchor) + 12 * hour;
  vi.setSystemTime(now);
  const runtime = open(now);
  await mount(runtime);
  await tapHomeCalendar();
  const tablet = await runtime.runPromise(builtInCalendar);
  const { owner, calendarId } = await runtime.runPromise(tablet.get());
  const weekly = (id: string, title: string, startAt: number, allDay: boolean) => {
    const incoming = save(approveSave(create(newEntry, {
      ...noIdentity, owner, calendarId, occurrenceId: id,
    }, {
      ...noDetails, title, startAt, endAt: startAt + (allDay ? day : hour), timezone, allDay, seriesId: id, recurrence: "Weekly",
    }, "CalendarUser"), 1, "CalendarUser"), 1, true, "CalendarStore");
    return act(() => runtime.runPromise(tablet.send({ type: "publishOccurrence", incoming, seriesVersion: 0, scheduleVerified: true }, sentBy("ViewStore"))));
  };
  await weekly("all-day", "Museum day", Date.parse(anchor), true);
  await weekly("clock", "Early bus", Date.parse(localTime), false);
  await expect.element(row("Museum day").first()).toBeVisible();
  const entries = async () => (await runtime.runPromise(tablet.get())).entries;
  await expect.poll(async () => (await entries()).some((entry) => entry.identity.occurrenceId === "clock@2")).toBe(true);
  const stored = await entries();
  const allDay = stored.find((entry) => entry.identity.occurrenceId === "all-day@1");
  expect(allDay?.committed).toMatchObject({ allDay: true, startAt: Date.parse(start), endAt: Date.parse(end) });
  const buses = stored.filter((entry) => entry.committed.seriesId === "clock" && entry.committed.startAt > Date.parse(localTime))
    .map((entry) => entry.committed.startAt).sort((a, b) => a - b);
  expect(buses[0]).toBe(Date.parse(nextValid));
  expect(buses.filter((at) => at >= Date.parse(start) && at < Date.parse(end))).toHaveLength(timezone === "Europe/Berlin" ? 1 : 0);
}, journey);

// spec/app/calendarView.md, "Saving a repeating event updates its whole series through the same form"
// spec/app/wholeNumbers.md, "Months and weeks before the start count back whole years and weeks"
it("A monthly appointment changed in January keeps its first day in December", async () => {
  const december = Date.UTC(2026, 11, 15) / day;
  const january = Date.UTC(2027, 0, 15) / day;
  const { open } = localReminderClock();
  const now = midnight(december + 28) + 12 * hour;
  vi.setSystemTime(now);
  const runtime = open(now);
  await mount(runtime);
  await tapHomeCalendar();
  const tablet = await runtime.runPromise(builtInCalendar);
  const view = () => runtime.runPromise(tablet.get());
  const { owner, calendarId, timezone } = await view();
  const at = (n: number) => ({ startAt: midnight(n) + 10 * hour, endAt: midnight(n) + 11 * hour });
  const incoming = save(approveSave(create(newEntry, {
    ...noIdentity, owner, calendarId, occurrenceId: "choir-lunch",
  }, {
    ...noDetails, title: "Choir lunch", ...at(december), timezone, seriesId: "choir-lunch", recurrence: "Monthly",
  }, "CalendarUser"), 1, "CalendarUser"), 1, true, "CalendarStore");
  await act(() => runtime.runPromise(tablet.send({ type: "publishOccurrence", incoming, seriesVersion: 0, scheduleVerified: true }, sentBy("ViewStore"))));
  const saved = async () => (await view()).entries.filter((entry) => entry.phase === "Saved" && entry.committed.startAt <= at(january).startAt)
    .map(({ identity, committed }) => ({ id: identity.occurrenceId, location: committed.location, startAt: committed.startAt, endAt: committed.endAt }))
    .sort((a, b) => a.startAt - b.startAt);
  await expect.poll(saved).toEqual([{ id: "choir-lunch", location: "", ...at(december) }, { id: "choir-lunch@1", location: "", ...at(january) }]);

  const { entries, generation } = await view();
  const second = entries.find((entry) => entry.identity.occurrenceId === "choir-lunch@1");
  if (second === undefined) throw new Error("the January Choir lunch is not on the tablet");
  const details = { ...second.committed, location: "The club house" };
  const proposals = await runtime.runPromise(Effect.service(Proposal));
  const spoken: Request = { generation: 1, workVersion: 1, origin: "Spoken" };
  const tapped: Request = { generation: 2, workVersion: 1, origin: "Tapped" };
  await act(() => runtime.runPromise(proposals.send({
    type: "propose", request: spoken, now: spoken,
    ask: { tag: "ChangeAsk", target: 0, review: { id: "choir-lunch@1", details, committedRevision: second.revision, calendarGeneration: generation } },
  }, sentBy("Grace"))));
  const asked = await runtime.runPromise(proposals.get());
  await act(() => runtime.runPromise(proposals.send({ type: "agree", given: consent(tapped, asked.spent + 1, proposalOf(asked)), now: tapped }, sentBy("Person"))));
  await expect.element(page.getByText("The club house")).toBeVisible();
  await expect.poll(saved).toEqual([
    { id: "choir-lunch", location: "The club house", ...at(december) }, { id: "choir-lunch@1", location: "The club house", ...at(january) },
  ]);
  await click("Back to Calendar");
  await click("Today");
  for (let i = 0; i < 4; i++) await click("Previous week");
  await opensOn("Choir lunch", december);
}, journey);
