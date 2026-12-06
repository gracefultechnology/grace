// spec/shared/vaultCrypto.md, "Story: Execute or veto 72-hour 2-of-2 Shamir Executor Vault Recovery"

import { validShamirShare, type ValidShamirShare } from "../gen/shared__vaultCrypto.ts"
import { sha256Hex, timingSafeEqualStrings } from "./sha256.ts"

export interface ShamirShare {
  readonly index: 1 | 2
  readonly bytes: Uint8Array
  readonly commitmentHex: string
}

const GF256_POLY = 0x11b

function gfMul(left: number, right: number): number {
  let a = left & 0xff
  let b = right & 0xff
  let product = 0
  for (let bit = 0; bit < 8; bit++) {
    if ((b & 1) !== 0) {
      product ^= a
    }
    const carry = a & 0x80
    a = (a << 1) & 0xff
    if (carry !== 0) {
      a ^= GF256_POLY & 0xff
    }
    b >>>= 1
  }
  return product
}

function gfPow(base: number, exponent: number): number {
  let result = 1
  let factor = base & 0xff
  let exp = exponent
  while (exp > 0) {
    if ((exp & 1) !== 0) {
      result = gfMul(result, factor)
    }
    factor = gfMul(factor, factor)
    exp >>>= 1
  }
  return result
}

function gfInv(value: number): number {
  if ((value & 0xff) === 0) {
    throw new Error("GF(256) division by zero")
  }
  return gfPow(value, 254)
}

function shareCommitment(index: 1 | 2, bytes: Uint8Array): string {
  const payload = new Uint8Array(bytes.byteLength + 1)
  try {
    payload[0] = index
    payload.set(bytes, 1)
    return sha256Hex(payload)
  } finally {
    zeroize(payload)
  }
}

/** @throws {never} */
export function zeroize(bytes: Uint8Array): void {
  bytes.fill(0)
}

/** @throws {never} */
export function verifyShamirShare(share: ShamirShare): ValidShamirShare | undefined {
  const commitmentVerified =
    (share.index === 1 || share.index === 2) &&
    share.bytes.byteLength > 0 &&
    timingSafeEqualStrings(shareCommitment(share.index, share.bytes), share.commitmentHex)
  const candidate = { index: share.index, byteLength: share.bytes.byteLength, commitmentVerified }
  return validShamirShare(candidate) ? candidate : undefined
}

/** @throws {never} */
export function isValidShamirShare(share: ShamirShare): boolean {
  return verifyShamirShare(share) !== undefined
}

/** @throws {Error} */
export function splitSecret2of2(
  secret: Uint8Array,
  randomBytes: (length: number) => Uint8Array,
): readonly [ShamirShare, ShamirShare] {
  if (secret.byteLength === 0) {
    throw new Error("Cannot split an empty secret")
  }
  const slope = randomBytes(secret.byteLength)
  if (slope.byteLength !== secret.byteLength) {
    zeroize(slope)
    throw new Error("Random source returned unexpected byte length")
  }
  const share1Bytes = new Uint8Array(secret.byteLength)
  const share2Bytes = new Uint8Array(secret.byteLength)
  try {
    for (let i = 0; i < secret.byteLength; i++) {
      const s = secret[i]
      const a = slope[i]
      share1Bytes[i] = s ^ gfMul(a, 1)
      share2Bytes[i] = s ^ gfMul(a, 2)
    }
    return [
      { index: 1, bytes: share1Bytes, commitmentHex: shareCommitment(1, share1Bytes) },
      { index: 2, bytes: share2Bytes, commitmentHex: shareCommitment(2, share2Bytes) },
    ] as const
  } finally {
    zeroize(slope)
  }
}

/** @throws {Error} */
export function combineShares2of2(shareA: ShamirShare, shareB: ShamirShare): Uint8Array {
  if (shareA.index === shareB.index) {
    throw new Error("Shamir 2-of-2 recovery requires two distinct share indices")
  }
  if (!isValidShamirShare(shareA) || !isValidShamirShare(shareB)) {
    throw new Error("Shamir share failed commitment verification")
  }
  if (shareA.bytes.byteLength !== shareB.bytes.byteLength) {
    throw new Error("Shamir shares must have identical length")
  }
  const x1 = shareA.index
  const x2 = shareB.index
  const denomInv = gfInv(x1 ^ x2)
  const lambda1 = gfMul(x2, denomInv)
  const lambda2 = gfMul(x1, denomInv)
  const recovered = new Uint8Array(shareA.bytes.byteLength)
  for (let i = 0; i < recovered.byteLength; i++) {
    recovered[i] = gfMul(shareA.bytes[i], lambda1) ^ gfMul(shareB.bytes[i], lambda2)
  }
  return recovered
}
