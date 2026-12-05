import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  type ParsedRequest,
} from "vibestack/emulate";
import {
  type GraceCloudEmulatorOptions,
  type GraceCloudEmulatorState,
} from "./grace-cloud-types.ts";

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

export interface GmailFullView {
  readonly message: WireMessageView;
  readonly historyId: string | null;
  readonly bodyText: string;
  readonly bodyHtml: string | null;
  readonly attachments: readonly WireAttachmentView[];
  readonly reply: { readonly recipient: string; readonly subject: string } | null;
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
  if (response.status === 204) {
    return { status: 204, ok: true, data: null };
  }
  const text = await response.text();
  let data: unknown = null;
  if (text.trim() !== "") {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = text;
    }
  }
  return { status: response.status, ok: response.ok, data };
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
    acc.attachments.push({
      partId: partId || String(acc.attachments.length + 2),
      attachmentId,
      name: filename || "attachment",
      filename: filename || "attachment",
      mimeType: mimeType || "application/octet-stream",
      size,
      supported: SUPPORTED_ATTACHMENT_MIMES.has(mimeType),
      ...(mimeType === "application/pdf" ? { pages: 1 } : {}),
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
  return {
    message,
    historyId,
    bodyText,
    bodyHtml: walked.html ?? null,
    attachments: walked.attachments,
    reply,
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
  const startAt = asString(start?.dateTime) ?? (startDate ? `${startDate}T00:00:00.000Z` : new Date().toISOString());
  const endAt = asString(end?.dateTime) ?? (endDate ? `${endDate}T00:00:00.000Z` : startAt);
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
    editable: true,
    seriesId: asString(rec.recurringEventId) ?? null,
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
