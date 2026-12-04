import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  NAMESPACE_HEADER,
  ownGet,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

type RedisArg = string | number;

interface RedisCommandFault {
  readonly command: string;
  readonly status: number;
  remaining: number;
}

export interface RedisRestState {
  strings: Record<string, string>;
  hashes: Record<string, Record<string, string>>;
  commandsExecuted: number;
  commandFaults: RedisCommandFault[];
}

export interface RedisRestEmulatorOptions {
  readonly token?: string;
  readonly execute?: (args: readonly RedisArg[]) => Promise<unknown> | unknown;
  readonly options?: EmulatorOptions;
}

export interface RedisCommandFaultInput {
  readonly command: string;
  readonly status?: number;
  readonly remaining?: number;
  readonly namespace?: string;
}

function isRedisCommand(raw: unknown): raw is readonly RedisArg[] {
  return (
    Array.isArray(raw) &&
    raw.length > 0 &&
    raw.every((arg): arg is RedisArg => typeof arg === "string" || typeof arg === "number")
  );
}

function isRedisPipeline(raw: unknown): raw is readonly (readonly RedisArg[])[] {
  return Array.isArray(raw) && raw.every(isRedisCommand);
}

function consumeCommandFault(state: RedisRestState, command: string): RedisCommandFault | undefined {
  const upper = command.toUpperCase();
  for (let i = 0; i < state.commandFaults.length; i += 1) {
    const fault = state.commandFaults[i];
    if (fault && fault.command === upper && fault.remaining > 0) {
      fault.remaining -= 1;
      if (fault.remaining === 0) state.commandFaults.splice(i, 1);
      return fault;
    }
  }
  return undefined;
}

function executeInMemory(state: RedisRestState, args: readonly RedisArg[]): unknown {
  const cmd = String(args[0]).toUpperCase();
  const str = (index: number): string => String(args[index] ?? "");
  switch (cmd) {
    case "PING":
      return "PONG";
    case "GET":
      return ownGet(state.strings, str(1)) ?? null;
    case "SET": {
      const key = str(1);
      const value = str(2);
      const flags = args.slice(3).map((part) => String(part).toUpperCase());
      if (flags.includes("NX") && ownGet(state.strings, key) !== undefined) return null;
      state.strings[key] = value;
      return "OK";
    }
    case "DEL": {
      let deleted = 0;
      for (const rawKey of args.slice(1)) {
        const key = String(rawKey);
        if (ownGet(state.strings, key) !== undefined) {
          delete state.strings[key];
          deleted += 1;
        }
        if (ownGet(state.hashes, key) !== undefined) {
          delete state.hashes[key];
          deleted += 1;
        }
      }
      return deleted;
    }
    case "EXISTS": {
      let count = 0;
      for (const rawKey of args.slice(1)) {
        const key = String(rawKey);
        if (ownGet(state.strings, key) !== undefined || ownGet(state.hashes, key) !== undefined) count += 1;
      }
      return count;
    }
    case "MGET":
      return args.slice(1).map((rawKey) => ownGet(state.strings, String(rawKey)) ?? null);
    case "HGET": {
      const hash = ownGet(state.hashes, str(1));
      return hash ? (ownGet(hash, str(2)) ?? null) : null;
    }
    case "HSET": {
      const key = str(1);
      const hash = ownGet(state.hashes, key) ?? {};
      state.hashes[key] = hash;
      let added = 0;
      for (let i = 2; i + 1 < args.length; i += 2) {
        const field = str(i);
        if (ownGet(hash, field) === undefined) added += 1;
        hash[field] = str(i + 1);
      }
      return added;
    }
    case "HSETNX": {
      const key = str(1);
      const field = str(2);
      const hash = ownGet(state.hashes, key) ?? {};
      state.hashes[key] = hash;
      if (ownGet(hash, field) !== undefined) return 0;
      hash[field] = str(3);
      return 1;
    }
    case "HMGET": {
      const hash = ownGet(state.hashes, str(1));
      return args.slice(2).map((field) => (hash ? (ownGet(hash, String(field)) ?? null) : null));
    }
    default:
      throw new Error(`Unsupported in-memory Redis command: ${cmd}`);
  }
}

export async function startRedisRestEmulator(
  config: RedisRestEmulatorOptions = {},
): Promise<RunningEmulator<RedisRestState>> {
  const expectedToken = config.token;

  return createEmulatorServer<RedisRestState>({
    options: config.options,
    createInitial: () => ({
      strings: {},
      hashes: {},
      commandsExecuted: 0,
      commandFaults: [],
    }),
    onControl: (req, res, ctx) => {
      if (req.method !== "POST" || req.pathname !== "/__control/command-fault") return false;
      const body = asRecord(req.body);
      const command = asString(body?.command)?.trim().toUpperCase();
      const status = asNumber(body?.status) ?? 503;
      const remaining = asNumber(body?.remaining) ?? 1;
      if (!command || !Number.isInteger(status) || status < 100 || status > 599 || remaining <= 0) {
        sendJson(res, 400, { ok: false, error: "invalid_command_fault" });
        return true;
      }
      const state = ctx.getState();
      state.commandFaults.push({ command, status, remaining });
      sendJson(res, 200, { ok: true, namespace: ctx.namespace, commandFaults: state.commandFaults });
      return true;
    },
    onRequest: async (req, res, ctx) => {
      if (expectedToken !== undefined && bearerToken(req.headers) !== expectedToken) {
        sendJson(res, 401, { error: "ERR unauthorized" });
        return;
      }
      const state = ctx.getState();
      const runCommand = async (args: readonly RedisArg[]) => {
        state.commandsExecuted += 1;
        return config.execute ? await config.execute(args) : executeInMemory(state, args);
      };

      if (req.method === "POST" && req.pathname === "/") {
        if (!isRedisCommand(req.body)) {
          sendJson(res, 400, { error: "ERR invalid command payload" });
          return;
        }
        const fault = consumeCommandFault(state, String(req.body[0]));
        if (fault) {
          sendJson(res, fault.status, { error: `ERR fault_${fault.status}` });
          return;
        }
        try {
          sendJson(res, 200, { result: await runCommand(req.body) });
        } catch (error) {
          sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
        }
        return;
      }

      if (req.method === "POST" && req.pathname === "/pipeline") {
        if (!isRedisPipeline(req.body)) {
          sendJson(res, 400, { error: "ERR invalid pipeline payload" });
          return;
        }
        const results: { readonly result: unknown }[] = [];
        try {
          for (const command of req.body) {
            const fault = consumeCommandFault(state, String(command[0]));
            if (fault) {
              sendJson(res, fault.status, { error: `ERR fault_${fault.status}` });
              return;
            }
            results.push({ result: await runCommand(command) });
          }
          sendJson(res, 200, results);
        } catch (error) {
          sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
        }
        return;
      }

      sendJson(res, 404, { error: "ERR not found" });
    },
  });
}

export async function armRedisCommandFault(origin: string, input: RedisCommandFaultInput): Promise<void> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (input.namespace) headers[NAMESPACE_HEADER] = input.namespace;
  const response = await fetch(`${origin.replace(/\/+$/, "")}/__control/command-fault`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      command: input.command,
      status: input.status ?? 503,
      remaining: input.remaining ?? 1,
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to arm Redis command fault (${response.status})`);
  }
}
