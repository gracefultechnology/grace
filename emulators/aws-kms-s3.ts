import {
  asNumber,
  asRecord,
  asString,
  createEmulatorServer,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type ParsedRequest,
  type RunningEmulator,
} from "vibestack/emulate";
import { SEED_PHASE2 } from "./seed-data.ts";

export interface KmsKeyState {
  readonly keyId: string;
  readonly alias?: string;
  readonly householdId?: string;
  keyState: "Enabled" | "PendingDeletion";
  pendingWindowInDays?: number;
  deletionDate?: string;
}

export interface S3ObjectMeta {
  readonly etag: string;
  readonly lockMode?: "COMPLIANCE" | "GOVERNANCE";
  readonly retainUntilDate?: string;
}

export interface AwsKmsS3EmulatorState {
  keys: Record<string, KmsKeyState>;
  objects: Record<string, string>;
  objectMeta: Record<string, S3ObjectMeta>;
  purgedHouseholds: Record<string, number>;
  kmsRequests: number;
  s3Requests: number;
}

export interface AwsKmsS3EmulatorOptions extends EmulatorOptions {
  readonly requireSigV4?: boolean;
}

const SIGV4_AUTH_PATTERN =
  /^AWS4-HMAC-SHA256\s+Credential=[^/,\s]+\/\d{8}\/[^/,\s]+\/(?:kms|s3)\/aws4_request,\s*SignedHeaders=[^,\s]+,\s*Signature=[0-9a-f]{64}$/;
const AMZ_DATE_PATTERN = /^\d{8}T\d{6}Z$/;
const ALLOWED_SCHEDULE_DELETION_KEYS = new Set(["KeyId", "PendingWindowInDays"]);

function hasValidSigV4(req: ParsedRequest): boolean {
  const auth = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
  const amzDate = typeof req.headers["x-amz-date"] === "string" ? req.headers["x-amz-date"].trim() : "";
  return SIGV4_AUTH_PATTERN.test(auth) && AMZ_DATE_PATTERN.test(amzDate);
}

const XML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => XML_ESCAPES[ch] ?? ch);
}

function parseDeleteKeys(xml: string): string[] {
  const keys: string[] = [];
  const pattern = /<Key>([^<]+)<\/Key>/g;
  for (let match = pattern.exec(xml); match !== null; match = pattern.exec(xml)) {
    const raw = match[1]?.trim();
    if (raw) {
      keys.push(
        raw
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&quot;", '"')
          .replaceAll("&apos;", "'")
          .replaceAll("&amp;", "&"),
      );
    }
  }
  return keys;
}

function sendS3Xml(
  res: Parameters<typeof sendBytes>[0],
  status: number,
  xml: string,
): void {
  sendBytes(res, status, Buffer.from(xml, "utf8"), "application/xml");
}

function findKmsKey(state: AwsKmsS3EmulatorState, id: string): KmsKeyState | undefined {
  const alias = id.slice(id.lastIndexOf(":") + 1);
  return Object.values(state.keys).find(
    (key) => key.keyId === id || key.keyId.endsWith(`:key/${id}`) || (alias.startsWith("alias/") && key.alias === alias),
  );
}

function kmsKeyMetadata(key: KmsKeyState) {
  return {
    Arn: key.keyId,
    KeyId: key.keyId.slice(key.keyId.lastIndexOf("/") + 1),
    KeyState: key.keyState,
    ...(key.deletionDate === undefined ? {} : { DeletionDate: key.deletionDate }),
  };
}

function handleKmsRequest(
  req: ParsedRequest,
  res: Parameters<typeof sendJson>[0],
  state: AwsKmsS3EmulatorState,
  amzTarget: string,
): void {
  state.kmsRequests += 1;
  const body = asRecord(req.body);
  if (amzTarget === "TrentService.ScheduleKeyDeletion") {
    if (!body) {
      sendJson(res, 400, { __type: "SerializationException", message: "Request body must be a JSON object" });
      return;
    }
    for (const key of Object.keys(body)) {
      if (!ALLOWED_SCHEDULE_DELETION_KEYS.has(key)) {
        sendJson(res, 400, { __type: "SerializationException", message: `Unknown field: ${key}` });
        return;
      }
    }
    const keyId = asString(body.KeyId);
    if (!keyId) {
      sendJson(res, 400, { __type: "ValidationException", message: "KeyId is required" });
      return;
    }
    const pendingDays = asNumber(body.PendingWindowInDays) ?? 7;
    if (!Number.isInteger(pendingDays) || pendingDays < 7 || pendingDays > 30) {
      sendJson(res, 400, { __type: "ValidationException", message: "PendingWindowInDays must be between 7 and 30" });
      return;
    }
    const key = keyId.includes("alias/") ? undefined : findKmsKey(state, keyId);
    if (key === undefined) {
      sendJson(res, 400, { __type: "NotFoundException", message: `Invalid keyId ${keyId}` });
      return;
    }
    if (key.keyState === "PendingDeletion") {
      sendJson(res, 400, { __type: "KMSInvalidStateException", message: `${key.keyId} is pending deletion.` });
      return;
    }
    const deletionDate = new Date(1764000000000 + pendingDays * 86_400_000).toISOString();
    key.keyState = "PendingDeletion";
    key.pendingWindowInDays = pendingDays;
    key.deletionDate = deletionDate;
    sendJson(res, 200, {
      KeyId: key.keyId,
      KeyState: "PendingDeletion",
      PendingWindowInDays: pendingDays,
      DeletionDate: deletionDate,
    });
    return;
  }
  if (amzTarget === "TrentService.DescribeKey") {
    const keyId = asString(body?.KeyId) ?? "";
    const existing = findKmsKey(state, keyId);
    if (existing === undefined) {
      sendJson(res, 400, { __type: "NotFoundException", message: `Key '${keyId}' does not exist` });
      return;
    }
    sendJson(res, 200, { KeyMetadata: kmsKeyMetadata(existing) });
    return;
  }
  if (amzTarget === "TrentService.CreateKey") {
    const keyId = asString(body?.KeyId) ?? `arn:aws:kms:us-east-1:000000000000:key/hdek-${String(state.kmsRequests)}`;
    const created: KmsKeyState = { keyId, keyState: "Enabled" };
    state.keys[keyId] = created;
    sendJson(res, 200, { KeyMetadata: kmsKeyMetadata(created) });
    return;
  }
  sendJson(res, 400, { __type: "InvalidAction", message: `Unsupported KMS target: ${amzTarget}` });
}

function handleS3BucketOperations(
  req: ParsedRequest,
  res: Parameters<typeof sendBytes>[0],
  state: AwsKmsS3EmulatorState,
  bucket: string,
): boolean {
  if (req.method === "GET" && req.query["list-type"] === "2") {
    state.s3Requests += 1;
    const prefix = req.query.prefix ?? "";
    const maxKeysRaw = req.query["max-keys"] ? Number(req.query["max-keys"]) : 1000;
    const maxKeys = Number.isInteger(maxKeysRaw) && maxKeysRaw > 0 ? Math.min(maxKeysRaw, 1000) : 1000;
    const startIndex = req.query["continuation-token"] ? Number(req.query["continuation-token"]) : 0;
    const offset = Number.isInteger(startIndex) && startIndex >= 0 ? startIndex : 0;
    const bucketPrefix = `${bucket}/`;
    const matching = Object.entries(state.objects)
      .filter(([fullKey]) => fullKey.startsWith(bucketPrefix))
      .map(([fullKey, b64]) => ({ key: fullKey.slice(bucketPrefix.length), size: Buffer.from(b64, "base64").byteLength }))
      .filter((item) => item.key.startsWith(prefix))
      .sort((a, b) => a.key.localeCompare(b.key));
    const page = matching.slice(offset, offset + maxKeys);
    const isTruncated = offset + page.length < matching.length;
    const nextTokenXml = isTruncated ? `<NextContinuationToken>${String(offset + page.length)}</NextContinuationToken>` : "";
    const contentsXml = page
      .map(
        (item) =>
          `<Contents><Key>${escapeXml(item.key)}</Key><LastModified>2026-12-05T00:00:00.000Z</LastModified><ETag>"emu-${String(item.size)}"</ETag><Size>${String(item.size)}</Size><StorageClass>STANDARD</StorageClass></Contents>`,
      )
      .join("");
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` +
      `<Name>${escapeXml(bucket)}</Name>` +
      `<Prefix>${escapeXml(prefix)}</Prefix>` +
      `<KeyCount>${String(page.length)}</KeyCount>` +
      `<MaxKeys>${String(maxKeys)}</MaxKeys>` +
      `<IsTruncated>${isTruncated ? "true" : "false"}</IsTruncated>` +
      nextTokenXml +
      contentsXml +
      `</ListBucketResult>`;
    sendS3Xml(res, 200, xml);
    return true;
  }

  if (req.method === "POST" && req.url.searchParams.has("delete")) {
    state.s3Requests += 1;
    const keys = parseDeleteKeys(req.rawBody);
    const deletedXml: string[] = [];
    const errorXml: string[] = [];
    const householdsTouched = new Set<string>();
    for (const objectKey of keys) {
      const fullKey = `${bucket}/${objectKey}`;
      if (isObjectWormLocked(state.objectMeta[fullKey])) {
        errorXml.push(
          `<Error><Key>${escapeXml(objectKey)}</Key><Code>AccessDenied</Code><Message>Object Lock COMPLIANCE retention active</Message></Error>`,
        );
        continue;
      }
      delete state.objects[fullKey];
      delete state.objectMeta[fullKey];
      deletedXml.push(`<Deleted><Key>${escapeXml(objectKey)}</Key></Deleted>`);
      const hhMatch = /^households\/([^/]+)\//.exec(objectKey);
      if (hhMatch?.[1]) householdsTouched.add(hhMatch[1]);
    }
    for (const householdId of householdsTouched) {
      state.purgedHouseholds[householdId] = (state.purgedHouseholds[householdId] ?? 0) + 1;
    }
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>` +
      `<DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` +
      deletedXml.join("") +
      errorXml.join("") +
      `</DeleteResult>`;
    sendS3Xml(res, 200, xml);
    return true;
  }
  return false;
}

function isObjectWormLocked(meta: S3ObjectMeta | undefined): boolean {
  if (!meta?.lockMode) return false;
  if (!meta.retainUntilDate) return true;
  const retainUntilMs = Date.parse(meta.retainUntilDate);
  if (!Number.isFinite(retainUntilMs)) return true;
  return retainUntilMs > Date.now();
}

export async function createAwsKmsS3Emulator(
  options: AwsKmsS3EmulatorOptions = {},
): Promise<RunningEmulator<AwsKmsS3EmulatorState>> {
  const requireSigV4 = options.requireSigV4 ?? true;

  return createEmulatorServer<AwsKmsS3EmulatorState>({
    options: { ...options, maxBodyBytes: options.maxBodyBytes ?? 21 * 1024 * 1024 },
    createInitial: () => {
      const bucket = SEED_PHASE2.kmsS3.s3PhiBucket;
      const phiFullKey = `${bucket}/${SEED_PHASE2.kmsS3.seededPhiObjectKey}`;
      const wormFullKey = `${bucket}/${SEED_PHASE2.kmsS3.seededWormAuditKey}`;
      return {
        keys: {
          [SEED_PHASE2.kmsS3.kmsKeyArn]: {
            keyId: SEED_PHASE2.kmsS3.kmsKeyArn,
            alias: `alias/grace-hdek-${SEED_PHASE2.householdId}`,
            householdId: SEED_PHASE2.householdId,
            keyState: "Enabled",
          },
        },
        objects: {
          [phiFullKey]: Buffer.from("seeded-encrypted-phi-document", "utf8").toString("base64"),
          [wormFullKey]: Buffer.from('{"seq":1,"actionCode":"enclave.household.initialized"}\n', "utf8").toString("base64"),
        },
        objectMeta: {
          [phiFullKey]: { etag: '"emu-seed-phi-1"' },
          [wormFullKey]: {
            etag: '"emu-seed-worm-1"',
            lockMode: "COMPLIANCE",
            retainUntilDate: SEED_PHASE2.kmsS3.wormRetainUntilDate,
          },
        },
        purgedHouseholds: {},
        kmsRequests: 0,
        s3Requests: 0,
      };
    },
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();
      const amzTargetHeader = req.headers["x-amz-target"];
      const amzTarget = typeof amzTargetHeader === "string" ? amzTargetHeader : undefined;

      if (requireSigV4 && !hasValidSigV4(req)) {
        if (amzTarget) {
          sendJson(res, 403, {
            __type: "InvalidSignatureException",
            message: "AWS SigV4 Authorization and X-Amz-Date headers are required",
          });
        } else {
          sendS3Xml(
            res,
            403,
            `<?xml version="1.0" encoding="UTF-8"?><Error><Code>SignatureDoesNotMatch</Code><Message>AWS SigV4 Authorization and X-Amz-Date headers are required</Message></Error>`,
          );
        }
        return;
      }

      if (req.method === "POST" && req.pathname === "/" && amzTarget) {
        handleKmsRequest(req, res, state, amzTarget);
        return;
      }

      const bucketMatch = /^\/([^/]+)\/?$/.exec(req.pathname);
      if (bucketMatch?.[1]) {
        const bucket = decodeURIComponent(bucketMatch[1]);
        if (handleS3BucketOperations(req, res, state, bucket)) return;
        if (req.method === "GET") {
          state.s3Requests += 1;
          const prefix = req.query.prefix ?? "";
          const bucketPrefix = `${bucket}/`;
          const contents = Object.entries(state.objects)
            .filter(([fullKey]) => fullKey.startsWith(bucketPrefix))
            .map(([fullKey, base64Body]) => {
              const key = fullKey.slice(bucketPrefix.length);
              const meta = state.objectMeta[fullKey];
              return {
                key,
                size: Buffer.from(base64Body, "base64").byteLength,
                etag: meta?.etag ?? '"emu"',
                ...(meta?.lockMode ? { lockMode: meta.lockMode } : {}),
                ...(meta?.retainUntilDate ? { retainUntilDate: meta.retainUntilDate } : {}),
              };
            })
            .filter((item) => item.key.startsWith(prefix))
            .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
          sendJson(res, 200, { bucket, prefix, contents });
          return;
        }
      }

      const purgeMatch = /^\/([^/]+)\/households\/([^/]+)$/.exec(req.pathname);
      if (req.method === "DELETE" && purgeMatch && purgeMatch[1] && purgeMatch[2]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(purgeMatch[1]);
        const householdId = decodeURIComponent(purgeMatch[2]);
        const prefix = `${bucket}/households/${householdId}`;
        let purgedCount = 0;
        let lockedSkipped = 0;
        for (const key of Object.keys(state.objects)) {
          if (key === prefix || key.startsWith(`${prefix}/`)) {
            if (isObjectWormLocked(state.objectMeta[key])) {
              lockedSkipped += 1;
              continue;
            }
            delete state.objects[key];
            delete state.objectMeta[key];
            purgedCount += 1;
          }
        }
        state.purgedHouseholds[householdId] = (state.purgedHouseholds[householdId] ?? 0) + 1;
        sendJson(res, 200, { bucket, householdId, purgedCount, lockedSkipped, purged: true });
        return;
      }

      const objectMatch = /^\/([^/]+)\/(.+)$/.exec(req.pathname);
      if (objectMatch?.[1] && objectMatch[2]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(objectMatch[1]);
        const objectKey = decodeURIComponent(objectMatch[2]);
        const fullKey = `${bucket}/${objectKey}`;
        if (req.method === "PUT") {
          const existingMeta = state.objectMeta[fullKey];
          if (isObjectWormLocked(existingMeta)) {
            sendJson(res, 403, {
              error: "AccessDenied",
              message: "Object is protected by WORM Object Lock retention",
              key: objectKey,
              retainUntilDate: existingMeta?.retainUntilDate,
            });
            return;
          }
          const rawLockMode = typeof req.headers["x-amz-object-lock-mode"] === "string"
            ? req.headers["x-amz-object-lock-mode"].trim().toUpperCase()
            : undefined;
          const lockMode = rawLockMode === "COMPLIANCE" || rawLockMode === "GOVERNANCE" ? rawLockMode : undefined;
          const retainUntilDate = typeof req.headers["x-amz-object-lock-retain-until-date"] === "string"
            ? req.headers["x-amz-object-lock-retain-until-date"].trim()
            : undefined;
          const etag = `"emu-${String(state.s3Requests)}"`;
          state.objects[fullKey] = req.rawBytes.toString("base64");
          state.objectMeta[fullKey] = {
            etag,
            ...(lockMode ? { lockMode } : {}),
            ...(retainUntilDate ? { retainUntilDate } : {}),
          };
          sendBytes(res, 200, Buffer.alloc(0), "application/octet-stream", {
            etag,
            ...(lockMode ? { "x-amz-object-lock-mode": lockMode } : {}),
            ...(retainUntilDate ? { "x-amz-object-lock-retain-until-date": retainUntilDate } : {}),
          });
          return;
        }
        if (req.method === "GET") {
          const stored = state.objects[fullKey];
          if (stored === undefined) {
            sendS3Xml(
              res,
              404,
              `<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Key>${escapeXml(objectKey)}</Key></Error>`,
            );
            return;
          }
          const meta = state.objectMeta[fullKey];
          sendBytes(res, 200, Buffer.from(stored, "base64"), "application/octet-stream", {
            ...(meta?.lockMode ? { "x-amz-object-lock-mode": meta.lockMode } : {}),
            ...(meta?.retainUntilDate ? { "x-amz-object-lock-retain-until-date": meta.retainUntilDate } : {}),
          });
          return;
        }
        if (req.method === "DELETE") {
          const meta = state.objectMeta[fullKey];
          if (isObjectWormLocked(meta)) {
            sendJson(res, 403, {
              error: "AccessDenied",
              message: "Object is protected by WORM Object Lock retention",
              key: objectKey,
              retainUntilDate: meta?.retainUntilDate,
            });
            return;
          }
          delete state.objects[fullKey];
          delete state.objectMeta[fullKey];
          sendBytes(res, 204, Buffer.alloc(0), "application/octet-stream");
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled AWS KMS/S3 route: ${req.method} ${req.pathname}` });
    },
  });
}
