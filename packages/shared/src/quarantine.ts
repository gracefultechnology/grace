// spec/shared/documentVault.md, "Quarantined secret documents are never indexed and only verified documents enter agent retrieval"

export type SecretLeakKind =
  | "password_sheet"
  | "pin_code"
  | "payment_card_pan"
  | "card_cvv"
  | "ssn"
  | "recovery_seed"
  | "api_token"

export interface SecretScanResult {
  readonly secretDetected: boolean
  readonly matchedKinds: readonly SecretLeakKind[]
}

const PASSWORD_SHEET_PATTERNS: readonly RegExp[] = [
  /\b(?:password|passcode|passphrase|passwd|pwd|master\s+key|login\s+secret)\s*[:=#-]\s*\S{3,}/i,
  /(?:^|\n)\s*(?:my\s+)?passwords?\s*(?:sheet|list|book)\b/i,
]

const PIN_CODE_PATTERNS: readonly RegExp[] = [
  /\b(?:atm|bank|card|debit|credit|vault|unlock|security|voice(?:mail)?)\s+pin\b[\s:#=-]*\d{4,8}\b/i,
  /\bpin(?:\s+code|\s+number)?\s*[:=#-]\s*\d{4,8}\b/i,
]

const CARD_CVV_PATTERNS: readonly RegExp[] = [
  /\b(?:cvv2?|cvc2?|cid|csc|card\s+security\s+code)\s*[:=#-]?\s*\d{3,4}\b/i,
]

const SSN_HYPHEN_PATTERN = /\b(?!000|666|9\d\d)(\d{3})-(?!00)(\d{2})-(?!0000)(\d{4})\b/
const SSN_LABELED_PATTERN = /\b(?:ssn|social\s+security(?:\s+number)?)\s*[:=#-]?\s*\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/i

const RECOVERY_SEED_PATTERNS: readonly RegExp[] = [
  /\b(?:seed\s+phrase|recovery\s+phrase|mnemonic(?:\s+phrase)?|backup\s+words|shamir\s+share)\b/i,
  /\b1\.\s*[a-z]{3,12}\b[\s\S]{0,400}\b12\.\s*[a-z]{3,12}\b/i,
]

const API_TOKEN_PATTERNS: readonly RegExp[] = [
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:api[_\s-]?key|access[_\s-]?token|secret[_\s-]?key|bearer)\s*[:=]\s*[A-Za-z0-9._~+/=-]{16,}/i,
]

const DIGIT_GROUP_RUN_PATTERN = /\d+(?:[ -]+\d+)*/g

function isPaymentCardBinPrefix(digits: string): boolean {
  const first = digits.charCodeAt(0)
  if (first >= 51 && first <= 54) {
    return true
  }
  if (first === 50 && digits.length >= 4) {
    const bin4 = Number.parseInt(digits.slice(0, 4), 10)
    return bin4 >= 2221 && bin4 <= 2720
  }
  return false
}

/** @throws {never} */
export function isLuhnValid(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) {
    return false
  }
  let sum = 0
  let doubleDigit = false
  let nonZero = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48
    if (digit < 0 || digit > 9) {
      return false
    }
    if (digit !== 0) {
      nonZero = true
    }
    if (doubleDigit) {
      digit *= 2
      if (digit > 9) {
        digit -= 9
      }
    }
    sum += digit
    doubleDigit = !doubleDigit
  }
  return nonZero && sum % 10 === 0
}

function hasPaymentCardPan(text: string): boolean {
  DIGIT_GROUP_RUN_PATTERN.lastIndex = 0
  let match = DIGIT_GROUP_RUN_PATTERN.exec(text)
  while (match !== null) {
    const tokens = match[0].split(/[ -]+/)
    for (let start = 0; start < tokens.length; start++) {
      const firstChar = tokens[start].charCodeAt(0)
      if (!(firstChar >= 50 && firstChar <= 54)) {
        continue
      }
      let digits = ""
      for (let end = start; end < tokens.length; end++) {
        digits += tokens[end]
        if (digits.length > 19) {
          break
        }
        if (digits.length >= 13 && isPaymentCardBinPrefix(digits) && isLuhnValid(digits)) {
          return true
        }
      }
    }
    match = DIGIT_GROUP_RUN_PATTERN.exec(text)
  }
  return false
}

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text))
}

/** @throws {never} */
export function scanForLeakedSecrets(text: string): SecretScanResult {
  const matchedKinds: SecretLeakKind[] = []
  if (matchesAny(text, PASSWORD_SHEET_PATTERNS)) matchedKinds.push("password_sheet")
  if (matchesAny(text, PIN_CODE_PATTERNS)) matchedKinds.push("pin_code")
  if (hasPaymentCardPan(text)) matchedKinds.push("payment_card_pan")
  if (matchesAny(text, CARD_CVV_PATTERNS)) matchedKinds.push("card_cvv")
  if (SSN_HYPHEN_PATTERN.test(text) || SSN_LABELED_PATTERN.test(text)) matchedKinds.push("ssn")
  if (matchesAny(text, RECOVERY_SEED_PATTERNS)) matchedKinds.push("recovery_seed")
  if (matchesAny(text, API_TOKEN_PATTERNS)) matchedKinds.push("api_token")
  return {
    secretDetected: matchedKinds.length > 0,
    matchedKinds,
  }
}
