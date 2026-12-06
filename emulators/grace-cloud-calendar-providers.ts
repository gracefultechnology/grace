import type { ServerResponse } from "node:http";
import { asBoolean, asNumber, asRecord, asString, asStringArray, sendHtml, type ParsedRequest } from "vibestack/emulate";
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
  GOOGLE_CAPABILITIES,
  GOOGLE_SCOPES,
  jsonReply,
  makeUuid,
  resolveGoogleAuthOrigin,
  resolveSession,
  sha256Hex,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudSession,
} from "./grace-cloud-types.ts";
import { SEED_AUTH } from "./seed-data.ts";
import { readResponseJsonOrText, requestOrigin } from "./shared.ts";

const PROVIDER_SLUGS = new Set(["google", "outlook", "yahoo", "icloud", "aol"]);
const FRAMABLE_SLUGS = new Set(["yahoo", "icloud", "aol"]);
const OCCURRENCE_SUFFIX_RE = /_(\d{8}T\d{6}Z)$/;

function formatOccurrenceStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getUTCFullYear())}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function expandRecurringEvents(
  rawEvents: readonly unknown[],
  calendarId: string,
  requestedTimeZone: string | undefined,
  timeMin: string | undefined,
  timeMax: string | undefined,
): Record<string, unknown>[] {
  const cancelledIds = new Set<string>();
  for (const item of rawEvents) {
    const rec = asRecord(item);
    const id = asString(rec?.id);
    if (id && asString(rec?.status) === "cancelled") {
      cancelledIds.add(id);
    }
  }
  const minMs = timeMin ? Date.parse(timeMin) : Number.NaN;
  const maxMs = timeMax ? Date.parse(timeMax) : Number.NaN;
  const out: Record<string, unknown>[] = [];

  for (const item of rawEvents) {
    const rec = asRecord(item);
    if (!rec || asString(rec.status) === "cancelled") continue;
    const wire = googleCalendarEventToWire(rec, calendarId);
    if (!wire) continue;
    if (wire.isAllDay === true && requestedTimeZone) {
      wire.timezone = requestedTimeZone;
    }
    const recurrence = Array.isArray(rec.recurrence) ? rec.recurrence.filter((r): r is string => typeof r === "string") : [];
    const rrule = recurrence.find((r) => r.toUpperCase().startsWith("RRULE:"));
    if (!rrule) {
      out.push(wire);
      continue;
    }
    const freqMatch = /FREQ=(DAILY|WEEKLY|MONTHLY)/i.exec(rrule);
    const countMatch = /COUNT=(\d+)/i.exec(rrule);
    const freq = (freqMatch?.[1] ?? "WEEKLY").toUpperCase();
    const count = Math.min(20, Math.max(1, Number(countMatch?.[1] ?? "4")));
    const startMs = Date.parse(asString(wire.startAt) ?? "");
    const endMs = Date.parse(asString(wire.endAt) ?? "");
    const durationMs = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, endMs - startMs) : 3_600_000;
    const baseId = asString(wire.externalId) ?? "evt";
    for (let i = 0; i < count; i += 1) {
      const occStart = new Date(startMs);
      if (freq === "DAILY") occStart.setUTCDate(occStart.getUTCDate() + i);
      else if (freq === "WEEKLY") occStart.setUTCDate(occStart.getUTCDate() + i * 7);
      else if (freq === "MONTHLY") occStart.setUTCMonth(occStart.getUTCMonth() + i);
      const occEnd = new Date(occStart.getTime() + durationMs);
      if (Number.isFinite(minMs) && occEnd.getTime() <= minMs) continue;
      if (Number.isFinite(maxMs) && occStart.getTime() >= maxMs) continue;
      const occId = `${baseId}_${formatOccurrenceStamp(occStart)}`;
      if (cancelledIds.has(occId)) continue;
      out.push({
        ...wire,
        externalId: occId,
        seriesId: baseId,
        startAt: occStart.toISOString(),
        endAt: occEnd.toISOString(),
        metadata: {
          ...(asRecord(wire.metadata) ?? {}),
          recurringEventId: baseId,
        },
      });
    }
  }
  return out;
}

async function cancelRecurringOccurrence(
  req: ParsedRequest,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  calendarId: string,
  occurrenceId: string,
  baseId: string,
): Promise<void> {
  await googleApiCall(
    req,
    state,
    options,
    "POST",
    `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    { id: occurrenceId, recurringEventId: baseId, status: "cancelled", summary: "Cancelled occurrence" },
  );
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
    const action = asString(body?.action) ?? "create";
    const operationId = asString(body?.operationId) ?? makeUuid(++state.seq);
    const eventBody = asRecord(body?.event);
    const calendarId = asString(body?.calendarId)?.trim() || "primary";
    if (action === "create") {
      const created = await googleApiCall(
        req,
        state,
        options,
        "POST",
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
        {
          id: operationId.replaceAll("-", ""),
          summary: asString(eventBody?.title) ?? "Appointment",
          location: asString(eventBody?.location) ?? "",
          start: { dateTime: asString(eventBody?.startAt) ?? new Date().toISOString(), timeZone: "UTC" },
          end: { dateTime: asString(eventBody?.endAt) ?? new Date().toISOString(), timeZone: "UTC" },
        },
      );
      if (!created.ok) {
        jsonReply(req, res, 502, { error: "Google request failed." });
        return true;
      }
      const createdRec = asRecord(created.data);
      jsonReply(req, res, 200, {
        accountId: session.accountId,
        operationId,
        itemId: asString(createdRec?.id) ?? operationId.replaceAll("-", ""),
        version: asString(createdRec?.etag) ?? '"1"',
      });
      return true;
    }
    const id = asString(body?.id) ?? "";
    const version = asString(body?.version);
    const headers = version ? { "if-match": version } : undefined;
    if (action === "delete") {
      if (OCCURRENCE_SUFFIX_RE.test(id)) {
        await cancelRecurringOccurrence(req, state, options, calendarId, id, id.replace(OCCURRENCE_SUFFIX_RE, ""));
        jsonReply(req, res, 200, { accountId: session.accountId, operationId, itemId: id, cancelledOccurrence: true });
        return true;
      }
      const removed = await googleApiCall(
        req,
        state,
        options,
        "DELETE",
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`,
        undefined,
        headers,
      );
      if (!removed.ok) {
        jsonReply(req, res, removed.status === 412 ? 412 : 502, { error: "Google request failed." });
        return true;
      }
      jsonReply(req, res, 200, { accountId: session.accountId, operationId, itemId: id });
      return true;
    }
    const updated = await googleApiCall(
      req,
      state,
      options,
      "PATCH",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`,
      {
        ...(asString(eventBody?.title) ? { summary: asString(eventBody?.title) } : {}),
        ...(asString(eventBody?.location) !== undefined ? { location: asString(eventBody?.location) } : {}),
        ...(asString(eventBody?.startAt) ? { start: { dateTime: asString(eventBody?.startAt), timeZone: "UTC" } } : {}),
        ...(asString(eventBody?.endAt) ? { end: { dateTime: asString(eventBody?.endAt), timeZone: "UTC" } } : {}),
      },
      headers,
    );
    if (!updated.ok) {
      jsonReply(req, res, updated.status === 412 ? 412 : 502, { error: "Google request failed." });
      return true;
    }
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      operationId,
      itemId: id,
      version: asString(asRecord(updated.data)?.etag) ?? '"2"',
    });
    return true;
  }

  if (req.method === "POST" && (req.pathname === "/api/v1/eliza/google/calendar/reminder" || req.pathname === "/api/v1/calendar-reminders/device")) {
    const minutes = asNumber(body?.minutes) ?? 0;
    const occurrenceId = asString(body?.occurrenceId) ?? "";
    const version = asString(body?.version);
    const baseId = occurrenceId.replace(OCCURRENCE_SUFFIX_RE, "");
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/primary/events/${encodeURIComponent(baseId)}`,
    );
    if (fetched.status === 404) {
      jsonReply(req, res, 404, { error: "Event not found", code: "not_found" });
      return true;
    }
    const event = fetched.ok ? googleCalendarEventToWire(fetched.data, "primary") : undefined;
    const currentEtag = asString(event?.etag) ?? '"1"';
    if (version && version !== currentEtag) {
      jsonReply(req, res, 409, { error: "Event revision changed", code: "stale_revision" });
      return true;
    }
    const startMs = Date.parse(asString(event?.startAt) ?? new Date().toISOString());
    const saved = {
      accountId: session.accountId,
      grantId: state.googleGrantId,
      occurrenceId,
      version: currentEtag,
      status: minutes === 0 ? ("cancelled" as const) : ("saved" as const),
      ...(minutes > 0 ? { minutes, fireAt: startMs - minutes * 60_000 } : {}),
    };
    state.calendarReminders[occurrenceId] = saved;
    jsonReply(req, res, 200, saved);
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
  body: Record<string, unknown> | undefined,
): Promise<boolean> {
  const eventMatch = /^\/api\/v1\/eliza\/google\/calendar\/events\/([^/]+)$/.exec(req.pathname);
  if (!eventMatch) return false;
  const eventId = decodeURIComponent(eventMatch[1] ?? "");
  const calendarId = req.query.calendarId?.trim() || asString(body?.calendarId)?.trim() || "primary";
  const baseId = eventId.replace(OCCURRENCE_SUFFIX_RE, "");
  if (req.method === "GET") {
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(baseId)}`,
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
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(baseId)}`,
      {
        ...(asString(body?.title) ? { summary: asString(body?.title) } : {}),
        ...(asString(body?.description) !== undefined ? { description: asString(body?.description) } : {}),
        ...(asString(body?.location) !== undefined ? { location: asString(body?.location) } : {}),
        ...(asString(body?.startAt) ? { start: { dateTime: asString(body?.startAt), timeZone: asString(body?.timeZone) ?? "UTC" } } : {}),
        ...(asString(body?.endAt) ? { end: { dateTime: asString(body?.endAt), timeZone: asString(body?.timeZone) ?? "UTC" } } : {}),
      },
      { "if-match": ifMatch },
    );
    if (!updated.ok) {
      jsonReply(req, res, updated.status === 412 ? 412 : 502, { error: "The event changed since it was read." });
      return true;
    }
    const event = googleCalendarEventToWire(updated.data, calendarId);
    jsonReply(req, res, 200, { event }, { etag: asString(event?.etag) ?? '"2"' });
    return true;
  }
  if (req.method === "DELETE") {
    if (OCCURRENCE_SUFFIX_RE.test(eventId)) {
      const current = await googleApiCall(
        req,
        state,
        options,
        "GET",
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(baseId)}`,
      );
      if (!current.ok) {
        jsonReply(req, res, 404, { error: "Event not found" });
        return true;
      }
      const currentEtag = asString(asRecord(current.data)?.etag);
      if (currentEtag && currentEtag !== ifMatch) {
        jsonReply(req, res, 412, { error: "The event changed since it was read." });
        return true;
      }
      await cancelRecurringOccurrence(req, state, options, calendarId, eventId, baseId);
      jsonReply(req, res, 200, { ok: true, cancelledOccurrence: eventId });
      return true;
    }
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
    req.pathname !== "/api/v1/calendar-reminders/device"
  ) {
    return false;
  }
  const session = resolveSession(req, state);
  if (!session) {
    jsonReply(req, res, 401, { error: "unauthorized" });
    return true;
  }
  if (!state.googleConnected) {
    jsonReply(req, res, 409, { error: "Reconnect Google to keep using Calendar.", code: "reauth_required" });
    return true;
  }
  const body = asRecord(req.body);

  if (
    req.method === "GET" &&
    (req.pathname === "/api/v1/eliza/google/calendar/feed" ||
      req.pathname === "/api/v1/eliza/google/calendar/events" ||
      req.pathname === "/api/v1/calendar-reminders/device")
  ) {
    const calendarId = req.query.calendarId?.trim() || "primary";
    const params = new URLSearchParams();
    if (req.query.pageToken) params.set("pageToken", req.query.pageToken);
    const qs = params.toString();
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events${qs ? `?${qs}` : ""}`,
    );
    if (!fetched.ok) {
      jsonReply(req, res, 502, { error: "Google request failed." });
      return true;
    }
    const items = Array.isArray(asRecord(fetched.data)?.items) ? (asRecord(fetched.data)!.items as unknown[]) : [];
    const expanded = expandRecurringEvents(items, calendarId, req.query.timeZone, req.query.timeMin, req.query.timeMax);
    const events = expanded.map((evt) => {
      const savedReminder = state.calendarReminders[asString(evt.externalId) ?? ""];
      if (!savedReminder) return evt;
      return {
        ...evt,
        reminders:
          savedReminder.status === "saved" && savedReminder.minutes !== undefined
            ? { useDefault: false, overrides: [{ method: "popup", minutes: savedReminder.minutes }] }
            : { useDefault: false, overrides: [] },
      };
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
    const baseId = occurrenceId.replace(OCCURRENCE_SUFFIX_RE, "");
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(baseId)}`,
    );
    if (!fetched.ok) {
      jsonReply(req, res, 404, { error: "Event not found", code: "not_found" });
      return true;
    }
    const event = googleCalendarEventToWire(fetched.data, calendarId);
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      occurrenceId,
      event,
      reminder: state.calendarReminders[occurrenceId] ?? null,
    });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/calendar/events") {
    const idempotencyKey = req.headers["idempotency-key"]?.trim();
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
      jsonReply(req, res, 502, { error: "Google request failed." });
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
  return handleGoogleCalendarSingleEventRoutes(req, res, state, options, body);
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
      acct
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
  const messages = await proxyProviderMail(req, options, slug, folder === "trash");
  if (sub === "read") {
    const msgId = req.query.messageId ?? req.query.id ?? "";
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
  const q = (req.query.query ?? req.query.q ?? "").toLowerCase();
  const wantsSent = folder === "sent" || /\bin:sent\b/.test(q);
  const wantsTrash = folder === "trash" || /\bin:trash\b/.test(q);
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

  const singleEvtMatch = /^events\/([^/]+)$/.exec(sub);
  if (singleEvtMatch) {
    const eventId = decodeURIComponent(singleEvtMatch[1] ?? "");
    if (req.method === "GET") {
      const fetched = await mailProviderRequest(
        req,
        options,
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
      const updated = await mailProviderRequest(
        req,
        options,
        "PATCH",
        `/api/v1/eliza/calendar/${encodeURIComponent(slug)}/events/${encodeURIComponent(eventId)}`,
        {
          ...(asString(body?.title) ? { title: asString(body?.title) } : {}),
          ...(asString(body?.description) !== undefined ? { description: asString(body?.description) } : {}),
          ...(asString(body?.location) !== undefined ? { location: asString(body?.location) } : {}),
          ...(asString(body?.startAt) ? { start: asString(body?.startAt) } : {}),
          ...(asString(body?.endAt) ? { end: asString(body?.endAt) } : {}),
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
      const removed = await mailProviderRequest(
        req,
        options,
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
    const created = await mailProviderRequest(req, options, "POST", `/api/v1/eliza/calendar/${encodeURIComponent(slug)}`, {
      title: asString(body?.title) ?? asString(body?.summary) ?? "Event",
      description: asString(body?.description) ?? "",
      location: asString(body?.location) ?? "",
      start: asString(body?.startAt) ?? asString(body?.start) ?? "2026-12-14T15:00:00Z",
      end: asString(body?.endAt) ?? asString(body?.end) ?? "2026-12-14T16:00:00Z",
      isAllDay: asBoolean(body?.isAllDay) ?? false,
      timezone: asString(body?.timeZone) ?? "UTC",
    });
    if (!created.ok) {
      jsonReply(req, res, 502, { error: "Mail provider calendar request failed." });
      return true;
    }
    const event = mapProviderEventToWire(asRecord(asRecord(created.data)?.event) ?? {});
    jsonReply(req, res, 201, { ok: true, event }, { etag: asString(event.etag) ?? '"1"' });
    return true;
  }

  const upstream = await mailProviderRequest(req, options, "GET", `/api/v1/eliza/calendar/${encodeURIComponent(slug)}`);
  const raw = upstream.ok ? asRecord(upstream.data) : undefined;
  const list = Array.isArray(raw?.events) ? raw.events : [];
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
    state.seq += 1;
    const sessionId = makeUuid(state.seq);
    const loginHint = asString(body?.loginHint) ?? "";
    state.connectionSessions[sessionId] = { sessionId, provider: slug, loginHint, status: "pending", address: "" };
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
        { loginHint },
      );
      const json = upstream.ok ? asRecord(upstream.data) : undefined;
      pageUrl = asString(json?.authorizeUrl) ?? `${requestOrigin(req)}/connect/${slug}?sessionId=${sessionId}`;
    } else {
      pageUrl = `${requestOrigin(req)}/connect/${slug}?sessionId=${sessionId}`;
    }
    jsonReply(req, res, 200, { sessionId, pageUrl, embeddable: FRAMABLE_SLUGS.has(slug) });
    return true;
  }

  const connectPageMatch = /^\/connect\/([^/]+)$/.exec(req.pathname);
  if (connectPageMatch && PROVIDER_SLUGS.has(connectPageMatch[1] ?? "")) {
    const slug = connectPageMatch[1] ?? "";
    const sessionId = req.query.sessionId ?? "";
    if (req.method === "GET") {
      sendHtml(
        res,
        200,
        `<!doctype html><html><head><title>Connect ${slug}</title></head><body><h1>Sign in with ${slug}</h1><form method="POST" action="/connect/${slug}?sessionId=${encodeURIComponent(sessionId)}"><button type="submit">Allow Grace</button></form></body></html>`,
      );
      return true;
    }
    if (req.method === "POST") {
      const existing = state.connectionSessions[sessionId];
      if (existing) {
        state.connectionSessions[sessionId] = {
          ...existing,
          status: "allowed",
          address: existing.loginHint || `member@${slug}.example`,
        };
      }
      jsonReply(req, res, 200, { ok: true, provider: slug, sessionId, status: "allowed" });
      return true;
    }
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
    if (!found) {
      jsonReply(req, res, 404, { error: "Session not found" });
      return true;
    }
    if (req.method === "DELETE") {
      state.connectionSessions[sessionId] = { ...found, status: "cancelled" };
      jsonReply(req, res, 200, { ok: true });
      return true;
    }
    if (req.method === "GET") {
      const status = found.status === "pending" ? "allowed" : found.status;
      const address = found.address || found.loginHint || (found.provider === "google" ? state.googleEmail : `member@${found.provider}.example`);
      if (found.status === "pending") {
        state.connectionSessions[sessionId] = { ...found, status, address };
      }
      if (status === "allowed" && found.provider !== "google") {
        const existingProvider = state.connectedProviders[found.provider];
        if (!existingProvider) {
          state.seq += 1;
          state.connectedProviders[found.provider] = {
            grantId: makeUuid(state.seq),
            address,
            name: found.provider.charAt(0).toUpperCase() + found.provider.slice(1),
          };
        } else if (existingProvider.address !== address) {
          state.connectedProviders[found.provider] = { ...existingProvider, address };
        }
      }
      jsonReply(
        req,
        res,
        200,
        status === "allowed"
          ? { status, address, granted: { mail: true, calendar: true, contacts: true } }
          : { status },
      );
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
    } else if (password === SEED_AUTH.passwordTriggers.refused) {
      jsonReply(req, res, 200, { outcome: "passwordRefused", address });
      return true;
    }
    state.seq += 1;
    state.connectedProviders.other = { grantId: makeUuid(state.seq), address, name };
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
