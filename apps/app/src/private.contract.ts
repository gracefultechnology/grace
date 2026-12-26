// spec/app/conversation.md, "Detected private content is removed before the conversation continues"
import { Arbitrary, Schema } from "effect";
import { contract } from "vibestack/testing";
import { isPrivateAt, withhold, type Leaving } from "./private.ts";

interface Outgoing extends Leaving { plain: string; secrets: [number, number][]; told: [number, number] }

const digit = (value: number) => Math.abs(Math.trunc(value)) % 10;
const pick = (values: number[], k: number, size: number) => digit(values[k] ?? k) * 11 % size;
const two = (value: number) => String(value).padStart(2, "0");

const cardNumber = (body: number[], gaps: string[], grouping: number[]) => {
  const sum = body.reduceRight((total, value, k) => {
    const twice = value * 2 > 9 ? value * 2 - 9 : value * 2;
    return total + ((body.length - 1 - k) % 2 === 0 ? twice : value);
  }, 0);
  const digits = [...body, (10 - (sum % 10)) % 10].join("");
  const first = gaps[0] ?? " ";
  const gapAt = (k: number) => (first === "" || first === "\n" || gaps[k] === "" || gaps[k] === "\n" ? first : gaps[k] ?? first);
  const cuts = grouping.map((_, k) => grouping.slice(0, k).reduce((sum, size) => sum + size, 0));
  return cuts.slice(1).reduce((card, at, k) => `${card}${gapAt(k)}${digits.slice(at, cuts[k + 2] ?? digits.length)}`, digits.slice(0, grouping[0]));
};

const dayGrid = (values: number[], separator: string) => {
  const days = Array.from({ length: 28 + pick(values, 0, 4) }, (_, k) => String(k + 1));
  const offset = pick(values, 1, 7);
  return Array.from({ length: Math.ceil((days.length + offset) / 7) }, (_, row) =>
    days.slice(Math.max(0, row * 7 - offset), row * 7 + 7 - offset).join(separator)).join("\n");
};

const date = (values: number[], k: number) => `2026-${two(1 + pick(values, k, 12))}-${two(1 + pick(values, k + 1, 28))}`;
const amount = (values: number[], k: number) => `${10 + pick(values, k, 9) * 97}.${two(pick(values, k + 1, 100))}`;
const dialled = (values: number[]) => `${2 + pick(values, 0, 8)}${Array.from({ length: 9 }, (_, k) => digit(values[k + 1] ?? k)).join("")}`;
const phone = (values: number[], k: number) => `${200 + pick(values, k, 8) * 97}-${555 + pick(values, k + 1, 9)}-${1000 + pick(values, k + 2, 9) * 997}`;

const told = [
  "My password for Chase is #Buddy1943!", "my password is #sunshine", "our wifi password's #tulips", "my pin is #four eight two one", "my passcode for the bank is #four eight two one",
  "my social is #123456789", "my social security number is #123.45.6789", "my social is #one two three four five six seven eight nine", "my Medicare number is #1EG4-TE5-MK73",
  "my bank account is #000123456789", "my savings account at Chase is #1234567890", "my driver's license is #D1234567", "my mother's maiden name is #Kowalski",
  "the three digits on the back are #482", "the numbers on the back of my card are #four eight two", "my password is #b u d d y", "my password is #capital B u d d y one nine",
  "my password is #Buddy 1943", "my password is #blue horse 42", "my password is #Red Dog 1943", "my mother's maiden name is #Van Dyke",
];
const talk = [
  "My password is not working", "I forgot my password", "My password for Chase is wrong", "My password is the same as before", "Where is my password for Netflix", "My bank account is overdrawn",
  "My driver's license is expired", "Your mother's maiden name is required", "My back is bad and I am 82", "Call 415-555-0123 at two thirty", "The total is $1,115.10", "Spell cat, C A T",
  "My password is getting rejected", "My password is coming up wrong", "My password is getting old", "My password is apparently wrong", "My password is suddenly not working", "My password is almost expired",
  "My wedding pin is gold", "Buy one, two, or three",
];

const plainKinds = {
  talk: (values: number[]) => talk[pick(values, 0, talk.length)],
  grid: dayGrid,
  range: (values: number[]) => `${date(values, 0)} ${1 + pick(values, 2, 12)}.${two(pick(values, 3, 4) * 15)} - ${date(values, 4)} ${1 + pick(values, 6, 12)}.30`,
  amounts: (values: number[]) => [0, 2, 4, 6].map((k) => amount(values, k)).join("\t"),
  statement: (values: number[]) => `${date(values, 0)} ${amount(values, 2)} ${amount(values, 4)}`,
  phones: (values: number[]) => `${phone(values, 0)} ${phone(values, 3)}`,
  years: (values: number[], separator: string) => Array.from({ length: 4 }, (_, k) => String(1990 + pick(values, 0, 9) * 4 + k)).join(separator),
  answers: (values: number[], separator: string) => Array.from({ length: 20 }, (_, k) => String(1 + pick(values, k, 5))).join(separator),
  fraction: (values: number[]) => `0.${Array.from({ length: 16 }, (_, k) => digit(values[k] ?? k)).join("")}`,
  call: (values: number[]) => `Call ${dialled(values)} to verify your account`,
  texted: (values: number[]) => `We texted a code to ${dialled(values)}`,
  callback: (values: number[]) => `Please enter ${dialled(values)} as the callback number`,
  office: (values: number[]) => `Social Security office at ${1200 + pick(values, 0, 9)} Main`,
  officePhone: (values: number[]) => `Call 1${dialled(values)} about my Social Security`,
  benefit: (values: number[]) => `Ask why my Social Security check is ${1450 + pick(values, 0, 9)}`,
  worker: (values: number[]) => `My social worker is on case 20${dialled(values)}`,
  meeting: (values: number[]) => `Meeting ID ${phone(values, 0).replaceAll("-", " ")}\nPasscode garden\nAmount: ${amount(values, 3).split(".")[0]}`,
};

const placements = {
  before: (cue: string) => `${cue} is #`,
  after: (cue: string) => `ok # is your ${cue}`,
  colon: (cue: string) => `ok use this ${cue} to finish signing in: #`,
  below: (cue: string) => `ok your ${cue} is below.\n\n#\n`,
  verb: () => "ok enter # to continue",
  earlier: (cue: string) => `ok they sent me a ${cue}. It's #.`,
  bold: (cue: string) => `ok your ${cue} is **#**`,
  list: (cue: string) => `ok your backup ${cue}\n1. #\n2. #\n`,
  row: (cue: string) => `ok backup ${cue}: # # #`,
  spaced: (cue: string) => `ok your ${cue} is #.`,
  far: (cue: string) => `ok the ${cue} they sent to my phone this morning is #.`,
  next: (cue: string) => `ok I asked for a ${cue}.\n# is the one.`,
  entered: (cue: string) => `ok the ${cue} you need to enter is #`,
  copula: (cue: string) => `ok il tuo ${cue} \u00e8 # per la carta`,
  es: (cue: string) => `ok su ${cue} es # y vence pronto`,
  promo: (cue: string) => `ok use promo ${cue} # at checkout`,
  product: () => "ok the product key is #",
  tenths: (cue: string) => `ok ${cue} #.2 minutes`,
  social: () => "ok my social is #.",
  socialSecurity: () => "ok social security #.",
  socialAfter: () => "ok # is my social.",
};

const socialNumbers = {
  six: (digits: string) => digits,
  four: (digits: string) => `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`,
  seven: (digits: string) => [...digits].join(" "),
  ten: (digits: string) => `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`,
  lettered: (digits: string) => digits,
};

const groupings = { "4-4-4-4": [4, 4, 4, 4], "4-6-5": [4, 6, 5], "8-8": [8, 8], "8-4-4": [8, 4, 4], "5-5-6": [5, 5, 6], "3-4-4-5": [3, 4, 4, 5] };

const printed = (grouping: keyof typeof groupings) => grouping === "4-4-4-4" || grouping === "4-6-5";

const codes = {
  six: (code: number[]) => Array.from({ length: 6 }, (_, k) => digit(code[k] ?? k)),
  four: (code: number[]) => [3 + digit(code[0] ?? 0) % 7, ...Array.from({ length: 3 }, (_, k) => digit(code[k + 1] ?? k))],
  seven: (code: number[]) => Array.from({ length: 7 }, (_, k) => digit(code[k] ?? k)),
  ten: (code: number[]) => Array.from({ length: 10 }, (_, k) => digit(code[k] ?? k)),
  lettered: (code: number[]) => Array.from({ length: 6 }, (_, k) => (k % 3 === 1 ? "ABCDEFGHJK"[digit(code[k] ?? k)] : digit(code[k] ?? k))),
};

const fold = (text: string) => text.replace(/[A-Z]/g, (c) => c.toLowerCase());

const outgoing = Arbitrary.schema(
  Schema.Struct({
    before: Schema.String,
    passwords: Schema.Array(Schema.String),
    after: Schema.String,
    body: Schema.Array(Schema.Int),
    gaps: Schema.Array(Schema.Literals(["", " ", "-", "  ", ".", " - ", "/", "    ", "\u00a0", "\n", "\u200b", "x"])),
    named: Schema.Literals(["", "card ", "Visa ", " is my card"]),
    extra: Schema.Literals(["", " 12 27", " 12 2027 123", ",123", "/12/27", " 415 555 0123", " next"]),
    cue: Schema.Literals(["code", "PIN", "otp", "Passcode", "verification codes:", "codice"]),
    placement: Schema.Literals(["before", "after", "colon", "below", "verb", "earlier", "bold", "list", "row", "spaced", "far", "next", "entered", "copula", "es", "promo", "product", "tenths", "social", "socialSecurity", "socialAfter"]),
    grouping: Schema.Literals(["4-4-4-4", "4-6-5", "8-8", "8-4-4", "5-5-6", "3-4-4-5"]),
    form: Schema.Literals(["six", "four", "seven", "ten", "lettered"]),
    code: Schema.Array(Schema.Int),
    kind: Schema.Literals(["grid", "range", "amounts", "statement", "phones", "years", "answers", "fraction", "call", "texted", "callback", "meeting", "talk", "office", "officePhone", "benefit", "worker"]),
    gap: Schema.Literals([" ", "\t", "\n", "  "]),
    numbers: Schema.Array(Schema.Int),
    saying: Schema.Literals(told),
  }),
).pipe(
  Arbitrary.map(({ before, passwords, after, body, gaps, named, extra, cue, placement, grouping, form, code, kind, gap, numbers, saying }): Outgoing => {
    const shape = extra === " next" && named !== " is my card" && !printed(grouping) ? "4-4-4-4" : grouping;
    const isolated = named === "" && !printed(shape);
    const card = cardNumber(Array.from({ length: groupings[shape].reduce((sum, size) => sum + size, -1) }, (_, k) => (k === 0 ? 3 + digit(body[0] ?? 1) % 4 : digit(body[k] ?? k))), isolated || gaps.includes("x") ? gaps.slice(0, 1) : [...gaps], groupings[shape]);
    const asksSocial = placement === "social" || placement === "socialSecurity" || placement === "socialAfter";
    const kept = asksSocial ? placement : form === "lettered" || (form === "four" && placement === "tenths") ? "before" : (form === "four" || form === "ten") && placement === "verb" ? "entered" : placement;
    const secret = asksSocial
      ? socialNumbers[placement === "socialAfter" ? "six" : form](Array.from({ length: 9 }, (_, k) => digit(code[k] ?? k)).join(""))
      : codes[form]([...code]).join(kept === "spaced" ? " " : "");
    const plain = plainKinds[kind]([...numbers], gap);
    const head = [`${plain}.`, "ok", before, ...passwords, ...passwords.map((word) => word.toUpperCase()), "ok", named === " is my card" ? "" : named].join(" ");
    const parts = [card, named === " is my card" ? named : "", ...(extra === " next" ? [" ", card] : [extra]), " ", ...placements[kept](cue).split("#").flatMap((part, k) => (k === 0 ? [part] : [secret, part])), ` ${after}`];
    const starts = parts.map((_, k) => head.length + parts.slice(0, k).join("").length);
    const [lead, said] = saying.split("#");
    const spoken = `${head}${parts.join("")}\n${lead}`;
    return {
      text: spoken + said,
      told: [spoken.length, spoken.length + said.length],
      passwords: [...passwords],
      plain,
      secrets: parts.flatMap((part, k): [number, number][] => (part === card || part === secret ? [[starts[k], starts[k] + part.length]] : [])),
    };
  }),
);

export const withheld = contract({
  input: outgoing,
  run: ({ text, passwords }: Outgoing) => withhold({ text, passwords }),
  deterministic: true,
  invariant: ({ text, passwords, plain, secrets, told: [from, to] }, out) =>
    out.length === text.length
    && !/[0-9A-Za-z]/.test(out.slice(from, to))
    && secrets.every(([from, to]) => !/[0-9A-Z]/.test(out.slice(from, to)))
    && Array.from({ length: text.length }, (_, k) => !isPrivateAt(text, passwords, k) || out[k] === "*").every(Boolean)
    && passwords.every((word) => word.length < 4 || word.includes("*") || !fold(out).includes(fold(word)))
    && (passwords.some((word) => word.length >= 4 && text.slice(0, plain.length + word.length).toLowerCase().includes(word.toLowerCase())) || out.startsWith(plain))
    && withhold({ text: out, passwords }) === out,
});
