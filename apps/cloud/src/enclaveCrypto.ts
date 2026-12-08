// spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { createCipheriv, createDecipheriv, createHash, createHmac, createPublicKey, pbkdf2Sync, randomBytes, verify } from "node:crypto"
import { defaultCryptoBackend, hexToBytes, kekSignatureTranscript, type WrappedKekEnvelope } from "@repo/shared"

const ED25519_SPKI_PREFIX_HEX = "302a300506032b6570032100"
const ED25519_SPKI_HEX_LEN = 88
const ED25519_SIG_HEX_LEN = 128

/** @throws {never} */
export function verifyWrappedKekEnvelopeSignature(envelope: WrappedKekEnvelope): boolean {
  const pubHex = envelope.grantorPublicKeyHex.toLowerCase()
  const sigHex = envelope.signatureHex.toLowerCase()
  if (
    pubHex.length !== ED25519_SPKI_HEX_LEN ||
    !pubHex.startsWith(ED25519_SPKI_PREFIX_HEX) ||
    sigHex.length !== ED25519_SIG_HEX_LEN ||
    !/^[0-9a-f]+$/.test(pubHex) ||
    !/^[0-9a-f]+$/.test(sigHex)
  ) {
    return false
  }
  const { signatureHex: _sig, ...unsigned } = envelope
  const grantorPub = createPublicKey({
    key: Buffer.from(hexToBytes(pubHex)),
    format: "der",
    type: "spki",
  })
  return verify(null, kekSignatureTranscript(unsigned), grantorPub, hexToBytes(sigHex))
}

/** @throws {never} */
export function sha256HexUtf8(value: string): string {
  return defaultCryptoBackend.sha256Hex(value)
}

/** @throws {never} */
export function generateInviteToken(): string {
  return `grc_inv_${randomBytes(32).toString("hex")}`
}

/** @throws {never} */
export function scramSha256Verifier(password: string): string {
  const iterations = 4096
  const salt = randomBytes(16)
  const salted = pbkdf2Sync(password.normalize("NFKC"), salt, iterations, 32, "sha256")
  const hmac = (key: Buffer, label: string) => createHmac("sha256", key).update(label).digest()
  const storedKey = createHash("sha256").update(hmac(salted, "Client Key")).digest("base64")
  return `SCRAM-SHA-256$${String(iterations)}:${salt.toString("base64")}$${storedKey}:${hmac(salted, "Server Key").toString("base64")}`
}

function deriveAccessCodeKey(householdId: string, keyMaterial: string): Buffer {
  return createHmac("sha256", keyMaterial.length > 0 ? keyMaterial : "grace-zone1-delivery-access-code-v1")
    .update(`grace:delivery-access-code:${householdId}`, "utf8")
    .digest()
}

/** @throws {never} */
export function sealZoneOneAccessCode(householdId: string, plaintext: string, keyMaterial: string): string {
  const trimmed = plaintext.trim()
  if (trimmed.length === 0) return ""
  const iv = randomBytes(12)
  const key = deriveAccessCodeKey(householdId, keyMaterial)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(Buffer.from(householdId, "utf8"))
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`
}

/** @throws {never} */
export function unsealZoneOneAccessCode(householdId: string, sealed: string, keyMaterial: string): string {
  const trimmed = sealed.trim()
  if (!trimmed.startsWith("v1:")) return ""
  const parts = trimmed.split(":")
  if (parts.length !== 4) return ""
  const [, ivHex, tagHex, ctHex] = parts
  if (
    ivHex === undefined ||
    tagHex === undefined ||
    ctHex === undefined ||
    !/^[0-9a-f]{24}$/.test(ivHex) ||
    !/^[0-9a-f]{32}$/.test(tagHex) ||
    !/^(?:[0-9a-f]{2})+$/.test(ctHex)
  ) {
    return ""
  }
  try {
    const key = deriveAccessCodeKey(householdId, keyMaterial)
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"))
    decipher.setAAD(Buffer.from(householdId, "utf8"))
    decipher.setAuthTag(Buffer.from(tagHex, "hex"))
    return Buffer.concat([decipher.update(Buffer.from(ctHex, "hex")), decipher.final()]).toString("utf8")
  } catch {
    return ""
  }
}
