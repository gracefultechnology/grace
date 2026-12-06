// spec/shared/vaultCrypto.md, "Plaintext secrets stay strictly inside SecretVaultItem and never leak to public state or unauthorized roles"

import {
  argon2,
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes as nodeRandomBytes,
  sign,
  verify,
} from "node:crypto"
import * as ct from "./cryptoTypes.ts"
import { deriveNodeArgon2Key, sealNodeVaultSecret } from "./nodeVault.egress.ts"
import { timingSafeEqualStrings } from "./sha256.ts"
import { zeroize } from "./shamir.ts"

function copyView(source: ArrayBufferView): Uint8Array {
  return new Uint8Array(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength))
}

function aesGcmEncrypt(key: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): ct.AesGcmParts {
  const iv = copyView(nodeRandomBytes(12))
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 })
  cipher.setAAD(aad)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  return {
    ivHex: ct.bytesToHex(iv),
    ciphertextHex: ct.bytesToHex(encrypted),
    authTagHex: ct.bytesToHex(cipher.getAuthTag()),
  }
}

function aesGcmDecrypt(
  key: Uint8Array,
  ivHex: string,
  ciphertextHex: string,
  authTagHex: string,
  aad: Uint8Array,
): Uint8Array {
  const iv = ct.hexToBytes(ivHex)
  const authTag = ct.hexToBytes(authTagHex)
  ct.assertAesGcmNonceAndTag(iv, authTag)
  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 })
  decipher.setAAD(aad)
  decipher.setAuthTag(authTag)
  return copyView(Buffer.concat([decipher.update(ct.hexToBytes(ciphertextHex)), decipher.final()]))
}

function deriveNodeWrapKey(sharedSecret: Uint8Array, householdId: string, memberId: string, epoch: number): Uint8Array {
  return new Uint8Array(
    hkdfSync("sha256", sharedSecret, ct.kekHpkeSalt(householdId), ct.kekHpkeInfo(householdId, memberId, epoch), 32),
  )
}

function generateNodeKeyPair(kind: "x25519" | "ed25519"): { readonly publicKeyDer: Uint8Array; readonly privateKeyDer: Uint8Array } {
  const enc = { publicKeyEncoding: { type: "spki", format: "der" }, privateKeyEncoding: { type: "pkcs8", format: "der" } } as const
  const pair = kind === "x25519" ? generateKeyPairSync("x25519", enc) : generateKeyPairSync("ed25519", enc)
  return { publicKeyDer: copyView(pair.publicKey), privateKeyDer: copyView(pair.privateKey) }
}

export const nodeCryptoBackend: ct.CryptoBackend = {
  kdf(passphrase, nonce, profile = ct.STANDARD_ARGON2_PROFILE): Promise<Uint8Array> {
    return new Promise<Uint8Array>((resolve, reject) => {
      ct.assertValidArgon2Profile(profile)
      ct.assertValidKdfNonce(nonce)
      argon2(
        "argon2id",
        {
          message: passphrase,
          nonce,
          memory: profile.memory,
          passes: profile.passes,
          parallelism: profile.parallelism,
          tagLength: profile.tagLength,
        },
        (err, derived) => {
          if (err !== null) {
            reject(err)
            return
          }
          const out = copyView(derived)
          zeroize(derived)
          resolve(out)
        },
      )
    })
  },

  kdfSealed(passphrase, nonce, profile = ct.STANDARD_ARGON2_PROFILE): Promise<Uint8Array> {
    return deriveNodeArgon2Key(passphrase, nonce, profile)
  },

  sha256Hex(input): string {
    return createHash("sha256").update(input).digest("hex")
  },

  randomBytes(length): Uint8Array {
    if (!Number.isInteger(length) || length < 0) {
      throw new Error("randomBytes length must be a non-negative integer")
    }
    return copyView(nodeRandomBytes(length))
  },

  generateX25519KeyPair(): Promise<ct.X25519KeyPair> {
    return new Promise<ct.X25519KeyPair>((resolve) => {
      resolve(generateNodeKeyPair("x25519"))
    })
  },

  generateEd25519KeyPair(): Promise<ct.Ed25519KeyPair> {
    return new Promise<ct.Ed25519KeyPair>((resolve) => {
      resolve(generateNodeKeyPair("ed25519"))
    })
  },

  wrapHouseholdKek(input): Promise<ct.WrappedKekEnvelope> {
    return new Promise<ct.WrappedKekEnvelope>((resolve) => {
      ct.assertWrapScope(input)
      const ephemeral = generateKeyPairSync("x25519")
      const ephemeralPublicKeyHex = ct.bytesToHex(copyView(ephemeral.publicKey.export({ type: "spki", format: "der" })))
      const recipientKey = createPublicKey({ key: Buffer.from(input.recipientPublicKeyDer), format: "der", type: "spki" })
      const sharedSecret = copyView(diffieHellman({ privateKey: ephemeral.privateKey, publicKey: recipientKey }))
      const wrapKey = deriveNodeWrapKey(sharedSecret, input.householdId, input.memberId, input.epoch)
      try {
        const sealed = aesGcmEncrypt(
          wrapKey,
          input.householdKek,
          ct.kekAad(input.householdId, input.memberId, input.epoch, ephemeralPublicKeyHex),
        )
        const unsigned = ct.buildUnsignedKekEnvelope(input, ephemeralPublicKeyHex, sealed)
        const grantorKey = createPrivateKey({ key: Buffer.from(input.grantorKeyPair.privateKeyDer), format: "der", type: "pkcs8" })
        const signature = sign(null, ct.kekSignatureTranscript(unsigned), grantorKey)
        resolve({ ...unsigned, signatureHex: ct.bytesToHex(signature) })
      } finally {
        zeroize(sharedSecret)
        zeroize(wrapKey)
      }
    })
  },

  unwrapHouseholdKek(input): Promise<Uint8Array> {
    return new Promise<Uint8Array>((resolve) => {
      const { envelope } = input
      ct.assertEnvelopeScope(envelope)
      if (!timingSafeEqualStrings(envelope.grantorPublicKeyHex, ct.bytesToHex(input.expectedGrantorPublicKeyDer))) {
        throw new Error("KEK envelope grantor public key mismatch")
      }
      const { signatureHex, ...unsigned } = envelope
      const grantorPub = createPublicKey({ key: Buffer.from(input.expectedGrantorPublicKeyDer), format: "der", type: "spki" })
      if (!verify(null, ct.kekSignatureTranscript(unsigned), grantorPub, ct.hexToBytes(signatureHex))) {
        throw new Error("KEK envelope Ed25519 signature verification failed")
      }
      const recipientPriv = createPrivateKey({ key: Buffer.from(input.recipientPrivateKeyDer), format: "der", type: "pkcs8" })
      const ephemeralPub = createPublicKey({ key: Buffer.from(ct.hexToBytes(envelope.ephemeralPublicKeyHex)), format: "der", type: "spki" })
      const sharedSecret = copyView(diffieHellman({ privateKey: recipientPriv, publicKey: ephemeralPub }))
      const wrapKey = deriveNodeWrapKey(sharedSecret, envelope.householdId, envelope.memberId, envelope.epoch)
      try {
        const householdKek = aesGcmDecrypt(
          wrapKey,
          envelope.ivHex,
          envelope.ciphertextHex,
          envelope.authTagHex,
          ct.kekAad(envelope.householdId, envelope.memberId, envelope.epoch, envelope.ephemeralPublicKeyHex),
        )
        ct.assertValidKeyBytes(householdKek, "unwrapped householdKek")
        resolve(householdKek)
      } finally {
        zeroize(sharedSecret)
        zeroize(wrapKey)
      }
    })
  },

  sealVaultItem(input): Promise<ct.SealedVaultCiphertext> {
    return new Promise<ct.SealedVaultCiphertext>((resolve) => {
      ct.assertSealScope(input)
      const itemDek = copyView(nodeRandomBytes(32))
      try {
        const wrappedDek = aesGcmEncrypt(input.householdKek, itemDek, ct.dekAad(input.itemId, input.origin, input.epoch))
        const sealedItem = aesGcmEncrypt(itemDek, input.plaintext, ct.itemAad(input.itemId, input.origin, input.epoch))
        resolve(ct.buildSealedVaultCiphertext(input, wrappedDek, sealedItem))
      } finally {
        zeroize(itemDek)
      }
    })
  },

  sealVaultSecret(input): Promise<ct.SealedVaultCiphertext> {
    return sealNodeVaultSecret(input)
  },

  openVaultItem(input): Promise<Uint8Array> {
    return new Promise<Uint8Array>((resolve) => {
      if (input.sealed.version !== 1) throw new Error("Unsupported sealed vault item version")
      ct.assertValidKeyBytes(input.householdKek, "householdKek")
      const { sealed } = input
      const itemDek = aesGcmDecrypt(
        input.householdKek,
        sealed.dekIvHex,
        sealed.wrappedDekHex,
        sealed.wrappedDekTagHex,
        ct.dekAad(sealed.itemId, sealed.origin, sealed.epoch),
      )
      try {
        ct.assertValidKeyBytes(itemDek, "unwrapped itemDek")
        resolve(
          aesGcmDecrypt(
            itemDek,
            sealed.itemIvHex,
            sealed.ciphertextHex,
            sealed.authTagHex,
            ct.itemAad(sealed.itemId, sealed.origin, sealed.epoch),
          ),
        )
      } finally {
        zeroize(itemDek)
      }
    })
  },
}
