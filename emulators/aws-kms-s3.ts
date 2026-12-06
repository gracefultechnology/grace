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
import { SEED_PHASE2 } from "./seed-data.ts";

export interface KmsKeyState {
  readonly keyId: string;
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
  readonly requireAuth?: boolean;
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
  const requireAuth = options.requireAuth ?? false;

  return createEmulatorServer<AwsKmsS3EmulatorState>({
    options,
    createInitial: () => {
      const bucket = SEED_PHASE2.kmsS3.s3PhiBucket;
      const phiFullKey = `${bucket}/${SEED_PHASE2.kmsS3.seededPhiObjectKey}`;
      const wormFullKey = `${bucket}/${SEED_PHASE2.kmsS3.seededWormAuditKey}`;
      return {
        keys: {
          [SEED_PHASE2.kmsS3.kmsKeyArn]: {
            keyId: SEED_PHASE2.kmsS3.kmsKeyArn,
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

      const listBucketMatch = /^\/([^/]+)\/?$/.exec(req.pathname);
      if (req.method === "GET" && listBucketMatch && listBucketMatch[1]) {
        state.s3Requests += 1;
        const bucket = decodeURIComponent(listBucketMatch[1]);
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
      if (objectMatch && objectMatch[1] && objectMatch[2]) {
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
          sendJson(res, 200, {
            bucket,
            key: objectKey,
            etag,
            ...(lockMode ? { lockMode } : {}),
            ...(retainUntilDate ? { retainUntilDate } : {}),
          });
          return;
        }
        if (req.method === "GET") {
          const stored = state.objects[fullKey];
          if (stored === undefined) {
            sendJson(res, 404, { error: "NoSuchKey", key: objectKey });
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
          sendJson(res, 200, { bucket, key: objectKey, deleted: true });
          return;
        }
      }

      sendJson(res, 404, { error: `Unhandled AWS KMS/S3 route: ${req.method} ${req.pathname}` });
    },
  });
}
