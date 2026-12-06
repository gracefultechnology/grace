// spec/shared/vaultCrypto.md, "Plaintext secrets stay strictly inside SecretVaultItem and never leak to public state or unauthorized roles"

import { argon2, createCipheriv, randomBytes as nodeRandomBytes } from "node:crypto"
import { promisify } from "node:util"
import {
  declassifyToAesGcmSeal,
  declassifyToArgon2Kdf,
  type SecretVaultItem,
  type SecretVaultPassphrase,
} from "../gen/shared__vaultCrypto.ts"
import * as ct from "./cryptoTypes.ts"
import { zeroize } from "./shamir.ts"

const argon2Async = promisify(argon2)

function toUint8Copy(source: ArrayBufferView): Uint8Array {
  return new Uint8Array(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength))
}

export async function deriveNodeArgon2Key(
  passphrase: SecretVaultPassphrase,
  nonce: Uint8Array,
  profile: ct.Argon2Profile = ct.STANDARD_ARGON2_PROFILE,
): Promise<Uint8Array> {
  ct.assertValidArgon2Profile(profile)
  ct.assertValidKdfNonce(nonce)
  const derived = await argon2Async("argon2id", {
    message: declassifyToArgon2Kdf(passphrase),
    nonce,
    memory: profile.memory,
    passes: profile.passes,
    parallelism: profile.parallelism,
    tagLength: profile.tagLength,
  })
  const out = toUint8Copy(derived)
  zeroize(derived)
  return out
}

export function sealNodeVaultSecret(input: {
  readonly itemId: string
  readonly origin: string
  readonly epoch: number
  readonly secret: SecretVaultItem
  readonly householdKek: Uint8Array
}): Promise<ct.SealedVaultCiphertext> {
  return Promise.resolve().then(() => {
    ct.assertSealScope({ ...input, plaintext: new Uint8Array(0) })
    const itemDek = toUint8Copy(nodeRandomBytes(32))
    const dekIv = toUint8Copy(nodeRandomBytes(12))
    const itemIv = toUint8Copy(nodeRandomBytes(12))
    try {
      const dekCipher = createCipheriv("aes-256-gcm", input.householdKek, dekIv, { authTagLength: 16 })
      dekCipher.setAAD(ct.dekAad(input.itemId, input.origin, input.epoch))
      const wrappedDekBytes = Buffer.concat([dekCipher.update(itemDek), dekCipher.final()])
      const wrappedDek: ct.AesGcmParts = {
        ivHex: ct.bytesToHex(dekIv),
        ciphertextHex: ct.bytesToHex(wrappedDekBytes),
        authTagHex: ct.bytesToHex(dekCipher.getAuthTag()),
      }
      const itemCipher = createCipheriv("aes-256-gcm", itemDek, itemIv, { authTagLength: 16 })
      itemCipher.setAAD(ct.itemAad(input.itemId, input.origin, input.epoch))
      const sealedBytes = Buffer.concat([itemCipher.update(declassifyToAesGcmSeal(input.secret), "utf8"), itemCipher.final()])
      const sealedItem: ct.AesGcmParts = {
        ivHex: ct.bytesToHex(itemIv),
        ciphertextHex: ct.bytesToHex(sealedBytes),
        authTagHex: ct.bytesToHex(itemCipher.getAuthTag()),
      }
      return ct.buildSealedVaultCiphertext({ ...input, plaintext: new Uint8Array(0) }, wrappedDek, sealedItem)
    } finally {
      zeroize(itemDek)
    }
  })
}
