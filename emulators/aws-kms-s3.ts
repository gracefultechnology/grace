import {
  asNumber,
  asRecord,
  asString,
  bearerToken,
  createEmulatorServer,
  sendBytes,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface KmsKeyState {
  readonly keyId: string;
  readonly householdId?: string;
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
  readonly requireAuth?: boolean;
}

export async function createAwsKmsS3Emulator(
  options: AwsKmsS3EmulatorOptions = {},
): Promise<RunningEmulator<AwsKmsS3EmulatorState>> {
  const requireAuth = options.requireAuth ?? false;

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
      if (requireAuth && !bearerToken(req.headers)) {
        sendJson(res, 401, { error: "unauthorized" });
        return;
      }
      const state = ctx.getState();
      const amzTargetHeader = req.headers["x-amz-target"];
      const amzTarget = typeof amzTargetHeader === "string" ? amzTargetHeader : undefined;

      if (req.method === "POST" && req.pathname === "/" && amzTarget) {
        state.kmsRequests += 1;
        const body = asRecord(req.body);
        if (amzTarget === "TrentService.ScheduleKeyDeletion") {
          const keyId = asString(body?.KeyId);
          if (!keyId) {
            sendJson(res, 400, { __type: "ValidationException", message: "KeyId is required" });
            return;
          }
          const pendingDays = asNumber(body?.PendingWindowInDays) ?? 7;
          const householdId = asString(body?.householdId);
          const deletionDate = new Date(1764000000000 + pendingDays * 86_400_000).toISOString();
          state.keys[keyId] = {
            keyId,
            ...(householdId ? { householdId } : {}),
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
        return;
      }

      const purgeMatch = /^\/([^/]+)\/households\/([^/]+)$/.exec(req.pathname);
      if (req.method === "DELETE" && purgeMatch && purgeMatch[1] && purgeMatch[2]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(purgeMatch[1]);
        const householdId = decodeURIComponent(purgeMatch[2]);
        const prefix = `${bucket}/households/${householdId}`;
        let purgedCount = 0;
        for (const key of Object.keys(state.objects)) {
          if (key === prefix || key.startsWith(`${prefix}/`)) {
            delete state.objects[key];
            purgedCount += 1;
          }
        }
        state.purgedHouseholds[householdId] = (state.purgedHouseholds[householdId] ?? 0) + 1;
        sendJson(res, 200, { bucket, householdId, purgedCount, purged: true });
        return;
      }

      const objectMatch = /^\/([^/]+)\/(.+)$/.exec(req.pathname);
      if (objectMatch && objectMatch[1] && objectMatch[2]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(objectMatch[1]);
        const objectKey = decodeURIComponent(objectMatch[2]);
        const fullKey = `${bucket}/${objectKey}`;
        if (req.method === "PUT") {
          state.objects[fullKey] = req.rawBytes.toString("base64");
          sendJson(res, 200, { bucket, key: objectKey, etag: `"emu-${String(state.s3Requests)}"` });
          return;
        }
        if (req.method === "GET") {
          const stored = state.objects[fullKey];
          if (stored === undefined) {
            sendJson(res, 404, { error: "NoSuchKey", key: objectKey });
            return;
          }
          sendBytes(res, 200, Buffer.from(stored, "base64"), "application/octet-stream");
          return;
        }
        if (req.method === "DELETE") {
          delete state.objects[fullKey];
          sendJson(res, 200, { bucket, key: objectKey, deleted: true });
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled AWS KMS/S3 route: ${req.method} ${req.pathname}` });
    },
  });
}
