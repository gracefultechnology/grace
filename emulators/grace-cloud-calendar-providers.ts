import type { ServerResponse } from "node:http";
import { asNumber, asRecord, asString, type ParsedRequest } from "vibestack/emulate";
import { googleApiCall, googleCalendarEventToWire } from "./grace-cloud-google-http.ts";
import {
  GOOGLE_CAPABILITIES,
  GOOGLE_SCOPES,
  jsonReply,
  makeUuid,
  resolveSession,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
} from "./grace-cloud-types.ts";
import { requestOrigin } from "./shared.ts";

const PROVIDER_SLUGS = new Set(["google", "outlook", "yahoo", "icloud", "aol"]);
const FRAMABLE_SLUGS = new Set(["yahoo", "icloud", "aol"]);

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
    if (req.query.timeMin) params.set("timeMin", req.query.timeMin);
    if (req.query.timeMax) params.set("timeMax", req.query.timeMax);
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
    const events = items
      .map((item) => googleCalendarEventToWire(item, calendarId))
      .filter((item): item is Record<string, unknown> => item !== undefined);
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      calendarId,
      events,
      nextPageToken: asString(asRecord(fetched.data)?.nextPageToken) ?? null,
      syncedAt: new Date().toISOString(),
    });
    return true;
  }

  if (req.method === "GET" && (req.pathname === "/api/v1/eliza/google/calendar/series" || req.pathname === "/api/v1/eliza/google/calendar/reminder/event")) {
    const occurrenceId = req.query.occurrenceId ?? "";
    const calendarId = req.query.calendarId?.trim() || "primary";
    const baseId = occurrenceId.replace(/_\d{8}T\d{6}Z$/, "");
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
    jsonReply(req, res, 200, { accountId: session.accountId, occurrenceId, event });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/google/calendar/events") {
    const calendarId = asString(body?.calendarId)?.trim() || "primary";
    const timeZone = asString(body?.timeZone) ?? "UTC";
    const created = await googleApiCall(
      req,
      state,
      options,
      "POST",
      `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        summary: asString(body?.title) ?? asString(body?.summary) ?? "Appointment",
        description: asString(body?.description) ?? "",
        location: asString(body?.location) ?? "",
        start: { dateTime: asString(body?.startAt) ?? asString(body?.start) ?? "2026-12-12T10:00:00Z", timeZone },
        end: { dateTime: asString(body?.endAt) ?? asString(body?.end) ?? "2026-12-12T11:00:00Z", timeZone },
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
    jsonReply(req, res, 201, { ok: true, event });
    return true;
  }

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
    const version = asString(body?.version) ?? '"1"';
    const fetched = await googleApiCall(
      req,
      state,
      options,
      "GET",
      `/calendar/v3/calendars/primary/events/${encodeURIComponent(occurrenceId)}`,
    );
    const event = fetched.ok ? googleCalendarEventToWire(fetched.data, "primary") : undefined;
    const startMs = Date.parse(asString(event?.startAt) ?? new Date().toISOString());
    jsonReply(req, res, 200, {
      accountId: session.accountId,
      grantId: state.googleGrantId,
      occurrenceId,
      version,
      status: minutes === 0 ? "cancelled" : "saved",
      ...(minutes > 0 ? { minutes, fireAt: startMs - minutes * 60_000 } : {}),
    });
    return true;
  }

  return handleGoogleCalendarSingleEventRoutes(req, res, state, options, body);
}

async function handleGoogleCalendarSingleEventRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  body: Record<string, unknown> | undefined,
): Promise<boolean> {
  const eventMatch = /^\/api\/v1\/eliza\/google\/calendar\/events\/([^/]+)$/.exec(req.pathname);
  if (eventMatch) {
    const eventId = decodeURIComponent(eventMatch[1] ?? "");
    const calendarId = req.query.calendarId?.trim() || asString(body?.calendarId)?.trim() || "primary";
    const ifMatch = req.headers["if-match"]?.trim();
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
    if (!ifMatch || ifMatch === "*") {
      jsonReply(req, res, 400, { error: "invalid_request", errorDescription: "A change or deletion needs one exact If-Match revision." });
      return true;
    }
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
        jsonReply(req, res, removed.status === 412 ? 412 : 502, { error: "The event changed since it was read." });
        return true;
      }
      jsonReply(req, res, 200, { ok: true });
      return true;
    }
  }

  return false;
}

async function proxyProviderMail(
  req: ParsedRequest,
  options: GraceCloudEmulatorOptions,
  slug: string,
): Promise<readonly Record<string, unknown>[]> {
  if (!options.mailProvidersOrigin) return [];
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = {};
  if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
  const response = await fetchImpl(`${options.mailProvidersOrigin}/api/v1/eliza/mail/${encodeURIComponent(slug)}`, { headers });
  if (!response.ok) return [];
  const parsed = asRecord(await response.json());
  const raw = Array.isArray(parsed?.messages) ? parsed.messages : [];
  return raw
    .map((item) => {
      const rec = asRecord(item);
      const id = asString(rec?.id);
      if (!rec || !id) return undefined;
      const from = asString(rec.from) ?? "";
      const to = asString(rec.to) ?? "";
      const body = asString(rec.body) ?? "";
      return {
        externalId: id,
        subject: asString(rec.subject) ?? "",
        from,
        fromEmail: from.includes("@") ? from : null,
        replyTo: null,
        to: to ? [to] : [],
        snippet: body.slice(0, 120),
        receivedAt: new Date().toISOString(),
        isUnread: true,
        hasAttachments: false,
        labels: ["INBOX", "UNREAD"],
        metadata: { historyId: "100", messageIdHeader: `<${id}@${slug}.emu>`, referencesHeader: null },
        bodyText: body,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== undefined);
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
      pageUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    } else if (options.mailProvidersOrigin) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      const upstream = await fetchImpl(`${options.mailProvidersOrigin}/api/v1/eliza/connections/${encodeURIComponent(slug)}/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ loginHint }),
      });
      const json = upstream.ok ? asRecord(await upstream.json()) : undefined;
      pageUrl = asString(json?.authorizeUrl) ?? `${requestOrigin(req)}/connect/${slug}?sessionId=${sessionId}`;
    } else {
      pageUrl = `${requestOrigin(req)}/connect/${slug}?sessionId=${sessionId}`;
    }
    jsonReply(req, res, 200, { sessionId, pageUrl, embeddable: FRAMABLE_SLUGS.has(slug) });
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
    if (!address) {
      jsonReply(req, res, 200, { outcome: "refused", address: "" });
      return true;
    }
    if (options.mailProvidersOrigin) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      const upstream = await fetchImpl(`${options.mailProvidersOrigin}/api/v1/eliza/connections/other`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, address, password }),
      });
      if (upstream.status === 401) {
        jsonReply(req, res, 200, { outcome: "passwordRefused", address });
        return true;
      }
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
    const slug = mailSlugMatch[1] ?? "other";
    const sub = mailSlugMatch[2] ?? "";
    if (sub === "accounts") {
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
    const messages = await proxyProviderMail(req, options, slug);
    if (sub === "read") {
      const msgId = req.query.messageId ?? req.query.id ?? "";
      const found = messages.find((m) => m.externalId === msgId) ?? messages[0];
      if (!found) {
        jsonReply(req, res, 404, { error: "Message not found" });
        return true;
      }
      const { bodyText, ...wire } = found;
      jsonReply(req, res, 200, { message: wire, bodyText: asString(bodyText) ?? "", attachments: [], suspicion: null });
      return true;
    }
    const q = (req.query.query ?? req.query.q ?? "").toLowerCase();
    const filtered = q
      ? messages.filter((m) => `${asString(m.subject) ?? ""} ${asString(m.from) ?? ""} ${asString(m.bodyText) ?? ""}`.toLowerCase().includes(q.replace(/^in:\w+\s*/, "").replaceAll('"', "")))
      : messages;
    jsonReply(req, res, 200, {
      messages: filtered.map(({ bodyText: _body, ...wire }) => wire),
      nextPageToken: null,
      syncedAt: new Date().toISOString(),
    });
    return true;
  }

  const calSlugMatch = /^\/api\/v1\/eliza\/calendar\/(outlook|yahoo|icloud|aol|other)(?:\/(.+))?$/.exec(req.pathname);
  if (calSlugMatch) {
    const session = resolveSession(req, state);
    if (!session) {
      jsonReply(req, res, 401, { error: "unauthorized" });
      return true;
    }
    const slug = calSlugMatch[1] ?? "other";
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (options.mailProvidersOrigin) {
      const upstream = await fetchImpl(`${options.mailProvidersOrigin}/api/v1/eliza/calendar/${encodeURIComponent(slug)}`);
      const raw = upstream.ok ? asRecord(await upstream.json()) : undefined;
      const list = Array.isArray(raw?.events) ? raw.events : [];
      jsonReply(req, res, 200, {
        calendarId: "primary",
        events: list.map((item) => {
          const rec = asRecord(item);
          return {
            calendarId: "primary",
            externalId: asString(rec?.id) ?? "evt-1",
            title: asString(rec?.title) ?? "Event",
            description: "",
            location: "",
            startAt: asString(rec?.start) ?? new Date().toISOString(),
            endAt: asString(rec?.end) ?? new Date().toISOString(),
            isAllDay: false,
            timezone: "UTC",
            etag: '"1"',
            attendees: [],
          };
        }),
        syncedAt: new Date().toISOString(),
      });
      return true;
    }
    jsonReply(req, res, 200, { calendarId: "primary", events: [], syncedAt: new Date().toISOString() });
    return true;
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
