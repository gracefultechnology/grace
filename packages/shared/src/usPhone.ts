// spec/concierge/homeServices.md, "Trusted Pros are asked before Google Places, at most three businesses per job, from the shared line without the address"
const US_PHONE_E164 = /^\+1[2-9]\d{2}[2-9]\d{6}$/;

/** @throws {never} */
export function isUsPhoneNumber(value: string): boolean {
  return US_PHONE_E164.test(value);
}

/** @throws {never} */
export function usPhoneNumberFrom(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  const e164 = `+1${national}`;
  return national.length === 10 && isUsPhoneNumber(e164) ? e164 : undefined;
}
