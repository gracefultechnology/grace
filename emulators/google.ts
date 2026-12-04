import {
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  randomToken,
  sendHtml,
  sendJson,
  sendRedirect,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface GoogleEmailMessage {
  readonly id: string;
  readonly threadId: string;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly snippet: string;
  readonly body: string;
  readonly trashed: boolean;
  readonly attachmentData?: string;
}

export interface GoogleCalendarEvent {
  readonly id: string;
  readonly summary: string;
  readonly start: { readonly dateTime: string };
  readonly end: { readonly dateTime: string };
  readonly description?: string;
}

export interface GoogleEmulatorState {
  seq: number;
  email: string;
  name: string;
  authCodes: Record<string, { readonly email: string; readonly scope: string }>;
  tokens: Record<string, { readonly email: string; readonly scope: string; readonly revoked: boolean }>;
  messages: GoogleEmailMessage[];
  drafts: { readonly id: string; readonly to: string; readonly subject: string; readonly body: string }[];
  events: GoogleCalendarEvent[];
}

function defaultGoogleState(): GoogleEmulatorState {
  return {
    seq: 10,
    email: "member@gmail.example",
    name: "Grace Member",
    authCodes: {},
    tokens: {
      "ya29.emu-default-token": { email: "member@gmail.example", scope: "openid email profile gmail calendar", revoked: false },
    },
    messages: [
      {
        id: "msg-1",
        threadId: "thr-1",
        from: "clinic@oakridge.example",
        to: "member@gmail.example",
        subject: "Appointment reminder for Thursday",
        snippet: "Your checkup with Dr. Patel is Thursday at 10:00 AM.",
        body: "Hello, your checkup with Dr. Patel is scheduled for Thursday at 10:00 AM.",
        trashed: false,
        attachmentData: Buffer.from("Appointment checklist PDF placeholder", "utf8").toString("base64url"),
      },
    ],
    drafts: [],
    events: [
      {
        id: "evt-1",
        summary: "Dr. Patel Checkup",
        start: { dateTime: "2026-12-10T10:00:00Z" },
        end: { dateTime: "2026-12-10T10:45:00Z" },
        description: "Oakridge Clinic",
      },
    ],
  };
}

function readFormOrJson(json: unknown, rawBody: string): Record<string, string> {
  const out: Record<string, string> = {};
  const rec = asRecord(json);
  if (rec) {
    for (const [k, v] of Object.entries(rec)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const params = new URLSearchParams(rawBody);
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

function formatGmailMessage(msg: GoogleEmailMessage) {
  return {
    id: msg.id,
    threadId: msg.threadId,
    labelIds: msg.trashed ? ["TRASH"] : ["INBOX"],
    snippet: msg.snippet,
    payload: {
      headers: [
        { name: "From", value: msg.from },
        { name: "To", value: msg.to },
        { name: "Subject", value: msg.subject },
      ],
      body: { data: Buffer.from(msg.body, "utf8").toString("base64url") },
    },
  };
}

export async function createGoogleEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<GoogleEmulatorState>> {
  return createEmulatorServer<GoogleEmulatorState>({
    options,
    createInitial: defaultGoogleState,
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      if (req.method === "GET" && req.pathname === "/o/oauth2/v2/auth") {
        const redirectUri = req.query.redirect_uri;
        const oauthState = req.query.state ?? "";
        const scope = req.query.scope ?? "openid email profile";
        const code = randomToken("g_code", 12);
        state.authCodes[code] = { email: state.email, scope };
        if (redirectUri) {
          const target = new URL(redirectUri);
          target.searchParams.set("code", code);
          if (oauthState) target.searchParams.set("state", oauthState);
          sendRedirect(res, target.toString());
          return;
        }
        sendHtml(res, 200, `<html><body><h1>Google OAuth</h1><p>code=${code}</p></body></html>`);
        return;
      }

      if (req.method === "POST" && req.pathname === "/token") {
        const params = readFormOrJson(req.body, req.rawBody);
        const code = params.code ?? "";
        const grantType = params.grant_type ?? "authorization_code";
        const codeEntry = code ? state.authCodes[code] : undefined;
        if (grantType === "authorization_code" && code && !codeEntry) {
          sendJson(res, 400, { error: "invalid_grant", error_description: "Unknown authorization code" });
          return;
        }
        const accessToken = randomToken("ya29.emu", 16);
        const refreshToken = randomToken("1//emu", 16);
        const scope = codeEntry?.scope ?? "openid email profile gmail calendar";
        state.tokens[accessToken] = { email: codeEntry?.email ?? state.email, scope, revoked: false };
        sendJson(res, 200, {
          access_token: accessToken,
          refresh_token: refreshToken,
          token_type: "Bearer",
          expires_in: 3600,
          scope,
          id_token: "emu.id.token",
        });
        return;
      }

      if (req.method === "POST" && req.pathname === "/revoke") {
        const params = readFormOrJson(req.body, req.rawBody);
        const token = params.token ?? req.query.token ?? "";
        const entry = state.tokens[token];
        if (entry) state.tokens[token] = { ...entry, revoked: true };
        sendJson(res, 200, { revoked: true });
        return;
      }

      if (req.method === "GET" && req.pathname === "/oauth2/v3/certs") {
        sendJson(res, 200, { keys: [{ kty: "RSA", kid: "google-emu-key-1", use: "sig", alg: "RS256", n: "emu", e: "AQAB" }] });
        return;
      }

      if (req.method === "GET" && req.pathname === "/oauth2/v3/userinfo") {
        const tok = bearerToken(req.headers);
        const record = tok ? state.tokens[tok] : undefined;
        if (tok && record?.revoked) {
          sendJson(res, 401, { error: "invalid_token" });
          return;
        }
        sendJson(res, 200, {
          sub: "google-emu-sub-1",
          email: record?.email ?? state.email,
          email_verified: true,
          name: state.name,
        });
        return;
      }

      if (req.method === "GET" && req.pathname === "/gmail/v1/users/me/messages") {
        const q = (req.query.q ?? "").toLowerCase();
        const visible = state.messages.filter(
          (m) => !m.trashed && (!q || m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q) || m.from.toLowerCase().includes(q)),
        );
        sendJson(res, 200, {
          messages: visible.map((m) => ({ id: m.id, threadId: m.threadId })),
          resultSizeEstimate: visible.length,
        });
        return;
      }

      if (req.method === "POST" && req.pathname === "/gmail/v1/users/me/messages/send") {
        const body = asRecord(req.body);
        state.seq += 1;
        const id = `msg-${String(state.seq)}`;
        const raw = asString(body?.raw);
        const decoded = raw ? Buffer.from(raw, "base64url").toString("utf8") : (asString(body?.body) ?? "Sent message");
        const created: GoogleEmailMessage = {
          id,
          threadId: `thr-${String(state.seq)}`,
          from: state.email,
          to: asString(body?.to) ?? "recipient@example.invalid",
          subject: asString(body?.subject) ?? "Grace email",
          snippet: decoded.slice(0, 80),
          body: decoded,
          trashed: false,
        };
        state.messages.push(created);
        sendJson(res, 200, formatGmailMessage(created));
        return;
      }

      const trashMatch = /^\/gmail\/v1\/users\/me\/messages\/([^/]+)\/trash$/.exec(req.pathname);
      if (req.method === "POST" && trashMatch) {
        const id = trashMatch[1] ?? "";
        const idx = state.messages.findIndex((m) => m.id === id);
        if (idx < 0) {
          sendJson(res, 404, { error: { code: 404, message: "Message not found" } });
          return;
        }
        const updated: GoogleEmailMessage = { ...state.messages[idx]!, trashed: true };
        state.messages[idx] = updated;
        sendJson(res, 200, formatGmailMessage(updated));
        return;
      }

      const attMatch = /^\/gmail\/v1\/users\/me\/messages\/([^/]+)\/attachments\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && attMatch) {
        const msg = state.messages.find((m) => m.id === attMatch[1]);
        if (!msg) {
          sendJson(res, 404, { error: { code: 404, message: "Attachment not found" } });
          return;
        }
        const data = msg.attachmentData ?? Buffer.from("attachment", "utf8").toString("base64url");
        sendJson(res, 200, { attachmentId: attMatch[2], size: data.length, data });
        return;
      }

      const msgMatch = /^\/gmail\/v1\/users\/me\/messages\/([^/]+)$/.exec(req.pathname);
      if (req.method === "GET" && msgMatch) {
        const msg = state.messages.find((m) => m.id === msgMatch[1]);
        if (!msg) {
          sendJson(res, 404, { error: { code: 404, message: "Message not found" } });
          return;
        }
        sendJson(res, 200, formatGmailMessage(msg));
        return;
      }

      if (req.pathname === "/gmail/v1/users/me/drafts") {
        if (req.method === "GET") {
          sendJson(res, 200, { drafts: state.drafts });
          return;
        }
        if (req.method === "POST") {
          const body = asRecord(req.body);
          state.seq += 1;
          const draft = {
            id: `draft-${String(state.seq)}`,
            to: asString(body?.to) ?? "",
            subject: asString(body?.subject) ?? "",
            body: asString(body?.body) ?? "",
          };
          state.drafts.push(draft);
          sendJson(res, 200, draft);
          return;
        }
      }

      if (req.pathname === "/calendar/v3/calendars/primary/events") {
        if (req.method === "GET") {
          sendJson(res, 200, { kind: "calendar#events", items: state.events });
          return;
        }
        if (req.method === "POST") {
          const body = asRecord(req.body);
          state.seq += 1;
          const startRec = asRecord(body?.start);
          const endRec = asRecord(body?.end);
          const created: GoogleCalendarEvent = {
            id: `evt-${String(state.seq)}`,
            summary: asString(body?.summary) ?? "Untitled event",
            start: { dateTime: asString(startRec?.dateTime) ?? "2026-12-11T15:00:00Z" },
            end: { dateTime: asString(endRec?.dateTime) ?? "2026-12-11T16:00:00Z" },
            ...(asString(body?.description) ? { description: asString(body?.description) } : {}),
          };
          state.events.push(created);
          sendJson(res, 200, created);
          return;
        }
      }

      const evtMatch = /^\/calendar\/v3\/calendars\/primary\/events\/([^/]+)$/.exec(req.pathname);
      if (evtMatch) {
        const id = evtMatch[1] ?? "";
        const idx = state.events.findIndex((e) => e.id === id);
        if (idx < 0) {
          sendJson(res, 404, { error: { code: 404, message: "Event not found" } });
          return;
        }
        if (req.method === "GET") {
          sendJson(res, 200, state.events[idx]);
          return;
        }
        if (req.method === "PATCH") {
          const body = asRecord(req.body);
          const current = state.events[idx]!;
          const updated: GoogleCalendarEvent = {
            ...current,
            summary: asString(body?.summary) ?? current.summary,
          };
          state.events[idx] = updated;
          sendJson(res, 200, updated);
          return;
        }
        if (req.method === "DELETE") {
          state.events.splice(idx, 1);
          res.writeHead(204);
          res.end();
          return;
        }
      }

      sendJson(res, 404, { error: { code: 404, message: `Unhandled Google route: ${req.method} ${req.pathname}` } });
    },
  });
}
