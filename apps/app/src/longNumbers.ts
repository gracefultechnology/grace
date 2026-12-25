// spec/app/localPii.md, "Story: Enable or disable local PII redaction and load or unload its model"; spec/app/files.md, "Words about her health stay on the tablet, and a picture goes only to a Grace who can see pictures"
import { monthName } from "./billFacts.ts";

const year = String.raw`(?:19|20)\d{2}`;
const whole = String.raw`(?!\d|[-./]\d)`;
const date = String.raw`(?:(?:0?[1-9]|1[0-2])(?:-(?:0?[1-9]|[12]\d|3[01])-|/(?:0?[1-9]|[12]\d|3[01])/|\.(?:0?[1-9]|[12]\d|3[01])\.)(?:${year}|\d{2})|${year}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])|\d{1,2}/\d{1,2}|${year}[-–]${year}|\d{1,2} ${monthName} ${year})${whole}`;
const dateInWords = String.raw`\b${monthName}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+${year})?(?!\d)`;
const smallAmount = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d{1,3}\.\d{2})${whole}`;
const amount = String.raw`(?:${smallAmount}|\d+\.\d{2}${whole})`;
const area = String.raw`[2-9]\d{2}`;
const phone = String.raw`(?:1[-. ])?(?:\(${area}\) ?|${area}[-.])${area}[-.]\d{4}${whole}`;
const spacedPhone = String.raw`(?:1 )?${area} ${area} \d{4}(?!\d| \d|[-./]\d)`;
const tollFree = String.raw`1[-. ]\d{3}[-. ]\d{3}[-. ]\d{4}${whole}`;

const groups = (stops: string) =>
  String.raw`(?:(?!\s+(?:${stops})|(?<=(?:\d[-. ]?){4})\s+${phone})(?:-[a-z]*\d[a-z\d]*|(?:\s*[-–‑]\s*|\.|\s+)\d+[a-z]?(?![a-z\d]|[,/]\d)))*`;
const labelled = new RegExp(String.raw`\b((?:account|acct|a/c|member|policy|customer|invoice|loan|routing|meter|contract|claim|card)\b(?:\s*(?:numbers?|num|nbr|no\.?|id|#)\s*(?:is|was|[:#=-])*\s*|\s*(?:is\b|[:#=])*\s*(?!${date}|${amount}|${tollFree})))((?:[a-z]{1,6}-?)?\d[a-z\d]*${groups(`${date}|${smallAmount}`)})`, "giu");
const anyNumber = new RegExp(String.raw`(\$\s?\d[\d,]*(?:\.\d+)?|${dateInWords}|(?<!\d)(?:${date}|${amount}|${phone}|${spacedPhone}))|\d+${groups(`${date}|${amount}`)}`, "giu");

const digitsIn = (number: string) => number.replace(/\D/gu, "").length;
const lastFour = (number: string) => "…" + number.replace(/[^a-z\d]/giu, "").slice(-4);

/** @throws {never} */
export function withoutLongNumbers(text: string): string {
  return text.replace(labelled, (all, label: string, number: string) => digitsIn(number) < 4 ? all : label + lastFour(number))
    .replace(anyNumber, (number, kept: string | undefined) => kept !== undefined || digitsIn(number) < 8 ? number : lastFour(number));
}
