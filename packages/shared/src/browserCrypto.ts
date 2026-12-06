// spec/shared/vaultCrypto.md, "Plaintext secrets stay strictly inside SecretVaultItem and never leak to public state or unauthorized roles"

import { sealBrowserVaultSecret } from "./browserVault.egress.ts"
import * as ct from "./cryptoTypes.ts"
import { sha256Hex, timingSafeEqualStrings } from "./sha256.ts"
import { zeroize } from "./shamir.ts"

const GCM_TAG_BYTES = 16

function webCrypto(): Crypto {
  if (typeof globalThis.crypto === "undefined") {
    throw new Error("WebCrypto is unavailable in this runtime")
  }
  return globalThis.crypto
}

function webRandomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error("randomBytes length must be a non-negative integer")
  }
  const out = new Uint8Array(length)
  const api = webCrypto()
  for (let offset = 0; offset < length; offset += 65536) {
    api.getRandomValues(out.subarray(offset, Math.min(length, offset + 65536)))
  }
  return out
}

async function importSubtleAes(rawKey: Uint8Array, usage: "encrypt" | "decrypt"): Promise<CryptoKey> {
  return webCrypto().subtle.importKey("raw", ct.toArrayBuffer(rawKey), { name: "AES-GCM" }, false, [usage])
}

async function subtleEncrypt(key: CryptoKey, plaintext: Uint8Array, aad: Uint8Array): Promise<ct.AesGcmParts> {
  const iv = webRandomBytes(12)
  const combined = new Uint8Array(
    await webCrypto().subtle.encrypt(
      { name: "AES-GCM", iv: ct.toArrayBuffer(iv), additionalData: ct.toArrayBuffer(aad), tagLength: GCM_TAG_BYTES * 8 },
      key,
      ct.toArrayBuffer(plaintext),
    ),
  )
  const splitAt = combined.byteLength - GCM_TAG_BYTES
  return {
    ivHex: ct.bytesToHex(iv),
    ciphertextHex: ct.bytesToHex(combined.subarray(0, splitAt)),
    authTagHex: ct.bytesToHex(combined.subarray(splitAt)),
  }
}

async function subtleDecrypt(
  key: CryptoKey,
  ivHex: string,
  ciphertextHex: string,
  authTagHex: string,
  aad: Uint8Array,
): Promise<Uint8Array> {
  const iv = ct.hexToBytes(ivHex)
  const ciphertext = ct.hexToBytes(ciphertextHex)
  const authTag = ct.hexToBytes(authTagHex)
  ct.assertAesGcmNonceAndTag(iv, authTag)
  const combined = new Uint8Array(ciphertext.byteLength + authTag.byteLength)
  combined.set(ciphertext, 0)
  combined.set(authTag, ciphertext.byteLength)
  const plain = await webCrypto().subtle.decrypt(
    { name: "AES-GCM", iv: ct.toArrayBuffer(iv), additionalData: ct.toArrayBuffer(aad), tagLength: GCM_TAG_BYTES * 8 },
    key,
    ct.toArrayBuffer(combined),
  )
  return new Uint8Array(plain)
}

async function deriveSubtleWrapKey(
  sharedSecret: Uint8Array,
  householdId: string,
  memberId: string,
  epoch: number,
  usage: "encrypt" | "decrypt",
): Promise<CryptoKey> {
  const subtle = webCrypto().subtle
  const baseKey = await subtle.importKey("raw", ct.toArrayBuffer(sharedSecret), "HKDF", false, ["deriveKey"])
  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: ct.toArrayBuffer(ct.kekHpkeSalt(householdId)),
      info: ct.toArrayBuffer(ct.kekHpkeInfo(householdId, memberId, epoch)),
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  )
}

async function generateSubtlePair(
  algorithm: "X25519" | "Ed25519",
  usages: readonly KeyUsage[],
): Promise<{ readonly publicKeyDer: Uint8Array; readonly privateKeyDer: Uint8Array }> {
  const subtle = webCrypto().subtle
  const generated = await subtle.generateKey({ name: algorithm }, true, [...usages])
  if (!("publicKey" in generated) || !("privateKey" in generated)) {
    throw new Error(`Expected ${algorithm} key pair`)
  }
  const [pubDer, privDer] = await Promise.all([
    subtle.exportKey("spki", generated.publicKey),
    subtle.exportKey("pkcs8", generated.privateKey),
  ])
  return { publicKeyDer: new Uint8Array(pubDer), privateKeyDer: new Uint8Array(privDer) }
}

/** @throws {never} */
export function createBrowserCryptoBackend(delegate?: ct.NativeCryptoDelegate): ct.CryptoBackend {
  return {
    async kdf(passphrase, nonce, profile = ct.MOBILE_FLOOR_ARGON2_PROFILE): Promise<Uint8Array> {
      ct.assertValidArgon2Profile(profile)
      ct.assertValidKdfNonce(nonce)
      if (delegate === undefined) {
        throw new ct.UnsupportedBrowserKdfError(
          "Argon2id key derivation requires a native StrongBox or Secure Enclave delegate in browser builds",
        )
      }
      const derived = await delegate.kdf(passphrase, nonce, profile)
      ct.assertValidKeyBytes(derived, "derived Argon2id key")
      return derived
    },

    async kdfSealed(passphrase, nonce, profile = ct.MOBILE_FLOOR_ARGON2_PROFILE): Promise<Uint8Array> {
      ct.assertValidArgon2Profile(profile)
      ct.assertValidKdfNonce(nonce)
      if (delegate?.kdfSealed === undefined) {
        throw new ct.UnsupportedBrowserKdfError(
          "Argon2id key derivation requires a native StrongBox or Secure Enclave kdfSealed delegate in browser builds",
        )
      }
      const derived = await delegate.kdfSealed(passphrase, nonce, profile)
      ct.assertValidKeyBytes(derived, "derived Argon2id key")
      return derived
    },

    sha256Hex(input): string {
      return sha256Hex(input)
    },

    randomBytes(length): Uint8Array {
      return webRandomBytes(length)
    },

    async generateX25519KeyPair(): Promise<ct.X25519KeyPair> {
      return generateSubtlePair("X25519", ["deriveBits"])
    },

    async generateEd25519KeyPair(): Promise<ct.Ed25519KeyPair> {
      return generateSubtlePair("Ed25519", ["sign", "verify"])
    },

    async wrapHouseholdKek(input): Promise<ct.WrappedKekEnvelope> {
      ct.assertWrapScope(input)
      if (delegate?.wrapHouseholdKek !== undefined) {
        const envelope = await delegate.wrapHouseholdKek(input)
        ct.assertEnvelopeScope(envelope)
        if (
          envelope.householdId !== input.householdId ||
          envelope.memberId !== input.memberId ||
          envelope.epoch !== input.epoch
        ) {
          throw new Error("Delegated KEK envelope scope mismatch")
        }
        return envelope
      }
      const subtle = webCrypto().subtle
      const ephemeral = await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"])
      if (!("publicKey" in ephemeral) || !("privateKey" in ephemeral)) {
        throw new Error("Expected ephemeral X25519 key pair")
      }
      const ephemeralHex = ct.bytesToHex(new Uint8Array(await subtle.exportKey("spki", ephemeral.publicKey)))
      const recipientPub = await subtle.importKey("spki", ct.toArrayBuffer(input.recipientPublicKeyDer), { name: "X25519" }, false, [])
      const sharedSecret = new Uint8Array(await subtle.deriveBits({ name: "X25519", public: recipientPub }, ephemeral.privateKey, 256))
      try {
        const wrapKey = await deriveSubtleWrapKey(sharedSecret, input.householdId, input.memberId, input.epoch, "encrypt")
        const sealed = await subtleEncrypt(wrapKey, input.householdKek, ct.kekAad(input.householdId, input.memberId, input.epoch, ephemeralHex))
        const unsigned = ct.buildUnsignedKekEnvelope(input, ephemeralHex, sealed)
        const grantorPriv = await subtle.importKey("pkcs8", ct.toArrayBuffer(input.grantorKeyPair.privateKeyDer), { name: "Ed25519" }, false, ["sign"])
        const sigBuf = await subtle.sign({ name: "Ed25519" }, grantorPriv, ct.toArrayBuffer(ct.kekSignatureTranscript(unsigned)))
        return { ...unsigned, signatureHex: ct.bytesToHex(new Uint8Array(sigBuf)) }
      } finally {
        zeroize(sharedSecret)
      }
    },

    async unwrapHouseholdKek(input): Promise<Uint8Array> {
      const { envelope } = input
      ct.assertEnvelopeScope(envelope)
      if (delegate?.unwrapHouseholdKek !== undefined) {
        const householdKek = await delegate.unwrapHouseholdKek(input)
        if (householdKek.byteLength !== 32) {
          zeroize(householdKek)
          throw new Error("unwrapped delegated browser householdKek must be exactly 32 bytes")
        }
        return householdKek
      }
      if (!timingSafeEqualStrings(envelope.grantorPublicKeyHex, ct.bytesToHex(input.expectedGrantorPublicKeyDer))) {
        throw new Error("Browser KEK envelope grantor public key mismatch")
      }
      const subtle = webCrypto().subtle
      const { signatureHex, ...unsigned } = envelope
      const grantorPub = await subtle.importKey("spki", ct.toArrayBuffer(input.expectedGrantorPublicKeyDer), { name: "Ed25519" }, false, ["verify"])
      const ok = await subtle.verify({ name: "Ed25519" }, grantorPub, ct.toArrayBuffer(ct.hexToBytes(signatureHex)), ct.toArrayBuffer(ct.kekSignatureTranscript(unsigned)))
      if (!ok) throw new Error("Browser KEK envelope Ed25519 signature verification failed")
      const recipientPriv = await subtle.importKey("pkcs8", ct.toArrayBuffer(input.recipientPrivateKeyDer), { name: "X25519" }, false, ["deriveBits"])
      const ephemeralPub = await subtle.importKey("spki", ct.toArrayBuffer(ct.hexToBytes(envelope.ephemeralPublicKeyHex)), { name: "X25519" }, false, [])
      const sharedSecret = new Uint8Array(await subtle.deriveBits({ name: "X25519", public: ephemeralPub }, recipientPriv, 256))
      try {
        const wrapKey = await deriveSubtleWrapKey(sharedSecret, envelope.householdId, envelope.memberId, envelope.epoch, "decrypt")
        const householdKek = await subtleDecrypt(wrapKey, envelope.ivHex, envelope.ciphertextHex, envelope.authTagHex, ct.kekAad(envelope.householdId, envelope.memberId, envelope.epoch, envelope.ephemeralPublicKeyHex))
        ct.assertValidKeyBytes(householdKek, "unwrapped browser householdKek")
        return householdKek
      } finally {
        zeroize(sharedSecret)
      }
    },

    async sealVaultItem(input): Promise<ct.SealedVaultCiphertext> {
      ct.assertSealScope(input)
      const itemDekBytes = webRandomBytes(32)
      try {
        const [kekKey, dekKey] = await Promise.all([importSubtleAes(input.householdKek, "encrypt"), importSubtleAes(itemDekBytes, "encrypt")])
        const [wrappedDek, sealedItem] = await Promise.all([
          subtleEncrypt(kekKey, itemDekBytes, ct.dekAad(input.itemId, input.origin, input.epoch)),
          subtleEncrypt(dekKey, input.plaintext, ct.itemAad(input.itemId, input.origin, input.epoch)),
        ])
        return ct.buildSealedVaultCiphertext(input, wrappedDek, sealedItem)
      } finally {
        zeroize(itemDekBytes)
      }
    },

    async sealVaultSecret(input): Promise<ct.SealedVaultCiphertext> {
      return sealBrowserVaultSecret(input)
    },

    async openVaultItem(input): Promise<Uint8Array> {
      if (input.sealed.version !== 1) throw new Error("Unsupported browser sealed vault item version")
      ct.assertValidKeyBytes(input.householdKek, "householdKek")
      const kekKey = await importSubtleAes(input.householdKek, "decrypt")
      const itemDekBytes = await subtleDecrypt(kekKey, input.sealed.dekIvHex, input.sealed.wrappedDekHex, input.sealed.wrappedDekTagHex, ct.dekAad(input.sealed.itemId, input.sealed.origin, input.sealed.epoch))
      try {
        ct.assertValidKeyBytes(itemDekBytes, "unwrapped browser itemDek")
        const dekKey = await importSubtleAes(itemDekBytes, "decrypt")
        return subtleDecrypt(dekKey, input.sealed.itemIvHex, input.sealed.ciphertextHex, input.sealed.authTagHex, ct.itemAad(input.sealed.itemId, input.sealed.origin, input.sealed.epoch))
      } finally {
        zeroize(itemDekBytes)
      }
    },
  }
}

export const browserCryptoBackend: ct.CryptoBackend = createBrowserCryptoBackend()
