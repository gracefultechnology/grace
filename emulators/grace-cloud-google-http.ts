import type { ServerResponse } from "node:http";
import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  type ParsedRequest,
} from "vibestack/emulate";
import {
  jsonReply,
  sha256Hex,
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
  type GraceCloudInboxOperation,
} from "./grace-cloud-types.ts";
import { readResponseJsonOrText } from "./shared.ts";

export const SUPPORTED_ATTACHMENT_MIMES = new Set<string>([
  "application/pdf",
  "text/plain",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export interface WireAttachmentView {
  readonly partId: string;
  readonly attachmentId: string | null;
  readonly name: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
  readonly supported: boolean;
  readonly pages?: number;
}

export interface WireMessageView {
  readonly id: string;
  readonly externalId: string;
  readonly threadId: string;
  readonly subject: string;
  readonly from: string;
  readonly fromEmail: string | null;
  readonly replyTo: string | null;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly snippet: string;
  readonly receivedAt: string;
  readonly isUnread: boolean;
  readonly isImportant: boolean;
  readonly likelyReplyNeeded: boolean;
  readonly triageScore: number;
  readonly triageReason: string;
  readonly hasAttachments: boolean;
  readonly labels: readonly string[];
  readonly htmlLink: string;
  readonly metadata: {
    readonly historyId: string | null;
    readonly sizeEstimate: number | null;
    readonly dateHeader: string | null;
    readonly messageIdHeader: string | null;
    readonly referencesHeader: string | null;
    readonly listId: string | null;
    readonly precedence: string | null;
    readonly autoSubmitted: string | null;
  };
}

export interface WireLinkView {
  readonly url: string;
  readonly label: string;
}

export interface GmailFullView {
  readonly message: WireMessageView;
  readonly historyId: string | null;
  readonly bodyText: string;
  readonly bodyHtml: string | null;
  readonly attachments: readonly WireAttachmentView[];
  readonly reply: { readonly recipient: string; readonly subject: string } | null;
  readonly links: readonly WireLinkView[];
  readonly suspicion: string | null;
}

export function countPdfPages(bytes: Buffer): number {
  const latin = bytes.toString("latin1");
  const matches = latin.match(/\/Type\s*\/Page(?![A-Za-z])/g);
  return matches && matches.length > 0 ? matches.length : 1;
}

export function extractLinksFromMessage(bodyText: string, bodyHtml: string | null): WireLinkView[] {
  const seen = new Set<string>();
  const links: WireLinkView[] = [];
  if (bodyHtml) {
    const anchorRe = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match = anchorRe.exec(bodyHtml);
    while (match) {
      const url = (match[1] ?? "").trim();
      const label = (match[2] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || url;
      if (url && !seen.has(url)) {
        seen.add(url);
        links.push({ url, label });
      }
      match = anchorRe.exec(bodyHtml);
    }
  }
  const urlRe = /https?:\/\/[^\s<>"')\]]+/gi;
  let urlMatch = urlRe.exec(bodyText);
  while (urlMatch) {
    const url = (urlMatch[0] ?? "").replace(/[.,;:!?]+$/, "");
    if (url && !seen.has(url)) {
      seen.add(url);
      links.push({ url, label: url });
    }
    urlMatch = urlRe.exec(bodyText);
  }
  return links;
}

export interface GoogleApiResult {
  readonly status: number;
  readonly ok: boolean;
  readonly data: unknown;
}

export async function ensureGoogleAccessToken(
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  namespace?: string,
): Promise<string> {
  if (state.googleAccessToken) return state.googleAccessToken;
  if (!options.googleOrigin) {
    throw new Error("googleOrigin is not configured on Grace Cloud emulator");
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (namespace) headers["x-vibestack-namespace"] = namespace;
  const response = await fetchImpl(`${options.googleOrigin}/token`, {
    method: "POST",
    headers,
    body: "grant_type=refresh_token&refresh_token=1%2F%2Femu",
  });
  if (!response.ok) {
    throw new Error(`Google token request failed (${String(response.status)})`);
  }
  const parsed = asRecord(await response.json());
  const token = asString(parsed?.access_token);
  if (!token) {
    throw new Error("Google token endpoint did not return access_token");
  }
  state.googleAccessToken = token;
  return token;
}

export async function googleApiCall(
  req: ParsedRequest,
  state: GraceCloudEmulatorState,
  options: GraceCloudEmulatorOptions,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  extraHeaders?: Readonly<Record<string, string>>,
): Promise<GoogleApiResult> {
  if (!options.googleOrigin) {
    return { status: 503, ok: false, data: { error: "google_origin_not_configured" } };
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const run = async (token: string): Promise<Response> => {
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
      ...extraHeaders,
    };
    if (req.explicitNamespace) headers["x-vibestack-namespace"] = req.explicitNamespace;
    if (body !== undefined) headers["content-type"] = "application/json";
    return fetchImpl(`${options.googleOrigin}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  };
  let token = await ensureGoogleAccessToken(state, options, req.explicitNamespace);
  let response = await run(token);
  if (response.status === 401) {
    state.googleAccessToken = undefined;
    token = await ensureGoogleAccessToken(state, options, req.explicitNamespace);
    response = await run(token);
  }
  return readResponseJsonOrText(response);
}

export function extractAddressAndBodyFields(proposal: Record<string, unknown>): {
  readonly to: string[];
  readonly cc: string[];
  readonly bcc: string[];
  readonly subject: string;
  readonly bodyText: string;
} {
  return {
    to: asStringArray(proposal.to) ?? (asString(proposal.to) ? [asString(proposal.to)!] : []),
    cc: asStringArray(proposal.cc) ?? [],
    bcc: asStringArray(proposal.bcc) ?? [],
    subject: asString(proposal.subject) ?? "",
    bodyText: asString(proposal.bodyText) ?? asString(proposal.body) ?? "",
  };
}

export function buildInboxCapabilities(from: string, reads: readonly string[]): Record<string, unknown> {
  return {
    version: 1,
    from,
    reads,
    kinds: [
      "send",
      "draft-create",
      "draft-replace",
      "draft-delete",
      "archive",
      "unarchive",
      "trash",
      "untrash",
      "mark-read",
      "mark-unread",
      "star",
      "unstar",
    ],
    attachmentPolicy: { mimeTypes: [...SUPPORTED_ATTACHMENT_MIMES], maxBytes: 8 * 1024 * 1024 },
    providerExactlyOnce: false,
  };
}

export function replyFilteredContacts(req: ParsedRequest, res: ServerResponse, state: GraceCloudEmulatorState): void {
  const sought = (req.query.query ?? "").trim().toLowerCase();
  const contacts = state.contacts.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(sought));
  jsonReply(req, res, 200, { contacts });
}

export function replyPreparedInboxOperation(args: {
  readonly req: ParsedRequest;
  readonly res: ServerResponse;
  readonly state: GraceCloudEmulatorState;
  readonly key: string;
  readonly grantId: string;
  readonly requestId: string;
  readonly kind: string;
  readonly from: string;
  readonly proposal: Record<string, unknown>;
}): void {
  const review = { ...args.proposal, from: args.from };
  const reviewDigest = sha256Hex(JSON.stringify(review));
  const existing = args.state.inboxOperations[args.key];
  if (existing && (existing.kind !== args.kind || existing.reviewDigest !== reviewDigest)) {
    jsonReply(args.req, args.res, 409, { error: "Request ID is already bound to a different reviewed operation" });
    return;
  }
  const op: GraceCloudInboxOperation = existing ?? {
    requestId: args.requestId,
    grantId: args.grantId,
    kind: args.kind,
    reviewDigest,
    state: "prepared",
    providerResult: null,
    rejectionCode: null,
    createdAt: new Date().toISOString(),
    dispatchedAt: null,
    finishedAt: null,
    proposal: args.proposal,
  };
  args.state.inboxOperations[args.key] = op;
  jsonReply(args.req, args.res, 200, { version: 1, receipt: op, review, providerExactlyOnce: false });
}

export async function replyDispatchedInboxOperation(args: {
  readonly req: ParsedRequest;
  readonly res: ServerResponse;
  readonly state: GraceCloudEmulatorState;
  readonly key: string;
  readonly reviewDigest: string;
  readonly from: string;
  readonly proposalOverride: Record<string, unknown> | undefined;
  readonly execute: (
    proposal: Record<string, unknown>,
  ) => Promise<{ readonly ok: true; readonly providerResult: Record<string, unknown> } | { readonly ok: false; readonly status: number; readonly error: string }>;
}): Promise<void> {
  const prepared = args.state.inboxOperations[args.key];
  if (!prepared) {
    jsonReply(args.req, args.res, 404, { error: "Operation not found" });
    return;
  }
  const sentDigest = args.proposalOverride
    ? sha256Hex(JSON.stringify({ ...args.proposalOverride, from: args.from }))
    : prepared.reviewDigest;
  if (prepared.reviewDigest !== args.reviewDigest || prepared.reviewDigest !== sentDigest) {
    jsonReply(args.req, args.res, 409, { error: "Review changed", code: "stale_revision" });
    return;
  }
  if (prepared.state !== "prepared") {
    jsonReply(args.req, args.res, 200, { version: 1, receipt: prepared, providerExactlyOnce: false });
    return;
  }
  const dispatched: GraceCloudInboxOperation = { ...prepared, state: "dispatched", dispatchedAt: new Date().toISOString() };
  args.state.inboxOperations[args.key] = dispatched;
  const executed = await args.execute(args.proposalOverride ?? { ...prepared.proposal });
  const finishedAt = new Date().toISOString();
  if (!executed.ok) {
    const state = executed.status < 500 ? "rejected" : "outcome-unknown";
    args.state.inboxOperations[args.key] = { ...dispatched, state, finishedAt };
    jsonReply(args.req, args.res, executed.status, { error: executed.error });
    return;
  }
  const updated: GraceCloudInboxOperation = {
    ...dispatched,
    state: "succeeded",
    finishedAt,
    providerResult: executed.providerResult,
  };
  args.state.inboxOperations[args.key] = updated;
  jsonReply(args.req, args.res, 200, { version: 1, receipt: updated, providerExactlyOnce: false });
}

export function replyObservedInboxOperation(
  req: ParsedRequest,
  res: ServerResponse,
  state: GraceCloudEmulatorState,
  key: string,
): void {
  const found = state.inboxOperations[key];
  if (!found) {
    jsonReply(req, res, 404, { error: "Operation not found" });
    return;
  }
  jsonReply(req, res, 200, { version: 1, receipt: found, providerExactlyOnce: false });
}

export function extractEmailAddress(raw: string): string | null {
  const bracketed = /<([^<>\s]+@[^<>\s]+)>/.exec(raw);
  const candidate = (bracketed?.[1] ?? raw).trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(candidate) ? candidate : null;
}

function splitAddresses(raw: string): string[] {
  return raw
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function headerMapFromPayload(payload: Record<string, unknown> | undefined): Map<string, string> {
  const map = new Map<string, string>();
  const headers = Array.isArray(payload?.headers) ? payload.headers : [];
  for (const item of headers) {
    const rec = asRecord(item);
    const name = asString(rec?.name);
    const value = asString(rec?.value);
    if (name && value !== undefined) {
      map.set(name.toLowerCase(), value);
    }
  }
  return map;
}

function walkMimeParts(
  part: Record<string, unknown> | undefined,
  acc: {
    plain?: string;
    html?: string;
    attachments: WireAttachmentView[];
  },
): void {
  if (!part) return;
  const mimeType = (asString(part.mimeType) ?? "").toLowerCase();
  const filename = (asString(part.filename) ?? "").trim();
  const partId = asString(part.partId) ?? "";
  const body = asRecord(part.body);
  const data = asString(body?.data);
  const attachmentId = asString(body?.attachmentId) ?? null;
  const size = asNumber(body?.size) ?? (data ? Buffer.from(data, "base64url").byteLength : 0);

  if (filename !== "" || attachmentId !== null) {
    const pdfPages =
      mimeType === "application/pdf"
        ? data
          ? countPdfPages(Buffer.from(data, "base64url"))
          : 1
        : undefined;
    acc.attachments.push({
      partId: partId || String(acc.attachments.length + 2),
      attachmentId,
      name: filename || "attachment",
      filename: filename || "attachment",
      mimeType: mimeType || "application/octet-stream",
      size,
      supported: SUPPORTED_ATTACHMENT_MIMES.has(mimeType),
      ...(pdfPages !== undefined ? { pages: pdfPages } : {}),
    });
    return;
  }

  if (mimeType === "text/plain" && data !== undefined && acc.plain === undefined) {
    acc.plain = Buffer.from(data, "base64url").toString("utf8");
  } else if (mimeType === "text/html" && data !== undefined && acc.html === undefined) {
    acc.html = Buffer.from(data, "base64url").toString("utf8");
  }

  const children = Array.isArray(part.parts) ? part.parts : [];
  for (const child of children) {
    walkMimeParts(asRecord(child), acc);
  }
}

export function gmailJsonToFullView(raw: unknown): GmailFullView | undefined {
  const rec = asRecord(raw);
  const id = asString(rec?.id);
  const threadId = asString(rec?.threadId);
  if (!rec || !id || !threadId) return undefined;
  const payload = asRecord(rec.payload);
  const headers = headerMapFromPayload(payload);
  const labels = asStringArray(rec.labelIds) ?? [];
  const internalDateMs = Number(asString(rec.internalDate) ?? "");
  const receivedAt = Number.isFinite(internalDateMs) && internalDateMs > 0 ? new Date(internalDateMs).toISOString() : new Date().toISOString();
  const from = headers.get("from") ?? "";
  const fromEmail = extractEmailAddress(from);
  const replyToRaw = headers.get("reply-to") ?? "";
  const replyTo = replyToRaw ? extractEmailAddress(replyToRaw) : null;
  const to = splitAddresses(headers.get("to") ?? "");
  const cc = splitAddresses(headers.get("cc") ?? "");
  const subject = headers.get("subject") ?? "";
  const snippet = asString(rec.snippet) ?? "";
  const historyId = asString(rec.historyId) ?? null;
  const isUnread = labels.includes("UNREAD");
  const isImportant = labels.includes("IMPORTANT");
  const walked: { plain?: string; html?: string; attachments: WireAttachmentView[] } = { attachments: [] };
  walkMimeParts(payload, walked);
  const outerMime = (asString(payload?.mimeType) ?? "").toLowerCase();
  const hasAttachments = walked.attachments.length > 0 || outerMime === "multipart/mixed";
  const bodyText = walked.plain ?? (walked.html ? walked.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : snippet);
  const replyRecipient = replyTo ?? fromEmail;
  const replySubject = /^re:/i.test(subject) ? subject : `Re: ${subject}`;
  const reply = !labels.includes("TRASH") && replyRecipient ? { recipient: replyRecipient, subject: replySubject } : null;
  const message: WireMessageView = {
    id,
    externalId: id,
    threadId,
    subject,
    from,
    fromEmail,
    replyTo,
    to,
    cc,
    snippet,
    receivedAt,
    isUnread,
    isImportant,
    likelyReplyNeeded: isUnread && !labels.includes("SENT"),
    triageScore: isUnread ? 60 : 20,
    triageReason: isUnread ? "unread" : "recent inbox message",
    hasAttachments,
    labels,
    htmlLink: `https://mail.google.com/mail/u/0/#all/${id}`,
    metadata: {
      historyId,
      sizeEstimate: asNumber(rec.sizeEstimate) ?? null,
      dateHeader: headers.get("date") ?? null,
      messageIdHeader: headers.get("message-id") ?? null,
      referencesHeader: headers.get("references") ?? null,
      listId: headers.get("list-id") ?? null,
      precedence: headers.get("precedence") ?? null,
      autoSubmitted: headers.get("auto-submitted") ?? null,
    },
  };
  const bodyHtml = walked.html ?? null;
  const links = extractLinksFromMessage(bodyText, bodyHtml);
  const suspicion = asString(rec.suspicion) ?? null;
  return {
    message,
    historyId,
    bodyText,
    bodyHtml,
    attachments: walked.attachments,
    reply,
    links,
    suspicion,
  };
}

export function buildRfc822RawBase64Url(input: {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly bcc?: readonly string[];
  readonly subject: string;
  readonly bodyText: string;
  readonly inReplyTo?: string;
  readonly references?: string;
  readonly attachments?: readonly { readonly name: string; readonly mimeType: string; readonly dataBase64: string }[];
}): string {
  const headers = [
    `From: ${input.from}`,
    ...(input.to.length > 0 ? [`To: ${input.to.join(", ")}`] : []),
    ...(input.cc && input.cc.length > 0 ? [`Cc: ${input.cc.join(", ")}`] : []),
    ...(input.bcc && input.bcc.length > 0 ? [`Bcc: ${input.bcc.join(", ")}`] : []),
    `Subject: ${input.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <grace-${String(Date.now())}@mail.google.emu>`,
    ...(input.inReplyTo ? [`In-Reply-To: ${input.inReplyTo}`] : []),
    ...(input.references ? [`References: ${input.references}`] : []),
    "MIME-Version: 1.0",
  ];
  const files = input.attachments ?? [];
  if (files.length === 0) {
    const plain = [...headers, "Content-Type: text/plain; charset=UTF-8", "", input.bodyText].join("\r\n");
    return Buffer.from(plain, "utf8").toString("base64url");
  }
  const boundary = `grace-mime-${String(Date.now())}`;
  const lines = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "",
    input.bodyText,
  ];
  for (const file of files) {
    lines.push(
      `--${boundary}`,
      `Content-Type: ${file.mimeType}; name="${file.name}"`,
      `Content-Disposition: attachment; filename="${file.name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      file.dataBase64,
    );
  }
  lines.push(`--${boundary}--`);
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}

export function googleCalendarEventToWire(raw: unknown, fallbackCalendarId = "primary"): Record<string, unknown> | undefined {
  const rec = asRecord(raw);
  const id = asString(rec?.id);
  if (!rec || !id) return undefined;
  const start = asRecord(rec.start);
  const end = asRecord(rec.end);
  const startDate = asString(start?.date);
  const endDate = asString(end?.date);
  const isAllDay = Boolean(startDate && !asString(start?.dateTime));
  const startAt = asString(start?.dateTime) ?? startDate;
  const endAt = asString(end?.dateTime) ?? endDate;
  if (!startAt || !endAt || !(Date.parse(startAt) < Date.parse(endAt))) return undefined;
  const timezone = asString(start?.timeZone) ?? asString(end?.timeZone) ?? "UTC";
  const etag = asString(rec.etag) ?? '"1"';
  const attendeesRaw = Array.isArray(rec.attendees) ? rec.attendees : [];
  const attendees = attendeesRaw
    .map((item) => {
      const a = asRecord(item);
      if (!a) return undefined;
      return {
        email: asString(a.email) ?? null,
        displayName: asString(a.displayName) ?? null,
        responseStatus: asString(a.responseStatus) ?? "needsAction",
        self: asBoolean(a.self) ?? false,
        organizer: asBoolean(a.organizer) ?? false,
        optional: asBoolean(a.optional) ?? false,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== undefined);
  const ownerEditable = asRecord(rec.organizer)?.self === true && rec.eventType === "default" && !attendees.length && rec.status === "confirmed";
  const repeats = Array.isArray(rec.recurrence) && rec.recurrence.length > 0;
  return {
    externalId: id,
    calendarId: asString(rec.calendarId) ?? fallbackCalendarId,
    title: asString(rec.summary) ?? "Appointment",
    description: asString(rec.description) ?? "",
    location: asString(rec.location) ?? "",
    status: asString(rec.status) ?? "confirmed",
    startAt,
    endAt,
    isAllDay,
    timezone,
    etag,
    editable: ownerEditable && !repeats,
    seriesEditable: ownerEditable && repeats,
    seriesId: asString(rec.recurringEventId) ?? null,
    ...(Array.isArray(rec.recurrence) ? { recurrence: rec.recurrence } : {}),
    htmlLink: asString(rec.htmlLink) ?? null,
    conferenceLink: asString(rec.hangoutLink) ?? null,
    organizer: asRecord(rec.organizer) ?? null,
    attendees,
    ...(rec.reminders ? { reminders: rec.reminders } : {}),
    metadata: {
      etag,
      iCalUID: asString(rec.iCalUID) ?? `${id}@google.com`,
      recurringEventId: asString(rec.recurringEventId) ?? null,
      createdAt: asString(rec.created) ?? null,
      updatedAt: asString(rec.updated) ?? null,
    },
  };
}
