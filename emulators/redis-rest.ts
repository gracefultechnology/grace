import {
  bearerToken,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface RedisEntry {
  readonly value: string;
  readonly expiresAtMs?: number;
}

export interface RedisRestEmulatorState {
  store: Record<string, RedisEntry>;
  commands: number;
}

export interface RedisRestEmulatorOptions extends EmulatorOptions {
  readonly expectedToken?: string;
}

function readEntry(store: Record<string, RedisEntry>, key: string): string | null {
  const entry = store[key];
  if (!entry) return null;
  if (entry.expiresAtMs !== undefined && Date.now() >= entry.expiresAtMs) {
    delete store[key];
    return null;
  }
  return entry.value;
}

function argStr(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function executeCommand(state: RedisRestEmulatorState, args: readonly unknown[]): unknown {
  state.commands += 1;
  const cmd = argStr(args[0]).toUpperCase();
  if (cmd === "PING") return "PONG";
  if (cmd === "GET") {
    const key = argStr(args[1]);
    return readEntry(state.store, key);
  }
  if (cmd === "SET") {
    const key = argStr(args[1]);
    const val = argStr(args[2]);
    let expiresAtMs: number | undefined;
    for (let i = 3; i < args.length; i += 2) {
      const flag = argStr(args[i]).toUpperCase();
      const ttl = Number(args[i + 1]);
      if (flag === "EX" && Number.isFinite(ttl)) expiresAtMs = Date.now() + ttl * 1000;
      if (flag === "PX" && Number.isFinite(ttl)) expiresAtMs = Date.now() + ttl;
    }
    state.store[key] = expiresAtMs !== undefined ? { value: val, expiresAtMs } : { value: val };
    return "OK";
  }
  if (cmd === "DEL") {
    let removed = 0;
    for (let i = 1; i < args.length; i += 1) {
      const key = argStr(args[i]);
      if (Object.hasOwn(state.store, key)) {
        delete state.store[key];
        removed += 1;
      }
    }
    return removed;
  }
  if (cmd === "INCR") {
    const key = argStr(args[1]);
    const current = Number(readEntry(state.store, key) ?? "0");
    const next = Number.isFinite(current) ? current + 1 : 1;
    const existing = state.store[key];
    state.store[key] = existing?.expiresAtMs !== undefined
      ? { value: String(next), expiresAtMs: existing.expiresAtMs }
      : { value: String(next) };
    return next;
  }
  if (cmd === "EXPIRE") {
    const key = argStr(args[1]);
    const ttl = Number(args[2]);
    const current = readEntry(state.store, key);
    if (current === null || !Number.isFinite(ttl)) return 0;
    state.store[key] = { value: current, expiresAtMs: Date.now() + ttl * 1000 };
    return 1;
  }
  if (cmd === "TTL") {
    const key = argStr(args[1]);
    const current = readEntry(state.store, key);
    if (current === null) return -2;
    const entry = state.store[key];
    if (entry?.expiresAtMs === undefined) return -1;
    return Math.max(0, Math.ceil((entry.expiresAtMs - Date.now()) / 1000));
  }
  if (cmd === "EXISTS") {
    const key = argStr(args[1]);
    return readEntry(state.store, key) !== null ? 1 : 0;
  }
  return null;
}

export async function createRedisRestEmulator(
  options: RedisRestEmulatorOptions = {},
): Promise<RunningEmulator<RedisRestEmulatorState>> {
  return createEmulatorServer<RedisRestEmulatorState>({
    options,
    createInitial: () => ({ store: {}, commands: 0 }),
    onRequest: (req, res, ctx) => {
      if (options.expectedToken && bearerToken(req.headers) !== options.expectedToken) {
        sendJson(res, 401, { error: "ERR unauthorized" });
        return;
      }
      const state = ctx.getState();
      if (req.method === "POST" && req.pathname === "/pipeline") {
        const batch = Array.isArray(req.body) ? req.body : [];
        const results = batch.map((entry) => ({
          result: Array.isArray(entry) ? executeCommand(state, entry) : null,
        }));
        sendJson(res, 200, results);
        return;
      }
      if (req.method === "POST" && req.pathname === "/") {
        if (!Array.isArray(req.body)) {
          sendJson(res, 400, { error: "ERR expected Redis command array" });
          return;
        }
        sendJson(res, 200, { result: executeCommand(state, req.body) });
        return;
      }
      const segments = req.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      if (segments.length > 0) {
        sendJson(res, 200, { result: executeCommand(state, segments) });
        return;
      }
      sendJson(res, 404, { error: `Unhandled Redis REST route: ${req.method} ${req.pathname}` });
    },
  });
}
