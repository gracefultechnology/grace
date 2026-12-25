import type { ServerResponse } from "node:http";
import { asBoolean, asRecord, asString, asStringArray, randomToken, sendHtml, type ParsedRequest } from "vibestack/emulate";
import {
  buildInboxCapabilities,
  extractLinksFromMessage,
  googleApiCall,
  googleCalendarEventToWire,
  replyDispatchedInboxOperation,
  replyFilteredContacts,
  replyObservedInboxOperation,
  replyPreparedInboxOperation,
} from "./grace-cloud-google-http.ts";
import {
  connectionPolls,
  DEFAULT_ACCOUNT_ID,
  GOOGLE_CAPABILITIES,
  GOOGLE_SCOPES,
  jsonReply,
  makeUuid,
  resolveGoogleAuthOrigin,
  resolveSession,
  settleConnection,
  sha256Hex,
  sha256Parts,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudSession,
} from "./grace-cloud-types.ts";
import { validCalendarZone } from "./calendar.ts";
import { SEED_AUTH } from "./seed-data.ts";
import { readFormOrJson, readResponseJsonOrText, requestOrigin } from "./shared.ts";

const PROVIDER_SLUGS = new Set(["google", "outlook", "yahoo", "icloud", "aol"]);
const FRAMABLE_SLUGS = new Set(["yahoo", "icloud", "aol"]);
const deviceSchedulePath = "/api/v1/calendar-reminders/device";

function calendarKey(state: GraceCloudEmulatorState, session: GraceCloudSession, id: string): string {
  return JSON.stringify([session.accountId, state.googleGrantId, id]);
}

function cancelChangedReminders(state: GraceCloudEmulatorState, session: GraceCloudSession, id: string): void {
  for (const [key, reminder] of Object.entries(state.calendarReminders)) {
    if (reminder.accountId !== session.accountId || reminder.grantId !== state.googleGrantId) continue;
    if (reminder.occurrenceId === id || reminder.seriesId === id) delete state.calendarReminders[key];
  }
}

async function handleReminderSchedule(
  req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions, session: GraceCloudSession,
): Promise<boolean> {
  const { verify, page } = req.query;
  const cursor = page === undefined ? undefined : /^([a-f0-9]{64}):([1-9][0-9]{0,8})$/.exec(page);
  if (req.method !== "GET" || cursor === null || (verify !== undefined && (page !== undefined || !/^[a-zA-Z0-9_-]{1,255}$/.test(verify)))) {
    jsonReply(req, res, 400, { error: "invalid_request" });
    return true;
  }
  const cutoff = Date.now() - 86_400_000;
  const rows = Object.values(state.calendarReminders)
    .filter((r) => state.googleConnected && r.accountId === session.accountId && r.grantId === state.googleGrantId && r.fireAt > cutoff)
    .sort((a, b) => a.fireAt - b.fireAt || a.occurrenceId.localeCompare(b.occurrenceId))
    .map(({ grantId, occurrenceId, version, minutes, fireAt, title }) => ({ grantId, occurrenceId, version, minutes, fireAt, title }));
  if (verify === undefined) {
    const stamp = sha256Hex(session.accountId + JSON.stringify(rows));
    if (cursor && stamp !== cursor[1]) {
      jsonReply(req, res, 409, { error: "schedule_changed" });
      return true;
    }
    const offset = Number(cursor?.[2] ?? 0);
    jsonReply(req, res, 200, {
      reminders: rows.slice(offset, offset + 64),
      nextPage: rows.length > offset + 64 ? `${stamp}:${offset + 64}` : null,
    });
    return true;
  }
  const selected = rows.find((item) => item.occurrenceId === verify);
  if (!selected) {
    jsonReply(req, res, 404, { error: "reminder_unavailable" });
    return true;
  }
  const fetched = await googleApiCall(req, state, options, "GET", `/calendar/v3/calendars/primary/events/${encodeURIComponent(verify)}`);
  if (!fetched.ok) {
    jsonReply(req, res, fetched.status === 404 ? 404 : 503, { error: "reminder_unavailable" });
    return true;
  }
  const event = googleCalendarEventToWire(fetched.data);
  const current = state.calendarReminders[calendarKey(state, session, verify)];
  if (!event?.editable || event.isAllDay || event.etag !== selected.version || current?.version !== selected.version ||
      current.fireAt !== selected.fireAt || Date.parse(asString(event.startAt) ?? "") - selected.minutes * 60_000 !== selected.fireAt) {
    jsonReply(req, res, 409, { error: "reminder_changed" });
    return true;
  }
  jsonReply(req, res, 200, selected);
  return true;
}

function eventTimes(body: Record<string, unknown> | undefined, timeZone: string) {
  const allDay = body?.allDay === true || body?.isAllDay === true;
  const at = (stamp: string) => allDay ? { date: stamp.slice(0, 10), timeZone } : { dateTime: stamp, timeZone };
  const start = asString(body?.startAt);
  const end = asString(body?.endAt);
  return { ...(start ? { start: at(start) } : {}), ...(end ? { end: at(end) } : {}) };
}

async function handleGoogleCalendarChangeAndReminder(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  session: GraceCloudSession,
  body: Record<string, unknown> | undefined,
): Promise<boolean> {
  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/calendar/change") {
    const action = asString(body?.action);
    const operationId = asString(body?.operationId);
    const event = asRecord(body?.event);
    const repeat = asRecord(event?.repeat);
    const creating = action === "create";
    const deleting = action === "delete";
    const id = creating ? operationId?.replaceAll("-", "") : asString(body?.id);
    const version = asString(body?.version);
    const seriesFor = asString(body?.seriesFor);
    const zone = asString(repeat?.timeZone);
    if (!operationId || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(operationId) || !validCalendarZone(zone) ||
        !id || !/^[a-zA-Z0-9_-]{1,255}$/.test(id) || (!creating && !deleting && action !== "update") || (!creating && (!version || version === "*")) ||
        (creating && (body?.id || version || seriesFor)) || body?.accountId !== session.accountId || body.grantId !== state.googleGrantId ||
        (deleting ? event !== undefined : (!asString(event?.title)?.trim() || !(Date.parse(asString(event?.startAt) ?? "") < Date.parse(asString(event?.endAt) ?? "")))) ||
        (repeat && (!creating || (repeat.frequency !== "Weekly" && repeat.frequency !== "Monthly") || (event?.allDay ? !!zone : !zone)))) {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    const collection = "/calendar/v3/calendars/primary/events";
    const path = `${collection}/${encodeURIComponent(id)}`;
    let timeZone = zone ?? "UTC";
    if (!creating) {
      const current = await googleApiCall(req, state, options, "GET", path);
      const raw = asRecord(current.data);
      const existing = googleCalendarEventToWire(raw);
      if (!current.ok || !existing || !(seriesFor ? existing.seriesEditable : existing.editable) || existing.etag !== version ||
          (!deleting && existing.isAllDay !== (event?.allDay === true))) {
        jsonReply(req, res, 409, { error: "google_item_changed" });
        return true;
      }
      if (seriesFor) {
        const linked = await googleApiCall(req, state, options, "GET", `${collection}/${encodeURIComponent(seriesFor)}`);
        if (!linked.ok || asRecord(linked.data)?.recurringEventId !== id) {
          jsonReply(req, res, 409, { error: "google_item_changed" });
          return true;
        }
      }
      timeZone = asString(existing.timezone) ?? timeZone;
    }
    const change = await googleApiCall(
      req, state, options, creating ? "POST" : deleting ? "DELETE" : "PATCH", creating ? collection : path,
      deleting ? undefined : {
        ...(creating ? { id } : {}),
        summary: event?.title, location: asString(event?.location) ?? "",
        ...eventTimes(event, timeZone),
        ...(repeat ? { recurrence: [repeat.frequency === "Weekly" ? "RRULE:FREQ=WEEKLY" : "RRULE:FREQ=MONTHLY"] } : {}),
      },
      version ? { "if-match": version } : undefined,
    );
    if (!change.ok) {
      jsonReply(req, res, change.status === 400 ? 400 : change.status === 412 || change.status === 409 ? 409 : 502, { error: "google_action_outcome_unknown" });
      return true;
    }
    if (!creating) cancelChangedReminders(state, session, id);
    jsonReply(req, res, 200, {
      accountId: session.accountId, operationId, itemId: id,
      ...(deleting ? {} : { version: asString(asRecord(change.data)?.etag) }),
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/calendar/reminder") {
    const minutes = body?.minutes;
    const occurrenceId = asString(body?.occurrenceId) ?? "";
    const version = asString(body?.version);
    if (!/^[a-zA-Z0-9_-]{1,255}$/.test(occurrenceId) || !version ||
        (body?.accountId !== undefined && body.accountId !== session.accountId) ||
        (body?.grantId !== undefined && body.grantId !== state.googleGrantId)) {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    const binding = { accountId: session.accountId, grantId: state.googleGrantId, occurrenceId, version };
    const key = calendarKey(state, session, occurrenceId);
    if (minutes === 0) {
      const existing = state.calendarReminders[key];
      if (!existing || existing.version !== version || existing.accountId !== body?.accountId || existing.grantId !== body?.grantId) {
        jsonReply(req, res, 409, { error: "google_item_changed" });
        return true;
      }
      delete state.calendarReminders[key];
      jsonReply(req, res, 200, { ...binding, status: "cancelled" });
      return true;
    }
    const fetched = await googleApiCall(req, state, options, "GET", `/calendar/v3/calendars/primary/events/${encodeURIComponent(occurrenceId)}`);
    if (!fetched.ok) {
      jsonReply(req, res, fetched.status === 404 ? 404 : 502, { error: "reminder_unavailable" });
      return true;
    }
    const event = googleCalendarEventToWire(fetched.data);
    if (!event?.editable || event.isAllDay || version !== event.etag) {
      jsonReply(req, res, 409, { error: "Event revision changed", code: "stale_revision" });
      return true;
    }
    if ((minutes !== 60 && minutes !== 1440) || body?.accountId !== session.accountId || body.grantId !== state.googleGrantId) {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    const fireAt = Date.parse(asString(event.startAt) ?? "") - minutes * 60_000;
    if (!Number.isSafeInteger(fireAt) || fireAt <= Date.now()) {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    const title = asString(event.title)?.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim().slice(0, 160) || "Appointment";
    state.calendarReminders[key] = { ...binding, minutes, fireAt, title, seriesId: asString(event.seriesId) };
    jsonReply(req, res, 200, { ...binding, status: "saved", minutes, fireAt });
    return true;
  }

  return false;
}

function requireExactIfMatch(req: ParsedRequest, res: ServerResponse): string | undefined {
  const ifMatch = req.headers["if-match"]?.trim();
  if (!ifMatch || ifMatch === "*") {
    jsonReply(req, res, 400, { error: "invalid_request", errorDescription: "A change or deletion needs one exact If-Match revision." });
    return undefined;
  }
  return ifMatch;
}

async function handleGoogleCalendarSingleEventRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  session: GraceCloudSession,
  body: Record<string, unknown> | undefined,
): Promise<boolean> {
  const eventMatch = /^\/api\/v1\/eliza\/google\/calendar\/events\/([^/]+)$/.exec(req.pathname);
  if (!eventMatch) return false;
  const eventId = decodeURIComponent(eventMatch[1] ?? "");
  const calendarId = req.query.calendarId?.trim() || asString(body?.calendarId)?.trim() || "primary";
  if (req.method === "GET") {
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    );
    if (!fetched.ok) {
      jsonReply(req, res, fetched.status === 404 ? 404 : 502, { error: "Event not found" });
      return true;
    }
    const event = googleCalendarEventToWire(fetched.data, calendarId);
    jsonReply(req, res, 200, { event }, { etag: asString(event?.etag) ?? '"1"' });
    return true;
  }
  const ifMatch = requireExactIfMatch(req, res);
  if (!ifMatch) return true;
  if (req.method === "PATCH") {
    const updated = await googleApiCall(
      req,
      state,
      options,
      "PATCH",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        ...(asString(body?.title) ? { summary: asString(body?.title) } : {}),
        ...(asString(body?.description) !== undefined ? { description: asString(body?.description) } : {}),
        ...(asString(body?.location) !== undefined ? { location: asString(body?.location) } : {}),
        ...eventTimes(body, asString(body?.timeZone) ?? "UTC"),
        ...(body?.reminders ? { reminders: body.reminders } : {}),
      },
      { "if-match": ifMatch },
    );
    if (!updated.ok) {
      jsonReply(req, res, updated.status === 400 ? 400 : updated.status === 412 ? 412 : 502, {
        error: updated.status === 400 ? "invalid_request" : "The event changed since it was read.",
      });
      return true;
    }
    if (calendarId === "primary") cancelChangedReminders(state, session, eventId);
    const event = googleCalendarEventToWire(updated.data, calendarId);
    jsonReply(req, res, 200, { event }, { etag: asString(event?.etag) ?? '"2"' });
    return true;
  }
  if (req.method === "DELETE") {
    const removed = await googleApiCall(
      req,
      state,
      options,
      "DELETE",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      undefined,
      { "if-match": ifMatch },
    );
    if (!removed.ok) {
      if (removed.status === 404 || removed.status === 410) {
        jsonReply(req, res, removed.status, { error: "Event not found", code: "not_found" });
        return true;
      }
      jsonReply(req, res, removed.status === 412 ? 412 : 502, {
        error: removed.status === 412 ? "The event changed since it was read." : "Google request failed.",
      });
      return true;
    }
    if (calendarId === "primary") cancelChangedReminders(state, session, eventId);
    jsonReply(req, res, 200, { ok: true });
    return true;
  }
  return false;
}

async function handleGoogleCalendarRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (
    !req.pathname.startsWith("/api/v1/eliza/google/calendar/") &&
    req.pathname !== deviceSchedulePath
  ) {
    return false;
  }
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "unauthorized" });
    return true;
  }
  if (req.pathname === deviceSchedulePath) return handleReminderSchedule(req, res, state, options, session);
  const body = asRecord(req.body);
  const grant = req.query.grantId ?? asString(body?.grantId);
  if (!state.googleConnected || (grant !== undefined && grant !== state.googleGrantId)) {
    jsonReply(req, res, 409, { error: "Reconnect Google to keep using Calendar.", code: "reauth_required" });
    return true;
  }
  if (
    req.method === "GET" &&
    (req.pathname === "/api/v1/eliza/google/calendar/feed" || req.pathname === "/api/v1/eliza/google/calendar/events")
  ) {
    const calendarId = req.query.calendarId?.trim() || "primary";
    const params = new URLSearchParams({ singleEvents: "true", orderBy: "startTime" });
    for (const key of ["timeMin", "timeMax", "timeZone", "pageToken", "maxResults"]) {
      if (req.query[key]) params.set(key, req.query[key]);
    }
    const qs = params.toString();
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events${qs ? `?${qs}` : ""}`,
    );
    if (!fetched.ok) {
      jsonReply(req, res, fetched.status === 400 ? 400 : 502, { error: "Google request failed." });
      return true;
    }
    const items: unknown = asRecord(fetched.data)?.items;
    if (!Array.isArray(items)) {
      jsonReply(req, res, 502, { error: "Invalid calendar feed." });
      return true;
    }
    const events = items.flatMap((item) => {
      const event = googleCalendarEventToWire(item, calendarId);
      if (!event || event.status === "cancelled") return [];
      if (event.isAllDay && req.query.timeZone) event.timezone = req.query.timeZone;
      return [event];
    });
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      calendarId,
      timeZone: req.query.timeZone ?? "UTC",
      defaultReminders: [{ method: "popup", minutes: 30 }],
      events,
      nextPageToken: asString(asRecord(fetched.data)?.nextPageToken) ?? null,
      syncedAt: new Date().toISOString(),
    });
    return true;
  }

  if (req.method === "GET" && (req.pathname === "/api/v1/eliza/google/calendar/series" || req.pathname === "/api/v1/eliza/google/calendar/reminder/event")) {
    const occurrenceId = req.query.occurrenceId ?? "";
    const calendarId = req.query.calendarId?.trim() || "primary";
    const path = `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/`;
    const fetched = await googleApiCall(req, state, options, "GET", path + encodeURIComponent(occurrenceId));
    if (!fetched.ok) {
      jsonReply(req, res, fetched.status === 404 ? 404 : 502, { error: "Event not found" });
      return true;
    }
    let event = googleCalendarEventToWire(fetched.data, calendarId);
    if (req.pathname.endsWith("/series")) {
      const seriesId = asString(event?.seriesId);
      if (!seriesId || !event?.editable) {
        jsonReply(req, res, 409, { error: "google_item_changed" });
        return true;
      }
      const series = await googleApiCall(req, state, options, "GET", path + encodeURIComponent(seriesId));
      event = googleCalendarEventToWire(series.data, calendarId);
      if (!series.ok || !event?.seriesEditable) {
        jsonReply(req, res, 409, { error: "google_item_changed" });
        return true;
      }
    } else {
      const reminder = state.calendarReminders[calendarKey(state, session, occurrenceId)];
      if (!reminder || reminder.accountId !== session.accountId || reminder.grantId !== state.googleGrantId || calendarId !== "primary") {
        jsonReply(req, res, 404, { error: "reminder_unavailable" });
        return true;
      }
      if (!event?.editable || event.isAllDay || event.etag !== reminder.version) {
        jsonReply(req, res, 409, { error: "google_item_changed" });
        return true;
      }
    }
    jsonReply(req, res, 200, { accountId: session.accountId, occurrenceId, event });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/calendar/events") {
    const requestKey = req.headers["idempotency-key"]?.trim();
    const idempotencyKey = requestKey && calendarKey(state, session, requestKey);
    const fingerprint = sha256Hex(JSON.stringify(body ?? {}));
    if (idempotencyKey) {
      const cached = state.calendarIdempotency[idempotencyKey];
      if (cached) {
        if (cached.fingerprint !== fingerprint) {
          jsonReply(req, res, 409, { error: "idempotency_conflict" });
          return true;
        }
        jsonReply(req, res, 201, { ok: true, event: cached.event });
        return true;
      }
    }
    const calendarId = asString(body?.calendarId)?.trim() || "primary";
    const timeZone = asString(body?.timeZone) ?? "UTC";
    const isAllDay = asBoolean(body?.isAllDay) === true;
    const rawStart = asString(body?.startAt) ?? asString(body?.start) ?? "2026-12-12T10:00:00Z";
    const rawEnd = asString(body?.endAt) ?? asString(body?.end) ?? "2026-12-12T11:00:00Z";
    const clientEventId = asString(body?.eventId)?.trim() || asString(body?.id)?.trim();
    const created = await googleApiCall(
      req,
      state,
      options,
      "POST",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        ...(clientEventId ? { id: clientEventId } : {}),
        summary: asString(body?.title) ?? asString(body?.summary) ?? "Appointment",
        description: asString(body?.description) ?? "",
        location: asString(body?.location) ?? "",
        start: isAllDay ? { date: rawStart.slice(0, 10), timeZone } : { dateTime: rawStart, timeZone },
        end: isAllDay ? { date: rawEnd.slice(0, 10), timeZone } : { dateTime: rawEnd, timeZone },
        ...(body?.attendees ? { attendees: body.attendees } : {}),
        ...(body?.recurrence ? { recurrence: body.recurrence } : {}),
        ...(body?.reminders ? { reminders: body.reminders } : {}),
      },
    );
    if (!created.ok) {
      jsonReply(req, res, created.status === 400 ? 400 : created.status === 409 ? 409 : 502, { error: "Google request failed." });
      return true;
    }
    const event = googleCalendarEventToWire(created.data, calendarId);
    if (idempotencyKey && event) {
      state.calendarIdempotency[idempotencyKey] = { fingerprint, event };
    }
    jsonReply(req, res, 201, { ok: true, event });
    return true;
  }

  if (await handleGoogleCalendarChangeAndReminder(req, res, state, options, session, body)) return true;
  return handleGoogleCalendarSingleEventRoutes(req, res, state, options, session, body);
}

async function mailProviderRequest(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  extraHeaders?: Readonly<Record<string, string>>,
): Promise<{ readonly ok: boolean; readonly status: number; readonly data: unknown }> {
  if (!options.mailProvidersOrigin) {
    return { ok: false, status: 503, data: { error: "mail_providers_not_configured" } };
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = { ...extraHeaders };
  if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetchImpl(`${options.mailProvidersOrigin}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return readResponseJsonOrText(response);
}

function mapProviderMessageToWire(rec: Record<string, unknown>, slug: string): Record<string, unknown> {
  const id = asString(rec.id) ?? "pmsg-1";
  const from = asString(rec.from) ?? "";
  const to = asString(rec.to) ?? "";
  const body = asString(rec.body) ?? "";
  const unread = asBoolean(rec.unread) ?? true;
  const starred = asBoolean(rec.starred) ?? false;
  const trashed = asBoolean(rec.trashed) ?? false;
  const archived = asBoolean(rec.archived) ?? false;
  const sent = asBoolean(rec.sent) === true;
  const labels: string[] = [];
  if (sent) {
    labels.push("SENT");
  } else if (!trashed && !archived) {
    labels.push("INBOX");
  }
  if (unread) labels.push("UNREAD");
  if (starred) labels.push("STARRED");
  if (trashed) labels.push("TRASH");
  const historyId = asString(rec.historyId) ?? "200";
  return {
    id,
    externalId: id,
    threadId: asString(rec.threadId) ?? `pthr-${id}`,
    subject: asString(rec.subject) ?? "",
    from,
    fromEmail: from.includes("@") ? from : null,
    replyTo: null,
    to: to ? [to] : [],
    cc: [],
    snippet: body.slice(0, 120),
    receivedAt: asString(rec.receivedAt) ?? new Date().toISOString(),
    isUnread: unread,
    isImportant: false,
    likelyReplyNeeded: unread,
    triageScore: unread ? 60 : 20,
    triageReason: unread ? "unread" : "recent inbox message",
    hasAttachments: false,
    labels,
    metadata: { historyId, messageIdHeader: `<${id}@${slug}.emu>`, referencesHeader: null },
    bodyText: body,
  };
}

async function proxyProviderMail(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  slug: string,
  includeTrash = false,
): Promise<readonly Record<string, unknown>[]> {
  const res = await mailProviderRequest(
    req,
    options,
    "GET",
    `/api/v1/eliza/mail/${encodeURIComponent(slug)}${includeTrash ? "?includeTrash=1" : ""}`,
  );
  if (!res.ok) return [];
  const parsed = asRecord(res.data);
  const raw = Array.isArray(parsed?.messages) ? parsed.messages : [];
  return raw
    .map((item) => {
      const rec = asRecord(item);
      return rec ? mapProviderMessageToWire(rec, slug) : undefined;
    })
    .filter((item): item is Record<string, unknown> => item !== undefined);
}

function mapProviderEventToWire(rec: Record<string, unknown>): Record<string, unknown> {
  return {
    calendarId: "primary",
    externalId: asString(rec.id) ?? "evt-1",
    title: asString(rec.title) ?? "Event",
    description: asString(rec.description) ?? "",
    location: asString(rec.location) ?? "",
    startAt: asString(rec.start) ?? new Date().toISOString(),
    endAt: asString(rec.end) ?? new Date().toISOString(),
    isAllDay: asBoolean(rec.isAllDay) ?? false,
    timezone: asString(rec.timezone) ?? "UTC",
    etag: asString(rec.etag) ?? '"1"',
    editable: true,
    ...(rec.reminders ? { reminders: rec.reminders } : {}),
    attendees: [],
  };
}

async function executeProviderInboxProposal(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  slug: string,
  proposal: Record<string, unknown>,
): Promise<{ readonly ok: true; readonly providerResult: Record<string, unknown> } | { readonly ok: false; readonly status: number; readonly error: string }> {
  const kind = asString(proposal.kind) ?? "";
  if (kind === "send") {
    const toList = asStringArray(proposal.to) ?? (asString(proposal.to) ? [asString(proposal.to)!] : []);
    const sent = await mailProviderRequest(req, options, "POST", `/api/v1/eliza/mail/${encodeURIComponent(slug)}`, {
      to: toList.join(", "),
      subject: asString(proposal.subject) ?? "Grace email",
      body: asString(proposal.bodyText) ?? "",
    });
    if (!sent.ok) return { ok: false, status: 502, error: "Mail provider request failed." };
    const msg = asRecord(asRecord(sent.data)?.message);
    return {
      ok: true,
      providerResult: {
        messageId: asString(msg?.id) ?? "",
        threadId: asString(msg?.threadId) ?? "",
        historyId: asString(msg?.historyId) ?? "210",
      },
    };
  }
  if (kind === "draft-create" || kind === "draft-replace") {
    const draftId = asString(proposal.draftId);
    const saved = await mailProviderRequest(req, options, "POST", `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts`, {
      ...(draftId ? { draftId } : {}),
      to: asStringArray(proposal.to) ?? [],
      cc: asStringArray(proposal.cc) ?? [],
      bcc: asStringArray(proposal.bcc) ?? [],
      subject: asString(proposal.subject) ?? "",
      bodyText: asString(proposal.bodyText) ?? "",
    });
    if (!saved.ok) return { ok: false, status: 502, error: "Mail provider request failed." };
    const draft = asRecord(asRecord(saved.data)?.draft);
    return { ok: true, providerResult: { draftId: asString(draft?.id) ?? draftId ?? "" } };
  }
  if (kind === "draft-delete") {
    const draftId = asString(proposal.draftId) ?? "";
    const del = await mailProviderRequest(
      req,
      options,
      "DELETE",
      `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts/${encodeURIComponent(draftId)}`,
    );
    if (!del.ok) return { ok: false, status: del.status === 404 ? 404 : 502, error: "Draft not found" };
    return { ok: true, providerResult: { draftId, deleted: true } };
  }
  const messageId = asString(proposal.messageId) ?? "";
  if (!messageId) return { ok: false, status: 400, error: "messageId is required." };
  const mutated = await mailProviderRequest(
    req,
    options,
    "POST",
    `/api/v1/eliza/mail/${encodeURIComponent(slug)}/messages/${encodeURIComponent(messageId)}/action`,
    { action: kind },
  );
  if (!mutated.ok) return { ok: false, status: mutated.status === 404 ? 404 : 502, error: "Mail provider request failed." };
  const msg = asRecord(asRecord(mutated.data)?.message);
  return {
    ok: true,
    providerResult: {
      messageId,
      historyId: asString(msg?.historyId) ?? "211",
      unread: asBoolean(msg?.unread) ?? false,
    },
  };
}

async function handleProviderMailDraftsAndOps(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  slug: string,
  sub: string,
  body: Record<string, unknown> | undefined,
): Promise<boolean> {
  if (req.method === "GET" && sub === "inbox-v1/attachment") {
    if (!(req.query.messageId ?? "").trim() || !(req.query.partId ?? "").trim()) {
      jsonReply(req, res, 400, { error: "messageId and partId are required." });
      return true;
    }
    jsonReply(req, res, 404, { error: "Attachment not found", code: "not_found" });
    return true;
  }

  if (req.method === "GET" && sub === "inbox-v1/drafts") {
    const listed = await mailProviderRequest(req, options, "GET", `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts`);
    const raw = Array.isArray(asRecord(listed.data)?.drafts) ? (asRecord(listed.data)!.drafts as unknown[]) : [];
    const drafts = raw.map((d) => {
      const rec = asRecord(d) ?? {};
      return {
        draftId: asString(rec.id) ?? "",
        messageId: asString(rec.id) ?? "",
        subject: asString(rec.subject) ?? "",
        to: asStringArray(rec.to) ?? [],
        snippet: (asString(rec.bodyText) ?? "").slice(0, 120),
        updatedAt: asString(rec.updatedAt) ?? new Date().toISOString(),
      };
    });
    jsonReply(req, res, 200, { version: 1, drafts, nextPageToken: null });
    return true;
  }

  if (req.method === "GET" && sub === "inbox-v1/draft") {
    const draftId = (req.query.draftId ?? "").trim();
    const fetched = await mailProviderRequest(
      req,
      options,
      "GET",
      `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts/${encodeURIComponent(draftId)}`,
    );
    if (!fetched.ok) {
      jsonReply(req, res, 404, { error: "Draft not found" });
      return true;
    }
    const rec = asRecord(asRecord(fetched.data)?.draft) ?? {};
    jsonReply(req, res, 200, {
      id: draftId,
      messageId: draftId,
      providerDigest: sha256Hex(JSON.stringify(rec)),
      content: {
        to: asStringArray(rec.to) ?? [],
        cc: asStringArray(rec.cc) ?? [],
        bcc: asStringArray(rec.bcc) ?? [],
        subject: asString(rec.subject) ?? "",
        bodyText: asString(rec.bodyText) ?? "",
        plainText: true,
        threaded: false,
        attachmentCount: 0,
      },
    });
    return true;
  }

  if (req.method === "POST" && sub === "drafts") {
    const saved = await mailProviderRequest(req, options, "POST", `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts`, {
      ...(asString(body?.draftId) ? { draftId: asString(body?.draftId) } : {}),
      to: asStringArray(body?.to) ?? (asString(body?.to) ? [asString(body?.to)!] : []),
      cc: asStringArray(body?.cc) ?? [],
      bcc: asStringArray(body?.bcc) ?? [],
      subject: asString(body?.subject) ?? "",
      bodyText: asString(body?.bodyText) ?? asString(body?.body) ?? "",
    });
    if (!saved.ok) {
      jsonReply(req, res, 502, { error: "Mail provider request failed." });
      return true;
    }
    const draft = asRecord(asRecord(saved.data)?.draft);
    jsonReply(req, res, 200, { ok: true, draftId: asString(draft?.id) ?? "" });
    return true;
  }

  const delDraftMatch = /^drafts\/([^/]+)$/.exec(sub);
  if (req.method === "DELETE" && delDraftMatch) {
    const draftId = decodeURIComponent(delDraftMatch[1] ?? "");
    const del = await mailProviderRequest(
      req,
      options,
      "DELETE",
      `/api/v1/eliza/mail/${encodeURIComponent(slug)}/drafts/${encodeURIComponent(draftId)}`,
    );
    if (!del.ok) {
      jsonReply(req, res, 404, { error: "Draft not found" });
      return true;
    }
    jsonReply(req, res, 200, { ok: true });
    return true;
  }

  if (req.method === "POST" && sub === "inbox-v1/operations") {
    const proposal = asRecord(body?.proposal);
    const requestId = asString(body?.requestId) ?? "";
    const kind = asString(proposal?.kind) ?? "";
    const grantId = asString(body?.grantId) ?? state.connectedProviders[slug]?.grantId ?? makeUuid(2);
    if (requestId === "" || !proposal || kind === "") {
      jsonReply(req, res, 400, { error: "invalid_request" });
      return true;
    }
    replyPreparedInboxOperation({
      req,
      res,
      state,
      key: `${slug}:${grantId}:${requestId}`,
      grantId,
      requestId,
      kind,
      from: state.connectedProviders[slug]?.address ?? `member@${slug}.example`,
      proposal,
    });
    return true;
  }

  const provDispMatch = /^inbox-v1\/operations\/([^/]+)\/dispatch$/.exec(sub);
  if (req.method === "POST" && provDispMatch) {
    const requestId = decodeURIComponent(provDispMatch[1] ?? "");
    const grantId = asString(body?.grantId) ?? state.connectedProviders[slug]?.grantId ?? makeUuid(2);
    await replyDispatchedInboxOperation({
      req,
      res,
      state,
      key: `${slug}:${grantId}:${requestId}`,
      reviewDigest: asString(body?.reviewDigest) ?? "",
      from: state.connectedProviders[slug]?.address ?? `member@${slug}.example`,
      proposalOverride: asRecord(body?.proposal),
      execute: (proposal) => executeProviderInboxProposal(req, options, slug, proposal),
    });
    return true;
  }

  const provObsMatch = /^inbox-v1\/operations\/([^/]+)$/.exec(sub);
  if (req.method === "GET" && provObsMatch) {
    const requestId = decodeURIComponent(provObsMatch[1] ?? "");
    const grantId = req.query.grantId ?? state.connectedProviders[slug]?.grantId ?? makeUuid(2);
    replyObservedInboxOperation(req, res, state, `${slug}:${grantId}:${requestId}`);
    return true;
  }

  return false;
}

async function handleProviderMailRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  session: GraceCloudSession,
  slug: string,
  sub: string,
): Promise<boolean> {
  const body = asRecord(req.body);

  if (req.method === "GET" && sub === "accounts") {
    const acct = state.connectedProviders[slug];
    jsonReply(
      req,
      res,
      200,
      acct?.accountId === session.accountId
        ? [
            {
              provider: slug,
              side: "OWNER",
              mode: "cloud_managed",
              configured: true,
              connected: true,
              reason: "connected",
              identity: { id: acct.grantId, email: acct.address, name: acct.name, avatarUrl: null },
              grantedCapabilities: [...GOOGLE_CAPABILITIES],
              grantedScopes: [...GOOGLE_SCOPES],
              expiresAt: null,
              hasRefreshToken: true,
              connectionId: acct.grantId,
              linkedAt: null,
              lastUsedAt: null,
            },
          ]
        : [],
    );
    return true;
  }

  if (req.method === "POST" && sub === "disconnect") {
    const acct = state.connectedProviders[slug];
    if (acct?.accountId !== session.accountId || acct.grantId !== asString(body?.grantId)) {
      jsonReply(req, res, 404, { error: "Connection not found" });
      return true;
    }
    delete state.connectedProviders[slug];
    jsonReply(req, res, 200, { ok: true });
    return true;
  }

  if (req.method === "GET" && sub === "contacts") {
    replyFilteredContacts(req, res, state);
    return true;
  }

  if (req.method === "GET" && sub === "inbox-v1/capabilities") {
    const fromAddr = state.connectedProviders[slug]?.address ?? `member@${slug}.example`;
    jsonReply(req, res, 200, buildInboxCapabilities(fromAddr, ["triage", "search", "read", "drafts", "draft", "capabilities"]));
    return true;
  }

  if (await handleProviderMailDraftsAndOps(req, res, state, options, slug, sub, body)) return true;

  if (req.method === "POST" && sub === "send") {
    const recipient = (asString(body?.recipient) ?? asString(body?.to) ?? "").trim();
    const operationId = asString(body?.operationId) ?? makeUuid(++state.seq);
    if (recipient === "") {
      jsonReply(req, res, 400, { error: "At least one recipient is required to send" });
      return true;
    }
    const executed = await executeProviderInboxProposal(req, options, slug, {
      kind: "send",
      to: [recipient],
      subject: asString(body?.subject) ?? "Grace email",
      bodyText: asString(body?.text) ?? asString(body?.body) ?? "",
    });
    if (!executed.ok) {
      jsonReply(req, res, executed.status, { error: executed.error });
      return true;
    }
    const mid = asString(executed.providerResult.messageId) ?? "";
    jsonReply(req, res, 200, {
      ok: true,
      id: mid,
      status: "sent",
      accountId: session.accountId,
      operationId,
      messageId: mid,
      threadId: asString(executed.providerResult.threadId) ?? "",
    });
    return true;
  }

  if (req.method === "POST" && sub === "trash") {
    const messageId = asString(body?.messageId) ?? asString(body?.id) ?? "";
    const operationId = asString(body?.operationId) ?? makeUuid(++state.seq);
    const undoOf = asString(body?.undoOf);
    const executed = await executeProviderInboxProposal(req, options, slug, {
      kind: undoOf ? "untrash" : "trash",
      messageId,
    });
    if (!executed.ok) {
      jsonReply(req, res, executed.status, { error: executed.error });
      return true;
    }
    jsonReply(req, res, 200, {
      ok: true,
      id: messageId,
      trashed: !undoOf,
      accountId: session.accountId,
      operationId,
      itemId: messageId,
      version: asString(executed.providerResult.historyId) ?? "211",
    });
    return true;
  }

  const folder = req.query.folder ?? "inbox";
  const q = (req.query.query ?? req.query.q ?? "").toLowerCase();
  const wantsTrash = folder === "trash" || /\bin:trash\b/.test(q);
  const msgId = req.query.messageId ?? req.query.id ?? "";
  const messages = await proxyProviderMail(req, options, slug, wantsTrash || (sub === "read" && msgId !== ""));
  if (sub === "read") {
    const found = messages.find((m) => m.externalId === msgId) ?? (msgId ? undefined : messages[0]);
    if (!found) {
      jsonReply(req, res, 404, { error: "Message not found" });
      return true;
    }
    const { bodyText, ...wire } = found;
    const text = asString(bodyText) ?? "";
    const fromEmail = asString(wire.fromEmail);
    const subject = asString(wire.subject) ?? "";
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      message: wire,
      historyId: asString(asRecord(wire.metadata)?.historyId) ?? "200",
      bodyText: text,
      bodyTextAvailable: true,
      bodyHtml: null,
      bodyHtmlStatus: "none",
      attachments: [],
      reply: fromEmail ? { recipient: fromEmail, subject: /^re:/i.test(subject) ? subject : `Re: ${subject}` } : null,
      links: extractLinksFromMessage(text, null),
      authenticationResults: [],
      suspicion: null,
    });
    return true;
  }
  const wantsSent = folder === "sent" || /\bin:sent\b/.test(q);
  const folderFiltered = wantsTrash
    ? messages.filter((m) => Array.isArray(m.labels) && (m.labels as string[]).includes("TRASH"))
    : wantsSent
      ? messages.filter((m) => Array.isArray(m.labels) && (m.labels as string[]).includes("SENT"))
      : messages.filter((m) => !Array.isArray(m.labels) || !(m.labels as string[]).includes("TRASH"));
  const textQuery = q.replace(/\bin:\w+\s*/g, "").replaceAll('"', "").trim();
  const filtered = textQuery
    ? folderFiltered.filter((m) =>
        `${asString(m.subject) ?? ""} ${asString(m.from) ?? ""} ${asString(m.bodyText) ?? ""}`
          .toLowerCase()
          .includes(textQuery),
      )
    : folderFiltered;
  jsonReply(req, res, 200, {
    accountId: session.accountId,
    folder,
    q,
    messages: filtered.map(({ bodyText: _body, ...wire }) => wire),
    nextPageToken: null,
    syncedAt: new Date().toISOString(),
  });
  return true;
}

async function handleProviderCalendarRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  session: GraceCloudSession,
  slug: string,
  sub: string,
): Promise<boolean> {
  const body = asRecord(req.body);

  const account = state.connectedProviders[slug];
  if (!account || account.accountId !== session.accountId ||
      [req.query.grantId, body?.grantId].some((id) => id !== undefined && id !== account.grantId) ||
      [req.query.accountId, body?.accountId].some((id) => id !== undefined && id !== session.accountId)) {
    jsonReply(req, res, 409, { error: "Reconnect this calendar.", code: "reauth_required" });
    return true;
  }
  const address = account.address.toLowerCase();
  const seeded = account.accountId === DEFAULT_ACCOUNT_ID && address === `member@${slug}.example`;
  const calendarRequest = (
    method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: unknown, headers?: Readonly<Record<string, string>>,
  ) => mailProviderRequest(req, options, method, path, payload, {
    ...headers,
    ...(seeded ? {} : { "x-grace-calendar-owner": sha256Parts([account.accountId, address]) }),
  });
  const singleEvtMatch = /^events\/([^/]+)$/.exec(sub);
  if (singleEvtMatch) {
    const eventId = decodeURIComponent(singleEvtMatch[1] ?? "");
    if (req.method === "GET") {
      const fetched = await calendarRequest(
        "GET",
        `/api/v1/eliza/calendar/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
      );
      if (!fetched.ok) {
        jsonReply(req, res, 404, { error: "Event not found" });
        return true;
      }
      const event = mapProviderEventToWire(asRecord(asRecord(fetched.data)?.event) ?? {});
      jsonReply(req, res, 200, { event }, { etag: asString(event.etag) ?? '"1"' });
      return true;
    }
    const ifMatch = requireExactIfMatch(req, res);
    if (!ifMatch) return true;
    if (req.method === "PATCH") {
      const updated = await calendarRequest(
        "PATCH",
        `/api/v1/eliza/calendar/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
        {
          ...(asString(body?.title) ? { title: asString(body?.title) } : {}),
          ...(asString(body?.description) !== undefined ? { description: asString(body?.description) } : {}),
          ...(asString(body?.location) !== undefined ? { location: asString(body?.location) } : {}),
          ...(asString(body?.startAt) ? { start: asString(body?.startAt) } : {}),
          ...(asString(body?.endAt) ? { end: asString(body?.endAt) } : {}),
          timezone: asString(body?.timeZone),
          isAllDay: asBoolean(body?.isAllDay),
          reminders: body?.reminders,
        },
        { "if-match": ifMatch },
      );
      if (!updated.ok) {
        jsonReply(req, res, updated.status === 412 ? 412 : updated.status === 404 ? 404 : 502, {
          error: "The event changed since it was read.",
        });
        return true;
      }
      const event = mapProviderEventToWire(asRecord(asRecord(updated.data)?.event) ?? {});
      jsonReply(req, res, 200, { event }, { etag: asString(event.etag) ?? '"2"' });
      return true;
    }
    if (req.method === "DELETE") {
      const removed = await calendarRequest(
        "DELETE",
        `/api/v1/eliza/calendar/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
        undefined,
        { "if-match": ifMatch },
      );
      if (!removed.ok) {
        jsonReply(req, res, removed.status === 412 ? 412 : removed.status === 404 ? 404 : 502, {
          error: "The event changed since it was read.",
        });
        return true;
      }
      jsonReply(req, res, 200, { ok: true });
      return true;
    }
  }

  if (req.method === "POST" && (sub === "events" || sub === "")) {
    const created = await calendarRequest("POST", `/api/v1/eliza/calendar/${encodeURIComponent(slug)}`, {
      title: asString(body?.title) ?? asString(body?.summary) ?? "Event",
      description: asString(body?.description) ?? "",
      location: asString(body?.location) ?? "",
      start: asString(body?.startAt) ?? asString(body?.start) ?? "2026-12-14T15:00:00Z",
      end: asString(body?.endAt) ?? asString(body?.end) ?? "2026-12-14T16:00:00Z",
      isAllDay: asBoolean(body?.isAllDay) ?? false,
      timezone: asString(body?.timeZone) ?? "UTC",
      reminders: body?.reminders,
    });
    if (!created.ok) {
      jsonReply(req, res, 502, { error: "Mail provider calendar request failed." });
      return true;
    }
    const event = mapProviderEventToWire(asRecord(asRecord(created.data)?.event) ?? {});
    jsonReply(req, res, 201, { ok: true, event }, { etag: asString(event.etag) ?? '"1"' });
    return true;
  }

  const upstream = await calendarRequest("GET", `/api/v1/eliza/calendar/${encodeURIComponent(slug)}`);
  const raw = upstream.ok ? asRecord(upstream.data) : undefined;
  if (!Array.isArray(raw?.events)) {
    jsonReply(req, res, 502, { error: "Mail provider calendar request failed." });
    return true;
  }
  const list: readonly unknown[] = raw.events;
  const timeMinMs = req.query.timeMin ? Date.parse(req.query.timeMin) : Number.NaN;
  const timeMaxMs = req.query.timeMax ? Date.parse(req.query.timeMax) : Number.NaN;
  const events = list
    .map((item) => mapProviderEventToWire(asRecord(item) ?? {}))
    .filter((evt) => {
      const startMs = Date.parse(asString(evt.startAt) ?? "");
      const endMs = Date.parse(asString(evt.endAt) ?? "");
      if (Number.isFinite(timeMinMs) && Number.isFinite(endMs) && endMs <= timeMinMs) return false;
      if (Number.isFinite(timeMaxMs) && Number.isFinite(startMs) && startMs >= timeMaxMs) return false;
      return true;
    });
  jsonReply(req, res, 200, {
    accountId: session.accountId,
    calendarId: "primary",
    events,
    syncedAt: new Date().toISOString(),
  });
  return true;
}

async function handleConnectionAndProviderRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  const body = asRecord(req.body);

  const sessionStartMatch = /^\/api\/v1\/eliza\/connections\/([^/]+)\/sessions$/.exec(req.pathname);
  if (req.method === "POST" && sessionStartMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const slug = sessionStartMatch[1] ?? "";
    if (!PROVIDER_SLUGS.has(slug)) {
      jsonReply(req, res, 404, { error: "Unknown provider" });
      return true;
    }
    const sessionId = randomToken("connect", 16);
    const loginHint = asString(body?.loginHint)?.trim() ?? "";
    const proof = randomToken("consent", 24);
    state.connectionSessions[sessionId] = { sessionId, accountId: session.accountId, provider: slug, loginHint, status: "pending", address: "", proof };
    let pageUrl: string;
    if (slug === "google") {
      state.googleOauthStates[sessionId] = { accountId: session.accountId, expectedEmail: loginHint || state.googleEmail, sessionId };
      const params = new URLSearchParams({
        response_type: "code",
        client_id: "grace-cloud-emu",
        redirect_uri: `${requestOrigin(req)}/api/v1/eliza/google/connect/callback`,
        scope: GOOGLE_SCOPES.join(" "),
        state: sessionId,
      });
      pageUrl = `${resolveGoogleAuthOrigin(options)}/o/oauth2/v2/auth?${params.toString()}`;
    } else if (FRAMABLE_SLUGS.has(slug)) {
      pageUrl = `${requestOrigin(req)}/connect/${slug}?sessionId=${sessionId}`;
    } else if (options.mailProvidersOrigin) {
      const upstream = await mailProviderRequest(
        req,
        options,
        "POST",
        `/api/v1/eliza/connections/${encodeURIComponent(slug)}/sessions`,
        { loginHint, callback: `${requestOrigin(req)}/connect/outlook?sessionId=${sessionId}&proof=${proof}` },
      );
      const authorize = URL.parse(asString(asRecord(upstream.data)?.authorizeUrl) ?? "");
      if (!upstream.ok || !authorize || authorize.origin !== options.mailProvidersOrigin) {
        delete state.connectionSessions[sessionId];
        jsonReply(req, res, 502, { error: "provider_unavailable" });
        return true;
      }
      pageUrl = authorize.href;
    } else {
      delete state.connectionSessions[sessionId];
      jsonReply(req, res, 503, { error: "provider_unavailable" });
      return true;
    }
    jsonReply(req, res, 200, { sessionId, pageUrl, embeddable: FRAMABLE_SLUGS.has(slug) });
    return true;
  }

  const connectPageMatch = /^\/connect\/([^/]+)$/.exec(req.pathname);
  if (connectPageMatch && PROVIDER_SLUGS.has(connectPageMatch[1] ?? "")) {
    const slug = connectPageMatch[1] ?? "";
    const sessionId = req.query.sessionId ?? "";
    const existing = state.connectionSessions[sessionId];
    if (!existing || existing.provider !== slug || slug === "google") {
      jsonReply(req, res, 404, { error: "Session not found" });
      return true;
    }
    if (existing.status !== "pending") {
      jsonReply(req, res, 409, { error: "session_closed" });
      return true;
    }
    if (req.method === "GET" && FRAMABLE_SLUGS.has(slug)) {
      sendHtml(res, 200, `<!doctype html><title>Connect ${slug}</title><h1>Sign in with ${slug}</h1><form method="POST"><button name="choice" value="allow">Allow Grace</button><button name="choice" value="refuse">Decline</button></form>`);
      return true;
    }
    const choice = slug === "outlook"
      ? req.method === "GET" && req.query.proof === existing.proof && req.query.choice
      : req.method === "POST" && readFormOrJson(req.body, req.rawBody).choice;
    if (choice !== "allow" && choice !== "refuse") {
      jsonReply(req, res, 400, { error: "invalid_consent" });
      return true;
    }
    const status = choice === "allow" ? "allowed" : "refused";
    settleConnection(state, sessionId, status, existing.loginHint || `member@${slug}.example`);
    jsonReply(req, res, 200, { ok: true, provider: slug, sessionId, status });
    return true;
  }

  const sessionOpMatch = /^\/api\/v1\/eliza\/connections\/sessions\/([^/]+)$/.exec(req.pathname);
  if (sessionOpMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const sessionId = decodeURIComponent(sessionOpMatch[1] ?? "");
    const found = state.connectionSessions[sessionId];
    if (!found || found.accountId !== session.accountId) {
      jsonReply(req, res, 404, { error: "Session not found" });
      return true;
    }
    if (req.method === "DELETE") {
      if (settleConnection(state, sessionId, "cancelled")) delete state.googleOauthStates[sessionId];
      jsonReply(req, res, 200, { ok: true });
      return true;
    }
    if (req.method === "GET") {
      if (found.status === "pending") {
        const polls = connectionPolls.get(state);
        if (!polls || polls.has(found)) {
          jsonReply(req, res, 409, { error: "already_waiting" });
          return true;
        }
        await new Promise<void>((resolve) => {
          const deadline = AbortSignal.timeout(90_000);
          const finish = () => {
            polls.delete(found);
            res.off("close", finish);
            deadline.removeEventListener("abort", finish);
            resolve();
          };
          polls.set(found, { namespace: req.namespace, finish });
          res.once("close", finish);
          deadline.addEventListener("abort", finish);
        });
        if (res.destroyed) return true;
        if (settleConnection(state, sessionId, "cancelled")) delete state.googleOauthStates[sessionId];
      }
      const { status, address } = state.connectionSessions[sessionId];
      jsonReply(req, res, 200, status === "allowed" ? { status, address, granted: { mail: true, calendar: true, contacts: true } } : { status });
      return true;
    }
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/connections/other") {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const address = asString(body?.address) ?? "";
    const password = asString(body?.password) ?? "";
    const name = asString(body?.name) ?? "Email";
    const incoming = asString(body?.incoming)?.trim();
    const outgoing = asString(body?.outgoing)?.trim();
    const hasManualServers = Boolean(incoming || outgoing || asString(body?.imapHost) || asRecord(body?.servers));
    if (!address) {
      jsonReply(req, res, 200, { outcome: "refused", address: "" });
      return true;
    }
    if (!password) {
      jsonReply(req, res, 200, { outcome: "passwordRefused", address });
      return true;
    }
    if (address.toLowerCase().endsWith(`@${SEED_AUTH.passwordTriggers.manualServersDomain}`) && !hasManualServers) {
      jsonReply(req, res, 200, { outcome: "needsServers", address });
      return true;
    }
    if (password === SEED_AUTH.passwordTriggers.twoFactorRequired) {
      jsonReply(req, res, 200, { outcome: "passwordRefused", reason: "two_factor_required", address, challenge: "totp_or_sms" });
      return true;
    }
    if (password === SEED_AUTH.passwordTriggers.appPasswordRequired) {
      jsonReply(req, res, 200, { outcome: "passwordRefused", reason: "app_password_required", address });
      return true;
    }
    if (options.mailProvidersOrigin) {
      const upstream = await mailProviderRequest(req, options, "POST", "/api/v1/eliza/connections/other", {
        name,
        address,
        password,
        ...(incoming ? { incoming } : {}),
        ...(outgoing ? { outgoing } : {}),
        ...(hasManualServers ? { imapHost: asString(body?.imapHost), servers: body?.servers } : {}),
      });
      if (upstream.status === 401) {
        const errCode = asString(asRecord(upstream.data)?.error);
        const reason =
          errCode === "two_factor_required" || errCode === "app_password_required" ? errCode : undefined;
        jsonReply(req, res, 200, {
          outcome: "passwordRefused",
          ...(reason ? { reason } : {}),
          address,
        });
        return true;
      }
      if (upstream.status === 422) {
        jsonReply(req, res, 200, { outcome: "needsServers", address });
        return true;
      }
      if (!upstream.ok || asRecord(upstream.data)?.ok !== true) {
        jsonReply(req, res, 502, { error: "provider_unavailable" });
        return true;
      }
    } else if (password === SEED_AUTH.passwordTriggers.refused) {
      jsonReply(req, res, 200, { outcome: "passwordRefused", address });
      return true;
    }
    state.seq += 1;
    state.connectedProviders.other = { accountId: session.accountId, grantId: makeUuid(state.seq), address, name };
    jsonReply(req, res, 200, { outcome: "allowed", address });
    return true;
  }

  const mailSlugMatch = /^\/api\/v1\/eliza\/mail\/(outlook|yahoo|icloud|aol|other)(?:\/(.+))?$/.exec(req.pathname);
  if (mailSlugMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    return handleProviderMailRoutes(req, res, state, options, session, mailSlugMatch[1] ?? "other", mailSlugMatch[2] ?? "");
  }

  const calSlugMatch = /^\/api\/v1\/eliza\/calendar\/(outlook|yahoo|icloud|aol|other)(?:\/(.+))?$/.exec(req.pathname);
  if (calSlugMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    return handleProviderCalendarRoutes(req, res, state, options, session, calSlugMatch[1] ?? "other", calSlugMatch[2] ?? "");
  }

  return false;
}

export async function handleCalendarAndProviderRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
): Promise<boolean> {
  if (await handleGoogleCalendarRoutes(req, res, state, options)) return true;
  if (await handleConnectionAndProviderRoutes(req, res, state, options)) return true;
  return false;
}
