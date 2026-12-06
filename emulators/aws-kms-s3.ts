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

export interface KmsKeyState {
  readonly keyId: string;
  keyState: "Enabled" | "PendingDeletion";
  pendingWindowInDays?: number;
  deletionDate?: string;
}

export interface AwsKmsS3EmulatorState {
  keys: Record<string, KmsKeyState>;
  objects: Record<string, string>;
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
    const deletionDate = new Date(1764000000000 + pendingDays * 86_400_000).toISOString();
    state.keys[keyId] = {
      keyId,
      keyState: "PendingDeletion",
      pendingWindowInDays: pendingDays,
      deletionDate,
    };
    sendJson(res, 200, {
      KeyId: keyId,
      KeyState: "PendingDeletion",
      PendingWindowInDays: pendingDays,
      DeletionDate: deletionDate,
    });
    return;
  }
  if (amzTarget === "TrentService.DescribeKey") {
    const keyId = asString(body?.KeyId) ?? "";
    const existing = state.keys[keyId] ?? { keyId, keyState: "Enabled" as const };
    sendJson(res, 200, { KeyMetadata: existing });
    return;
  }
  if (amzTarget === "TrentService.CreateKey") {
    const keyId = asString(body?.KeyId) ?? `arn:aws:kms:us-east-1:000000000000:key/hdek-${String(state.kmsRequests)}`;
    const created: KmsKeyState = { keyId, keyState: "Enabled" };
    state.keys[keyId] = created;
    sendJson(res, 200, { KeyMetadata: created });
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
    const householdsTouched = new Set<string>();
    for (const objectKey of keys) {
      const fullKey = `${bucket}/${objectKey}`;
      delete state.objects[fullKey];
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
      `</DeleteResult>`;
    sendS3Xml(res, 200, xml);
    return true;
  }
  return false;
}

export async function createAwsKmsS3Emulator(
  options: AwsKmsS3EmulatorOptions = {},
): Promise<RunningEmulator<AwsKmsS3EmulatorState>> {
  const requireSigV4 = options.requireSigV4 ?? true;

  return createEmulatorServer<AwsKmsS3EmulatorState>({
    options,
    createInitial: () => ({
      keys: {},
      objects: {},
      purgedHouseholds: {},
      kmsRequests: 0,
      s3Requests: 0,
    }),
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
      }

      const objectMatch = /^\/([^/]+)\/(.+)$/.exec(req.pathname);
      if (objectMatch?.[1] && objectMatch[2]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(objectMatch[1]);
        const objectKey = decodeURIComponent(objectMatch[2]);
        const fullKey = `${bucket}/${objectKey}`;
        if (req.method === "PUT") {
          state.objects[fullKey] = req.rawBytes.toString("base64");
          sendBytes(res, 200, Buffer.alloc(0), "application/octet-stream", {
            etag: `"emu-${String(state.s3Requests)}"`,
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
          sendBytes(res, 200, Buffer.from(stored, "base64"), "application/octet-stream");
          return;
        }
        if (req.method === "DELETE") {
          delete state.objects[fullKey];
          sendBytes(res, 204, Buffer.alloc(0), "application/octet-stream");
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled AWS KMS/S3 route: ${req.method} ${req.pathname}` });
    },
  });
}
