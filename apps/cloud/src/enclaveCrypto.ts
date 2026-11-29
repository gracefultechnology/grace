// spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { createHash, createPublicKey, randomBytes, verify } from "node:crypto"
import { hexToBytes, kekSignatureTranscript, type WrappedKekEnvelope } from "@repo/shared"

/** @throws {never} */
export function verifyWrappedKekEnvelopeSignature(envelope: WrappedKekEnvelope): boolean {
  try {
    const { signatureHex, ...unsigned } = envelope
    const grantorPub = createPublicKey({
      key: Buffer.from(hexToBytes(envelope.grantorPublicKeyHex)),
      format: "der",
      type: "spki",
    })
    return verify(null, kekSignatureTranscript(unsigned), grantorPub, hexToBytes(signatureHex))
  } catch {
    return false
  }
}

/** @throws {never} */
export function sha256HexUtf8(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex")
}

/** @throws {never} */
export function generateInviteToken(): string {
  return `grc_inv_${randomBytes(32).toString("hex")}`
}
