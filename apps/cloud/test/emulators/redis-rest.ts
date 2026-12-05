import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  NAMESPACE_HEADER,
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
  commandsExecuted: number;
  commandFaults: RedisCommandFault[];
}

export interface RedisRestEmulatorOptions {
  readonly token?: string;
  readonly execute: (args: readonly RedisArg[]) => Promise<unknown>;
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

export async function startRedisRestEmulator(
  config: RedisRestEmulatorOptions,
): Promise<RunningEmulator<RedisRestState>> {
  const expectedToken = config.token;

  return createEmulatorServer<RedisRestState>({
    options: config.options,
    createInitial: () => ({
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
        return await config.execute(args);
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
