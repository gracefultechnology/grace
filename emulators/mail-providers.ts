import {
  asRecord,
  asString,
  createEmulatorServer,
  randomToken,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export type MailProviderSlug = "outlook" | "yahoo" | "icloud" | "aol" | "other";

export interface ProviderAccount {
  readonly id: string;
  readonly provider: MailProviderSlug;
  readonly address: string;
  readonly displayName: string;
  readonly connected: boolean;
}

export interface ProviderMessage {
  readonly id: string;
  readonly provider: MailProviderSlug;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
  readonly trashed: boolean;
}

export interface ProviderEvent {
  readonly id: string;
  readonly provider: MailProviderSlug;
  readonly title: string;
  readonly start: string;
  readonly end: string;
}

export interface MailProvidersEmulatorState {
  seq: number;
  accounts: ProviderAccount[];
  messages: ProviderMessage[];
  events: ProviderEvent[];
}

const VALID_SLUGS = new Set<string>(["outlook", "yahoo", "icloud", "aol", "other"]);

function isProviderSlug(value: string): value is MailProviderSlug {
  return VALID_SLUGS.has(value);
}

function defaultMailProvidersState(): MailProvidersEmulatorState {
  return {
    seq: 10,
    accounts: [
      { id: "acct-outlook-1", provider: "outlook", address: "member@outlook.example", displayName: "Outlook", connected: true },
      { id: "acct-yahoo-1", provider: "yahoo", address: "member@yahoo.example", displayName: "Yahoo", connected: true },
      { id: "acct-icloud-1", provider: "icloud", address: "member@icloud.example", displayName: "iCloud", connected: true },
      { id: "acct-aol-1", provider: "aol", address: "member@aol.example", displayName: "AOL", connected: true },
      { id: "acct-other-1", provider: "other", address: "member@riverview.example", displayName: "Riverview", connected: true },
    ],
    messages: [
      {
        id: "pmsg-outlook-1",
        provider: "outlook",
        from: "family@outlook.example",
        to: "member@outlook.example",
        subject: "Sunday dinner plans",
        body: "Looking forward to seeing you at 5 PM Sunday.",
        trashed: false,
      },
      {
        id: "pmsg-other-1",
        provider: "other",
        from: "billing@riverview.example",
        to: "member@riverview.example",
        subject: "Monthly statement ready",
        body: "Your Riverview internet statement is ready.",
        trashed: false,
      },
    ],
    events: [
      {
        id: "pevt-outlook-1",
        provider: "outlook",
        title: "Sunday Family Dinner",
        start: "2026-12-13T17:00:00Z",
        end: "2026-12-13T19:00:00Z",
      },
    ],
  };
}

export async function createMailProvidersEmulator(
  options: EmulatorOptions = {},
): Promise<RunningEmulator<MailProvidersEmulatorState>> {
  return createEmulatorServer<MailProvidersEmulatorState>({
    options,
    createInitial: defaultMailProvidersState,
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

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
        return;
      }

      if (req.method === "GET" && req.pathname === "/v1.0/me/events") {
        sendJson(res, 200, {
          value: state.events
            .filter((e) => e.provider === "outlook")
            .map((e) => ({ id: e.id, subject: e.title, start: { dateTime: e.start }, end: { dateTime: e.end } })),
        });
        return;
      }

      const connSession = /^\/api\/v1\/eliza\/connections\/([^/]+)\/sessions$/.exec(req.pathname);
      if (req.method === "POST" && connSession && isProviderSlug(connSession[1] ?? "")) {
        const provider = connSession[1] as MailProviderSlug;
        const sessionId = randomToken(`conn_${provider}`, 8);
        const origin = req.headers.host ? `http://${req.headers.host}` : req.url.origin;
        sendJson(res, 200, {
          sessionId,
          provider,
          authorizeUrl: `${origin}/oauth/${provider}?session=${sessionId}`,
        });
        return;
      }

      if (req.method === "POST" && req.pathname === "/api/v1/eliza/connections/other") {
        const body = asRecord(req.body);
        const address = asString(body?.address) ?? "";
        const password = asString(body?.password) ?? "";
        if (!address || password === "wrong-password") {
          sendJson(res, 401, { ok: false, error: "password_refused" });
          return;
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
        return;
      }

      const mailAccounts = /^\/api\/v1\/eliza\/mail\/([^/]+)\/accounts$/.exec(req.pathname);
      if (req.method === "GET" && mailAccounts && isProviderSlug(mailAccounts[1] ?? "")) {
        const provider = mailAccounts[1] as MailProviderSlug;
        sendJson(res, 200, { accounts: state.accounts.filter((a) => a.provider === provider) });
        return;
      }

      const mailRoot = /^\/api\/v1\/eliza\/mail\/([^/]+)$/.exec(req.pathname);
      if (mailRoot && isProviderSlug(mailRoot[1] ?? "")) {
        const provider = mailRoot[1] as MailProviderSlug;
        if (req.method === "GET") {
          sendJson(res, 200, { messages: state.messages.filter((m) => m.provider === provider && !m.trashed) });
          return;
        }
        if (req.method === "POST") {
          const body = asRecord(req.body);
          state.seq += 1;
          const msg: ProviderMessage = {
            id: `pmsg-${provider}-${String(state.seq)}`,
            provider,
            from: state.accounts.find((a) => a.provider === provider)?.address ?? `member@${provider}.example`,
            to: asString(body?.to) ?? "recipient@example.invalid",
            subject: asString(body?.subject) ?? "Grace message",
            body: asString(body?.body) ?? "",
            trashed: false,
          };
          state.messages.push(msg);
          sendJson(res, 200, { ok: true, message: msg });
          return;
        }
      }

      const calRoot = /^\/api\/v1\/eliza\/calendar\/([^/]+)$/.exec(req.pathname);
      if (calRoot && isProviderSlug(calRoot[1] ?? "")) {
        const provider = calRoot[1] as MailProviderSlug;
        if (req.method === "GET") {
          sendJson(res, 200, { events: state.events.filter((e) => e.provider === provider) });
          return;
        }
        if (req.method === "POST") {
          const body = asRecord(req.body);
          state.seq += 1;
          const evt: ProviderEvent = {
            id: `pevt-${provider}-${String(state.seq)}`,
            provider,
            title: asString(body?.title) ?? "Event",
            start: asString(body?.start) ?? "2026-12-14T15:00:00Z",
            end: asString(body?.end) ?? "2026-12-14T16:00:00Z",
          };
          state.events.push(evt);
          sendJson(res, 200, { ok: true, event: evt });
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled mail provider route: ${req.method} ${req.pathname}` });
    },
  });
}
