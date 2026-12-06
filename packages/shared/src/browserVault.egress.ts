// spec/shared/vaultCrypto.md, "Plaintext secrets stay strictly inside SecretVaultItem and never leak to public state or unauthorized roles"

import { declassifyToAesGcmSeal, type SecretVaultItem } from "../gen/shared__vaultCrypto.ts"
import * as ct from "./cryptoTypes.ts"
import { zeroize } from "./shamir.ts"

const TAG_BYTES = 16

function splitCiphertextParts(iv: Uint8Array, combined: ArrayBuffer): ct.AesGcmParts {
  const bytes = new Uint8Array(combined)
  const splitAt = bytes.byteLength - TAG_BYTES
  return {
    ivHex: ct.bytesToHex(iv),
    ciphertextHex: ct.bytesToHex(bytes.subarray(0, splitAt)),
    authTagHex: ct.bytesToHex(bytes.subarray(splitAt)),
  }
}

export async function sealBrowserVaultSecret(input: {
  readonly itemId: string
  readonly origin: string
  readonly epoch: number
  readonly secret: SecretVaultItem
  readonly householdKek: Uint8Array
}): Promise<ct.SealedVaultCiphertext> {
  if (typeof globalThis.crypto === "undefined") {
    throw new Error("WebCrypto is unavailable in this runtime")
  }
  const api = globalThis.crypto
  ct.assertSealScope({ ...input, plaintext: new Uint8Array(0) })
  const itemDekBytes = new Uint8Array(32)
  const dekIv = new Uint8Array(12)
  const itemIv = new Uint8Array(12)
  api.getRandomValues(itemDekBytes)
  api.getRandomValues(dekIv)
  api.getRandomValues(itemIv)
  try {
    const [kekKey, dekKey] = await Promise.all([
      api.subtle.importKey("raw", ct.toArrayBuffer(input.householdKek), { name: "AES-GCM" }, false, ["encrypt"]),
      api.subtle.importKey("raw", ct.toArrayBuffer(itemDekBytes), { name: "AES-GCM" }, false, ["encrypt"]),
    ])
    const [wrappedBuf, sealedBuf] = await Promise.all([
      api.subtle.encrypt(
        { name: "AES-GCM", iv: ct.toArrayBuffer(dekIv), additionalData: ct.toArrayBuffer(ct.dekAad(input.itemId, input.origin, input.epoch)), tagLength: TAG_BYTES * 8 },
        kekKey,
        ct.toArrayBuffer(itemDekBytes),
      ),
      api.subtle.encrypt(
        { name: "AES-GCM", iv: ct.toArrayBuffer(itemIv), additionalData: ct.toArrayBuffer(ct.itemAad(input.itemId, input.origin, input.epoch)), tagLength: TAG_BYTES * 8 },
        dekKey,
        new TextEncoder().encode(declassifyToAesGcmSeal(input.secret)),
      ),
    ])
    return ct.buildSealedVaultCiphertext(
      { ...input, plaintext: new Uint8Array(0) },
      splitCiphertextParts(dekIv, wrappedBuf),
      splitCiphertextParts(itemIv, sealedBuf),
    )
  } finally {
    zeroize(itemDekBytes)
  }
}
