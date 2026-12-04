import { DurableObject } from "cloudflare:workers";
import {
  type Event,
  type Order,
  type Role,
  enabled,
  instances,
  parseEvent,
  parseSender,
  step,
} from "../gen/index.ts";
import { type Sent, balance, replay } from "../src/ledger.ts";
import type { OrderWorkerEnv } from "../alchemy.run.ts";

interface OrderSnapshot {
  readonly id: string;
  readonly order: Order;
  readonly balance: number;
  readonly log: readonly Sent[];
}

type DispatchResult =
  | { readonly ok: true; readonly snapshot: OrderSnapshot }
  | { readonly ok: false; readonly error: string; readonly snapshot: OrderSnapshot };

const MAX_BODY_BYTES = 16_384;
const SAFE_ID = /^[a-zA-Z0-9._-]{1,64}$/;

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
    <title>Vibestack Order Example</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
      pre { background: #111; color: #eee; padding: 1rem; border-radius: 8px; overflow: auto; }
      code { font-family: ui-monospace, monospace; }
    </style>
  </head>
  <body>
    <h1>Vibestack Order Example</h1>
    <p>Verified order state machine running on Cloudflare Workers + SQLite Durable Objects via Alchemy.</p>
    <ul>
      <li><code>GET /api/health</code></li>
      <li><code>GET /api/orders/:id</code></li>
      <li><code>POST /api/orders/:id/addItem</code> with <code>Authorization: Bearer &lt;token&gt;</code> and <code>{"qty":2}</code>, and one route like it for each step of an order; the token says who sends it, and each route is sent as the spec says</li>
    </ul>
  </body>
</html>`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseStoredLog = (raw: unknown): Sent[] => {
  if (!Array.isArray(raw)) return [];
  const valid: Sent[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const event = parseEvent(item.event);
    const by = parseSender(item.by);
    if (event !== undefined && by !== undefined) valid.push({ event, by });
  }
  return valid;
};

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

export class OrderBookDO extends DurableObject {
  private cache?: { order: Order; log: Sent[] };
  private tableReady = false;

  private ensureTable(): void {
    if (this.tableReady) return;
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS order_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, by_role TEXT NOT NULL)",
    );
    this.tableReady = true;
  }

  private ensureLoaded(): { order: Order; log: Sent[] } {
    if (this.cache) return this.cache;
    this.ensureTable();
    const rows = this.ctx.storage.sql
      .exec<{ event: string; by_role: string }>("SELECT event, by_role FROM order_events ORDER BY seq ASC")
      .toArray();
    const log: Sent[] = [];
    for (const row of rows) {
      try {
        const event = parseEvent(JSON.parse(row.event));
        const by = parseSender(row.by_role);
        if (event !== undefined && by !== undefined) log.push({ event, by });
      } catch {
        continue;
      }
    }
    if (log.length === 0) {
      const legacy = parseStoredLog(this.ctx.storage.kv.get<unknown>("log"));
      if (legacy.length > 0) {
        this.ctx.storage.transactionSync(() => {
          for (const entry of legacy) {
            this.ctx.storage.sql.exec(
              "INSERT INTO order_events (event, by_role) VALUES (?, ?)",
              JSON.stringify(entry.event),
              entry.by,
            );
          }
        });
        log.push(...legacy);
      }
    }
    this.cache = { order: replay(log), log };
    return this.cache;
  }

  private snapshotOf(id: string, order: Order, log: readonly Sent[]): OrderSnapshot {
    return { id, order, balance: balance(order), log };
  }

  async getSnapshot(id: string): Promise<OrderSnapshot> {
    const current = this.ensureLoaded();
    return this.snapshotOf(id, current.order, current.log);
  }

  async dispatch(id: string, event: Event, by: Role): Promise<DispatchResult> {
    const current = this.ensureLoaded();
    if (!enabled(current.order, event, by)) {
      return {
        ok: false,
        error: `${event.type} is not allowed for a ${current.order.status} order`,
        snapshot: this.snapshotOf(id, current.order, current.log),
      };
    }
    const nextOrder = step(current.order, event, by);
    try {
      this.ctx.storage.sql.exec(
        "INSERT INTO order_events (event, by_role) VALUES (?, ?)",
        JSON.stringify(event),
        by,
      );
    } catch (error) {
      this.cache = undefined;
      throw error;
    }
    const nextLog: Sent[] = [...current.log, { event, by }];
    this.cache = { order: nextOrder, log: nextLog };
    return { ok: true, snapshot: this.snapshotOf(id, nextOrder, nextLog) };
  }
}

type Endpoint = (typeof instances.Endpoint)[number];

type OrderRoute =
  | { readonly kind: "ok"; readonly id: string; readonly endpoint: Endpoint }
  | { readonly kind: "invalid" }
  | { readonly kind: "other method" }
  | { readonly kind: "none" };

/** The endpoint of the spec whose method and path the request's are, with the order it names (spec/index.md, "Story: Reach the shop over HTTP"). */
const parseOrderPath = (method: string, pathname: string): OrderRoute => {
  let found: OrderRoute = { kind: "none" };
  for (const endpoint of instances.Endpoint) {
    const [before, after] = endpoint.path.split(":id");
    if (!pathname.startsWith(before) || !pathname.endsWith(after) || pathname.length <= before.length + after.length) continue;
    const raw = pathname.slice(before.length, pathname.length - after.length);
    if (raw.includes("/")) continue;
    let id: string;
    try {
      id = decodeURIComponent(raw);
    } catch {
      return { kind: "invalid" };
    }
    if (!SAFE_ID.test(id)) return { kind: "invalid" };
    if (endpoint.method.toUpperCase() === method) return { kind: "ok", id, endpoint };
    found = { kind: "other method" };
  }
  return found;
};

let senders: ReadonlyMap<string, Role> | undefined;

const senderOf = (request: Request, env: OrderWorkerEnv): Role | undefined => {
  senders ??= new Map(
    Object.entries(JSON.parse(env.SENDER_TOKENS) as Record<string, unknown>).flatMap(([token, name]) => {
      const role = parseSender(name);
      return role === undefined ? [] : [[token, role] as const];
    }),
  );
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  return token === undefined ? undefined : senders.get(token);
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(inspectorHtml, { headers: htmlHeaders });
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      return jsonResponse({ ok: true, example: "order" });
    }
    const route = parseOrderPath(request.method, url.pathname);
    if (route.kind === "invalid") {
      return jsonResponse({ ok: false, error: "invalid order id" }, 400);
    }
    if (route.kind === "other method") {
      return jsonResponse({ error: "method not allowed" }, 405);
    }
    if (route.kind === "none") {
      return jsonResponse({ error: "not found" }, 404);
    }
    const { id, endpoint } = route;
    const stub = env.ORDER_BOOK.getByName(id);
    if (endpoint.method === "Get") {
      return jsonResponse(await stub.getSnapshot(id));
    }
    const by = senderOf(request, env);
    if (by === undefined) {
      return jsonResponse({ ok: false, error: "sign in: send Authorization: Bearer <token>" }, 401);
    }
    if (by !== endpoint.as) {
      return jsonResponse({ ok: false, error: `${endpoint.path} is sent as ${endpoint.as}` }, 403);
    }
    const parsed = await readJsonBounded(request, MAX_BODY_BYTES);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
    }
    const body = parsed.data;
    if (!isRecord(body)) {
      return jsonResponse({ ok: false, error: "body must be a JSON object with what the step carries" }, 400);
    }
    if ("by" in body) {
      return jsonResponse({ ok: false, error: "the sender comes from sign-in, not from the body" }, 400);
    }
    const event = parseEvent({ ...body, type: endpoint.does });
    if (event === undefined) {
      return jsonResponse({ ok: false, error: `not what ${endpoint.does} carries` }, 400);
    }
    const { snapshot, ...outcome } = await stub.dispatch(id, event, by);
    return jsonResponse({ ...outcome, ...snapshot }, outcome.ok ? 200 : 409);
  },
} satisfies ExportedHandler<OrderWorkerEnv>;
