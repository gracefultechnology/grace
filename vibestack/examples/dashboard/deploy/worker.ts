import { DurableObject } from "cloudflare:workers";
import * as Projects from "../gen/projects.ts";
import * as TrackerModel from "../gen/tracker.ts";
import type { DashboardWorkerEnv } from "../alchemy.run.ts";

interface DashboardState {
  readonly tracker: TrackerModel.Tracker;
  readonly projects: Projects.Registry;
}

type EventResult =
  | {
      readonly ok: true;
      readonly target: "tracker";
      readonly tracker: TrackerModel.Tracker;
      readonly out: readonly TrackerModel.Note[];
    }
  | {
      readonly ok: true;
      readonly target: "projects";
      readonly projects: Projects.Registry;
    }
  | {
      readonly ok: false;
      readonly status: 400 | 409;
      readonly error: string;
    };

const MAX_BODY_BYTES = 16_384;
const SAFE_ROOM = /^[a-zA-Z0-9._-]{1,64}$/;

const securityHeaders = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
};

const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  ...securityHeaders,
};

const htmlHeaders = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=300",
  ...securityHeaders,
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders });

const inspectorHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Vibestack Dashboard Example</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
      code { font-family: ui-monospace, monospace; }
    </style>
  </head>
  <body>
    <h1>Vibestack Dashboard Example</h1>
    <p>Verified task tracker and project registry running on Cloudflare Workers + SQLite Durable Objects via Alchemy.</p>
    <ul>
      <li><code>GET /api/health</code></li>
      <li><code>GET /api/state</code></li>
      <li><code>POST /api/events</code> with <code>Authorization: Bearer &lt;token&gt;</code> (the token names the sender) and <code>{"event":{"type":"create"}}</code> or <code>{"target":"projects","event":{"type":"connect","key":"p1","sheet":"s1","channel":"c1"}}</code></li>
    </ul>
  </body>
</html>`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseSenderTokens = (raw: string): ReadonlyMap<string, string> | TypeError => {
  const malformed = new TypeError("SENDER_TOKENS is not a JSON object from token to sender");
  let table: unknown;
  try {
    table = JSON.parse(raw);
  } catch {
    return malformed;
  }
  if (!isRecord(table)) return malformed;
  const senders = new Map<string, string>();
  for (const [token, name] of Object.entries(table)) {
    const by = TrackerModel.parseSender(name);
    if (by === undefined) return malformed;
    senders.set(token, by);
  }
  return senders;
};

let senderTokens: ReadonlyMap<string, string> | TypeError | undefined;

const readJsonBounded = async (
  request: Request,
  maxBytes: number,
): Promise<{ readonly ok: true; readonly data: unknown } | { readonly ok: false; readonly status: 400 | 413; readonly error: string }> => {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, status: 413, error: "request body too large" };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, error: "invalid JSON body" };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413, error: "request body too large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "invalid JSON body" };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, data: JSON.parse(new TextDecoder().decode(merged)) as unknown };
  } catch {
    return { ok: false, status: 400, error: "invalid JSON body" };
  }
};

export class TrackerDO extends DurableObject {
  private cache?: DashboardState;

  private ensureLoaded(): DashboardState {
    if (this.cache) return this.cache;
    const tracker = TrackerModel.parseState(this.ctx.storage.kv.get<unknown>("tracker")) ?? TrackerModel.initial;
    const projects = Projects.parseState(this.ctx.storage.kv.get<unknown>("projects")) ?? Projects.initial;
    this.cache = { tracker, projects };
    return this.cache;
  }

  async getState(): Promise<DashboardState> {
    return this.ensureLoaded();
  }

  async applyEvent(payload: unknown, by: string): Promise<EventResult> {
    if (!isRecord(payload)) {
      return { ok: false, status: 400, error: "body must be a JSON object" };
    }
    const target = payload.target === undefined ? "tracker" : payload.target;
    const current = this.ensureLoaded();
    if (target === "projects") {
      const event = Projects.parseEvent(payload.event);
      if (event === undefined) {
        return { ok: false, status: 400, error: "not a well-formed projects event" };
      }
      if (!Projects.enabled(current.projects, event)) {
        return { ok: false, status: 409, error: `${event.type} is not allowed for projects` };
      }
      const next = Projects.step(current.projects, event);
      try {
        this.ctx.storage.transactionSync(() => {
          this.ctx.storage.kv.put("projects", next);
        });
      } catch (error) {
        this.cache = undefined;
        throw error;
      }
      this.cache = { tracker: current.tracker, projects: next };
      return { ok: true, target: "projects", projects: next };
    }
    if (target !== "tracker") {
      return { ok: false, status: 400, error: "target must be tracker or projects" };
    }
    const event = TrackerModel.parseEvent(payload.event);
    if (event === undefined) {
      return { ok: false, status: 400, error: "not a well-formed tracker event" };
    }
    if (!TrackerModel.enabled(current.tracker, event, by)) {
      return { ok: false, status: 409, error: `${event.type} is not allowed` };
    }
    const notified = TrackerModel.step(current.tracker, event, by);
    try {
      this.ctx.storage.transactionSync(() => {
        this.ctx.storage.kv.put("tracker", notified.state);
      });
    } catch (error) {
      this.cache = undefined;
      throw error;
    }
    this.cache = { tracker: notified.state, projects: current.projects };
    return { ok: true, target: "tracker", tracker: notified.state, out: notified.out };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(inspectorHtml, { headers: htmlHeaders });
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      return jsonResponse({ ok: true, example: "dashboard" });
    }
    const room = url.searchParams.get("room") ?? "default";
    if (!SAFE_ROOM.test(room)) {
      return jsonResponse({ ok: false, error: "invalid room" }, 400);
    }
    const stub = env.TRACKER.getByName(room);
    if (request.method === "GET" && url.pathname === "/api/state") {
      return jsonResponse(await stub.getState());
    }
    if (request.method === "POST" && url.pathname === "/api/events") {
      senderTokens ??= parseSenderTokens(env.SENDER_TOKENS);
      if (senderTokens instanceof TypeError) {
        return jsonResponse({ ok: false, error: senderTokens.message }, 500);
      }
      const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
      const by = token === undefined ? undefined : senderTokens.get(token);
      if (by === undefined) {
        return jsonResponse({ ok: false, error: "sign in with Authorization: Bearer <token>" }, 401);
      }
      const parsed = await readJsonBounded(request, MAX_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
      }
      const body = parsed.data;
      if (isRecord(body) && Object.hasOwn(body, "by")) {
        return jsonResponse({ ok: false, error: "the sender comes from sign-in, not from the body" }, 400);
      }
      const result = await stub.applyEvent(body, by);
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, result.status);
      }
      return jsonResponse(result);
    }
    return jsonResponse({ error: "not found" }, 404);
  },
} satisfies ExportedHandler<DashboardWorkerEnv>;
