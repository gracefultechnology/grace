import { fileURLToPath } from "node:url";
import { chromium, type Locator } from "playwright";
import { expect, test } from "vitest";
import { buildPrototype, readCamilla, readLayerSources } from "../src/commands/proto.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const story = 'spec/app/calendar.md, "Story: Be reminded at the time and say I did it"';

async function press(surface: Locator, name: string, action: string, source = story) {
  const button = surface.getByRole("button", { name, exact: true });
  await button.waitFor({ state: "visible" });
  expect(await button.getAttribute("data-story")).toBe(source);
  expect(await button.getAttribute("data-quint")).toBe(action);
  await button.click();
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
    const page = await browser.newPage({ viewport: { width: 1700, height: 1100 }, timezoneId: "UTC" });
    page.setDefaultTimeout(7000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => route.abort());
    await page.clock.setFixedTime(new Date("2026-12-15T08:05:00Z"));
    await page.setContent(buildPrototype(readCamilla(root), readLayerSources(root)));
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
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, 60_000);
