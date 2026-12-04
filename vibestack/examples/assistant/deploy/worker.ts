import { DurableObject } from "cloudflare:workers";
import * as Model from "../gen/assistant.ts";
import type { AssistantWorkerEnv } from "../alchemy.run.ts";

type RedactedEffect =
  | { readonly tag: "Said"; readonly text: string }
  | { readonly tag: "Filled"; readonly page: Model.Page; readonly cardRedacted: true }
  | { readonly tag: "Submitted"; readonly page: Model.Page; readonly amount: number };

interface PublicAssistantState {
  readonly seen: Model.Seen;
  readonly phase: Model.Phase;
  readonly budget: number;
  readonly page: Model.Page;
  readonly waiting: boolean;
  readonly bill: Model.Bill;
  readonly charged: number;
  readonly request: number;
  readonly answered: number;
  readonly pendingCount: number;
  readonly delivered: number;
  readonly cardSaved: boolean;
  readonly done: readonly RedactedEffect[];
}

type HearResult =
  | {
      readonly ok: true;
      readonly state: PublicAssistantState;
      readonly refused: readonly string[];
    }
  | {
      readonly ok: false;
      readonly status: 400 | 409;
      readonly error: string;
    };

interface ValidatedHearInput {
  readonly event?: Model.Event;
  readonly saveCard?: string;
  readonly said?: "begin" | "confirm" | "decline" | "restart";
  readonly page?: Model.Page;
  readonly bills: number[];
  readonly choices: string[];
}

const MAX_BODY_BYTES = 16_384;
const MAX_CARD_LENGTH = 128;
const MAX_ITEMS = 32;
const SAFE_SESSION = /^[a-zA-Z0-9._-]{1,64}$/;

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
    <title>Vibestack Assistant Example</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
      code { font-family: ui-monospace, monospace; }
    </style>
  </head>
  <body>
    <h1>Vibestack Assistant Example</h1>
    <p>Verified bounded-budget assistant with atomic delivery queue and secret isolation on Cloudflare Workers + SQLite Durable Objects via Alchemy.</p>
    <ul>
      <li><code>GET /api/health</code></li>
      <li><code>GET /api/state</code></li>
      <li><code>POST /api/hear</code> with <code>Authorization: Bearer &lt;token&gt;</code> and <code>{"saveCard":"4242-...","said":"begin","page":"Genuine","bills":[42],"choices":["Lookup","Review","Speak"]}</code></li>
      <li><code>POST /api/hear</code> with <code>Authorization: Bearer &lt;token&gt;</code> and <code>{"event":{"type":"begin"}}</code>; the token names the sender</li>
    </ul>
  </body>
</html>`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPage = (value: unknown): value is Model.Page =>
  value === "Unknown" || value === "Genuine" || value === "Lookalike";

const isSaid = (value: unknown): value is "begin" | "confirm" | "decline" | "restart" =>
  value === "begin" || value === "confirm" || value === "decline" || value === "restart";

const redactEffect = (effect: Model.Effect): RedactedEffect => {
  switch (effect.tag) {
    case "Said":
      return { tag: "Said", text: effect.text };
    case "Filled":
      return { tag: "Filled", page: effect.page, cardRedacted: true };
    case "Submitted":
      return { tag: "Submitted", page: effect.page, amount: effect.amount };
  }
};

const refusal = (state: Model.Assistant, type: Model.Event["type"], by: Model.Actor): HearResult => ({
  ok: false,
  status: 409,
  error: `${by} may not ${type} in phase ${state.phase}`,
});

const parseRedactedEffect = (raw: unknown): RedactedEffect | undefined => {
  if (!isRecord(raw)) return undefined;
  if (raw.tag === "Said" && typeof raw.text === "string") {
    return { tag: "Said", text: raw.text };
  }
  if (raw.tag === "Filled" && isPage(raw.page)) {
    return { tag: "Filled", page: raw.page, cardRedacted: true };
  }
  if (
    raw.tag === "Submitted" &&
    isPage(raw.page) &&
    typeof raw.amount === "number" &&
    Number.isSafeInteger(raw.amount)
  ) {
    return { tag: "Submitted", page: raw.page, amount: raw.amount };
  }
  return undefined;
};

const toPublicState = (
  state: Model.Assistant,
  done: readonly RedactedEffect[],
): PublicAssistantState => ({
  seen: Model.seen(state),
  phase: state.phase,
  budget: state.budget,
  page: state.page,
  waiting: state.waiting,
  bill: state.bill,
  charged: state.charged,
  request: state.request,
  answered: state.answered,
  pendingCount: state.pending.length,
  delivered: state.delivered,
  cardSaved: Model.declassifyCardSaved(state.card),
  done,
});

let senderTable: ReadonlyMap<string, Model.Actor> | undefined;

const signedInSender = (request: Request, env: AssistantWorkerEnv): Model.Actor | undefined => {
  senderTable ??= new Map(
    Object.entries(JSON.parse(env.SENDER_TOKENS) as Record<string, unknown>).flatMap(([token, name]) => {
      const sender = Model.parseSender(name);
      return sender === undefined ? [] : [[token, sender] as const];
    }),
  );
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  return token === undefined ? undefined : senderTable.get(token);
};

const validateHearPayload = (
  payload: unknown,
): { readonly ok: true; readonly input: ValidatedHearInput } | { readonly ok: false; readonly error: string } => {
  if (!isRecord(payload)) {
    return { ok: false, error: "body must be a JSON object" };
  }
  if (Object.hasOwn(payload, "by")) {
    return { ok: false, error: "the sender comes from sign-in, never from the body" };
  }
  if (payload.event !== undefined) {
    const event = Model.parseEvent(payload.event);
    if (event === undefined) {
      return { ok: false, error: "not a well-formed event" };
    }
    return { ok: true, input: { event, bills: [], choices: [] } };
  }
  let saveCard: string | undefined;
  if (payload.saveCard !== undefined) {
    if (typeof payload.saveCard !== "string" || payload.saveCard.length === 0 || payload.saveCard.length > MAX_CARD_LENGTH) {
      return { ok: false, error: "saveCard must be a non-empty string" };
    }
    saveCard = payload.saveCard;
  }
  let said: "begin" | "confirm" | "decline" | "restart" | undefined;
  if (payload.said !== undefined) {
    if (!isSaid(payload.said)) {
      return { ok: false, error: "said must be begin, confirm, decline, or restart" };
    }
    said = payload.said;
  }
  let page: Model.Page | undefined;
  if (payload.page !== undefined) {
    if (!isPage(payload.page)) {
      return { ok: false, error: "page must be Unknown, Genuine, or Lookalike" };
    }
    page = payload.page;
  }
  const bills: number[] = [];
  if (payload.bills !== undefined) {
    if (!Array.isArray(payload.bills) || payload.bills.length > MAX_ITEMS) {
      return { ok: false, error: "bills must be an array of integers" };
    }
    for (const item of payload.bills) {
      if (typeof item !== "number" || !Number.isSafeInteger(item)) {
        return { ok: false, error: "bills must contain only integers" };
      }
      bills.push(item);
    }
  }
  const choices: string[] = [];
  if (payload.choices !== undefined) {
    if (!Array.isArray(payload.choices) || payload.choices.length > MAX_ITEMS) {
      return { ok: false, error: "choices must be an array of strings" };
    }
    for (const item of payload.choices) {
      if (typeof item !== "string") {
        return { ok: false, error: "choices must contain only strings" };
      }
      choices.push(item);
    }
  }
  return { ok: true, input: { saveCard, said, page, bills, choices } };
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

export class AssistantDO extends DurableObject {
  private cache?: { state: Model.Assistant; done: RedactedEffect[]; receipts: Set<number> };
  private tablesReady = false;

  private ensureTables(): void {
    if (this.tablesReady) return;
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS assistant_done (seq INTEGER PRIMARY KEY AUTOINCREMENT, entry TEXT NOT NULL)",
    );
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS assistant_receipts (delivery INTEGER PRIMARY KEY)",
    );
    this.tablesReady = true;
  }

  private ensureLoaded(): { state: Model.Assistant; done: RedactedEffect[]; receipts: Set<number> } {
    if (this.cache) return this.cache;
    this.ensureTables();
    const rawState = this.ctx.storage.kv.get<unknown>("state");
    const state = Model.parseState(rawState) ?? Model.initial;
    const doneRows = this.ctx.storage.sql
      .exec<{ entry: string }>("SELECT entry FROM assistant_done ORDER BY seq ASC")
      .toArray();
    const done: RedactedEffect[] = [];
    for (const row of doneRows) {
      try {
        const parsed = parseRedactedEffect(JSON.parse(row.entry));
        if (parsed) done.push(parsed);
      } catch {
        continue;
      }
    }
    const receiptRows = this.ctx.storage.sql
      .exec<{ delivery: number }>("SELECT delivery FROM assistant_receipts")
      .toArray();
    const receipts = new Set<number>();
    for (const row of receiptRows) {
      if (Number.isSafeInteger(row.delivery)) receipts.add(row.delivery);
    }
    const legacyDone = this.ctx.storage.kv.get<unknown>("done");
    const legacyReceipts = this.ctx.storage.kv.get<unknown>("receipts");
    if (legacyDone !== undefined || legacyReceipts !== undefined) {
      const migratedDone: RedactedEffect[] = [];
      if (done.length === 0 && Array.isArray(legacyDone)) {
        for (const item of legacyDone) {
          const parsed = parseRedactedEffect(item);
          if (parsed) migratedDone.push(parsed);
        }
      }
      const migratedReceipts: number[] = [];
      if (Array.isArray(legacyReceipts)) {
        for (const item of legacyReceipts) {
          if (typeof item === "number" && Number.isSafeInteger(item) && !receipts.has(item)) {
            migratedReceipts.push(item);
          }
        }
      }
      this.ctx.storage.transactionSync(() => {
        for (const entry of migratedDone) {
          this.ctx.storage.sql.exec("INSERT INTO assistant_done (entry) VALUES (?)", JSON.stringify(entry));
        }
        for (const delivery of migratedReceipts) {
          this.ctx.storage.sql.exec("INSERT OR IGNORE INTO assistant_receipts (delivery) VALUES (?)", delivery);
        }
        this.ctx.storage.kv.delete("done");
        this.ctx.storage.kv.delete("receipts");
      });
      done.push(...migratedDone);
      for (const delivery of migratedReceipts) receipts.add(delivery);
    }
    this.cache = { state, done, receipts };
    return this.cache;
  }

  private commit(
    nextState: Model.Assistant,
    addedDone: readonly RedactedEffect[],
    addedReceipts: readonly number[],
  ): void {
    const current = this.ensureLoaded();
    try {
      this.ctx.storage.transactionSync(() => {
        this.ctx.storage.kv.put("state", nextState);
        for (const entry of addedDone) {
          this.ctx.storage.sql.exec("INSERT INTO assistant_done (entry) VALUES (?)", JSON.stringify(entry));
        }
        for (const delivery of addedReceipts) {
          this.ctx.storage.sql.exec("INSERT OR IGNORE INTO assistant_receipts (delivery) VALUES (?)", delivery);
        }
      });
    } catch (error) {
      this.cache = undefined;
      throw error;
    }
    const nextDone = addedDone.length > 0 ? [...current.done, ...addedDone] : current.done;
    const nextReceipts = new Set(current.receipts);
    for (const delivery of addedReceipts) nextReceipts.add(delivery);
    this.cache = { state: nextState, done: nextDone, receipts: nextReceipts };
  }

  private deliverPending(
    state: Model.Assistant,
    page: Model.Page,
    seenReceipts: Set<number>,
    addedDone: RedactedEffect[],
    addedReceipts: number[],
  ): Model.Assistant {
    let current = state;
    while (current.pending.length > 0) {
      const first = current.pending[0];
      if (!first) break;
      if (first.tag !== "Said" && Model.enabled(current, { type: "load", page }, "World")) {
        current = Model.step(current, { type: "load", page }, "World").state;
      }
      const carried = current.pending[0];
      if (!carried) break;
      const delivery = current.delivered + 1;
      if (!Model.canAcknowledge(current, delivery, "World")) break;
      if (carried.tag !== "Said" && (page !== "Genuine" || carried.page !== page)) {
        break;
      }
      if (!seenReceipts.has(delivery)) {
        addedDone.push(redactEffect(carried));
        seenReceipts.add(delivery);
        addedReceipts.push(delivery);
      }
      if (Model.enabled(current, { type: "acknowledge", delivery }, "World")) {
        current = Model.step(current, { type: "acknowledge", delivery }, "World").state;
      } else {
        break;
      }
    }
    return current;
  }

  private observeWorld(
    state: Model.Assistant,
    page: Model.Page,
    bills: number[],
  ): Model.Assistant {
    let current = state;
    if (Model.enabled(current, { type: "load", page }, "World")) {
      current = Model.step(current, { type: "load", page }, "World").state;
    }
    if (current.waiting && bills.length > 0) {
      const amount = bills.shift();
      if (amount !== undefined && Number.isSafeInteger(amount)) {
        const replyEvent: Model.Event = { type: "reply", request: current.request, amount };
        if (Model.enabled(current, replyEvent, "World")) {
          current = Model.step(current, replyEvent, "World").state;
        }
      }
    }
    return current;
  }

  async getState(): Promise<PublicAssistantState> {
    const current = this.ensureLoaded();
    return toPublicState(current.state, current.done);
  }

  async hear(payload: unknown, by: Model.Actor): Promise<HearResult> {
    const validated = validateHearPayload(payload);
    if (!validated.ok) {
      return { ok: false, status: 400, error: validated.error };
    }
    const { event, saveCard, said, bills, choices } = validated.input;
    const loaded = this.ensureLoaded();
    let state = loaded.state;
    const seenReceipts = new Set(loaded.receipts);
    const addedDone: RedactedEffect[] = [];
    const addedReceipts: number[] = [];
    const refused: string[] = [];

    if (event !== undefined) {
      if (!Model.enabled(state, event, by)) {
        return refusal(state, event.type, by);
      }
      state = Model.step(state, event, by).state;
      this.commit(state, [], []);
      const committed = this.ensureLoaded();
      return { ok: true, state: toPublicState(committed.state, committed.done), refused };
    }

    if (saveCard !== undefined) {
      const saveEvent = Model.parseEvent({ type: "saveCard", card: saveCard });
      if (saveEvent === undefined) {
        return { ok: false, status: 400, error: "saveCard must be a non-empty string" };
      }
      if (!Model.enabled(state, saveEvent, by)) {
        return refusal(state, saveEvent.type, by);
      }
      state = Model.step(state, saveEvent, by).state;
    }

    const page: Model.Page = validated.input.page ?? state.page;
    const pendingBills = [...bills];
    const pendingChoices = [...choices];

    if (said !== undefined) {
      state = this.deliverPending(state, page, seenReceipts, addedDone, addedReceipts);
      state = this.observeWorld(state, page, pendingBills);
      const saidEvent: Model.Event = { type: said };
      if (!Model.enabled(state, saidEvent, by)) {
        return refusal(state, saidEvent.type, by);
      }
      state = Model.step(state, saidEvent, by).state;
      state = this.deliverPending(state, page, seenReceipts, addedDone, addedReceipts);

      while (state.phase === "Planning") {
        const nextChoice = pendingChoices.shift();
        const parsed = Model.parseEvent({ type: "choose", choice: nextChoice });
        if (parsed !== undefined && Model.enabled(state, parsed, "Agent")) {
          state = Model.step(state, parsed, "Agent").state;
        } else {
          refused.push(String(nextChoice ?? "missing"));
          if (Model.enabled(state, { type: "choose", choice: "Finish" }, "Agent")) {
            state = Model.step(state, { type: "choose", choice: "Finish" }, "Agent").state;
          } else {
            break;
          }
        }
        state = this.deliverPending(state, page, seenReceipts, addedDone, addedReceipts);
        state = this.observeWorld(state, page, pendingBills);
      }
    }

    this.commit(state, addedDone, addedReceipts);
    const committed = this.ensureLoaded();
    return { ok: true, state: toPublicState(committed.state, committed.done), refused };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(inspectorHtml, { headers: htmlHeaders });
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      return jsonResponse({ ok: true, example: "assistant" });
    }
    const session = url.searchParams.get("session") ?? "default";
    if (!SAFE_SESSION.test(session)) {
      return jsonResponse({ ok: false, error: "invalid session" }, 400);
    }
    const stub = env.ASSISTANT.getByName(session);
    if (request.method === "GET" && url.pathname === "/api/state") {
      return jsonResponse(await stub.getState());
    }
    if (request.method === "POST" && url.pathname === "/api/hear") {
      const by = signedInSender(request, env);
      if (by === undefined) {
        return jsonResponse({ ok: false, error: "sign in with a sender token" }, 401);
      }
      const parsed = await readJsonBounded(request, MAX_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse({ ok: false, error: parsed.error }, parsed.status);
      }
      const result = await stub.hear(parsed.data, by);
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, result.status);
      }
      return jsonResponse(result);
    }
    return jsonResponse({ error: "not found" }, 404);
  },
} satisfies ExportedHandler<AssistantWorkerEnv>;
