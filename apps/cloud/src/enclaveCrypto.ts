// spec/shared/vaultCrypto.md, "Story: Pair the senior tablet and enforce zero-knowledge secret isolation"; spec/platform/phiEnclave.md, "Story: Route PHI strictly inside the executed-BAA Zone-1 enclave with tenant isolation"
import { createPublicKey, randomBytes, verify } from "node:crypto"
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
