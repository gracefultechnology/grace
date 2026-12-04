import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  DEFAULT_NAMESPACE,
  FaultArmory,
  parseCookies,
  RequestLog,
  resolveNamespace,
  type FaultRule,
  type FaultRuleInput,
  type ParsedRequest,
  type RecordedRequest,
} from "vibestack/emulate";

export interface CloudControlHooks {
  readonly reset: (namespace?: string) => void | Promise<void>;
  readonly snapshot: (namespace: string) => unknown | Promise<unknown>;
  readonly snapshotAll: () => Record<string, unknown> | Promise<Record<string, unknown>>;
}

export interface CloudControlRequest {
  readonly method: string;
  readonly pathname: string;
  readonly searchParams: URLSearchParams;
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body?: unknown;
}

export interface CloudControlResponse {
  readonly status: number;
  readonly body: unknown;
}

export interface CloudControlPlane {
  readonly namespaceOf: (headers: Readonly<Record<string, string | undefined>>) => { readonly namespace: string; readonly explicit?: string };
  readonly recordRequest: (input: {
    readonly method: string;
    readonly url: string;
    readonly headers: Readonly<Record<string, string | undefined>>;
  }) => RecordedRequest;
  readonly consumeFault: (method: string, pathname: string, namespace: string) => FaultRule | undefined;
  readonly handleControl: (input: CloudControlRequest) => Promise<CloudControlResponse>;
}

const BLOCKED_NAMESPACES = new Set(["__proto__", "constructor", "prototype"]);

function cleanNamespace(candidate: string | null | undefined): string | undefined {
  if (!candidate) return undefined;
  const trimmed = candidate.trim();
  return !trimmed || BLOCKED_NAMESPACES.has(trimmed) ? undefined : trimmed;
}

function normalizeHeaderMap(headers: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (value !== undefined && !BLOCKED_NAMESPACES.has(lower)) out[lower] = value;
  }
  return out;
}

function parseFaultHeaders(raw: unknown): Record<string, string> | undefined {
  const rec = asRecord(raw);
  if (!rec) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(rec)) {
    const lower = key.toLowerCase();
    if (typeof value === "string" && !BLOCKED_NAMESPACES.has(lower)) out[lower] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function isUnknownArray(raw: unknown): raw is readonly unknown[] {
  return Array.isArray(raw);
}

function parseFaultRule(raw: unknown, fallbackNs: string | undefined): FaultRuleInput | string {
  const rec = asRecord(raw);
  if (!rec) return "invalid_fault_rule";
  const delayMs = asNumber(rec.delayMs ?? rec.delay_ms);
  const stall = asBoolean(rec.stall);
  const dropConnection = asBoolean(rec.dropConnection ?? rec.drop_connection);
  let status: number | undefined;
  if (rec.status !== undefined) {
    const num = asNumber(rec.status);
    if (num === undefined || !Number.isInteger(num) || num < 100 || num > 599) return "invalid_fault_status";
    status = num;
  } else if (delayMs === undefined && !stall && !dropConnection) {
    status = 503;
  }
  const headers = parseFaultHeaders(rec.headers);
  const namespace = cleanNamespace(asString(rec.namespace)) ?? fallbackNs;
  const remaining = asNumber(rec.remaining ?? rec.count) ?? 1;
  const retryAfter = asNumber(rec.retryAfter ?? rec.retry_after);
  return {
    path: asString(rec.path) ?? "*",
    method: asString(rec.method),
    remaining,
    status,
    namespace,
    retryAfter,
    delayMs,
    stall,
    dropConnection,
    body: rec.body,
    ...(headers ? { headers } : {}),
  };
}

export function createCloudControlPlane(hooks: CloudControlHooks): CloudControlPlane {
  const requests = new RequestLog();
  const faults = new FaultArmory();

  const namespaceOf = (headers: Readonly<Record<string, string | undefined>>) => {
    const normalized = normalizeHeaderMap(headers);
    const cookies = parseCookies(normalized.cookie);
    return resolveNamespace(normalized, cookies, DEFAULT_NAMESPACE);
  };

  return {
    namespaceOf,
    recordRequest: (input) => {
      const normalized = normalizeHeaderMap(input.headers);
      const cookies = parseCookies(normalized.cookie);
      const resolved = resolveNamespace(normalized, cookies, DEFAULT_NAMESPACE);
      const url = new URL(input.url, "http://127.0.0.1");
      const query: Record<string, string> = {};
      for (const [key, value] of url.searchParams.entries()) {
        if (!BLOCKED_NAMESPACES.has(key)) query[key] = value;
      }
      const parsed: ParsedRequest = {
        method: input.method.toUpperCase(),
        url,
        pathname: url.pathname,
        namespace: resolved.namespace,
        ...(resolved.explicit ? { explicitNamespace: resolved.explicit } : {}),
        cookies,
        query,
        headers: normalized,
        rawBytes: Buffer.alloc(0),
        rawBody: "",
        body: undefined,
        params: query,
      };
      return requests.record(parsed);
    },
    consumeFault: (method, pathname, namespace) => faults.consume(method.toUpperCase(), pathname, namespace),
    handleControl: async (input) => {
      const resolved = namespaceOf(input.headers);
      const method = input.method.toUpperCase();
      const body = asRecord(input.body) ?? {};

      if (input.pathname === "/__control/reset" && method === "POST") {
        const all = asBoolean(body.all) === true || asBoolean(input.searchParams.get("all")) === true;
        if (all) {
          faults.clear();
          requests.clear();
          await hooks.reset(undefined);
          return { status: 200, body: { ok: true, reset: true, namespace: "*" } };
        }
        const target = cleanNamespace(asString(body.namespace) ?? input.searchParams.get("namespace")) ?? resolved.namespace;
        faults.clear(target, { includeUnscoped: true });
        requests.clear(target);
        await hooks.reset(target);
        return { status: 200, body: { ok: true, reset: true, namespace: target } };
      }

      if (input.pathname === "/__control/requests" && method === "GET") {
        const rawNs = input.searchParams.get("namespace");
        const filterNs = rawNs === "*" ? undefined : (cleanNamespace(rawNs) ?? resolved.explicit);
        const pathFilter = input.searchParams.get("path") ?? undefined;
        const methodFilter = input.searchParams.get("method") ?? undefined;
        return {
          status: 200,
          body: {
            ok: true,
            requests: requests.list({
              ...(pathFilter ? { path: pathFilter } : {}),
              ...(methodFilter ? { method: methodFilter } : {}),
              ...(filterNs ? { namespace: filterNs } : {}),
            }),
          },
        };
      }

      if (input.pathname === "/__control/state" && method === "GET") {
        if (asBoolean(input.searchParams.get("all")) === true) {
          return { status: 200, body: { ok: true, namespaces: await hooks.snapshotAll() } };
        }
        const target = cleanNamespace(input.searchParams.get("namespace")) ?? resolved.namespace;
        return { status: 200, body: { ok: true, namespace: target, state: await hooks.snapshot(target) } };
      }

      if (input.pathname === "/__control/fault") {
        const rawNs = input.searchParams.get("namespace") ?? asString(body.namespace);
        const targetNs = rawNs === "*" ? undefined : (cleanNamespace(rawNs) ?? resolved.explicit);
        if (method === "GET") {
          return { status: 200, body: { ok: true, armed: faults.list(targetNs) } };
        }
        if (method === "DELETE") {
          faults.clear(targetNs);
          return { status: 200, body: { ok: true, cleared: true, armed: faults.list(targetNs) } };
        }
        if (method === "POST") {
          if (asBoolean(body.clear) === true) {
            faults.clear(targetNs);
            return { status: 200, body: { ok: true, armed: faults.list(targetNs) } };
          }
          const rawRules: readonly unknown[] = isUnknownArray(body.rules) ? body.rules : [body];
          const parsedRules: FaultRuleInput[] = [];
          for (const rawRule of rawRules) {
            const parsedRule = parseFaultRule(rawRule, resolved.explicit);
            if (typeof parsedRule === "string") {
              return { status: 400, body: { ok: false, error: parsedRule } };
            }
            parsedRules.push(parsedRule);
          }
          for (const rule of parsedRules) faults.arm(rule);
          return { status: 200, body: { ok: true, armed: faults.list(targetNs) } };
        }
      }

      return { status: 404, body: { ok: false, error: "unknown_control_route" } };
    },
  };
}
