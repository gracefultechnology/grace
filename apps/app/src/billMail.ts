// spec/app/bills.md, "Story: See a bill that came by email, and say if it is mine"
import { detectDomainLookalike } from "@elizaos/os/browser/protection/domain-lookalike.mjs";
import type { BillEmail, SenderCheck } from "../gen/app__bills.ts";
import { billWritten } from "./billFacts.ts";
import { hostBaseDomain } from "./origin.ts";

export type EmailShown = {
  readonly ref: string;
  readonly from: string;
  readonly fromAddress: string;
  readonly subject: string;
  readonly body: string;
  readonly spam: boolean;
  readonly authentication?: string | null;
};

export const billMessagePattern = /\b(?:bill|invoice|statement|amount\s+due|payment\s+due|balance\s+due|pay\s+(?:your\s+)?bill)\b/iu;
const billReady = /\b(?:your|new|latest|current|monthly)\b.*\b(?:bill|statement|invoice)\b.*\b(?:ready|available|due|here|enclosed|online)\b/iu;
const paymentTaken = /\bpayment\s+(?:(?:was|has\s+been|is)\s+)?(?:received|confirmed|confirmation|complete|successful|processed|posted)\b|\bthank\s+you\s+for\s+your\s+payment\b|\breceived\s+your\s+payment\b|\breceipt\s+for\b|\bpaid\s+in\s+full\b/iu;
const takesItself = /\b(?:will\s+be|is\s+scheduled\s+to\s+be|is)\s+(?:paid|charged|withdrawn|debited|deducted)\s+automatically\b|\bautomatically\s+(?:paid|charged|withdrawn|debited|deducted)\b|\b(?:you(?:['’]re|\s+are)\s+)?enrolled\s+in\s+auto\s?-?pay\b|\bauto\s?-?pay\s+(?:is\s+on|is\s+scheduled|will\b)|\bautomatic\s+payment\s+(?:is\s+scheduled|of|will\b)/iu;
const anInvitation = /\b(?:if|when|once|unless|set\s+up|sign\s+up|enroll\s+(?:in|now|today)|turn\s+on|switch\s+to|want|try|save\s+time|not|never|isn['’]t)\b/iu;
const accountEnding = /\b(?:account|acct\.?|a\/c)(?:\s+(?:number|no\.?|ending(?:\s+(?:in|with))?|ends\s+(?:in|with)))*\s*[:#]?\s*((?:[*•.…xX#-]\s*)*\d(?:[\d*•xX-]| (?=[\d*•xX]))*)/giu;
const personalMail: ReadonlySet<string> = new Set(["gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com"]);

/** @throws {never} */
export function mailSite(address: string): string {
  const host = /^[^@\s<>]+@([a-z0-9.-]+\.[a-z]{2,})$/iu.exec(address.trim())?.[1];
  return host === undefined ? "" : hostBaseDomain(host);
}

function onlyAccount(text: string): string {
  const endings = new Set([...text.matchAll(accountEnding)].map((match) => match[1].replace(/\D/gu, "")).filter((digits) => digits.length >= 4).map((digits) => digits.slice(-4)));
  const [ending] = endings;
  return endings.size === 1 ? ending : "";
}

/** @throws {never} */
export function senderCheck(authentication: string | null | undefined, site: string): SenderCheck {
  if (!authentication || site === "") return "SenderNotChecked";
  const verdict = (name: string) => new RegExp(String.raw`\b${name}=([a-z]+)`, "iu").exec(authentication)?.[1]?.toLowerCase();
  const dmarc = verdict("dmarc");
  const named = /\bheader\.from=([a-z0-9.-]+)/iu.exec(authentication)?.[1];
  if (dmarc === "fail" || (named !== undefined && hostBaseDomain(named) !== site)) return "SenderFailed";
  if (dmarc === "pass") return "SenderPassed";
  const signed = [...authentication.matchAll(/\bdkim=pass\b[^;]*?\bheader\.[id]=@?([a-z0-9.-]+)/giu)].some((match) => hostBaseDomain(match[1]) === site);
  if (signed) return "SenderPassed";
  return verdict("dkim") === "fail" || verdict("spf") === "fail" ? "SenderFailed" : "SenderNotChecked";
}

function payeeOf(from: string, site: string): string {
  const name = from.replace(/<[^>]*>/gu, "").replace(/["“”]/gu, "").replace(/\s+/gu, " ").trim()
    .replace(/\s+(?:billing|e?bills?|statements?|payments?|customer\s+(?:care|service))$/iu, "");
  return name === "" || name.includes("@") ? site : name.slice(0, 60);
}

/** @throws {never} */
export function billEmailOf(shown: EmailShown, today: number, herSites: readonly string[]): BillEmail {
  const site = mailSite(shown.fromAddress);
  const text = `${shown.subject}\n${shown.body}`;
  const { amount, dueDay } = billWritten(text, today);
  const asked = amount.known || dueDay > 0;
  const isBill = site !== "" && !personalMail.has(site) && billMessagePattern.test(text) && (asked || billReady.test(shown.subject));
  const paysItself = text.split(/\r?\n|(?<=[.!])\s+/u).some((sentence) => takesItself.test(sentence) && !anInvitation.test(sentence));
  return {
    isBill,
    saysPaid: paymentTaken.test(shown.subject) || (!asked && paymentTaken.test(shown.body)),
    spam: shown.spam,
    sender: senderCheck(shown.authentication, site),
    lookalike: site !== "" && detectDomainLookalike(`https://${site}/`, herSites) !== null,
    mention: { ref: shown.ref, payee: payeeOf(shown.from, site), site, account: onlyAccount(text), dueDay, amount, paysItself },
  };
}
