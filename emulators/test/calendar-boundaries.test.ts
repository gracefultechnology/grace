import { Schema } from "effect";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createGoogleEmulator } from "../google.ts";

let google: Awaited<ReturnType<typeof createGoogleEmulator>>;

beforeAll(async () => {
  google = await createGoogleEmulator({ seedDefaultMessages: false });
});

afterAll(async () => {
  await google.stop();
});

const occurrence = Schema.Struct({
  id: Schema.NonEmptyString, etag: Schema.NonEmptyString,
  start: Schema.Struct({ dateTime: Schema.optional(Schema.String), date: Schema.optional(Schema.String) }),
});
const readOccurrence = Schema.decodeUnknownSync(occurrence);
const readFeed = Schema.decodeUnknownSync(Schema.Struct({ items: Schema.Array(occurrence) }));

function calendar(name: string) {
  const base = `${google.origin}/calendar/v3/calendars/${name}/events`;
  const request = (path: string, method = "GET", data?: unknown, version?: string) =>
    fetch(base + path, {
      method, redirect: "error", signal: AbortSignal.timeout(5000),
      headers: {
        authorization: "Bearer ya29.emu-default-token", "content-type": "application/json",
        ...(version ? { "if-match": version } : {}),
      },
      body: JSON.stringify(data),
    });
  const create = async (start: unknown, end: unknown) => {
    const response = await request("", "POST", { start, end, recurrence: ["RRULE:FREQ=DAILY;COUNT=3"] });
    expect(response.status).toBe(200);
    return readOccurrence(await response.json());
  };
  const list = async (timeMin: string, timeMax: string, timeZone = "UTC") => {
    const query = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", timeMin, timeMax, timeZone });
    const response = await request(`?${query.toString()}`);
    expect(response.status).toBe(200);
    return readFeed(await response.json()).items;
  };
  return { request, create, list };
}

// spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
test("daily starts skip a missing local time without spending a repeat", async () => {
  const { create, list, request } = calendar("spring");
  const timeZone = "America/New_York";
  const series = await create({ dateTime: "2026-03-07T07:30:00Z", timeZone }, { dateTime: "2026-03-07T08:00:00Z", timeZone });
  const items = await list("2026-03-07T00:00:00Z", "2026-03-12T00:00:00Z");
  expect(items.map((item) => item.start.dateTime)).toEqual([
    "2026-03-07T07:30:00.000Z", "2026-03-09T06:30:00.000Z", "2026-03-10T06:30:00.000Z",
  ]);
  expect((await request(`/${series.id}_20260308T063000Z`)).status).toBe(404);
  expect(readOccurrence(await (await request(`/${items[2].id}`)).json())).toEqual(items[2]);
});

// spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
test("a repeated local clock time yields only the first occurrence", async () => {
  const { create, list } = calendar("fall");
  const timeZone = "Europe/Berlin";
  await create({ dateTime: "2026-10-24T00:30:00Z", timeZone }, { dateTime: "2026-10-24T00:45:00Z", timeZone });
  const items = await list("2026-10-24T00:00:00Z", "2026-10-27T00:00:00Z");
  expect(items.map((item) => item.start.dateTime)).toEqual([
    "2026-10-24T00:30:00.000Z", "2026-10-25T00:30:00.000Z", "2026-10-26T01:30:00.000Z",
  ]);
});

// spec/app/calendarView.md, "Story: Browse my calendar and open an exact occurrence"
test("each all-day occurrence spans local midnight to exclusive local midnight east of UTC", async () => {
  const { create, list } = calendar("allday");
  await create({ date: "2026-04-01" }, { date: "2026-04-02" });
  const dates = async (from: string, until: string) =>
    (await list(from, until, "Asia/Tokyo")).map((item) => item.start.date);
  expect(await dates("2026-04-01T14:59:59Z", "2026-04-01T15:00:00Z")).toEqual(["2026-04-01"]);
  expect(await dates("2026-04-01T15:00:00Z", "2026-04-01T15:00:01Z")).toEqual(["2026-04-02"]);
  expect(await dates("2026-04-03T15:00:00Z", "2026-04-03T16:00:00Z")).toEqual([]);
});

// spec/app/calendarView.md, "Story: Edit the selected occurrence and receive its reminders"
// spec/app/calendarView.md, "Story: Delete this occurrence or the whole repeating event"
test("moving a single visit preserves its identity and deletion respects its new revision", async () => {
  const { create, list, request } = calendar("reschedule");
  const series = await create({ dateTime: "2026-05-01T11:00:00Z" }, { dateTime: "2026-05-01T12:00:00Z" });
  const original = () => list("2026-05-01T00:00:00Z", "2026-05-04T00:00:00Z");
  const moved = () => list("2026-05-10T00:00:00Z", "2026-05-11T00:00:00Z");
  const [first, visit, third] = await original();
  const path = `/${visit.id}`;
  const revised = await request(path, "PATCH", {
    start: { dateTime: "2026-05-10T11:00:00Z" }, end: { dateTime: "2026-05-10T12:00:00Z" },
  }, visit.etag);
  expect(revised.status).toBe(200);
  const updated = readOccurrence(await revised.json());
  expect(updated.id).toBe(visit.id);
  expect(updated.etag).not.toBe(visit.etag);
  expect(await original()).toEqual([first, third]);
  expect((await request(path, "DELETE", undefined, visit.etag)).status).toBe(412);
  expect(await moved()).toEqual([updated]);
  expect((await request(path, "DELETE", undefined, updated.etag)).status).toBe(204);
  expect((await request(path)).status).toBe(404);
  expect(await moved()).toEqual([]);
  expect(await original()).toEqual([first, third]);
  expect((await request(`/${series.id}`, "DELETE", undefined, series.etag)).status).toBe(204);
  expect(await original()).toEqual([]);
});
