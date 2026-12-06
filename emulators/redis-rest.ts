import {
  asNumber,
  asRecord,
  asString,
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

export interface RedisCommandFault {
  readonly command: string;
  readonly status: number;
  remaining: number;
}

export interface RedisRestEmulatorState {
  store: Record<string, RedisEntry>;
  hashes: Record<string, Record<string, string>>;
  commands: number;
  commandFaults: RedisCommandFault[];
}

export interface RedisRestEmulatorOptions extends EmulatorOptions {
  readonly expectedToken?: string;
  readonly token?: string;
  readonly execute?: (args: readonly (string | number)[]) => unknown;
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

function normalizeCommandArgs(args: readonly unknown[]): (string | number)[] {
  return args.map((item) => (typeof item === "number" ? item : argStr(item)));
}

function executeInMemoryCommand(state: RedisRestEmulatorState, args: readonly unknown[]): unknown {
  state.commands += 1;
  const cmd = argStr(args[0]).toUpperCase();
  if (cmd === "PING") return "PONG";
  if (cmd === "GET") {
    return readEntry(state.store, argStr(args[1]));
  }
  if (cmd === "MGET") {
    const out: (string | null)[] = [];
    for (let i = 1; i < args.length; i += 1) {
      out.push(readEntry(state.store, argStr(args[i])));
    }
    return out;
  }
  if (cmd === "SET") {
    const key = argStr(args[1]);
    const val = argStr(args[2]);
    let expiresAtMs: number | undefined;
    let nx = false;
    for (let i = 3; i < args.length; i += 1) {
      const flag = argStr(args[i]).toUpperCase();
      if (flag === "NX") {
        nx = true;
      } else if (flag === "EX" || flag === "PX") {
        const ttl = Number(args[i + 1]);
        i += 1;
        if (Number.isFinite(ttl)) {
          expiresAtMs = flag === "EX" ? Date.now() + ttl * 1000 : Date.now() + ttl;
        }
      }
    }
    if (nx && readEntry(state.store, key) !== null) return null;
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
      if (Object.hasOwn(state.hashes, key)) {
        delete state.hashes[key];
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
    state.store[key] =
      existing?.expiresAtMs !== undefined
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
    return readEntry(state.store, key) !== null || Object.hasOwn(state.hashes, key) ? 1 : 0;
  }
  if (cmd === "HSET") {
    const key = argStr(args[1]);
    const hash = (state.hashes[key] ??= {});
    let added = 0;
    for (let i = 2; i + 1 < args.length; i += 2) {
      const field = argStr(args[i]);
      const value = argStr(args[i + 1]);
      if (!Object.hasOwn(hash, field)) added += 1;
      hash[field] = value;
    }
    return added;
  }
  if (cmd === "HSETNX") {
    const key = argStr(args[1]);
    const field = argStr(args[2]);
    const value = argStr(args[3]);
    const hash = (state.hashes[key] ??= {});
    if (Object.hasOwn(hash, field)) return 0;
    hash[field] = value;
    return 1;
  }
  if (cmd === "HGET") {
    const key = argStr(args[1]);
    const field = argStr(args[2]);
    return state.hashes[key]?.[field] ?? null;
  }
  if (cmd === "HMGET") {
    const key = argStr(args[1]);
    const hash = state.hashes[key] ?? {};
    const out: (string | null)[] = [];
    for (let i = 2; i < args.length; i += 1) {
      const field = argStr(args[i]);
      out.push(Object.hasOwn(hash, field) ? hash[field] : null);
    }
    return out;
  }
  if (cmd === "EVAL" || cmd === "EVAL_RO") {
    const script = argStr(args[1]);
    const numKeys = Math.max(0, Number(args[2]) || 0);
    const key1 = numKeys >= 1 ? argStr(args[3]) : "";
    const arg1 = argStr(args[3 + numKeys]);
    if (script.includes("GET") && key1) {
      return readEntry(state.store, key1) === arg1 ? 1 : 0;
    }
    return 1;
  }
  return null;
}

function consumeCommandFault(state: RedisRestEmulatorState, command: string): number | undefined {
  const upper = command.toUpperCase();
  const idx = state.commandFaults.findIndex((f) => f.command === upper && f.remaining > 0);
  if (idx < 0) return undefined;
  const fault = state.commandFaults[idx];
  fault.remaining -= 1;
  if (fault.remaining <= 0) state.commandFaults.splice(idx, 1);
  return fault.status;
}

export async function armRedisCommandFault(
  origin: string,
  fault: { readonly command: string; readonly status: number; readonly remaining?: number },
): Promise<void> {
  const res = await fetch(`${origin.replace(/\/+$/, "")}/__control/command-fault`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(fault),
  });
  if (!res.ok) {
    throw new Error(`Failed to arm Redis command fault (${String(res.status)})`);
  }
}

export async function createRedisRestEmulator(
  options: RedisRestEmulatorOptions = {},
): Promise<RunningEmulator<RedisRestEmulatorState>> {
  const expectedToken = options.expectedToken ?? options.token;

  return createEmulatorServer<RedisRestEmulatorState>({
    options,
    createInitial: () => ({ store: {}, hashes: {}, commands: 0, commandFaults: [] }),
    onControl: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/__control/command-fault") {
        const body = asRecord(req.body);
        const command = asString(body?.command)?.trim().toUpperCase();
        const status = asNumber(body?.status) ?? 503;
        const remaining = asNumber(body?.remaining) ?? 1;
        if (!command) {
          sendJson(res, 400, { error: "command is required" });
          return true;
        }
        ctx.getState().commandFaults.push({ command, status, remaining });
        sendJson(res, 200, { ok: true, command, status, remaining });
        return true;
      }
      return false;
    },
    onRequest: async (req, res, ctx) => {
      if (expectedToken && bearerToken(req.headers) !== expectedToken) {
        sendJson(res, 401, { error: "ERR unauthorized" });
        return;
      }
      const state = ctx.getState();
      const runCommand = (rawArgs: readonly unknown[]): Promise<unknown> => {
        if (options.execute) {
          state.commands += 1;
          return Promise.resolve(options.execute(normalizeCommandArgs(rawArgs)));
        }
        return Promise.resolve(executeInMemoryCommand(state, rawArgs));
      };

      if (req.method === "POST" && req.pathname === "/pipeline") {
        const batch = Array.isArray(req.body) ? req.body : [];
        const results: { readonly result: unknown }[] = [];
        for (const entry of batch) {
          if (Array.isArray(entry)) {
            const faultStatus = consumeCommandFault(state, argStr(entry[0]));
            if (faultStatus !== undefined) {
              sendJson(res, faultStatus, { error: `ERR injected fault (${String(faultStatus)})` });
              return;
            }
            results.push({ result: await runCommand(entry) });
          } else {
            results.push({ result: null });
          }
        }
        sendJson(res, 200, results);
        return;
      }
      if (req.method === "POST" && req.pathname === "/") {
        if (!Array.isArray(req.body)) {
          sendJson(res, 400, { error: "ERR expected Redis command array" });
          return;
        }
        const faultStatus = consumeCommandFault(state, argStr(req.body[0]));
        if (faultStatus !== undefined) {
          sendJson(res, faultStatus, { error: `ERR injected fault (${String(faultStatus)})` });
          return;
        }
        sendJson(res, 200, { result: await runCommand(req.body) });
        return;
      }
      const segments = req.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      if (segments.length > 0) {
        const faultStatus = consumeCommandFault(state, argStr(segments[0]));
        if (faultStatus !== undefined) {
          sendJson(res, faultStatus, { error: `ERR injected fault (${String(faultStatus)})` });
          return;
        }
        sendJson(res, 200, { result: await runCommand(segments) });
        return;
      }
      sendJson(res, 404, { error: `Unhandled Redis REST route: ${req.method} ${req.pathname}` });
    },
  });
}
