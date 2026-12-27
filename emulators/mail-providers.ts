import type { ServerResponse } from "node:http";
import {
  asBoolean,
  asRecord,
  asString,
  asStringArray,
  createEmulatorServer,
  randomToken,
  sendHtml,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import {
  createSeedProviderAccounts,
  createSeedProviderDrafts,
  createSeedProviderEvents,
  createSeedProviderMessages,
  SEED_AUTH,
  type SeedProviderAccount,
  type SeedProviderDraft,
  type SeedProviderEvent,
  type SeedProviderMessage,
} from "./seed-data.ts";
import { parseReminders } from "./calendar.ts";
import { readFormOrJson, requestOrigin } from "./shared.ts";

export type MailProviderSlug = "outlook" | "yahoo" | "icloud" | "aol" | "other";
export type ProviderAccount = SeedProviderAccount;
export type ProviderMessage = SeedProviderMessage;
export type ProviderDraft = SeedProviderDraft;
export type ProviderEvent = SeedProviderEvent & { readonly mailbox?: string; readonly reminders?: ReturnType<typeof parseReminders> };

export interface MailProvidersEmulatorState {
  seq: number;
  accounts: ProviderAccount[];
  messages: ProviderMessage[];
  drafts: ProviderDraft[];
  events: ProviderEvent[];
  outlookSessions: Record<string, string>;
}

const VALID_SLUGS = new Set<string>(["outlook", "yahoo", "icloud", "aol", "other"]);

function isProviderSlug(value: string): value is MailProviderSlug {
  return VALID_SLUGS.has(value);
}

function defaultMailProvidersState(): MailProvidersEmulatorState {
  return {
    seq: 20,
    accounts: createSeedProviderAccounts(),
    messages: createSeedProviderMessages(),
    drafts: createSeedProviderDrafts(),
    events: createSeedProviderEvents(),
    outlookSessions: {},
  };
}

function appendProviderMessage(
  state: MailProvidersEmulatorState,
  provider: MailProviderSlug,
  input: {
    readonly from: string;
    readonly to: string;
    readonly subject: string;
    readonly body: string;
    readonly threadId?: string;
    readonly unread: boolean;
    readonly starred: boolean;
    readonly sent?: boolean;
  },
): ProviderMessage {
  state.seq += 1;
  const msg: ProviderMessage = {
    id: `pmsg-${provider}-${String(state.seq)}`,
    threadId: input.threadId ?? `pthr-${provider}-${String(state.seq)}`,
    provider,
    from: input.from,
    to: input.to,
    subject: input.subject,
    body: input.body,
    receivedAt: new Date().toISOString(),
    unread: input.unread,
    starred: input.starred,
    archived: false,
    trashed: false,
    ...(input.sent ? { sent: true } : {}),
    historyId: String(200 + state.seq),
  };
  state.messages.push(msg);
  return msg;
}

function handleGraphAndConnectionRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: MailProvidersEmulatorState,
): boolean {
  if (req.method === "GET" && req.pathname === "/v1.0/me/messages") {
    sendJson(res, 200, {
      value: state.messages
        .filter((m) => m.provider === "outlook" && !m.trashed)
        .map((m) => ({
          id: m.id,
          subject: m.subject,
          from: { emailAddress: { address: m.from } },
          bodyPreview: m.body,
        })),
    });
    return true;
  }

  if (req.method === "GET" && req.pathname === "/v1.0/me/events") {
    sendJson(res, 200, {
      value: state.events
        .filter((e) => e.provider === "outlook" && e.mailbox === req.headers["x-grace-calendar-owner"])
        .map((e) => ({ id: e.id, subject: e.title, start: { dateTime: e.start }, end: { dateTime: e.end } })),
    });
    return true;
  }

  const oauthMatch = /^\/oauth\/([^/]+)$/.exec(req.pathname);
  if (oauthMatch && isProviderSlug(oauthMatch[1] ?? "")) {
    const provider = oauthMatch[1] as MailProviderSlug;
    const session = req.query.session ?? "";
    if (req.method === "GET") {
      sendHtml(
        res,
        200,
        `<!doctype html><html><head><title>Connect ${provider}</title></head><body><h1>Sign in with ${provider}</h1><form method="POST" action="/oauth/${provider}?session=${encodeURIComponent(session)}"><button name="choice" value="allow">Allow Grace</button><button name="choice" value="refuse">Decline</button></form></body></html>`,
      );
      return true;
    }
    if (req.method === "POST") {
      const { choice } = readFormOrJson(req.body, req.rawBody);
      const target = state.outlookSessions[session];
      if (provider !== "outlook" || typeof target !== "string" || (choice !== "allow" && choice !== "refuse")) {
        sendJson(res, 400, { error: "invalid_consent" });
        return true;
      }
      delete state.outlookSessions[session];
      const next = new URL(target);
      next.searchParams.set("choice", choice);
      res.writeHead(303, { location: next.href });
      res.end();
      return true;
    }
  }

  const connSession = /^\/api\/v1\/eliza\/connections\/([^/]+)\/sessions$/.exec(req.pathname);
  if (req.method === "POST" && connSession && isProviderSlug(connSession[1] ?? "")) {
    const provider = connSession[1] as MailProviderSlug;
    const sessionId = randomToken(`conn_${provider}`, 8);
    const origin = requestOrigin(req);
    const callback = URL.parse(asString(asRecord(req.body)?.callback) ?? "");
    if (provider === "outlook" && callback?.protocol === "http:" && callback.hostname === "127.0.0.1" &&
        callback.pathname === "/connect/outlook" && !callback.username && !callback.password) {
      state.outlookSessions[sessionId] = callback.href;
    }
    sendJson(res, 200, { sessionId, provider, authorizeUrl: `${origin}/oauth/${provider}?session=${sessionId}` });
    return true;
  }

  if (req.method === "POST" && req.pathname === "/api/v1/eliza/connections/other") {
    const body = asRecord(req.body);
    const address = asString(body?.address) ?? "";
    const password = asString(body?.password) ?? "";
    const hasManualServers = Boolean(
      asString(body?.incoming)?.trim() ||
      asString(body?.outgoing)?.trim() ||
      asString(body?.imapHost) ||
      asRecord(body?.servers),
    );
    if (!address || password === SEED_AUTH.passwordTriggers.refused) {
      sendJson(res, 401, { ok: false, error: "password_refused" });
      return true;
    }
    if (password === SEED_AUTH.passwordTriggers.twoFactorRequired) {
      sendJson(res, 401, { ok: false, error: "two_factor_required" });
      return true;
    }
    if (password === SEED_AUTH.passwordTriggers.appPasswordRequired) {
      sendJson(res, 401, { ok: false, error: "app_password_required" });
      return true;
    }
    if (address.toLowerCase().endsWith(`@${SEED_AUTH.passwordTriggers.manualServersDomain}`) && !hasManualServers) {
      sendJson(res, 422, { ok: false, error: "needs_servers" });
      return true;
    }
    state.seq += 1;
    const account: ProviderAccount = {
      id: `acct-other-${String(state.seq)}`,
      provider: "other",
      address,
      displayName: asString(body?.name) ?? address,
      connected: true,
    };
    state.accounts = [...state.accounts.filter((a) => a.address !== address), account];
    sendJson(res, 200, { ok: true, account });
    return true;
  }

  return false;
}

function handleMailProviderMailRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: MailProvidersEmulatorState,
): boolean {
  const mailAccounts = /^\/api\/v1\/eliza\/mail\/([^/]+)\/accounts$/.exec(req.pathname);
  if (req.method === "GET" && mailAccounts && isProviderSlug(mailAccounts[1] ?? "")) {
    const provider = mailAccounts[1] as MailProviderSlug;
    sendJson(res, 200, { accounts: state.accounts.filter((a) => a.provider === provider) });
    return true;
  }

  const mailRead = /^\/api\/v1\/eliza\/mail\/([^/]+)\/read$/.exec(req.pathname);
  if (req.method === "GET" && mailRead && isProviderSlug(mailRead[1] ?? "")) {
    const provider = mailRead[1] as MailProviderSlug;
    const id = req.query.messageId ?? req.query.id ?? "";
    const found = state.messages.find((m) => m.provider === provider && m.id === id);
    if (!found) {
      sendJson(res, 404, { error: "Message not found" });
      return true;
    }
    sendJson(res, 200, { message: found });
    return true;
  }

  const mailAction = /^\/api\/v1\/eliza\/mail\/([^/]+)\/messages\/([^/]+)\/action$/.exec(req.pathname);
  if (req.method === "POST" && mailAction && isProviderSlug(mailAction[1] ?? "")) {
    const provider = mailAction[1] as MailProviderSlug;
    const id = decodeURIComponent(mailAction[2] ?? "");
    const idx = state.messages.findIndex((m) => m.provider === provider && m.id === id);
    if (idx < 0) {
      sendJson(res, 404, { error: "Message not found" });
      return true;
    }
    const action = asString(asRecord(req.body)?.action) ?? "";
    const current = state.messages[idx];
    state.seq += 1;
    const updated: ProviderMessage = {
      ...current,
      historyId: String(200 + state.seq),
      trashed: action === "trash" ? true : action === "untrash" ? false : current.trashed,
      unread: action === "mark-read" ? false : action === "mark-unread" ? true : current.unread,
      starred: action === "star" ? true : action === "unstar" ? false : current.starred,
      archived: action === "archive" ? true : action === "unarchive" ? false : current.archived,
    };
    state.messages[idx] = updated;
    sendJson(res, 200, { ok: true, message: updated });
    return true;
  }

  const draftsRoot = /^\/api\/v1\/eliza\/mail\/([^/]+)\/drafts$/.exec(req.pathname);
  if (draftsRoot && isProviderSlug(draftsRoot[1] ?? "")) {
    const provider = draftsRoot[1] as MailProviderSlug;
    if (req.method === "GET") {
      sendJson(res, 200, { drafts: state.drafts.filter((d) => d.provider === provider) });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body);
      const existingId = asString(body?.draftId);
      state.seq += 1;
      const draftId = existingId || `pdraft-${provider}-${String(state.seq)}`;
      const draft: ProviderDraft = {
        id: draftId,
        provider,
        to: asStringArray(body?.to) ?? [],
        cc: asStringArray(body?.cc) ?? [],
        bcc: asStringArray(body?.bcc) ?? [],
        subject: asString(body?.subject) ?? "",
        bodyText: asString(body?.bodyText) ?? "",
        updatedAt: new Date().toISOString(),
      };
      state.drafts = [...state.drafts.filter((d) => d.id !== draftId), draft];
      sendJson(res, 200, { ok: true, draft });
      return true;
    }
  }

  const draftSingle = /^\/api\/v1\/eliza\/mail\/([^/]+)\/drafts\/([^/]+)$/.exec(req.pathname);
  if (draftSingle && isProviderSlug(draftSingle[1] ?? "")) {
    const provider = draftSingle[1] as MailProviderSlug;
    const draftId = decodeURIComponent(draftSingle[2] ?? "");
    const idx = state.drafts.findIndex((d) => d.provider === provider && d.id === draftId);
    if (idx < 0) {
      sendJson(res, 404, { error: "Draft not found" });
      return true;
    }
    if (req.method === "GET") {
      sendJson(res, 200, { draft: state.drafts[idx] });
      return true;
    }
    if (req.method === "DELETE") {
      state.drafts.splice(idx, 1);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  const mailRoot = /^\/api\/v1\/eliza\/mail\/([^/]+)$/.exec(req.pathname);
  if (mailRoot && isProviderSlug(mailRoot[1] ?? "")) {
    const provider = mailRoot[1] as MailProviderSlug;
    if (req.method === "GET") {
      const includeTrash = req.query.includeTrash === "1";
      sendJson(res, 200, {
        messages: state.messages.filter((m) => m.provider === provider && (includeTrash || !m.trashed)),
      });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body);
      const msg = appendProviderMessage(state, provider, {
        from: state.accounts.find((a) => a.provider === provider)?.address ?? `member@${provider}.example`,
        to: asString(body?.to) ?? "recipient@example.invalid",
        subject: asString(body?.subject) ?? "Grace message",
        body: asString(body?.body) ?? "",
        unread: false,
        starred: false,
        sent: true,
      });
      sendJson(res, 200, { ok: true, message: msg });
      return true;
    }
  }

  return false;
}

function etagMatches(req: ParsedRequest, currentEtag: string): boolean {
  const header = req.headers["if-match"]?.trim();
  return !header || header === "*" || header === currentEtag;
}

function handleMailProviderCalendarRoutes(
  req: ParsedRequest,
  res: ServerResponse,
  state: MailProvidersEmulatorState,
): boolean {
  const mailbox = req.headers["x-grace-calendar-owner"];
  const calEventSingle = /^\/api\/v1\/eliza\/calendar\/([^/]+)\/events\/([^/]+)$/.exec(req.pathname);
  if (calEventSingle && isProviderSlug(calEventSingle[1] ?? "")) {
    const provider = calEventSingle[1] as MailProviderSlug;
    const eventId = decodeURIComponent(calEventSingle[2] ?? "");
    const idx = state.events.findIndex((e) => e.provider === provider && e.mailbox === mailbox && e.id === eventId);
    if (idx < 0) {
      sendJson(res, 404, { error: "Event not found" });
      return true;
    }
    const current = state.events[idx];
    if (req.method === "GET") {
      sendJson(res, 200, { event: current }, { etag: current.etag });
      return true;
    }
    if (!etagMatches(req, current.etag)) {
      sendJson(res, 412, { error: "Precondition Failed" });
      return true;
    }
    if (req.method === "PATCH") {
      const body = asRecord(req.body);
      state.seq += 1;
      const updated: ProviderEvent = {
        ...current,
        title: asString(body?.title) ?? current.title,
        description: asString(body?.description) ?? current.description,
        location: asString(body?.location) ?? current.location,
        start: asString(body?.start) ?? current.start,
        end: asString(body?.end) ?? current.end,
        timezone: asString(body?.timezone) ?? current.timezone,
        isAllDay: asBoolean(body?.isAllDay) ?? current.isAllDay,
        reminders: parseReminders(body?.reminders) ?? current.reminders,
        etag: `"${String(state.seq)}"`,
      };
      state.events[idx] = updated;
      sendJson(res, 200, { event: updated }, { etag: updated.etag });
      return true;
    }
    if (req.method === "DELETE") {
      state.events.splice(idx, 1);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  const calRoot = /^\/api\/v1\/eliza\/calendar\/([^/]+)$/.exec(req.pathname);
  if (calRoot && isProviderSlug(calRoot[1] ?? "")) {
    const provider = calRoot[1] as MailProviderSlug;
    if (req.method === "GET") {
      sendJson(res, 200, { events: state.events.filter((e) => e.provider === provider && e.mailbox === mailbox) });
      return true;
    }
    if (req.method === "POST") {
      const body = asRecord(req.body);
      state.seq += 1;
      const evt: ProviderEvent = {
        id: `pevt-${provider}-${String(state.seq)}`,
        mailbox,
        provider,
        title: asString(body?.title) ?? "Event",
        description: asString(body?.description) ?? "",
        location: asString(body?.location) ?? "",
        start: asString(body?.start) ?? "2026-12-14T15:00:00Z",
        end: asString(body?.end) ?? "2026-12-14T16:00:00Z",
        isAllDay: asBoolean(body?.isAllDay) ?? false,
        timezone: asString(body?.timezone) ?? "UTC",
        reminders: parseReminders(body?.reminders),
        etag: `"${String(state.seq)}"`,
      };
      state.events.push(evt);
      sendJson(res, 200, { ok: true, event: evt }, { etag: evt.etag });
      return true;
    }
  }

  return false;
}

export async function createMailProvidersEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<MailProvidersEmulatorState>> {
  return createEmulatorServer<MailProvidersEmulatorState>({
    options,
    createInitial: defaultMailProvidersState,
    onControl: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/inject") {
        const body = asRecord(req.body);
        const rawSlug = asString(body?.provider) ?? "outlook";
        if (!isProviderSlug(rawSlug)) {
          sendJson(res, 400, { error: "invalid_provider" });
          return true;
        }
        const state = ctx.getState();
        const acct = state.accounts.find((a) => a.provider === rawSlug);
        const msg = appendProviderMessage(state, rawSlug, {
          from: asString(body?.from) ?? `sender@${rawSlug}.example`,
          to: asString(body?.to) ?? acct?.address ?? `member@${rawSlug}.example`,
          subject: asString(body?.subject) ?? "Injected message",
          body: asString(body?.body) ?? asString(body?.text) ?? "",
          threadId: asString(body?.threadId),
          unread: asBoolean(body?.unread) ?? true,
          starred: asBoolean(body?.starred) ?? false,
        });
        sendJson(res, 200, { ok: true, message: msg });
        return true;
      }
      return false;
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      if (handleGraphAndConnectionRoutes(req, res, state)) return;
      if (handleMailProviderMailRoutes(req, res, state)) return;
      if (handleMailProviderCalendarRoutes(req, res, state)) return;
      sendJson(res, 404, { error: `Unhandled mail provider route: ${req.method} ${req.pathname}` });
    },
  });
}
