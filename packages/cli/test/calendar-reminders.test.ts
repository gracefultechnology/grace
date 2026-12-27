import { pathToFileURL } from "node:url";
import { chromium, type Locator, type Page } from "playwright";
import { expect, test } from "vitest";
import { readCamilla } from "../src/commands/proto.ts";
import { prototypePage, prototypeRoot } from "./prototype-browser.ts";

const calendarOptions = { timeout: 7000, fixedTimeUtc: "2026-12-15T08:05:00Z" };
const morning = { timeout: 15_000, fixedTimeUtc: "2026-12-15T09:45:00Z" };
const story = 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"';

async function press(surface: Locator, name: string, action: string, source = story) {
  const button = surface.getByRole("button", { name, exact: true });
  await button.waitFor({ state: "visible" });
  expect(await button.getAttribute("data-story")).toBe(source);
  expect(await button.getAttribute("data-quint")).toBe(action);
  await button.click();
}

type PrototypeWindow = {
  GraceCore: { X: { online: boolean; vol: number; muted: boolean; cal: { events: { id: number | string; title: string; day: Date; where?: string; who?: string; getThere?: string }[] }; files: { docs: { name: string }[] } }; D0: Date; render: () => void; S: { view: string; site: object; g: { text?: string; state: string } | null } };
  LAYER: { problems: string[]; open: (id: string) => void; run: (name: string, value: string) => void; need: { (name: "chaseCoSign"): { state: () => string; summary: () => string; approve: () => void }; (name: "hazard"): { kindOf: (words: string) => string | null }; (name: "rides"): { list: () => { id: number }[]; approve: (id: number) => boolean }; (name: "reminders"): { plans: () => { title: string; schedule: string }[] }; (name: "calling"): { state: () => { call: { who: string; phase: string } | null; share: { control: boolean } | null }; helper: { calls: (name: string, wantsScreen: string) => void; takesControl: () => void } } } };
};

async function inBrowser(options: Parameters<typeof prototypePage>[1], walk: (page: Page) => Promise<void>) {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, options);
    await walk(page);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}

const inPrototype = (options: Parameters<typeof prototypePage>[1], walk: (page: Page) => Promise<void>) => inBrowser(options, async (page) => {
  await walk(page);
  expect(await page.evaluate(() => (window as unknown as PrototypeWindow).LAYER.problems)).toEqual([]);
});

const inPlainPrototype = (options: Parameters<typeof prototypePage>[1], walk: (page: Page) => Promise<void>) => inBrowser({ ...options, servedHtml: readCamilla(prototypeRoot) }, walk);

const openApp = (page: Page, id: string) => page.evaluate((view) => (window as unknown as PrototypeWindow).LAYER.open(view), id);

const onSusansPhone = (page: Page, action: string, value = "") =>
  page.evaluate(([name, given]) => (window as unknown as PrototypeWindow).LAYER.run(name, given), [action, value] as const);

const goHome = (page: Page) => onSusansPhone(page, "rides-go-home");

const susansPhone = (page: Page) => page.locator("#gxPhoneScreen");

const saveTitle = async (page: Page, title: string) => {
  const phone = susansPhone(page);
  await phone.getByRole("textbox", { name: "What is it?" }).fill(title);
  await phone.getByRole("button", { name: "Save", exact: true }).click();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
};

const shownView = (page: Page) => page.evaluate(() => (window as unknown as PrototypeWindow).GraceCore.S.view);

const visitOnCalendar = (page: Page) => page.evaluate(() => (window as unknown as PrototypeWindow).GraceCore.X.cal.events.some((event) => event.id === "gx-sv-visit"));

const reminderSchedule = (page: Page, title: string) => page.evaluate((wanted) => (window as unknown as PrototypeWindow).LAYER.need("reminders").plans().find((plan) => plan.title === wanted)?.schedule, title);

const calendarTitles = (page: Page) => page.evaluate(() => (window as unknown as PrototypeWindow).GraceCore.X.cal.events.map((event) => event.title));

const appointmentIsToday = (page: Page) => page.evaluate(() => {
  const { X, D0 } = (window as unknown as PrototypeWindow).GraceCore;
  const [appointment] = X.cal.events;
  if (appointment) appointment.day = D0;
});

const tabletOnline = (page: Page, online: boolean) => page.evaluate((value) => {
  const { X, render } = (window as unknown as PrototypeWindow).GraceCore;
  X.online = value;
  render();
}, online);

const lunchIsNext = (page: Page, where: string) => page.evaluate((place) => {
  const { X } = (window as unknown as PrototypeWindow).GraceCore;
  X.cal.events = X.cal.events.filter((event) => event.title === "Lunch with Susan");
  const [lunch] = X.cal.events;
  if (lunch) Object.assign(lunch, { where: place, getThere: "car" });
}, where);

const tapState = (page: Page, name: string) => page.locator(".gx-states").getByRole("button", { name, exact: true }).click();

const susanApprovesRide = (page: Page) => page.evaluate(() => {
  const rides = (window as unknown as PrototypeWindow).LAYER.need("rides");
  return rides.list().some((ride) => rides.approve(ride.id));
});

const tapInBox = (page: Page, name: string | RegExp) => page.locator("#axScrim").getByRole("button", { name, exact: true }).click();

const tap = (page: Page, name: string | RegExp) => page.locator("#apg").getByRole("button", { name, exact: true }).click();

async function say(page: Page, words: string) {
  if (!await page.locator("#msgs").isVisible()) await page.locator("#askB").click();
  await page.evaluate((said) => {
    const field = document.querySelector<HTMLTextAreaElement>("#simText");
    if (field) field.value = said;
    document.querySelector<HTMLButtonElement>("#simGo")?.click();
  }, words);
}

const answer = (page: Page) => expect.poll(() => page.evaluate(() => {
  const said = (window as unknown as PrototypeWindow).GraceCore.S.g;
  return said?.state === "done" ? said.text : "";
}), { timeout: 20_000 });

async function askSusanForPlumber(page: Page, id: "mike" | "lake") {
  await openApp(page, "services");
  await tap(page, "Plumber");
  await page.locator('#apg [data-t="sv-problem"]').filter({ hasText: "Kitchen sink is leaking" }).click();
  await tap(page, "Get prices");
  await page.locator("#apg").getByText(/^I suggest /).waitFor();
  await page.locator(`#apg [data-t="sv-pro-${id}"]`).click();
  await tapInBox(page, "Ask Susan to OK it");
}

async function bookPlumber(page: Page, id: "mike" | "lake", name: string) {
  await askSusanForPlumber(page, id);
  await onSusansPhone(page, "cmp-sv-approve", id);
  await page.locator("#apg").getByText(new RegExp(`^${name} comes `)).waitFor();
}

// spec/app/calendar.md, "Story: Be reminded at the time and say I did it"
// spec/app/calendar.md, "Story: See a reminder and choose what to do"
// spec/app/calendarView.md, "Story: See a due reminder and open its event"
// spec/app/notices.md, "Story: Hear about an appointment wherever I am"
// spec/app/notices.md, "Story: A due reminder wakes the tablet into its sheet"
// spec/app/calendars.md, "Story: See today's reminders at a glance on Home"
test("A reminder sheet has its own actions and a calendar notice closes independently", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, calendarOptions);
    const appointment = page.getByRole("button", { name: "A reminder is due", exact: true });
    const reminder = page.getByRole("button", { name: "Reminder is due", exact: true });
    const notice = page.locator("#axBan");
    const sheet = page.locator("#gxSheet");
    await appointment.click();
    expect(await notice.getByRole("button", { name: "Later" }).count()).toBe(0);
    await press(notice, "Close", "closeAppointment", 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"');
    expect(await notice.getByRole("button", { name: "See details" }).count()).toBe(0);
    await appointment.click();
    await press(notice, "See details", "openReminder", 'spec/app/calendarView.md, "Story: See a due reminder and open its event"');
    await page.locator("#apg").getByText(/Dr. Patel/).first().waitFor();
    expect(await notice.getByRole("button", { name: "See details" }).count()).toBe(0);
    await page.locator("#awin").getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("button", { name: "Reminders today" }).waitFor();
    await appointment.click();
    await reminder.click();
    await sheet.getByRole("heading", { name: "Water the plants" }).waitFor();
    expect(await notice.getByRole("button", { name: "See details" }).count()).toBe(0);
    for (let attempt = 0; attempt < 2; attempt++) {
      await press(sheet, "Remind me in 15 minutes", "snooze", 'spec/app/calendar.md, "Story: See a reminder and choose what to do"');
      expect(await sheet.getByRole("heading").count()).toBe(0);
      await reminder.click();
    }
    expect(await sheet.getByRole("button", { name: "Remind me in 15 minutes" }).count()).toBe(0);
    await press(sheet, "I did it", "markDone");
    await notice.getByText(/Water the plants · Done/).waitFor();
    await reminder.click();
    await sheet.getByRole("heading", { name: "Glass of water" }).waitFor();
    await press(sheet, "Not today", "skipReminder");
    await notice.getByText("Glass of water skipped today").waitFor();
    await notice.getByRole("button", { name: "Close" }).click();
    await press(notice, "Close", "closeAppointment", 'spec/app/notices.md, "Story: Hear about an appointment wherever I am"');
    const summary = page.getByRole("button", { name: "Reminders today" });
    await summary.waitFor();
    expect(await summary.textContent()).toContain("2 of 4");
    await press(page.locator("#apg"), "Reminders today", "reminderRow", 'spec/app/calendars.md, "Story: See today\'s reminders at a glance on Home"');
    await page.locator("#apg").getByText(/Skipped today/).first().waitFor();
    await page.clock.setFixedTime(new Date("2026-12-15T20:25:00Z"));
    await reminder.click();
    await sheet.getByRole("heading", { name: "Check the mail" }).waitFor();
    await press(sheet, "I did it", "markDone");
    await notice.getByText(/Check the mail · Done/).waitFor();
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60_000);

// spec/app/handoffs.md, "Story: Open an event from Home"
// spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
// spec/app/calendar.md, "Story: Get to an appointment"
test("A Home appointment reopens from Calendar and a ride stays a draft until a separate tap", async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await prototypePage(browser, calendarOptions);
    await page.locator('#rail [data-rail="Home"]').click();
    const card = page.locator("#home").getByRole("button", { name: /^Calendar:/ });
    const appointment = card.locator("[data-ev]").filter({ hasText: "Dr. Patel" });
    expect(await appointment.getAttribute("data-story")).toBe('spec/app/handoffs.md, "Story: Open an event from Home"');
    expect(await appointment.getAttribute("data-quint")).toBe("openHomeEvent");
    await appointment.click();
    const details = page.locator("#apg");
    await details.getByText(/214 Main Street/).first().waitFor();
    const choices = details.getByRole("group", { name: "Getting there" });
    const source = 'spec/app/calendar.md, "Story: Get to an appointment"';
    await press(choices, "I’ll get there myself", "chooseGettingThere", source);
    await page.locator("#awin").getByRole("button", { name: "Back", exact: true }).click();
    const event = details.locator('[data-ax^="ev:"]').filter({ hasText: "Dr. Patel" });
    expect(await event.getAttribute("data-story")).toBe('spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"');
    expect(await event.getAttribute("data-quint")).toBe("visibleEntries");
    await event.click();
    expect(await choices.getByRole("button", { name: "I’ll get there myself" }).getAttribute("aria-pressed")).toBe("true");
    await press(choices, "Book a ride", "offersRide", source);
    await page.locator('[data-t="rides-pickup"]').waitFor();
    await page.locator('[data-t="rides-book"]').waitFor();
    expect(await page.getByText(/Your rides? (?:is|are) booked/).count()).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60_000);

// spec/concierge/ridePlanning.md, "Story: Susan approves a ride"
// spec/concierge/groceryAndErrands.md, "Story: Over the limit"
// spec/app/files.md, "A photo offers Video call only to the family member who sent it, while she can call them"
// spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"
test("While video calling is off, no screen offers a video call and each still has a button that works", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const videoCalls = page.locator("#screen").getByRole("button", { name: /Video call/ });
    await page.locator("#gxStates").getByRole("button", { name: "Susan says not now" }).first().click();
    await app.getByRole("heading", { name: "Susan said not now" }).waitFor();
    expect(await videoCalls.count()).toBe(0);
    await tap(page, "Close");
    await expect.poll(() => shownView(page)).toBe("home");
    await onSusansPhone(page, "cp-every-time");
    await openApp(page, "delivery");
    await tap(page, "Ask Susan to OK it");
    await onSusansPhone(page, "cmp-ds-not-now");
    await app.getByRole("heading", { name: "Susan said not now" }).waitFor();
    expect(await videoCalls.count()).toBe(0);
    await tap(page, "Change order");
    await app.getByRole("button", { name: "Ask Susan to OK it" }).waitFor();
    await openApp(page, "photos");
    await app.getByRole("button", { name: /^Photo from Susan/ }).first().click();
    await app.getByRole("button", { name: "Share", exact: true }).waitFor();
    expect(await videoCalls.count()).toBe(0);
    await say(page, "Help me, I fell");
    await page.locator("#screen").getByRole("button", { name: "Call Susan from my phone" }).click({ timeout: 20_000 });
    expect(await videoCalls.count()).toBe(0);
    await answer(page).toBe("Please use your phone to call Susan.");
  });
}, 120_000);

// spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
// spec/concierge/groceryAndErrands.md, "Story: Check delivery status"
// spec/concierge/homeServices.md, "Story: Check service visit status"
test("Tapping the groceries or the plumber's visit in Calendar opens that order or visit", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    await openApp(page, "delivery");
    await tap(page, /^Check out/);
    await page.locator("#pg").getByRole("button", { name: "Place order" }).click();
    await bookPlumber(page, "mike", "Mike’s Plumbing");
    await openApp(page, "calendar");
    await app.locator('[data-ax^="ev:"]').filter({ hasText: "Groceries arrive" }).click();
    await app.getByText("Hillside Market").first().waitFor();
    expect(await shownView(page)).toBe("delivery");
    await openApp(page, "calendar");
    await app.locator('[data-ax^="ev:"]').filter({ hasText: "Mike’s Plumbing" }).click();
    await app.getByText(/^Mike’s Plumbing comes /).waitFor();
    expect(await shownView(page)).toBe("services");
  });
}, 120_000);

// spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"
// spec/shared/careCircle.md, "Story: Tell Susan something is wrong at home"
test("After a gas report Grace still answers follow-ups about it, and ordinary questions get ordinary answers", async () => {
  await inPrototype(morning, async (page) => {
    const emergencyReply = (words: string) => page.evaluate((said) => (window as unknown as PrototypeWindow).LAYER.need("hazard").kindOf(said) === "fixed", words);
    const ordinary = ["When is lunch with Susan?", "I’m out of milk", "Is it safe to eat old eggs?", "Tell me my reminders", "Read me the message from David"];
    await say(page, "I smell gas");
    await answer(page).toBe("Susan’s phone got your message.");
    for (const words of ordinary) expect(await emergencyReply(words), words).toBe(false);
    for (const words of ["I’m out of the house", "I’m outside", "Did Susan get my message?", "Does Susan know?", "Did you tell Susan?", "Is it safe to go back in?", "Can I go in now?"]) expect(await emergencyReply(words), words).toBe(true);
    await onSusansPhone(page, "cmp-hz-handled");
    await onSusansPhone(page, "cmp-hz-handled");
    for (const words of ordinary) expect(await emergencyReply(words), words).toBe(false);
    await say(page, "Is it safe to go back in?");
    await answer(page).toBe("I can’t tell if it’s safe. Stay outside until someone has checked the house. Susan saw your message.");
    await page.clock.setFixedTime(new Date("2026-12-15T11:00:00Z"));
    expect(await emergencyReply("Can I go in now?")).toBe(false);
    await say(page, "When is lunch with Susan?");
    await answer(page).toMatch(/^(?!.*saw your message).+/);
  });
}, 120_000);

// spec/concierge/homeServices.md, "Story: Visit day"
test("A visit that isn't fixed yet can be finished, or left so someone else can be found", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const plumberLeavesUnfixed = async () => {
      await page.locator("#gxStates").getByRole("button", { name: "Plumber is here" }).click();
      await tap(page, "Dan is finished");
      await tap(page, "Not yet");
    };
    await plumberLeavesUnfixed();
    await tap(page, "It’s fixed");
    await app.getByText("Fixed", { exact: true }).waitFor();
    await plumberLeavesUnfixed();
    await tap(page, "Ask Lakeside to come back");
    await app.getByText(/^Lakeside said they’ll come back/).waitFor();
    await tap(page, "Find someone else");
    expect(await visitOnCalendar(page)).toBe(false);
    await tap(page, "Electrician");
    await app.locator('[data-t="sv-problem"]').first().click();
    await tap(page, "Get prices");
    await app.getByText(/^I’m calling \d electricians/).waitFor();
  });
}, 120_000);

// spec/concierge/homeServices.md, "Story: Visit day"
// spec/concierge/homeServices.md, "Cancelling a hired visit waits for the business to hear it"
test("A visit can be cancelled on the day it is due, where Grace says to tap", async () => {
  await inPrototype(morning, async (page) => {
    await bookPlumber(page, "lake", "Lakeside Drain Co.");
    await say(page, "Cancel the plumber");
    await answer(page).toMatch(/^Tap Cancel visit if you want to cancel Lakeside Drain Co\./);
    await page.locator('#apg [data-t="sv-cancel"]').click();
    await page.locator('#axScrim [data-t="sv-cancel-yes"]').click();
    await page.locator("#apg").getByText("Lakeside knows").waitFor();
    expect(await visitOnCalendar(page)).toBe(false);
  });
}, 120_000);

// spec/concierge/homeServices.md, "Story: A problem at home pauses other visits and keeps the job that fixes it"
test("Looking for a plumber during a leak keeps the booked visit until it is cancelled", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    await bookPlumber(page, "mike", "Mike’s Plumbing");
    await say(page, "Water won’t stop running");
    await page.locator("#gxSheet").getByRole("button", { name: "Find a plumber now" }).click();
    await app.getByText(/^Mike’s Plumbing comes /).waitFor();
    await app.getByText("To find someone sooner, tap Cancel visit. Then I can find a plumber who can come now.").waitFor();
    expect(await visitOnCalendar(page)).toBe(true);
    await page.locator('#apg [data-t="sv-cancel"]').click();
    await page.locator('#axScrim [data-t="sv-cancel-yes"]').click();
    await app.locator('[data-t="sv-find-now"]').click();
    await app.getByText(/^I’m calling 3 plumbers/).waitFor();
    expect(await visitOnCalendar(page)).toBe(false);
  });
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    await askSusanForPlumber(page, "lake");
    await app.getByRole("button", { name: "Stop asking Susan" }).waitFor();
    await onSusansPhone(page, "cmp-sv-not-now");
    await app.getByRole("button", { name: "Choose another plumber" }).waitFor();
    await say(page, "Water won’t stop running");
    await page.locator("#gxSheet").getByRole("button", { name: "Find a plumber now" }).click();
    await app.getByText(/^I’m calling 3 plumbers/).waitFor();
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
// spec/concierge/ridePlanning.md, "Story: Susan approves a ride"
test("A ride never starts in the past, and says when she would get there late", async () => {
  await inPrototype({ ...morning, fixedTimeUtc: "2026-12-15T09:00:00Z" }, async (page) => {
    const app = page.locator("#apg");
    await appointmentIsToday(page);
    await onSusansPhone(page, "cp-every-time");
    await openApp(page, "rides");
    await tap(page, /^Dr\. Patel/);
    await app.getByRole("button", { name: "Pickup, Today 9:20 am. Change" }).waitFor();
    await tap(page, "Ask Susan to OK it");
    await app.getByRole("heading", { name: "Waiting for Susan’s OK" }).waitFor();
    await page.clock.setFixedTime(new Date("2026-12-15T09:45:00Z"));
    expect(await susanApprovesRide(page)).toBe(true);
    await app.getByText("Your car comes at 9:51 am.").waitFor();
  });
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    await appointmentIsToday(page);
    await openApp(page, "rides");
    await tap(page, /^Dr\. Patel/);
    await app.getByRole("button", { name: "Pickup, Now. Change" }).waitFor();
    await app.getByText("You get there at 10:19 am. That’s 19 minutes after Dr. Patel at 10 am.").waitFor();
    await tap(page, "Book ride");
    await app.getByText("Your car comes at 9:51 am.").waitFor();
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: The ride home"
test("The ride home is always after she gets there", async () => {
  await inPrototype({ ...morning, fixedTimeUtc: "2026-12-15T11:00:00Z" }, async (page) => {
    const app = page.locator("#apg");
    await openApp(page, "rides");
    await tap(page, "Riverside Library");
    await tap(page, "Pickup, Now. Change");
    await tapInBox(page, "Tomorrow");
    for (let quarter = 0; quarter < 20; quarter++) await tapInBox(page, "Pickup 15 minutes later");
    await tapInBox(page, "Use this time");
    await tap(page, "Ride home, No ride home. Change");
    await tapInBox(page, "At 4 pm");
    await tapInBox(page, "Use this time");
    await tap(page, "Book ride");
    await app.getByRole("heading", { name: "Your rides are booked" }).waitFor();
    expect(await app.innerText()).toMatch(/Pickup\s+Wednesday 3 pm\s+Get there\s+3:16 pm\s+Ride home\s+4 pm/);
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: No car came"
// spec/concierge/ridePlanning.md, "Story: Susan approves a ride"
test("Another car over Susan's limit waits for her OK", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    for (let step = 0; step < 4; step++) await onSusansPhone(page, "cp-limit", "rides:-1");
    await openApp(page, "rides");
    await tap(page, "Hillside Market");
    await tap(page, "Ask Susan to OK it");
    expect(await susanApprovesRide(page)).toBe(true);
    await app.getByRole("heading", { name: "Ride not booked" }).waitFor();
    await app.getByText("It costs about $18. Over $10, so Susan OKs it first.").waitFor();
    await tap(page, "Ask Susan to OK it");
    await app.getByRole("heading", { name: "Waiting for Susan’s OK" }).waitFor();
    expect(await susanApprovesRide(page)).toBe(true);
    await app.getByText(/^Your car comes at /).waitFor();
  });
}, 120_000);

// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
test("Susan's phone shows no appointment once Margaret stops sharing her calendar", async () => {
  await inPrototype({ timeout: 15_000, fixedTimeUtc: "2026-12-15T21:00:00Z" }, async (page) => {
    const phone = susansPhone(page);
    const next = phone.getByText("Next: Doctor’s appointment");
    const edit = phone.getByRole("button", { name: "Edit appointment" });
    await next.click();
    await edit.waitFor();
    await onSusansPhone(page, "people-calendar", "Susan");
    expect(await edit.count()).toBe(0);
    expect(await next.count()).toBe(0);
    await onSusansPhone(page, "cp-event-edit", "1");
    expect(await phone.getByRole("dialog", { name: "Edit appointment" }).count()).toBe(0);
    await onSusansPhone(page, "cp-event", "1");
    await onSusansPhone(page, "cp-remove-ask", "1");
    await onSusansPhone(page, "cp-reason", "It was added by mistake");
    await onSusansPhone(page, "cp-remove", "1");
    expect(await phone.getByText("Taken off").count()).toBe(0);
    await onSusansPhone(page, "people-calendar", "Susan");
    await next.waitFor();
  });
}, 120_000);

// spec/companion/sharedCalendar.md, "Story: Let Margaret take anything off, and give a reason when deleting someone else's entry"
test("An appointment Margaret puts back stays, and Susan can still undo the next one", async () => {
  await inPrototype(morning, async (page) => {
    const takeOff = async (id: string) => {
      await onSusansPhone(page, "cp-event", id);
      await onSusansPhone(page, "cp-remove-ask", id);
      await onSusansPhone(page, "cp-reason", "It was added by mistake");
      await onSusansPhone(page, "cp-remove", id);
    };
    await takeOff("2");
    await page.waitForTimeout(5000);
    await takeOff("3");
    await page.locator("#axBan").getByRole("button", { name: "Put it back", exact: true }).click();
    expect(await calendarTitles(page)).toContain("Lunch with Susan");
    await page.waitForTimeout(4000);
    expect(await calendarTitles(page)).toContain("Lunch with Susan");
    await susansPhone(page).getByRole("button", { name: "Undo", exact: true }).click();
    expect(await calendarTitles(page)).toContain("Hair appointment");
  });
}, 120_000);

// spec/companion/sharedCalendar.md, "A generic reminder uses the calendar's repeats, has no way of getting there, and works symmetrically from tablet and Companion"
test("Renaming a reminder from Susan's phone keeps its times and days until she changes them", async () => {
  await inPrototype(morning, async (page) => {
    const phone = susansPhone(page);
    const save = (title: string) => saveTitle(page, title);
    await onSusansPhone(page, "cp-reminder-edit", "water");
    await phone.getByText("10 am and 3 pm").waitFor();
    await save("Cold water");
    expect(await reminderSchedule(page, "Cold water")).toBe("Every day at 10 am and 3 pm");
    await onSusansPhone(page, "cp-reminder-edit", "trash");
    await phone.getByText("Mondays", { exact: true }).waitFor();
    await save("Trash out");
    expect(await reminderSchedule(page, "Trash out")).toBe("Mondays at 7 am");
    await onSusansPhone(page, "cp-reminder-edit", "trash");
    await phone.getByRole("button", { name: "Weekdays", exact: true }).click();
    await phone.getByRole("button", { name: "Time: more", exact: true }).click();
    await save("Trash out");
    expect(await reminderSchedule(page, "Trash out")).toBe("Weekdays at 7:15 am");
    await onSusansPhone(page, "cp-reminder-edit", "water");
    await phone.getByRole("button", { name: "Once", exact: true }).click();
    await phone.getByRole("button", { name: "Time: more", exact: true }).click();
    await save("Cold water");
    expect(await reminderSchedule(page, "Cold water")).toBe("Today at 10:15 am");
    await onSusansPhone(page, "cp-reminder-edit", "water");
    await phone.getByRole("button", { name: "Time: more", exact: true }).click();
    await save("Cold water");
    expect(await reminderSchedule(page, "Cold water")).toBe("Today at 10:30 am");
  });
}, 120_000);

// spec/app/calendar.md, "Changing the start keeps the event's length"
// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
test("Editing an appointment keeps how long it is, on the tablet and from Susan's phone", async () => {
  await inPrototype(morning, async (page) => {
    const phone = susansPhone(page);
    const rename = async (title: string) => {
      await phone.getByRole("textbox", { name: "What is it?" }).fill(title);
      await phone.getByRole("button", { name: "Save", exact: true }).click();
      await phone.getByRole("dialog").waitFor({ state: "detached" });
      await onSusansPhone(page, "cp-event", "2");
    };
    await onSusansPhone(page, "cp-event-edit", "2");
    await rename("Lunch out");
    await phone.getByText("12 pm to 1:30 pm").waitFor();
    await onSusansPhone(page, "cp-event-edit", "2");
    for (let quarter = 0; quarter < 4; quarter++) await phone.getByRole("button", { name: "Time: more", exact: true }).click();
    await rename("Late lunch out");
    await phone.getByText("1 pm to 2:30 pm").waitFor();
  });
  await inPlainPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    await page.locator("#home [data-ev]").filter({ hasText: "Lunch with Susan" }).click();
    await app.getByText("12 pm to 1:30 pm").waitFor();
    await tap(page, "Edit");
    await app.getByText("12 pm to 1:30 pm").waitFor();
    await app.locator('[data-axin="title"]').fill("Lunch out");
    await page.locator("#awin").getByRole("button", { name: "Save", exact: true }).click();
    await app.getByText("12 pm to 1:30 pm").waitFor();
  });
}, 120_000);

// spec/app/email.md, "Story: Write or reply and confirm before sending"
test("A saved reply opens and sends after the email it answers is deleted forever", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const tapAbove = (name: string) => page.locator("#awin").getByRole("button", { name, exact: true }).first().click();
    await openApp(page, "email");
    await app.locator('[data-t="m-susan"]').click();
    await tapAbove("Reply");
    await app.locator('[data-axin="body"]').fill("She played beautifully!");
    await tapAbove("Back");
    await tapAbove("Delete");
    await app.locator('[data-ax="folder:trash"]').click();
    await app.locator('[data-t="m-susan"]').click();
    await tapAbove("Delete forever");
    await app.locator('[data-ax="folder:draft"]').click();
    await app.locator('[data-ax^="mopen:"]').click();
    await expect.poll(() => app.locator('[data-axin="body"]').inputValue()).toBe("She played beautifully!");
    await app.locator('[data-t="send"]').click();
    await app.locator('[data-ax="folder:sent"]').click();
    await app.locator('[data-ax^="mopen:"]').filter({ hasText: "Re: Photos from Lily’s recital" }).waitFor();
  });
}, 120_000);

// spec/app/calendar.md, "Story: Keep repeating entries distinct"
// spec/app/calendar.md, "Deleting an occurrence requires confirmation and leaves payment records alone"
test("Delete only this one takes off the date she opened and leaves the others", async () => {
  await inPrototype({ ...morning, fixedTimeUtc: "2026-12-22T09:45:00Z" }, async (page) => {
    const app = page.locator("#apg");
    const row = app.locator('[data-ax^="ev:"]').filter({ hasText: "Bridge club" });
    const nothing = app.getByText("Nothing planned", { exact: true });
    const deleteOpened = async (shown: string) => {
      await app.getByText(shown).waitFor();
      await tap(page, "Delete");
      await page.locator("#axScrim").getByText(shown).waitFor();
      await tapInBox(page, "Delete only this one");
      await app.getByRole("button", { name: "Next week" }).waitFor();
    };
    const goTo = async (steps: number, day: string) => {
      for (let step = 0; step < Math.abs(steps); step++) await tap(page, steps > 0 ? "Next week" : "Previous week");
      await app.getByRole("heading", { name: day, exact: true }).waitFor();
    };
    await openApp(page, "calendar");
    await page.locator("#awin").getByRole("button", { name: "Add", exact: true }).click();
    await app.locator('[data-axin="title"]').fill("Bridge club");
    await tap(page, "Every week");
    await page.locator("#awin").getByRole("button", { name: "Save", exact: true }).click();
    await goTo(2, "Tuesday, January 5");
    await row.first().click();
    await deleteOpened("Tuesday, January 5");
    await nothing.waitFor();
    await goTo(1, "Tuesday, January 12");
    expect(await nothing.count()).toBe(0);
    await goTo(-2, "Tuesday, December 29");
    expect(await nothing.count()).toBe(0);
    await goTo(-1, "Today");
    expect(await nothing.count()).toBe(0);
    await row.last().click();
    await deleteOpened("Tuesday, December 29");
    expect(await nothing.count()).toBe(0);
    await row.first().click();
    await deleteOpened("Tuesday, December 22");
    await nothing.waitFor();
    expect(await row.count()).toBe(0);
    await goTo(3, "Tuesday, January 12");
    expect(await nothing.count()).toBe(0);
  });
}, 120_000);

// spec/app/calendar.md, "Story: Browse my calendar and select the right occurrence"
test("Month view shows every day of a long, a usual and a short month", async () => {
  await inPrototype({ ...morning, fixedTimeUtc: "2027-05-10T09:45:00Z" }, async (page) => {
    const app = page.locator("#apg");
    const days = app.locator('[data-ax^="calday:"]');
    const goTo = async (step: string, month: string) => {
      await tap(page, step);
      await app.getByText(month, { exact: true }).waitFor();
    };
    await openApp(page, "calendar");
    await tap(page, "Month");
    await goTo("Next month", "June 2027");
    expect(await days.count()).toBe(35);
    for (const month of ["May 2027", "April 2027", "March 2027", "February 2027"]) await goTo("Previous month", month);
    expect(await days.count()).toBe(28);
    for (const month of ["March 2027", "April 2027", "May 2027"]) await goTo("Next month", month);
    expect(await days.count()).toBe(42);
    await days.filter({ hasText: /^31$/ }).click();
    await app.getByRole("heading", { name: "Monday, May 31" }).waitFor();
  });
}, 120_000);

// spec/app/agentActions.md, "Story: Ask Grace about my calendar"
test("Grace names the days her calendar shows", async () => {
  await inPlainPrototype({ ...morning, fixedTimeUtc: "2026-12-22T09:45:00Z" }, async (page) => {
    const said = page.locator("#msgs");
    await page.locator("#askB").click();
    await said.getByText("You have Dr. Patel Wednesday at 10 am, at the Main Street clinic. Nothing else until Friday, when Susan picks you up for lunch at noon.").waitFor();
    await say(page, "Remind me to bring my glasses");
    await said.getByText("Remind me to bring my glasses").waitFor();
    await page.clock.setFixedTime(new Date("2026-12-22T09:46:00Z"));
    await said.getByText("I’ll remind you Wednesday at 9 AM to bring your glasses to Dr. Patel.").waitFor({ timeout: 20_000 });
  });
  await inPrototype({ ...morning, fixedTimeUtc: "2026-12-22T09:45:00Z" }, async (page) => {
    await say(page, "What’s on my calendar?");
    await answer(page).toMatch(/Wednesday.* at 10 am: Dr\. Patel.*Friday at 12 pm: lunch with Susan/);
  });
}, 120_000);

// spec/app/preferences.md, "Story: Adjust Grace without losing my choices"
test("Turning the tablet's sound down stops at silent, and up brings it back", async () => {
  await inPrototype(morning, async (page) => {
    const sound = () => page.evaluate(() => {
      const { vol, muted } = (window as unknown as PrototypeWindow).GraceCore.X;
      return { vol, muted };
    });
    await page.locator('#rail [data-rail="Volume"]').click();
    const press = (which: "Quieter" | "Louder" | "Mute" | "Unmute") => page.locator("#axPop").getByRole("button", { name: which, exact: true }).click();
    const { vol } = await sound();
    for (let step = 0; step < vol / 10; step++) await press("Quieter");
    expect(await sound()).toEqual({ vol: 0, muted: true });
    await press("Quieter");
    expect(await sound()).toEqual({ vol: 0, muted: true });
    await press("Louder");
    expect(await sound()).toEqual({ vol: 10, muted: false });
    await press("Mute");
    expect(await sound()).toEqual({ vol: 10, muted: true });
    await press("Quieter");
    expect(await sound()).toEqual({ vol: 0, muted: true });
  });
}, 120_000);

// spec/app/calendar.md, "A reminder has a time, a plan and its days, and no end"
test("Grace takes the time from a spoken reminder, not another number in it", async () => {
  await inPrototype(morning, async (page) => {
    for (const [words, heard] of [
      ["Remind me to feed the 2 cats at 9 pm", "Feed the 2 cats, today at 9 pm"],
      ["Remind me to call my two sisters at 9 am tomorrow", "Call your two sisters, tomorrow at 9 am"],
      ["Remind me to feed the 2 cats at noon", "Feed the 2 cats, today at 12 pm"],
      ["Remind me to feed the 2 cats at 9 tonight", "Feed the 2 cats, today at 9 pm"],
    ] as const) {
      await say(page, words);
      await answer(page).toContain(heard);
    }
    for (const [time, heard] of [["nine o’clock", "tomorrow at 9 am"], ["to 4", "today at 4 pm"]] as const) {
      await say(page, "Change the time");
      await answer(page).toBe("What time should I remind you?");
      await say(page, time);
      await answer(page).toContain(heard);
    }
  });
}, 240_000);

// spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
// spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"
test("Every scanned paper has its own name, so deleting one leaves the others", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const papers = () => page.evaluate(() => (window as unknown as PrototypeWindow).GraceCore.X.files.docs.map((doc) => doc.name).filter((name) => name.startsWith("Paper you scanned")));
    const tapAbove = (name: string) => page.locator("#awin").getByRole("button", { name, exact: true }).first().click();
    const scan = async () => {
      const before = (await papers()).length;
      await tapAbove("Scan a paper");
      for (const step of ["Take the photo", "Keep this page", "Save the paper"]) await tap(page, step);
      await expect.poll(async () => (await papers()).length, { timeout: 15_000 }).toBe(before + 1);
    };
    const remove = async (at: number) => {
      const before = (await papers()).length;
      await app.locator(`[data-t="fd-${at}"]`).click();
      await tapAbove("Delete");
      await tapInBox(page, "Delete it");
      await expect.poll(async () => (await papers()).length, { timeout: 15_000 }).toBe(before - 1);
    };
    await openApp(page, "documents");
    for (let paper = 0; paper < 3; paper++) await scan();
    await remove(1);
    await scan();
    const [newest, older, oldest] = await papers();
    expect(new Set([newest, older, oldest]).size).toBe(3);
    await remove(1);
    expect(await papers()).toEqual([newest, oldest]);
    await scan();
    await onSusansPhone(page, "doc-undo");
    const all = await papers();
    expect(new Set(all).size).toBe(all.length);
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: The ride home"
test("When she is ready to come home, she, Grace or Susan can set up the ride home", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const phone = susansPhone(page);
    const getHome = app.getByRole("button", { name: "Get my ride home", exact: true });
    await openApp(page, "rides");
    await tap(page, "Riverside Library");
    await tap(page, "Ride home, No ride home. Change");
    await tapInBox(page, "When I’m ready");
    await tapInBox(page, "Use this time");
    await tap(page, "Book ride");
    for (const step of ["Uber books it", "The car arrives"]) await tapState(page, step);
    await app.getByRole("heading", { name: "Your car is here" }).waitFor();
    expect(await getHome.count()).toBe(0);
    for (const step of ["Ray starts the trip", "Uber ends the trip"]) await tapState(page, step);
    await app.getByText("When you’re ready to come home, tell Grace or Susan.").waitFor();
    await tap(page, "Get my ride home");
    await app.getByText(/^About \$16$/).waitFor();
    expect(await app.getByText("Ride home").count()).toBe(0);
    await goHome(page);
    for (const words of ["I am ready to come home", "Get me a ride home"]) {
      await say(page, words);
      await answer(page).toBe("Here’s a ride to Home now, about $16. Tap Book ride when you’re ready.");
      await goHome(page);
    }
    await phone.getByRole("button", { name: /arrived at Riverside Library/ }).click();
    await phone.getByRole("button", { name: "Get Mom’s ride home", exact: true }).click();
    await phone.getByText("Ride to Home").first().waitFor();
    expect(await susanApprovesRide(page)).toBe(true);
    await openApp(page, "rides");
    await app.getByRole("button", { name: /Ride to Riverside Library/ }).click();
    await app.getByRole("heading", { name: /^Got there/ }).waitFor();
    expect(await getHome.count()).toBe(0);
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
test("Rides offers no ride to a visit or a delivery that comes to her home", async () => {
  await inPrototype({ ...morning, timeout: 60_000 }, async (page) => {
    const app = page.locator("#apg");
    await bookPlumber(page, "mike", "Mike’s Plumbing");
    await page.evaluate(() => {
      const { X } = (window as unknown as PrototypeWindow).GraceCore;
      X.cal.events = X.cal.events.filter((event) => event.id === "gx-sv-visit");
    });
    await openApp(page, "rides");
    await app.getByRole("heading", { name: "Where to?" }).waitFor();
    await app.getByRole("button", { name: "Riverside Library", exact: true }).waitFor();
    expect(await app.getByText("Kitchen sink is leaking").count()).toBe(0);
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
test("A ride to an appointment goes to the place written on it", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    for (const [where, place] of [["Olive Garden", "Olive Garden"], ["Market Street Cafe", "Market Street Cafe"], ["Susan's house", "Susan’s house"], ["Riverside Library · 9 River Road", "Riverside Library"]] as const) {
      await goHome(page);
      await lunchIsNext(page, where);
      await openApp(page, "rides");
      await tap(page, new RegExp(`^${place}\\s*Appointment Friday 12 pm`));
      await page.locator("#awin").getByText(`Book a ride to ${place}`, { exact: true }).waitFor();
      await app.getByRole("button", { name: /^Pickup, / }).waitFor();
    }
    await goHome(page);
    await lunchIsNext(page, "Olive Garden");
    await say(page, "Get me a ride to Olive Garden");
    await answer(page).toMatch(/^Here’s a ride to Olive Garden on Friday, pickup /);
  });
}, 120_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
test("She can name any place and any day for a ride", async () => {
  await inPrototype({ ...morning, timeout: 30_000 }, async (page) => {
    const app = page.locator("#apg");
    await openApp(page, "rides");
    await tap(page, "Somewhere else? Tell Grace");
    await answer(page).toBe("Where would you like to go?");
    await say(page, "The post office");
    await answer(page).toBe("Here’s a ride to Post office now, about $20. Tap Book ride when you’re ready.");
    await page.locator("#awin").getByText("Book a ride to Post office", { exact: true }).waitFor();
    await tap(page, "Pickup, Now. Change");
    await tapInBox(page, "Another day");
    await answer(page).toBe("Which day would you like the ride?");
    await say(page, "Friday");
    await answer(page).toBe("Here’s a ride to Post office on Friday, pickup 10 am, about $20. Tap Book ride when you’re ready.");
    await app.getByRole("button", { name: "Pickup, Friday 10 am. Change" }).click();
    await tapInBox(page, "Another day");
    await say(page, "Tomorrow");
    await answer(page).toContain("Here’s a ride to Post office on Wednesday, pickup 10 am");
    for (const [words, heard] of [
      ["I need a ride to the library on Friday", "Here’s a ride to Riverside Library on Friday, pickup 10 am"],
      ["Book me a ride to my church on December 24", "Here’s a ride to Church on Thursday, Dec 24, pickup 10 am"],
      ["Get me an Uber to Olive Garden tomorrow", "Here’s a ride to Olive Garden on Wednesday, pickup 10 am"],
      ["Get me a ride somewhere", "Tap where you want to go."],
    ] as const) {
      await say(page, words);
      await answer(page).toContain(heard);
    }
    await tap(page, "Somewhere else? Tell Grace");
    await say(page, "Never mind");
    await expect.poll(() => app.getByRole("heading", { name: "Where to?" }).count()).toBe(1);
  });
}, 240_000);

// spec/concierge/ridePlanning.md, "Story: Book a ride"
test("With one ride booked, asking for a ride somewhere else sets up the new one", async () => {
  await inPrototype({ ...morning, timeout: 30_000 }, async (page) => {
    const app = page.locator("#apg");
    await openApp(page, "rides");
    await tap(page, /^Dr\. Patel/);
    await tap(page, "Book ride");
    await app.getByRole("heading", { name: "Your rides are booked" }).waitFor();
    for (const [words, heard] of [
      ["Get me a ride to the library", "Here’s a ride to Riverside Library now, about $16. Tap Book ride when you’re ready."],
      ["Get me a ride to the post office", "Here’s a ride to Post office now, about $20. Tap Book ride when you’re ready."],
      ["Get me a ride to Dr. Patel", "Your ride to Dr. Patel: Booked for Wednesday 9:20 am."],
    ] as const) {
      await say(page, words);
      await answer(page).toBe(heard);
    }
  });
}, 120_000);

// spec/concierge/billPayGuardrails.md, "Story: A bill that needs Susan's OK pauses at the review"
test("Susan's OK for a bill covers only the amount she saw", async () => {
  await inPrototype(morning, async (page) => {
    const site = page.locator("#pg");
    const approval = () => page.evaluate(() => {
      const chase = (window as unknown as PrototypeWindow).LAYER.need("chaseCoSign");
      return `${chase.state()} ${chase.summary()}`;
    });
    const reviewed = async (amount: string) => {
      await site.locator(`[data-amt="${amount}"]`).click();
      await site.locator('[data-act="continue"]').click();
      await site.locator('[data-act="submit"]').waitFor();
    };
    await page.evaluate(() => {
      const { S, render } = (window as unknown as PrototypeWindow).GraceCore;
      Object.assign(S, { view: "browser", page: "pay", browserClosed: false });
      Object.assign(S.site, { date: "11/12/2026" });
      render();
    });
    await reviewed("minimum");
    await expect.poll(approval).toBe("asked Chase bill · $35.00 · new payee");
    await site.locator('[data-act="edit"]').click();
    await reviewed("statement");
    await expect.poll(approval).toBe("asked Chase bill · $84.20 · new payee");
    await page.evaluate(() => { (window as unknown as PrototypeWindow).LAYER.need("chaseCoSign").approve(); });
    await site.locator('[data-act="edit"]').click();
    await reviewed("statement");
    expect(await approval()).toBe("approved Chase bill · $84.20 · new payee");
    await site.locator('[data-act="edit"]').click();
    await reviewed("minimum");
    await expect.poll(approval).toBe("asked Chase bill · $35.00 · new payee");
    await onSusansPhone(page, "cp-tab", "people");
    await onSusansPhone(page, "cp-page", "limits");
    await susansPhone(page).getByText("Grace always asks you before paying someone new.").waitFor();
  });
}, 120_000);

// spec/app/files.md, "Story: Save, share and remove the chosen file"
test("Sharing a photo or a paper offers email and no family phone", async () => {
  await inPrototype(morning, async (page) => {
    const app = page.locator("#apg");
    const onlyEmail = async () => {
      await page.getByText("Grace can’t send photos or papers to a family phone yet.").waitFor();
      await page.getByRole("button", { name: "Email it to someone else" }).waitFor();
      expect(await page.locator('[data-t^="share-"]').count()).toBe(0);
      await page.locator('[data-ax="gx-share-cancel"]').click();
    };
    await openApp(page, "photos");
    await app.getByRole("button", { name: /^Photo from Susan/ }).first().click();
    await page.locator('[data-t="photo-share"]').click();
    await onlyEmail();
    await openApp(page, "documents");
    await onSusansPhone(page, "doc-open", "0");
    await page.locator('[data-t="doc-share"]').click();
    await onlyEmail();
  });
}, 120_000);

// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
test("In the family app a fading message leaves the open form alone, and a missing title is said at once", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(new URL("prototype/companion.html#calendar", pathToFileURL(prototypeRoot)).href);
    const phone = page.locator("#phoneScreen");
    const message = phone.getByRole("status");
    const fades = () => message.waitFor({ state: "detached" });
    await phone.locator('[data-sheet="new-event"]').first().click();
    await phone.locator('[data-act="cal-save-event"]').click();
    await message.waitFor();
    await phone.locator('[data-sheet="new-event"]').first().click();
    await phone.locator("#neTitle").fill("Lunch with Rosa");
    await fades();
    expect(await phone.locator("#neTitle").inputValue()).toBe("Lunch with Rosa");
    await page.evaluate(() => { location.hash = "reminders"; });
    await page.reload();
    const scroller = phone.locator("#phoneScroll");
    const scrolled = () => scroller.evaluate((area) => area.scrollTop);
    const quiet = phone.locator('[data-act="toggle-quiet"]');
    const quietState = () => quiet.locator('[role="switch"]').getAttribute("aria-checked");
    await quiet.scrollIntoViewIfNeeded();
    const place = await scrolled();
    expect(place).toBeGreaterThan(0);
    const before = await quietState();
    await quiet.click();
    await expect.poll(quietState).not.toBe(before);
    expect(await scrolled()).toBe(place);
    await phone.locator('[data-tab="calendar"]').click();
    expect(await scrolled()).toBe(0);
    await phone.locator('[data-tab="home"]').click();
    expect(await scrolled()).toBe(0);
    await phone.locator('[data-sheet="new-reminder"]').first().click();
    await phone.locator("#nrTitle").fill("");
    await phone.locator("#nrTime").fill("7:15 PM");
    await phone.locator('[data-act="rem-save"]').click();
    await phone.getByText("Enter a reminder title", { exact: true }).waitFor();
    await fades();
    expect(await phone.locator("#nrTime").inputValue()).toBe("7:15 PM");
  } finally {
    await browser.close();
  }
}, 60_000);

// spec/concierge/homeServices.md, "Story: Find and hire help"
// spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
test("Susan's phone gives the true reason a hire needs her OK", async () => {
  await inPrototype(morning, async (page) => {
    await askSusanForPlumber(page, "lake");
    const phone = susansPhone(page);
    await phone.getByRole("button", { name: /Lakeside Drain/ }).first().click();
    await phone.getByText("You haven’t used Lakeside before").waitFor();
    expect(await phone.getByText(/^Over your /).count()).toBe(0);
  });
}, 120_000);

// spec/companion/sharedCalendar.md, "Story: Add an appointment or a reminder Margaret sees on her tablet"
test("Susan's changes wait while the tablet is offline, and she can still change or remove one that is waiting", async () => {
  await inPrototype(morning, async (page) => {
    const phone = susansPhone(page);
    const waiting = phone.getByText("Mom’s tablet is offline. She’ll see this when it’s back.");
    const save = (title: string) => saveTitle(page, title);
    const add = async (title: string) => {
      await onSusansPhone(page, "cp-add");
      await save(title);
    };
    await onSusansPhone(page, "cp-tab", "calendar");
    await tabletOnline(page, false);
    await phone.getByRole("button", { name: /Lunch/ }).click();
    await phone.getByRole("button", { name: "Edit appointment", exact: true }).click();
    await save("Lunch out");
    await waiting.waitFor();
    expect(await calendarTitles(page)).toContain("Lunch with Susan");
    await phone.getByRole("button", { name: /Lunch out/ }).click();
    await phone.getByText("12 pm to 1:30 pm").waitFor();
    await onSusansPhone(page, "cp-close");
    await add("Foot doctor");
    await phone.getByRole("button", { name: /Foot doctor/ }).click();
    await phone.getByRole("button", { name: "Edit appointment", exact: true }).click();
    await save("Foot clinic");
    await phone.getByRole("button", { name: /Foot clinic/ }).click();
    await phone.getByRole("button", { name: /Getting there/ }).click();
    await phone.getByRole("radio", { name: "I’ll drive her", exact: true }).click();
    await add("Eye test");
    await phone.getByRole("button", { name: /Eye test/ }).click();
    await phone.getByRole("button", { name: "Take it off Mom’s calendar", exact: true }).click();
    await phone.getByRole("button", { name: "Undo", exact: true }).waitFor();
    await phone.getByRole("button", { name: "Undo", exact: true }).waitFor({ state: "detached" });
    expect(await phone.getByRole("button", { name: /Eye test/ }).count()).toBe(0);
    const before = await calendarTitles(page);
    expect(before).not.toContain("Foot clinic");
    await tabletOnline(page, true);
    await waiting.waitFor({ state: "detached" });
    const after = await calendarTitles(page);
    expect(after).toEqual([...before.map((title) => title === "Lunch with Susan" ? "Lunch out" : title), "Foot clinic"]);
    await page.locator("#axBan").getByText(/^Susan (updated Lunch out|added Foot clinic)$/).waitFor();
    await onSusansPhone(page, "cp-event-edit", "2");
    await save("Late lunch");
    expect(await calendarTitles(page)).toContain("Late lunch");
  });
}, 120_000);

// spec/app/videos.md, "Story: Watch what my family sent"
test("Grace shows the newest video from the person she names", async () => {
  await inPrototype(morning, async (page) => {
    await say(page, "Play the video from David");
    await answer(page).toBe("Here’s the video David sent: Pepper finds the box. Tap it to play.");
    await say(page, "Play the lake video from Susan");
    await answer(page).toBe("Here’s the video Susan sent: Sunset at the lake. Tap it to play.");
    await say(page, "Play a video");
    await answer(page).toBe("Here’s the video Susan sent: Lily plays at her recital. Tap it to play.");
  });
}, 120_000);

const withCalling = { ...morning, search: "?calling=1" };
const callNow = (page: Page) => page.evaluate(() => (window as unknown as PrototypeWindow).LAYER.need("calling").state().call);

// spec/shared/calling.md, "Story: Call someone from the tablet"
test("Grace places a call only when she asks for one, not for a question or a refusal", async () => {
  await inPrototype(withCalling, async (page) => {
    for (const words of ["Did Susan call?", "Why did Susan call?", "Don't call David", "Please do not ring Susan"]) {
      await say(page, words);
      const thinking = () => page.evaluate(() => (window as unknown as PrototypeWindow).GraceCore.S.g?.state === "thinking");
      await expect.poll(thinking, { timeout: 20_000 }).toBe(true);
      await expect.poll(thinking, { timeout: 20_000 }).toBe(false);
      await page.waitForTimeout(1000);
      expect(await callNow(page), words).toBeNull();
    }
    await say(page, "Will you call Susan?");
    await expect.poll(async () => (await callNow(page))?.who, { timeout: 20_000 }).toBe("Susan");
  });
}, 120_000);

// spec/shared/careCircle.md, "Story: Choose who can call me, view my screen, and control my screen independently"
test("A helper cannot take control once Margaret turns her screen control off", async () => {
  await inPrototype({ ...morning, search: "?calling=1&remoteControl=1" }, async (page) => {
    const onCalling = (step: "calls" | "takesControl") => page.evaluate((name) => {
      const { helper } = (window as unknown as PrototypeWindow).LAYER.need("calling");
      if (name === "calls") helper.calls("Susan", "help");
      else helper.takesControl();
      (window as unknown as PrototypeWindow).GraceCore.render();
    }, step);
    const share = () => page.evaluate(() => (window as unknown as PrototypeWindow).LAYER.need("calling").state().share);
    await onSusansPhone(page, "cp-perm-see", "Susan");
    await onSusansPhone(page, "cp-perm-control", "Susan");
    await onCalling("calls");
    await page.locator("#screen").getByRole("button", { name: "Let Susan help" }).click();
    await expect.poll(share).toMatchObject({ phase: "on", level: "help", control: false });
    await onSusansPhone(page, "people-perm", "Susan|control");
    await onCalling("takesControl");
    expect(await share()).toMatchObject({ phase: "on", level: "see", control: false, wantsControl: false });
    expect(await susansPhone(page).getByRole("button", { name: "Take control" }).count()).toBe(0);
    await onSusansPhone(page, "cp-perm-control", "Susan");
    await onSusansPhone(page, "people-perm", "Susan|see");
    expect(await share()).not.toBeNull();
    await onSusansPhone(page, "people-perm", "Susan|control");
    expect(await share()).toBeNull();
  });
}, 120_000);
