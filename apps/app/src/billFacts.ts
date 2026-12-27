// spec/app/files.md, "Story: Look at my photos and have my papers read to me"; spec/app/billKind.md, "Story: Read a bill and judge a payment against it"; spec/app/prep.md, "Current bill facts distinguish payment choices, no payment due and an existing payment"
import { anotherDueDay, nothingDue, owed, payable, payChoices, reviewMatch, underWay, type Balance, type BillFacts, type ReviewMatch, type ReviewShown } from "../gen/app__billKind.ts";
import { billUnderWay, type BillField, type Prep } from "../gen/app__prep.ts";
import type { Gist, PageReading } from "../gen/app__files.ts";
import type { Proposal } from "../gen/app__task.ts";
import { finalPaymentButtons, shownBillTargets } from "./billPage.ts";
import type { LinkObservation } from "./nativePage.schema.ts";
import { civilOf, dayNumber, monthLength } from "./schedule.ts";

type PageElement = LinkObservation["result"]["elements"][number];

export type BillReading = {
  readonly asksForPassword: boolean;
  readonly shown: boolean;
  readonly whole: boolean;
  readonly facts: BillFacts;
};

const unread: Balance = { known: false, amount: 0 };
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const monthName = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
export const dateWords = String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/(?:\d{4}|\d{2})|\d{1,2}/\d{1,2}|(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?${monthName}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?`;
export const moneyWords = String.raw`\$\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?(?![\d.,]*\d)`;
const labelled = (label: string) => new RegExp(String.raw`(?<![\p{L}\d])(?:${label})(?:\s+(?:is|of))?\s*[:,]?\s*(${moneyWords})`, "giu");
const statementBalance = labelled(String.raw`(?<!\b(?:previous|prior|past)\s+)(?:new|(?:last\s+)?statement)\s+balance(?:\s+due)?`);
const amountDue = labelled(String.raw`(?<!(?:minimum|past|overdue)\s+)(?:(?:total|current|new)\s+)?amount\s+due|(?:total\s+)?balance\s+due|total\s+due|your\s+bill`);
const minimumDue = labelled(String.raw`minimum(?:\s+(?:payment|amount))?(?:\s+due)?`);
const currentBalance = labelled(String.raw`current\s+balance`);
const paymentFee = labelled(String.raw`(?<!\b(?:late|returned|missed|declined|rejected|failed|past|overdraft|annual|membership)[\s-]+(?:payment\s+)?)(?:(?:online|convenience|service|processing|transaction|payment|card|express|expedited|handling)\s+){0,2}(?:fee|surcharge)`);
const noFee = /\bno\s+(?:(?:convenience|service|processing|transaction|payment|extra|additional)\s+)?fees?\b(?!\s+(?:if|when|unless|until))/iu;
const dueDate = new RegExp(String.raw`(?<!past\s)\b(?:due\s+date|due\s+(?:on|by)|payment\s+due|due)\s*:?\s*(${dateWords})(?!\d)`, "giu");
const amountDueBy = new RegExp(String.raw`(?:due|pay)\s*:?\s*${moneyWords}\s+(?:is\s+due\s+)?(?:by|on)\s+(${dateWords})(?!\d)`, "giu");
const uncertain = /\b(?:if|when|once|unless|until|not|no(?![.:]?\s*#?\s*(?:[a-z]{1,4}-?)?\d)|never|isn['’]t|aren['’]t|will\s+be|can\s+be|to\s+be|last|previous|cancell?ed)\b/iu;
const setFor = String.raw`(?:scheduled|pending)\s+(?:for|on)\b`;
const weekday = String.raw`(?:mon|tues|wednes|thurs|fri|satur|sun)day\b(?=\W*$|\s+(?:at|from|by)\b)`;
const scheduledPayment = new RegExp(String.raw`\bscheduled\s+payments?\b.*(?:${moneyWords}|${dateWords})|\bpayment\b.*\b${setFor}\s*:?\s*(?:${dateWords}|today\b|tomorrow\b|${weekday})|\bpayment\b.*\bof\s+${moneyWords}.*\b${setFor}|\b[1-9]\d*\s+(?:scheduled|pending)\s+payments?\b|\bpending\s+payments?\b.*${moneyWords}`, "iu");
const automatic = /^(?:(?:your\s+)?(?:auto\s?-?pay(?:ments?)?|automatic\s+payments?)\s*(?::|is|are)?\s*(?:currently\s+|now\s+)?(?:on|enrolled|active|enabled)|you(?:['’]re|\s+are)\s+(?:currently\s+|now\s+)?enrolled\s+in\s+(?:auto\s?-?pay|automatic\s+payments?))[.!]?$/iu;
const nothing = /\bno\s+(?:minimum\s+)?(?:payment|balance|amount)\s+(?:is\s+)?(?:currently\s+)?(?:due|required)\b(?!\s+(?:until|if|unless))|\bnothing\s+(?:is\s+)?due\b/iu;
const offersAccount = /\b(?:pay\s+from|from\s+account|payment\s+(?:account|method)|checking|savings)\b/iu;
const notAnAccount = /^(?:--|(?:select|choose|add)\b|(?:new|other)(?:\s+(?:(?:bank|checking|savings|credit|debit|payment)\s+)*(?:account|bank|card|method)\b|$))/iu;

const oneLine = (text: string) => text.replace(/\s+/gu, " ").trim();
const wordsOf = (element: PageElement) => oneLine(element.label ?? element.title ?? "");

export function centsOf(text: string): number {
  const shown = /^\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?$/u.exec(text.trim());
  return shown ? Number(shown[1].replaceAll(",", "")) * 100 + Number(shown[2] ?? "0") : -1;
}

function dayIn(year: number, month: number, day: number): number {
  return year >= 1970 && month >= 0 && month < 12 && day >= 1 && day <= monthLength(year, month) ? dayNumber(year, month, day) : 0;
}

export function dayWritten(text: string, today: number): number {
  const words = oneLine(text).toLowerCase();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(words);
  if (iso) return dayIn(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const slashed = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/u.exec(words);
  const named = /^(?:[a-z]+\.?,?\s+)?([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/u.exec(words);
  const month = slashed ? Number(slashed[1]) - 1 : named ? months.indexOf(named[1]) : -1;
  const day = Number(slashed?.[2] ?? named?.[2] ?? "0");
  const written = slashed?.[3] ?? named?.[3];
  if (written !== undefined) return dayIn(Number(written) + (written.length === 2 ? 2000 : 0), month, day);
  const { year } = civilOf(today);
  return [year - 1, year, year + 1].map((near) => dayIn(near, month, day)).filter((near) => near > 0)
    .reduce((nearest, near) => nearest === 0 || Math.abs(near - today) < Math.abs(nearest - today) ? near : nearest, 0);
}

const moneyAnywhere = new RegExp(moneyWords, "gu");
const dateAnywhere = new RegExp(String.raw`(?<![\d/-])(?:${dateWords})(?!\d)`, "giu");

function onlyWritten(text: string, labels: readonly RegExp[]): string[] {
  const written = [...new Set(labels.flatMap((label) => [...text.matchAll(label)].map((match) => match[1])))];
  return written.length === 1 ? written : [];
}

// spec/app/files.md, "What a paper asks of her shows only when every amount and date in it is on the page Grace read"
/** @throws {never} */
export function paperAsks(file: string, page: number, words: string): { reading: PageReading; gist: Gist } {
  const text = oneLine(words);
  const all = (pattern: RegExp) => [...text.matchAll(pattern)].map(([found]) => found);
  const owing = onlyWritten(text, [statementBalance, amountDue]);
  const settled = nothing.test(text) || (owing.length > 0 && owing.every((amount) => centsOf(amount) === 0));
  return {
    reading: { file, page, amounts: all(moneyAnywhere), dates: all(dateAnywhere), quarantined: false },
    gist: { file, amounts: settled ? [] : owing, dates: settled ? [] : onlyWritten(text, [dueDate]) },
  };
}

function linesOf({ result }: LinkObservation) {
  const cards = (result.structuredRegions?.cards ?? []).flatMap((card) => [card.heading ?? "", ...card.textLines ?? []]);
  const controls = result.elements.map(wordsOf).filter((words) => words !== "");
  const lines = [...(result.text ?? "").split(/\r?\n/u), ...cards].map(oneLine).filter((line) => line !== "");
  return { lines: [...lines, ...controls], statements: lines.filter((line) => !controls.includes(line)) };
}

function onlyAmount(text: string, label: RegExp): Balance {
  const found = new Set([...text.matchAll(label)].map((match) => centsOf(match[1])).filter((cents) => cents >= 0));
  const [amount] = found;
  return found.size === 1 ? { known: true, amount } : unread;
}

// spec/app/bills.md, "An email is only read, never obeyed: what it says cannot choose where, whom or how much she pays"
/** @throws {never} */
export function billWritten(text: string, today: number): { readonly amount: Balance; readonly dueDay: number } {
  const amounts = new Set([amountDue, statementBalance].flatMap((label) => [...text.matchAll(label)].map((match) => centsOf(match[1]))).filter((cents) => cents >= 0));
  const days = new Set([dueDate, amountDueBy].flatMap((label) => [...text.matchAll(label)].map((match) => dayWritten(match[1], today))).filter((day) => day > 0));
  const [amount] = amounts;
  const [dueDay] = days;
  return { amount: amounts.size === 1 ? { known: true, amount } : unread, dueDay: days.size === 1 ? dueDay : 0 };
}

function accountsOffered(elements: readonly PageElement[]): string[] {
  const names = elements.filter((element) => element.disabled !== true).flatMap((element) => {
    if (element.tag === "select") return offersAccount.test(wordsOf(element))
      ? (element.options ?? []).filter((option) => !option.disabled).map((option) => oneLine(option.label ?? "")) : [];
    return element.type === "radio" && offersAccount.test(`${wordsOf(element)} ${element.group ?? ""}`) ? [wordsOf(element)] : [];
  });
  return [...new Set(names.filter((name) => name !== "" && !notAnAccount.test(name))
    .map((name) => name.replace(/\d(?:[ -]?\d){4,}/gu, (digits) => `…${digits.replace(/\D/gu, "").slice(-4)}`)))];
}

/** @throws {never} */
export function readBill(observation: LinkObservation, today: number, earlier: BillFacts | undefined): BillReading {
  const { elements, title } = observation.result;
  const { lines, statements } = linesOf(observation);
  const text = lines.join("\n");
  const asksForPassword = elements.some((element) => element.disabled !== true && (element.sensitive === "password" || element.type === "password"));
  const statement = onlyAmount(text, statementBalance);
  const days = new Set([...text.matchAll(dueDate)].map((match) => dayWritten(match[1], today)).filter((day) => day > 0));
  const [dueDay] = days;
  const scheduled = lines.some((line) => scheduledPayment.test(line) && !uncertain.test(line));
  const paysItself = statements.some((line) => line.split(/(?<=[.!])\s+/u).some((sentence) => automatic.test(sentence)));
  const targets = shownBillTargets(observation);
  const fee = onlyAmount(text, paymentFee);
  const now: BillFacts = {
    statement: statement.known ? statement : onlyAmount(text, amountDue),
    minimum: onlyAmount(text, minimumDue),
    current: onlyAmount(text, currentBalance),
    fee: !fee.known && noFee.test(text) ? { known: true, amount: 0 } : fee,
    dueDay: days.size === 1 ? dueDay : 0,
    currency: "USD",
    scheduled: scheduled || paysItself,
    nothingDue: lines.some((line) => nothing.test(line)),
    paymentAllowed: targets.has("PayCard") || targets.has("AmountChoice") || targets.has("SubmitPayment") || targets.has("PayFrom"),
    funding: accountsOffered(elements),
  };
  const history = /\b(?:history|past(?![\s-]+due)|previous)\b/iu.test(title ?? "");
  const shown = !asksForPassword && !history && (now.statement.known || now.minimum.known || now.current.known || now.scheduled || now.nothingDue);
  const facts = shown && earlier !== undefined ? joined(earlier, now) : now;
  return {
    asksForPassword, shown, facts,
    whole: shown && (underWay(facts) || nothingDue(facts) || (payable(facts) && (owed(facts.statement) || owed(facts.minimum)))),
  };
}

function joined(earlier: BillFacts, now: BillFacts): BillFacts {
  const differs = (before: Balance, after: Balance) => before.known && after.known && before.amount !== after.amount;
  if (anotherDueDay(earlier.dueDay, now.dueDay) || differs(earlier.statement, now.statement) || differs(earlier.minimum, now.minimum) || differs(earlier.current, now.current)) return now;
  const kept = (before: Balance, after: Balance) => after.known ? after : before;
  return {
    ...now,
    statement: kept(earlier.statement, now.statement), minimum: now.nothingDue ? now.minimum : kept(earlier.minimum, now.minimum),
    current: kept(earlier.current, now.current), fee: kept(earlier.fee, now.fee),
    dueDay: now.dueDay || earlier.dueDay, scheduled: now.scheduled || earlier.scheduled,
    paymentAllowed: now.paymentAllowed || earlier.paymentAllowed, funding: now.funding.length > 0 ? now.funding : earlier.funding,
  };
}

const moneyFigure = /(?:(?:US\s?)?\$|\bUSD|[€£])\s?([\d.,]*\d)|(?<![\d.,/:-])((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?![\d.,]*\d|\s?%)/giu;
const beforeFigure = (label: string) => new RegExp(String.raw`(?<![\p{L}\d])(?:${label})(?:\s*\([^()]*\))?(?:\s+(?:is|of|will\s+be))?\s*[:,=–-]?\s*\+?\s*$`, "iu");
const feeBefore = beforeFigure(String.raw`(?<!\b(?:total|current|new|free\s+of)\s+)(?:fees?|charges?|surcharges?)`);
const feeAfter = /^[^\S\n]*(?:[\p{L}-]+[^\S\n]+){0,3}(?:fee|charge|surcharge)\b/iu;
const balanceBefore = beforeFigure(String.raw`minimum(?:\s+(?:payment|amount))?(?:\s+due)?|(?:statement|(?:an)?other)\s+amount|(?<!total\s+)amount\s+due|(?:current|new)\s+charges|your\s+bill|credit\s+(?:limit|available)|available(?:\s+credit)?|(?:[\p{L}-]+\s+){0,3}balance(?:\s+due)?(?:\s+after\s+(?:(?:this|your)\s+)?payment)?`);
const balanceAfter = /^\s*(?:is\s+)?available\b/iu;
const payingBefore = beforeFigure(String.raw`payment\s+amount|(?:you(?:['’]re|\s+are)\s+)?paying|payment\s+of|(?:payment\s+|order\s+|grand\s+)?total(?:\s+(?:payment|to\s+pay|charges?|charged|amount))?|amount(?:\s+(?:to\s+pay|charged|debited|withdrawn))?|(?:will|to)\s+be\s+(?:charged|debited|withdrawn|deducted|taken)|(?:charge|debit|withdraw|deduct)(?:\s+you)?|pay`);
const paidBefore = /\b(?:last|previous|past|history|received|posted)\b/iu;
const paidAfter = /^[^\S\n]*(?:(?:was|has\s+been)[^\S\n]+)?(?:received|posted)\b/iu;
const nowWords = /\b(?:total|today|now|will\s+be|to\s+be)\b/iu;
const penaltyFee = /\b(?:late|returned|missed|declined|rejected|failed|insufficient)\b/iu;
const onlyPossible = /\b(?:if|may|might|could|when)\b/iu;
const sentenceEnd = /\n|(?<=[.!?])\s+/u;
const payDay = new RegExp(String.raw`(?:\bpay(?:ment)?\s+on|\bpaid(?:\s+on)?|(?<!\b(?:due|statement|closing|end|start)\s+)\bdate)\s*:?\s*(today|${dateWords})(?!\d)`, "giu");
const payFrom = /\bfrom\b([^$]{0,60}?(?:\bending(?:\s+(?:in|with))?|\bends\s+in|[•*·…]+|\.{2,}|\bx+)\s*(\d{4})(?!\d)|[^$.\n]{0,60})/giu;
const lastDigits = (name: string) => /(\d{4})\D*$/u.exec(name)?.[1];

type FigureKind = "Paying" | "Fee" | "NotThisPayment" | "Unplaced";

function figureKind(before: string, after: string): FigureKind {
  const said = before.split(sentenceEnd).at(-1) ?? "";
  const rest = after.split(sentenceEnd)[0] ?? "";
  if (feeBefore.test(before) || (!payingBefore.test(before) && feeAfter.test(after))) return penaltyFee.test(`${said} ${rest}`) && onlyPossible.test(`${said} ${rest}`) ? "NotThisPayment" : "Fee";
  if (paidBefore.test(said) || paidAfter.test(after)) return nowWords.test(said) ? "Unplaced" : "NotThisPayment";
  if (balanceBefore.test(before) || balanceAfter.test(after)) return "NotThisPayment";
  return payingBefore.test(before) ? "Paying" : "Unplaced";
}

function moneyShown(text: string, chosen: number): { readonly paying: number[]; readonly fees: number[]; readonly unplaced: boolean } {
  const figures = [...text.matchAll(moneyFigure)];
  const read = figures.map((figure, index) => {
    const earlier = index === 0 ? undefined : figures[index - 1];
    const cents = centsOf(figure[1] ?? figure[2]);
    const kind = figureKind(text.slice(earlier === undefined ? 0 : earlier.index + earlier[0].length, figure.index), text.slice(figure.index + figure[0].length, figures[index + 1]?.index));
    return { cents, kind: cents < 0 || /[€£]/u.test(figure[0]) || (kind === "Unplaced" && cents !== 0 && cents !== chosen) ? "Unplaced" as const : kind === "Unplaced" ? "NotThisPayment" as const : kind };
  });
  const of = (kind: FigureKind) => [...new Set(read.filter((figure) => figure.kind === kind).map(({ cents }) => cents))];
  const fees = of("Fee");
  return { paying: of("Paying"), fees, unplaced: fees.length > 1 || of("Unplaced").length > 0 };
}

// spec/app/billKind.md, "Grace reads back a payment only when the website's own review shows exactly what she chose"
export function reviewShown(observation: LinkObservation, pay: Proposal, today: number): ReviewShown {
  const { elements } = observation.result;
  const finals = finalPaymentButtons(observation);
  const { lines } = linesOf(observation);
  const money = moneyShown(lines.join("\n"), pay.amount);
  const text = lines.filter((line) => !paidBefore.test(line)).join("\n");
  const entered = elements.filter((element) => element.disabled !== true && (element.type !== "radio" || element.checked === true));
  const typed = (field: BillField) => entered.filter((element) => element.tag === "input" && billFieldOf(element) === field)
    .map((element) => typedOnBill(element, undefined, today)).filter((value) => value > 0);
  const hidden = (field: BillField) => entered.some((element) => element.tag === "input" && element.type !== "radio" && billFieldOf(element) === field && !element.value);
  const known = (field: BillField, values: readonly number[]) => hidden(field) ? [] : [...new Set(values)];
  const ending = lastDigits(pay.funding);
  const named = (words: string, digits = lastDigits(words)) => (ending === undefined ? words.toLowerCase().includes(pay.funding.toLowerCase()) : digits === ending) ? pay.funding : words;
  const offered = elements.flatMap((element) => element.disabled !== true && element.tag === "select" && offersAccount.test(wordsOf(element))
    ? (element.options ?? []).filter((option) => option.selected).map((option) => oneLine(option.label ?? ""))
    : element.type === "radio" && element.checked === true && offersAccount.test(`${wordsOf(element)} ${element.group ?? ""}`) ? [wordsOf(element)] : []);
  const written = [...text.matchAll(payFrom)].filter((match) => match[2] !== undefined || offersAccount.test(match[1]) || match[1].toLowerCase().includes(pay.funding.toLowerCase()));
  return {
    finalButtons: finals.length,
    amounts: known("AmountField", [...money.paying, ...typed("AmountField")]),
    fee: money.fees.length === 1 ? { known: true, amount: money.fees[0] } : money.fees.length === 0 && noFee.test(text) ? { known: true, amount: 0 } : unread,
    unplaced: money.unplaced,
    days: known("DayField", [...[...text.matchAll(payDay)].map((match) => match[1].toLowerCase() === "today" ? today : dayWritten(match[1], today)).filter((day) => day > 0), ...typed("DayField")]),
    accounts: [...new Set([...written.map((match) => named(oneLine(match[1]), match[2])), ...offered.map((name) => named(name))])],
  };
}

/** @throws {never} */
export function reviewOf(observation: LinkObservation, prep: Prep, today: number): ReviewMatch {
  return prep.phase === "Preparing" && prep.choice.tag === "PayTerms"
    ? reviewMatch(prep.choice.pay, reviewShown(observation, prep.choice.pay, today)) : "NoReviewShown";
}

// spec/app/prep.md, "The person's answer to the fill offer decides whether Grace may fill the task's form"
/** @throws {never} */
export function picksAValue(element: PageElement): boolean {
  return element.tag === "select" || element.tag === "option" ||
    /\b(?:radio|checkbox|switch|combobox|listbox|option|menuitemradio|menuitemcheckbox|slider)\b/iu.test(`${element.role ?? ""} ${element.type ?? ""}`);
}

export function billFieldOf(element: PageElement | undefined): BillField {
  if (element === undefined) return "OtherField";
  const words = `${wordsOf(element)} ${element.fieldName ?? ""}`;
  if (element.type === "date" || /\bdate\b/iu.test(words)) return "DayField";
  if (element.type === "radio" && offersAccount.test(`${wordsOf(element)} ${element.group ?? ""}`)) return "OtherField";
  return /\bamount\b/iu.test(words) || (element.type === "radio" && centsWritten(element) >= 0) ? "AmountField" : "OtherField";
}

function centsWritten(element: PageElement): number {
  const [money] = new RegExp(moneyWords, "u").exec(wordsOf(element)) ?? [];
  return centsOf(money ?? element.value ?? "");
}

export function typedOnBill(element: PageElement | undefined, text: string | undefined, today: number): number {
  const field = billFieldOf(element);
  if (element === undefined || field === "OtherField") return -1;
  if (field === "AmountField") return text === undefined ? centsWritten(element) : centsOf(text);
  return dayWritten(text ?? element.value ?? "", today) || -1;
}

// spec/app/prep.md, "A choice the person makes on the page itself becomes the choice to check"
export function payShown(elements: readonly PageElement[], pay: Proposal, today: number): Proposal {
  const hers = elements.filter((element) => element.edited === true && element.disabled !== true && (element.type !== "radio" || element.checked === true));
  const written = (field: BillField) => hers.filter((element) => billFieldOf(element) === field).map((element) => typedOnBill(element, undefined, today)).filter((value) => value > 0);
  const amounts = written("AmountField");
  const days = written("DayField");
  return { ...pay, amount: amounts.length === 1 ? amounts[0] : pay.amount, day: days.length === 1 ? days[0] : pay.day };
}

/** @throws {never} */
export function hidesHerTyping(elements: readonly PageElement[], typedByGrace: ReadonlySet<string | undefined>): boolean {
  return elements.some((element) => element.edited === true && element.hasInput === true && element.disabled !== true && !picksAValue(element) &&
    (element.value ?? "").trim() === "" && billFieldOf(element) !== "OtherField" && !typedByGrace.has(element.id));
}

/** @throws {never} */
export const dollars = (cents: number) => `$${Math.floor(cents / 100).toLocaleString("en-US")}.${String(cents % 100).padStart(2, "0")}`;
/** @throws {never} */
export const dayWords = (day: number) => new Date(day * 86_400_000).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });

// spec/app/commitment.md, "Grace reads back the website's own review of the current terms"
/** @throws {never} */
export function payTerms(pay: Proposal, today: number, feeShown: boolean) {
  const day = dayWords(pay.day);
  return { amount: dollars(pay.amount), fee: feeShown || pay.fee > 0 ? dollars(pay.fee) : "No fee shown", date: pay.day === today ? `Today, ${day}` : day, from: pay.funding };
}

/** @throws {never} */
export function payWords(pay: Proposal, today: number, feeShown: boolean): string {
  const { amount, from } = payTerms(pay, today, feeShown);
  const fee = pay.fee > 0 ? `with a fee of ${dollars(pay.fee)}` : feeShown ? "with no fee" : "no fee shown";
  return `${amount}, ${fee}, ${pay.day === today ? "today," : "on"} ${dayWords(pay.day)}, from ${from}`;
}

// spec/app/prep.md, "The person checks the bill facts before any payment question, and saying they look wrong reads them again"
/** @throws {never} */
export function billWords(prep: Prep): string | undefined {
  if (prep.key.kind !== "BillPay" || prep.facts.tag !== "BillRead") return undefined;
  const { bill } = prep.facts;
  if (prep.phase === "AlreadyUnderWay") return "The website shows this bill is already set to be paid. I won’t start another payment.";
  if (prep.phase === "NothingNeeded") return "The website says nothing is due on this bill now.";
  if (prep.phase !== "Choosing") return undefined;
  const shown = [
    ...owed(bill.statement) ? [`Your bill is ${dollars(bill.statement.amount)}.`] : [],
    ...owed(bill.minimum) ? [`The minimum is ${dollars(bill.minimum.amount)}.`] : [],
    ...bill.dueDay > 0 ? [`It’s due ${dayWords(bill.dueDay)}.`] : [],
    bill.fee.known ? bill.fee.amount === 0 ? "There’s no fee." : `The fee is ${dollars(bill.fee.amount)}.` : "The page doesn’t show a fee.",
  ].join(" ");
  return prep.factsConfirmed ? "How much would you like to pay?" : `${shown} Does that look right to you?`;
}

// spec/app/billKind.md, "The amounts offered are the statement balance and the minimum due that the page showed"
/** @throws {never} */
export function billChoices(prep: Prep, today: number): { readonly words: string; readonly pay: Proposal }[] {
  if (prep.phase !== "Choosing" || !prep.factsConfirmed || prep.key.kind !== "BillPay" || prep.facts.tag !== "BillRead") return [];
  const { bill } = prep.facts;
  return bill.funding.flatMap((funding) => payChoices(bill, funding, today).map((pay) => ({
    pay,
    words: `Pay ${dollars(pay.amount)} ${pay.day === today ? "today" : `on ${dayWords(pay.day)}`}${bill.funding.length > 1 ? ` from ${funding}` : ""}`,
  })));
}

// spec/app/prep.md, "The person's answer to the fill offer decides whether Grace may fill the task's form"
/** @throws {never} */
export function fillOffer(prep: Prep, today: number): string | undefined {
  if (prep.phase !== "Preparing" || prep.fillBy !== "NotAsked" || prep.choice.tag !== "PayTerms") return undefined;
  const { amount, day } = prep.choice.pay;
  return `Shall I fill in ${dollars(amount)} and ${day === today ? "today’s date" : dayWords(day)} for you?`;
}

// spec/app/prep.md, "Story: Understand the bill before deciding how to pay"
/** @throws {never} */
export function billLines(prep: Prep, today: number, review: ReviewMatch = "NoReviewShown"): string[] {
  if (!billUnderWay(prep)) return [];
  const shown = billWords(prep);
  const offer = fillOffer(prep, today);
  const said = shown ?? offer;
  return [
    ...said === undefined ? [] : [`About this bill, the tablet shows the person with its own answers to tap: “${said}” Say the same in your own words and add no answers of your own to it.`],
    ...prep.phase === "AlreadyUnderWay" || prep.phase === "NothingNeeded" ? ["Do not guide to a new payment on this bill or point at what starts one."] : [],
    ...review === "ReviewDiffers" ? ["This page would send a payment that is not what the person chose. Say what the page shows and what they chose, ask which one they want, and do not point at the button that sends it."] : [],
    ...review === "ReviewUnclear" ? ["This page shows an amount of money the tablet could not match to what the person chose. Ask the person to check every amount on the page, and the total, before they send it, and do not point at the button that sends it."] : [],
    prep.phase === "Preparing" && prep.fillBy === "GraceFills"
      ? "The person said yes to you filling in the amount and day they chose. Fill in only those."
      : "Type nothing on this bill's website. The person types it.",
  ];
}
