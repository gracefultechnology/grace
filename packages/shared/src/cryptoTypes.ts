// spec/shared/vaultCrypto.md, "Plaintext secrets stay strictly inside SecretVaultItem and never leak to public state or unauthorized roles"

import { validArgon2Floor, type SecretVaultItem, type SecretVaultPassphrase, type ValidArgon2Floor } from "../gen/shared__vaultCrypto.ts"

export const MIN_ARGON2_MEMORY_KIB = 65536
export const MIN_ARGON2_PASSES = 3
export const MIN_ARGON2_PARALLELISM = 1
export const ARGON2_TAG_LENGTH = 32 as const

export interface Argon2Profile {
  readonly variant: "argon2id"
  readonly memory: number
  readonly passes: number
  readonly parallelism: number
  readonly tagLength: 32
}

export const STANDARD_ARGON2_PROFILE: Argon2Profile = {
  variant: "argon2id",
  memory: MIN_ARGON2_MEMORY_KIB,
  passes: MIN_ARGON2_PASSES,
  parallelism: 4,
  tagLength: ARGON2_TAG_LENGTH,
}

export const MOBILE_FLOOR_ARGON2_PROFILE: Argon2Profile = {
  variant: "argon2id",
  memory: MIN_ARGON2_MEMORY_KIB,
  passes: MIN_ARGON2_PASSES,
  parallelism: MIN_ARGON2_PARALLELISM,
  tagLength: ARGON2_TAG_LENGTH,
}

export interface X25519KeyPair {
  readonly publicKeyDer: Uint8Array
  readonly privateKeyDer: Uint8Array
}

export interface Ed25519KeyPair {
  readonly publicKeyDer: Uint8Array
  readonly privateKeyDer: Uint8Array
}

export interface WrappedKekEnvelope {
  readonly version: 1
  readonly householdId: string
  readonly memberId: string
  readonly epoch: number
  readonly ephemeralPublicKeyHex: string
  readonly ivHex: string
  readonly ciphertextHex: string
  readonly authTagHex: string
  readonly grantorPublicKeyHex: string
  readonly signatureHex: string
}

export interface SealedVaultCiphertext {
  readonly version: 1
  readonly itemId: string
  readonly origin: string
  readonly epoch: number
  readonly dekIvHex: string
  readonly wrappedDekHex: string
  readonly wrappedDekTagHex: string
  readonly itemIvHex: string
  readonly ciphertextHex: string
  readonly authTagHex: string
}

export interface WrapHouseholdKekInput {
  readonly householdId: string
  readonly memberId: string
  readonly epoch: number
  readonly householdKek: Uint8Array
  readonly recipientPublicKeyDer: Uint8Array
  readonly grantorKeyPair: Ed25519KeyPair
}

export interface UnwrapHouseholdKekInput {
  readonly envelope: WrappedKekEnvelope
  readonly recipientPrivateKeyDer: Uint8Array
  readonly expectedGrantorPublicKeyDer: Uint8Array
}

export interface SealVaultItemInput {
  readonly itemId: string
  readonly origin: string
  readonly epoch: number
  readonly plaintext: Uint8Array
  readonly householdKek: Uint8Array
}

export interface SealVaultSecretInput {
  readonly itemId: string
  readonly origin: string
  readonly epoch: number
  readonly secret: SecretVaultItem
  readonly householdKek: Uint8Array
}

export interface OpenVaultItemInput {
  readonly sealed: SealedVaultCiphertext
  readonly householdKek: Uint8Array
}

export interface NativeCryptoDelegate {
  readonly kdf: (
    passphrase: Uint8Array | string,
    nonce: Uint8Array,
    profile?: Argon2Profile,
  ) => Promise<Uint8Array> | Uint8Array
  readonly kdfSealed?: (
    passphrase: SecretVaultPassphrase,
    nonce: Uint8Array,
    profile?: Argon2Profile,
  ) => Promise<Uint8Array> | Uint8Array
  readonly wrapHouseholdKek?: (input: WrapHouseholdKekInput) => Promise<WrappedKekEnvelope> | WrappedKekEnvelope
  readonly unwrapHouseholdKek?: (input: UnwrapHouseholdKekInput) => Promise<Uint8Array> | Uint8Array
}

export interface CryptoBackend {
  readonly kdf: (passphrase: Uint8Array | string, nonce: Uint8Array, profile?: Argon2Profile) => Promise<Uint8Array>
  readonly kdfSealed: (passphrase: SecretVaultPassphrase, nonce: Uint8Array, profile?: Argon2Profile) => Promise<Uint8Array>
  readonly sha256Hex: (input: Uint8Array | string) => string
  readonly randomBytes: (length: number) => Uint8Array
  readonly generateX25519KeyPair: () => Promise<X25519KeyPair>
  readonly generateEd25519KeyPair: () => Promise<Ed25519KeyPair>
  readonly wrapHouseholdKek: (input: WrapHouseholdKekInput) => Promise<WrappedKekEnvelope>
  readonly unwrapHouseholdKek: (input: UnwrapHouseholdKekInput) => Promise<Uint8Array>
  readonly sealVaultItem: (input: SealVaultItemInput) => Promise<SealedVaultCiphertext>
  readonly sealVaultSecret: (input: SealVaultSecretInput) => Promise<SealedVaultCiphertext>
  readonly openVaultItem: (input: OpenVaultItemInput) => Promise<Uint8Array>
}

export class UnsupportedBrowserKdfError extends Error {
  readonly code = "UnsupportedBrowserKdf" as const

  constructor(message: string) {
    super(message)
    this.name = "UnsupportedBrowserKdfError"
  }
}

const utf8Encoder = new TextEncoder()
const utf8Decoder = new TextDecoder("utf-8", { fatal: true })

/** @throws {never} */
export function verifyArgon2Floor(profile: Argon2Profile): ValidArgon2Floor | undefined {
  if (
    profile.variant !== "argon2id" ||
    !Number.isInteger(profile.memory) ||
    !Number.isInteger(profile.passes) ||
    !Number.isInteger(profile.parallelism)
  ) {
    return undefined
  }
  const candidate = {
    memoryKiB: profile.memory,
    passes: profile.passes,
    parallelism: profile.parallelism,
    tagLength: profile.tagLength,
  }
  return validArgon2Floor(candidate) ? candidate : undefined
}

/** @throws {never} */
export function isValidArgon2Profile(profile: Argon2Profile): boolean {
  return verifyArgon2Floor(profile) !== undefined
}

/** @throws {Error} */
export function assertValidArgon2Profile(profile: Argon2Profile): void {
  if (!isValidArgon2Profile(profile)) {
    throw new Error("Argon2id profile violates Grace minimum floor (m>=65536, t>=3, p>=1, tagLength===32)")
  }
}

/** @throws {Error} */
export function assertValidKdfNonce(nonce: Uint8Array): void {
  if (nonce.byteLength < 16) {
    throw new Error("Argon2id nonce must be at least 16 bytes")
  }
}

/** @throws {Error} */
export function assertValidKeyBytes(key: Uint8Array, label: string): void {
  if (key.byteLength !== 32) {
    throw new Error(`${label} must be exactly 32 bytes`)
  }
}

/** @throws {never} */
export function utf8ToBytes(value: string): Uint8Array {
  return utf8Encoder.encode(value)
}

/** @throws {Error} */
export function bytesToUtf8(bytes: Uint8Array): string {
  return utf8Decoder.decode(bytes)
}

const HEX_LUT: readonly string[] = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"))

function hexNibble(code: number): number {
  if (code >= 48 && code <= 57) return code - 48
  if (code >= 65 && code <= 70) return code - 55
  if (code >= 97 && code <= 102) return code - 87
  return -1
}

/** @throws {never} */
export function bytesToHex(bytes: Uint8Array): string {
  let out = ""
  for (let i = 0; i < bytes.length; i++) {
    out += HEX_LUT[bytes[i]]
  }
  return out
}

/** @throws {Error} */
export function hexToBytes(hex: string): Uint8Array {
  if ((hex.length & 1) !== 0) {
    throw new Error("Invalid hex encoding")
  }
  const byteLength = hex.length >>> 1
  const out = new Uint8Array(byteLength)
  for (let i = 0; i < byteLength; i++) {
    const hi = hexNibble(hex.charCodeAt(i * 2))
    const lo = hexNibble(hex.charCodeAt(i * 2 + 1))
    if (hi < 0 || lo < 0) {
      throw new Error("Invalid hex encoding")
    }
    out[i] = (hi << 4) | lo
  }
  return out
}

/** @throws {never} */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength && bytes.buffer instanceof ArrayBuffer) {
    return bytes.buffer
  }
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

/** @throws {never} */
export function kekHpkeSalt(householdId: string): Uint8Array {
  return utf8ToBytes(JSON.stringify(["grace-hpke-salt-v1", householdId]))
}

/** @throws {never} */
export function kekHpkeInfo(householdId: string, memberId: string, epoch: number): Uint8Array {
  return utf8ToBytes(JSON.stringify(["grace-hpke-kek-v1", householdId, memberId, epoch]))
}

/** @throws {never} */
export function kekAad(householdId: string, memberId: string, epoch: number, ephemeralPublicKeyHex: string): Uint8Array {
  return utf8ToBytes(JSON.stringify(["grace-kek-aad-v1", householdId, memberId, epoch, ephemeralPublicKeyHex]))
}

/** @throws {never} */
export function kekSignatureTranscript(envelope: Omit<WrappedKekEnvelope, "signatureHex">): Uint8Array {
  return utf8ToBytes(
    JSON.stringify([
      "grace-kek-sig-v1",
      envelope.version,
      envelope.householdId,
      envelope.memberId,
      envelope.epoch,
      envelope.ephemeralPublicKeyHex,
      envelope.ivHex,
      envelope.ciphertextHex,
      envelope.authTagHex,
      envelope.grantorPublicKeyHex,
    ]),
  )
}

/** @throws {never} */
export function dekAad(itemId: string, origin: string, epoch: number): Uint8Array {
  return utf8ToBytes(JSON.stringify(["grace-dek-v1", itemId, origin, epoch]))
}

/** @throws {never} */
export function itemAad(itemId: string, origin: string, epoch: number): Uint8Array {
  return utf8ToBytes(JSON.stringify(["grace-item-v1", itemId, origin, epoch]))
}

export interface AesGcmParts {
  readonly ivHex: string
  readonly ciphertextHex: string
  readonly authTagHex: string
}

/** @throws {Error} */
export function assertAesGcmNonceAndTag(iv: Uint8Array, authTag: Uint8Array): void {
  if (iv.byteLength !== 12) {
    throw new Error("AES-256-GCM IV must be exactly 12 bytes")
  }
  if (authTag.byteLength !== 16) {
    throw new Error("AES-256-GCM authTag must be exactly 16 bytes")
  }
}

/** @throws {Error} */
export function assertEnvelopeScope(envelope: WrappedKekEnvelope): void {
  if (
    envelope.version !== 1 ||
    envelope.householdId.length === 0 ||
    envelope.memberId.length === 0 ||
    !Number.isInteger(envelope.epoch) ||
    envelope.epoch < 1
  ) {
    throw new Error("Invalid KEK envelope scope")
  }
}

/** @throws {Error} */
export function assertWrapScope(input: WrapHouseholdKekInput): void {
  if (input.householdId.length === 0 || input.memberId.length === 0 || !Number.isInteger(input.epoch) || input.epoch < 1) {
    throw new Error("Invalid KEK wrap scope parameters")
  }
  assertValidKeyBytes(input.householdKek, "householdKek")
}

/** @throws {Error} */
export function assertSealScope(input: SealVaultItemInput): void {
  if (input.itemId.length === 0 || input.origin.length === 0 || !Number.isInteger(input.epoch) || input.epoch < 1) {
    throw new Error("Invalid vault item seal parameters")
  }
  assertValidKeyBytes(input.householdKek, "householdKek")
}

/** @throws {never} */
export function buildUnsignedKekEnvelope(
  input: WrapHouseholdKekInput,
  ephemeralPublicKeyHex: string,
  sealed: AesGcmParts,
): Omit<WrappedKekEnvelope, "signatureHex"> {
  return {
    version: 1,
    householdId: input.householdId,
    memberId: input.memberId,
    epoch: input.epoch,
    ephemeralPublicKeyHex,
    ivHex: sealed.ivHex,
    ciphertextHex: sealed.ciphertextHex,
    authTagHex: sealed.authTagHex,
    grantorPublicKeyHex: bytesToHex(input.grantorKeyPair.publicKeyDer),
  }
}

/** @throws {never} */
export function errorReason(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** @throws {never} */
export function buildSealedVaultCiphertext(
  input: SealVaultItemInput,
  wrappedDek: AesGcmParts,
  sealedItem: AesGcmParts,
): SealedVaultCiphertext {
  return {
    version: 1,
    itemId: input.itemId,
    origin: input.origin,
    epoch: input.epoch,
    dekIvHex: wrappedDek.ivHex,
    wrappedDekHex: wrappedDek.ciphertextHex,
    wrappedDekTagHex: wrappedDek.authTagHex,
    itemIvHex: sealedItem.ivHex,
    ciphertextHex: sealedItem.ciphertextHex,
    authTagHex: sealedItem.authTagHex,
  }
}
