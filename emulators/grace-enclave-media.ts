// spec/cloud/enclave.md, "Story: Keep a household's photos and papers in one place"
import {
  appendAudit,
  auditedDeny,
  parseBodyOrReject,
  resolveAuditActor,
  type EnclaveHouseholdFile,
  type RouteContext,
} from "./grace-enclave-routes.ts";
import {
  decodeMediaBody,
  detectDocumentSecret,
  isHouseholdFileId,
  sha256Hex,
  type EnclaveCallerRole,
  type MediaBodySchema,
} from "./grace-enclave-schemas.ts";

type MediaKind = EnclaveHouseholdFile["kind"];
type MediaBody = typeof MediaBodySchema.Type;

const MEDIA_PATH = "/api/product/enclave/media";
export const MEDIA_CONTENT_PATH = `${MEDIA_PATH}/content`;
export const MOST_MEDIA_BYTES = 20_971_520;
const MOST_HOUSEHOLD_FILES = 2000;
const PHOTO_TYPES: ReadonlySet<string> = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);

function maySeeMedia(role: EnclaveCallerRole, kind: MediaKind): boolean {
  if (kind === "HouseholdPhoto") return role !== "ConciergeAgent" && role !== "SystemService";
  return role === "SeniorOwner" || role === "PrimaryCaregiver" || role === "CaregiverEditor";
}

function maySendMedia(role: EnclaveCallerRole, kind: MediaKind): boolean {
  return role !== "CareHelper" && maySeeMedia(role, kind);
}

function mayOpenMedia(role: EnclaveCallerRole, file: EnclaveHouseholdFile): boolean {
  return file.state === "MediaAvailable" && maySeeMedia(role, file.kind);
}

function recordFileAction({ hh, session }: RouteContext, actionCode: string) {
  return appendAudit(hh, "Phi", "AllowAudit", resolveAuditActor(session.actorRole) ?? "AuditEnclaveService", actionCode).record;
}

function rejectRequest({ reply }: RouteContext, detail: string): true {
  reply(400, { error: "invalid_request", detail });
  return true;
}

function unknownFile({ reply }: RouteContext, mediaId: string): true {
  reply(404, { error: "media_not_found", mediaId });
  return true;
}

function listFiles({ hh, session, reply }: RouteContext): true {
  reply(200, {
    householdId: hh.householdId,
    files: hh.householdFiles
      .filter((file) => mayOpenMedia(session.actorRole, file))
      .sort((a, b) => b.availableAt.localeCompare(a.availableAt) || a.mediaId.localeCompare(b.mediaId))
      .map(({ mediaId, sentBy, kind, name, contentType, bytes, availableAt, receivedBy }) => ({
        mediaId, sentBy, kind, name, contentType, bytes, availableAt, receivedBy,
      })),
  });
  return true;
}

function announceFile(ctx: RouteContext, body: Extract<MediaBody, { readonly action: "announce" }>): true {
  const { hh, session, reply } = ctx;
  const { mediaId, kind, name, contentType, bytes, sha256 } = body;
  const isContentOfKind = kind === "HouseholdPaper" ? contentType === "application/pdf" : PHOTO_TYPES.has(contentType);
  if (!isContentOfKind) return rejectRequest(ctx, "unsupported_media_type");
  if (bytes <= 0 || bytes > MOST_MEDIA_BYTES) {
    reply(413, { error: "payload_too_large", maxBytes: MOST_MEDIA_BYTES });
    return true;
  }
  if (!maySendMedia(session.actorRole, kind)) {
    return auditedDeny(ctx, "Phi", `media.send_denied.${session.actorRole}`, 403, {
      error: "media_actor_denied",
      actorRole: session.actorRole,
    });
  }
  const held = hh.householdFiles.find((file) => file.mediaId === mediaId);
  if (held) {
    const same = held.sentBy === session.memberId && held.kind === kind && held.name === name &&
      held.contentType === contentType && held.bytes === bytes && held.sha256 === sha256;
    reply(same ? 200 : 409, same ? { mediaId, state: held.state } : { error: "media_id_taken", mediaId });
    return true;
  }
  if (hh.householdFiles.length >= MOST_HOUSEHOLD_FILES) {
    reply(409, { error: "media_store_full", mediaId });
    return true;
  }
  const secretFound = detectDocumentSecret(body.kind === "HouseholdPaper" ? `${name}\n${body.words}` : name);
  const state = secretFound ? "MediaQuarantined" : "MediaExpected";
  hh.householdFiles.push({
    mediaId, sentBy: session.memberId, kind, name, contentType, bytes, sha256, state, contentBase64: "", availableAt: "", receivedBy: [],
  });
  const { seq } = recordFileAction(ctx, secretFound ? "media.quarantined_secret" : "media.announced");
  reply(201, { mediaId, state, auditSeq: seq });
  return true;
}

function reportReceived(ctx: RouteContext, { mediaId, sha256 }: Extract<MediaBody, { readonly action: "received" }>): true {
  const { hh, session, reply } = ctx;
  const file = hh.householdFiles.find((held) => held.mediaId === mediaId);
  if (!file || !mayOpenMedia(session.actorRole, file)) return unknownFile(ctx, mediaId);
  if (file.sentBy === session.memberId || file.sha256 !== sha256) {
    return auditedDeny(ctx, "Phi", "media.receipt_denied", 403, { error: "media_receipt_denied", mediaId });
  }
  const { seq, timestampIso } = recordFileAction(ctx, "media.received");
  if (!file.receivedBy.some(({ memberId }) => memberId === session.memberId)) {
    file.receivedBy.push({ memberId: session.memberId, receivedAt: timestampIso });
  }
  reply(200, { mediaId, received: true, auditSeq: seq });
  return true;
}

// spec/cloud/enclave.md, "A file is available only after all its bytes arrived and matched its hash"
function putContent(ctx: RouteContext, mediaId: string): true {
  const { req, hh, session, reply } = ctx;
  const file = hh.householdFiles.find((held) => held.mediaId === mediaId);
  if (!file || file.sentBy !== session.memberId || !maySendMedia(session.actorRole, file.kind)) return unknownFile(ctx, mediaId);
  if (file.state === "MediaQuarantined") {
    return auditedDeny(ctx, "Phi", "media.quarantined_bytes_refused", 403, { error: "media_quarantined", mediaId });
  }
  const arrivedBytes = req.rawBytes.byteLength;
  if (arrivedBytes > file.bytes) {
    reply(413, { error: "payload_too_large", maxBytes: file.bytes });
    return true;
  }
  if (arrivedBytes !== file.bytes || sha256Hex(req.rawBytes) !== file.sha256) {
    reply(422, { error: "media_incomplete", mediaId, state: file.state, expectedBytes: file.bytes, arrivedBytes });
    return true;
  }
  if (file.state === "MediaAvailable") {
    reply(200, { mediaId, state: file.state });
    return true;
  }
  const { seq, timestampIso } = recordFileAction(ctx, "media.available");
  file.state = "MediaAvailable";
  file.contentBase64 = req.rawBytes.toString("base64");
  file.availableAt = timestampIso;
  reply(201, { mediaId, state: file.state, auditSeq: seq });
  return true;
}

function openContent(ctx: RouteContext, mediaId: string): true {
  const file = ctx.hh.householdFiles.find((held) => held.mediaId === mediaId);
  if (!file || !mayOpenMedia(ctx.session.actorRole, file)) return unknownFile(ctx, mediaId);
  recordFileAction(ctx, "media.opened");
  ctx.replyFile(Buffer.from(file.contentBase64, "base64"), file.contentType);
  return true;
}

function removeFile(ctx: RouteContext, mediaId: string): true {
  const { hh, session, reply } = ctx;
  const file = hh.householdFiles.find((held) => held.mediaId === mediaId);
  if (!file) return unknownFile(ctx, mediaId);
  const mayRemove = session.actorRole === "SeniorOwner" || session.actorRole === "PrimaryCaregiver" ||
    (file.sentBy === session.memberId && maySendMedia(session.actorRole, file.kind));
  if (!mayRemove) {
    return auditedDeny(ctx, "Phi", `media.remove_denied.${session.actorRole}`, 403, { error: "media_actor_denied", mediaId });
  }
  hh.householdFiles = hh.householdFiles.filter((held) => held !== file);
  const { seq } = recordFileAction(ctx, "media.removed");
  reply(200, { mediaId, removed: true, auditSeq: seq });
  return true;
}

export function handleMediaRoutes(ctx: RouteContext): boolean {
  const { method, pathname, query } = ctx.req;
  if (pathname === MEDIA_PATH && method === "GET") return listFiles(ctx);
  if (pathname === MEDIA_PATH && method === "POST") {
    const body = parseBodyOrReject(ctx, decodeMediaBody);
    if (!body) return true;
    return body.action === "received" ? reportReceived(ctx, body) : announceFile(ctx, body);
  }
  const act = pathname === MEDIA_PATH && method === "DELETE" ? removeFile
    : pathname === MEDIA_CONTENT_PATH && method === "GET" ? openContent
    : pathname === MEDIA_CONTENT_PATH && method === "PUT" ? putContent
    : undefined;
  if (!act) return false;
  const mediaId = (query.mediaId ?? "").trim();
  return isHouseholdFileId(mediaId) ? act(ctx, mediaId) : rejectRequest(ctx, "missing_media_id");
}
