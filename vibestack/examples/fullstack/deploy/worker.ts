import { DurableObject } from "cloudflare:workers";
import {
  type Event,
  type Server,
  acceptedAs,
  enabled,
  initial,
  parseEvent,
  parseState,
  step,
} from "../gen/server.ts";
import type { Todo } from "../gen/todo.ts";
import type { FullstackWorkerEnv } from "../alchemy.run.ts";

interface Snapshot {
  readonly version: number;
  readonly todos: readonly Todo[];
}

interface Answer {
  readonly ok: boolean;
  readonly seq: number;
  readonly version: number;
  readonly todos: readonly Todo[];
}

const MAX_EVENT_BODY_BYTES = 65_536;
const MAX_SUBSCRIBERS = 128;
const SAFE_ROOM = /^[a-zA-Z0-9._-]{1,64}$/;
const encoder = new TextEncoder();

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

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders });

const snapshotOf = (state: Server): Snapshot => ({
  version: state.version,
  todos: state.todos,
});

const sseFrame = (snapshot: Snapshot): Uint8Array =>
  encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`);

const readTextBounded = async (
  request: Request,
  maxBytes: number,
): Promise<{ readonly ok: true; readonly text: string } | { readonly ok: false; readonly status: 400 | 413 }> => {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, status: 413 };
    }
  }
  if (!request.body) return { ok: false, status: 400 };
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
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
};

export class TodoRoom extends DurableObject {
  private readonly subscribers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private cache?: Server;
  private tablesReady = false;

  private ensureTables(): void {
    if (this.tablesReady) return;
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS todo_meta (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, todos TEXT NOT NULL)",
    );
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS todo_log (idx INTEGER PRIMARY KEY AUTOINCREMENT, client TEXT NOT NULL, seq INTEGER NOT NULL, op TEXT NOT NULL, ok INTEGER NOT NULL)",
    );
    this.tablesReady = true;
  }

  private ensureLoaded(): Server {
    if (this.cache) return this.cache;
    this.ensureTables();
    const meta = this.ctx.storage.sql
      .exec<{ version: number; todos: string }>("SELECT version, todos FROM todo_meta WHERE id = 1")
      .toArray()[0];
    if (meta) {
      const logRows = this.ctx.storage.sql
        .exec<{ client: string; seq: number; op: string; ok: number }>(
          "SELECT client, seq, op, ok FROM todo_log ORDER BY idx ASC",
        )
        .toArray();
      try {
        const raw: unknown = {
          version: meta.version,
          todos: JSON.parse(meta.todos) as unknown,
          log: logRows.map((row) => ({
            client: row.client,
            seq: row.seq,
            op: JSON.parse(row.op) as unknown,
            ok: row.ok === 1,
          })),
        };
        const parsed = parseState(raw);
        if (parsed) {
          this.cache = parsed;
          return parsed;
        }
      } catch {
        this.cache = initial;
        return initial;
      }
    }
    const legacy = parseState(this.ctx.storage.kv.get<unknown>("server"));
    if (legacy) {
      this.ctx.storage.transactionSync(() => {
        this.ctx.storage.sql.exec(
          "INSERT OR REPLACE INTO todo_meta (id, version, todos) VALUES (1, ?, ?)",
          legacy.version,
          JSON.stringify(legacy.todos),
        );
        for (const entry of legacy.log) {
          this.ctx.storage.sql.exec(
            "INSERT INTO todo_log (client, seq, op, ok) VALUES (?, ?, ?, ?)",
            entry.client,
            entry.seq,
            JSON.stringify(entry.op),
            entry.ok ? 1 : 0,
          );
        }
      });
      this.cache = legacy;
      return legacy;
    }
    this.cache = initial;
    return initial;
  }

  private broadcast(snapshot: Snapshot): void {
    const frame = sseFrame(snapshot);
    for (const writer of [...this.subscribers]) {
      if ((writer.desiredSize ?? 0) <= 0) {
        this.subscribers.delete(writer);
        void writer.abort().catch(() => undefined);
        continue;
      }
      void writer.write(frame).catch(() => {
        this.subscribers.delete(writer);
      });
    }
  }

  private handleEvent(event: Event): Answer {
    const current = this.ensureLoaded();
    const next = enabled(current, event) ? step(current, event) : current;
    if (next !== current) {
      const appended = next.log.slice(current.log.length);
      try {
        this.ctx.storage.transactionSync(() => {
          this.ctx.storage.sql.exec(
            "INSERT OR REPLACE INTO todo_meta (id, version, todos) VALUES (1, ?, ?)",
            next.version,
            JSON.stringify(next.todos),
          );
          for (const entry of appended) {
            this.ctx.storage.sql.exec(
              "INSERT INTO todo_log (client, seq, op, ok) VALUES (?, ?, ?, ?)",
              entry.client,
              entry.seq,
              JSON.stringify(entry.op),
              entry.ok ? 1 : 0,
            );
          }
        });
      } catch (error) {
        this.cache = undefined;
        throw error;
      }
      this.cache = next;
    }
    const snap = snapshotOf(next);
    if (next.version !== current.version) {
      this.broadcast(snap);
    }
    return {
      ok: acceptedAs(next, event.client, event.seq, event.op),
      seq: event.seq,
      version: snap.version,
      todos: snap.todos,
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/health") {
      const state = this.ensureLoaded();
      return jsonResponse({ ok: true, example: "fullstack", version: state.version });
    }
    if (request.method === "GET" && url.pathname === "/api/snapshot") {
      return jsonResponse(snapshotOf(this.ensureLoaded()));
    }
    if (request.method === "GET" && url.pathname === "/api/stream") {
      if (this.subscribers.size >= MAX_SUBSCRIBERS) {
        return jsonResponse({ error: "too many subscribers" }, 503);
      }
      const initialSnap = snapshotOf(this.ensureLoaded());
      const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(
        undefined,
        { highWaterMark: 16 },
        { highWaterMark: 16 },
      );
      const writer = writable.getWriter();
      this.subscribers.add(writer);
      void writer.closed.catch(() => undefined).finally(() => {
        this.subscribers.delete(writer);
      });
      void writer.write(sseFrame(initialSnap)).catch(() => {
        this.subscribers.delete(writer);
      });
      request.signal.addEventListener("abort", () => {
        this.subscribers.delete(writer);
        void writer.close().catch(() => undefined);
      });
      return new Response(readable, {
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-store",
          connection: "keep-alive",
          ...securityHeaders,
        },
      });
    }
    if (request.method === "POST" && url.pathname === "/api/events") {
      const contentType = (request.headers.get("content-type") ?? "").trim().toLowerCase();
      if (!contentType.startsWith("application/json")) {
        return jsonResponse({ error: "send application/json" }, 415);
      }
      const raw = await readTextBounded(request, MAX_EVENT_BODY_BYTES);
      if (!raw.ok) {
        return jsonResponse({ error: "not a well-formed request" }, raw.status === 413 ? 413 : 400);
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw.text);
      } catch {
        return jsonResponse({ error: "not a well-formed request" }, 400);
      }
      const event = parseEvent(parsedJson);
      if (event === undefined) {
        return jsonResponse({ error: "not a well-formed request" }, 400);
      }
      return jsonResponse(this.handleEvent(event));
    }
    return jsonResponse({ error: "not found" }, 404);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (
        url.pathname === "/api/health" ||
        url.pathname === "/api/snapshot" ||
        url.pathname === "/api/events" ||
        url.pathname === "/api/stream"
      ) {
        const room = url.searchParams.get("room") ?? "default";
        if (!SAFE_ROOM.test(room)) {
          return jsonResponse({ error: "invalid room" }, 400);
        }
        const stub = env.ROOM.getByName(room);
        return stub.fetch(request);
      }
      return jsonResponse({ error: "not found" }, 404);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<FullstackWorkerEnv>;
