//@ backend dafny
// spec/app/conversation.md, "Detected private content is removed before the conversation continues"; spec/app/wholeNumbers.md, "Card digits are counted in fours and checked in tens"
import { checkSumPasses, digitsPastFours } from "../gen/app__wholeNumbers.ts";

export interface Leaving { text: string; passwords: string[] }

function charAt(text: string, i: number): number {
  return 0 <= i && i < text.length ? text.charCodeAt(i) : -1;
}

function isDigitAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return (c >= 48 && c <= 57) || (c >= 65296 && c <= 65305);
}

function isAsciiLetterAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function isLetterAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return isAsciiLetterAt(text, i) || (c >= 192 && c <= 591 && c !== 215 && c !== 247);
}

function isStarredAt(text: string, i: number): boolean {
  return charAt(text, i) === 42 && ((charAt(text, i - 1) === 42 && (charAt(text, i - 2) === 42 || charAt(text, i + 1) === 42))
    || (charAt(text, i + 1) === 42 && charAt(text, i + 2) === 42));
}

function isWordAt(text: string, i: number): boolean {
  return isLetterAt(text, i) || isDigitAt(text, i) || isStarredAt(text, i);
}

function isSpaceAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 160;
}

function isCardGapAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return isSpaceAt(text, i) || c === 44 || c === 45 || c === 46 || c === 47 || c === 95 || c === 124
    || c === 8199 || c === 8201 || c === 8239 || c === 8208 || c === 8209 || c === 8211 || c === 8722
    || c === 8203 || c === 8204 || c === 8205 || c === 8288 || c === 65279 || (c === 120 && isDigitAt(text, i - 1) && isDigitAt(text, i + 1));
}

function isCodeJoinAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 32 || c === 45 || c === 160 || c === 8201 || c === 8209 || c === 8239;
}

function isNumberMarkAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 44 || c === 45 || c === 46 || c === 47 || c === 58 || c === 8211;
}

function markedBefore(text: string, s: number): boolean {
  return isNumberMarkAt(text, s - 1) && isDigitAt(text, s - 2);
}

function markedAfter(text: string, e: number): boolean {
  return isNumberMarkAt(text, e) && isDigitAt(text, e + 1);
}

function endsSentenceAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return (c === 46 || c === 63 || c === 33) && (i + 1 >= text.length || isSpaceAt(text, i + 1));
}

function digitValue(text: string, i: number): number {
  const c = charAt(text, i);
  return c >= 65296 && c <= 65305 ? c - 65296 : c >= 48 && c <= 57 ? c - 48 : 0;
}

function doubled(digit: number): number {
  return digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
}

function runEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isDigitAt(text, j) ? runEnd(text, j + 1, steps - 1) : j;
}

function runStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isDigitAt(text, j - 1) ? runStart(text, j - 1, steps - 1) : j;
}

function gapEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isCardGapAt(text, j) ? gapEnd(text, j + 1, steps - 1) : j;
}

function gapStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isCardGapAt(text, j - 1) ? gapStart(text, j - 1, steps - 1) : j;
}

function breaksAt(text: string, j: number, to: number, steps: number): boolean {
  //@ decreases steps
  return steps > 0 && j < to && (charAt(text, j) === 10 || charAt(text, j) === 13 || breaksAt(text, j + 1, to, steps - 1));
}

function wordStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isWordAt(text, j - 1) ? wordStart(text, j - 1, steps - 1) : j;
}

function wordEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isWordAt(text, j) ? wordEnd(text, j + 1, steps - 1) : j;
}

const LOWER_ASCII = "abcdefghijklmnopqrstuvwxyz";
const LOWER_LATIN_A = "\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e6\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f0\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6";
const LOWER_LATIN_B = "\u00f8\u00f9\u00fa\u00fb\u00fc\u00fd\u00fe";

function lowerAt(text: string, i: number): string {
  const c = charAt(text, i);
  if (c >= 65 && c <= 90) return LOWER_ASCII.slice(c - 65, c - 64);
  if (c >= 192 && c <= 214) return LOWER_LATIN_A.slice(c - 192, c - 191);
  if (c >= 216 && c <= 222) return LOWER_LATIN_B.slice(c - 216, c - 215);
  return 0 <= i && i < text.length ? text.slice(i, i + 1) : "";
}

function lowerSpan(remaining: number, text: string, at: number): string {
  return remaining > 0 && 0 <= at && at < text.length ? lowerAt(text, at) + lowerSpan(remaining - 1, text, at + 1) : "";
}

function wordBetween(text: string, from: number, to: number): string {
  return 0 <= from && from <= to && to <= text.length ? lowerSpan(to - from, text, from) : "";
}

function luhn(text: string, s: number, j: number, twice: boolean): number {
  //@ decreases j + 1 - s
  if (j < s) return 0;
  if (!isDigitAt(text, j)) return luhn(text, s, j - 1, twice);
  return (twice ? doubled(digitValue(text, j)) : digitValue(text, j)) + luhn(text, s, j - 1, !twice);
}

function fourBefore(text: string, s: number, broken: boolean, steps: number): number {
  //@ decreases steps
  const gap = gapStart(text, s, 6);
  const start = runStart(text, gap, 20);
  return steps > 0 && gap < s && charAt(text, s - 1) !== 120 && breaksAt(text, gap, s, 6) === broken && gap - start === 4 && !isDigitAt(text, start - 1)
    ? 1 + fourBefore(text, start, broken, steps - 1) : 0;
}

function fourAfter(text: string, q: number, broken: boolean, steps: number): number {
  //@ decreases steps
  const next = gapEnd(text, q, 6);
  const end = runEnd(text, next, 20);
  return steps > 0 && next > q && charAt(text, q) !== 120 && breaksAt(text, q, next, 6) === broken && end - next === 4 && !isDigitAt(text, end)
    ? 1 + fourAfter(text, end, broken, steps - 1) : 0;
}

function aligned(before: number, after: number): boolean {
  return digitsPastFours(before) + digitsPastFours(after) <= 1 || (before <= 1 && after <= 1);
}

function decimalBefore(text: string, s: number): boolean {
  return charAt(text, s - 1) === 46 && isDigitAt(text, s - 2);
}

function opensCard(text: string, s: number): boolean {
  const first = digitValue(text, s);
  const second = digitValue(text, isDigitAt(text, s + 1) ? s + 1 : gapEnd(text, s + 1, 6));
  return first === 1 || (first >= 3 && first <= 6) || (first === 2 && second >= 2 && second <= 7);
}

function isCardWord(word: string): boolean {
  return word === "card" || word === "cards" || word === "visa" || word === "mastercard" || word === "amex"
    || word === "discover" || word === "credit" || word === "debit";
}

function namesCard(text: string, j: number, steps: number): boolean {
  //@ decreases steps
  if (steps <= 0 || j < 0 || isDigitAt(text, j) || endsSentenceAt(text, j)) return false;
  if (!isLetterAt(text, j)) return namesCard(text, j - 1, steps - 1);
  const start = wordStart(text, j, 12);
  return isCardWord(wordBetween(text, start, j + 1)) || namesCard(text, start - 1, steps - 1);
}

function namesCardAfter(text: string, j: number, words: number, steps: number): boolean {
  //@ decreases steps
  if (steps <= 0 || j >= text.length || isDigitAt(text, j) || endsSentenceAt(text, j)) return false;
  if (!isLetterAt(text, j)) return namesCardAfter(text, j + 1, words, steps - 1);
  const end = wordEnd(text, j, 16);
  return isCardWord(wordBetween(text, j, end)) || (words > 0 && namesCardAfter(text, end, words - 1, steps - 1));
}

function isolated(text: string, s: number, q: number): boolean {
  const before = gapStart(text, s, 6);
  const after = gapEnd(text, q, 6);
  return !(before < s && before - runStart(text, before, 20) >= 3) && !(after > q && runEnd(text, after, 20) - after >= 3);
}

function groupsOnAfter(text: string, q: number): boolean {
  const next = gapEnd(text, q, 6);
  const end = runEnd(text, next, 20);
  const after = gapEnd(text, end, 6);
  return next > q && !breaksAt(text, q, next, 6) && end - next >= 5 && after > end && isDigitAt(text, after);
}

function tailEnd(text: string, q: number, steps: number): number {
  //@ decreases steps
  const next = gapEnd(text, q, 6);
  const end = runEnd(text, next, 5);
  if (steps <= 0 || next <= q || breaksAt(text, q, next, 6) || !isDigitAt(text, next) || end - next > 4 || isDigitAt(text, end) || isLetterAt(text, end)) return q;
  const further = tailEnd(text, end, steps - 1);
  return further > end || !groupsOnAfter(text, end) ? further : q;
}

function cardEndsFrom(text: string, i: number, s: number, named: boolean, broken: boolean, p: number, count: number, groups: number, first: number, second: number, shortest: number, longest: number, allFour: boolean, sep: number, steps: number): boolean {
  //@ decreases steps
  const q = runEnd(text, p, 20);
  const total = count + q - p;
  const low = groups === 0 || q - p < shortest ? q - p : shortest;
  const high = q - p > longest ? q - p : longest;
  if (isDigitAt(text, q) || total > 19) return false;
  if (total >= 13 && (digitValue(text, s) !== 1 || total === 15)
    && (named || groups === 0
      || (allFour && groups >= 3 && q - p <= 4 && aligned(fourBefore(text, s, broken, 19), fourAfter(text, q, broken, 19)))
      || (groups === 2 && first === 4 && second === 6 && (q - p === 4 || q - p === 5))
      || (groups === 1 && first === 6 && q - p === 13)
      || ((total === 15 || total === 16) && groups <= 3 && low >= 3 && high <= 13 && (low < high || groups === 1) && sep > 0 && sep !== 44 && isolated(text, s, tailEnd(text, q, 3)))
      || namesCardAfter(text, q, 4, 40))
    && i < tailEnd(text, q, 3) && checkSumPasses(luhn(text, s, q - 1, false))) return true;
  const next = gapEnd(text, q, 6);
  const breaks = breaksAt(text, q, next, 6);
  return steps > 0 && next > q && isDigitAt(text, next) && (named || groups === 0 || breaks === broken)
    && cardEndsFrom(text, i, s, named, groups === 0 ? breaks : broken, next, total, groups + 1, groups === 0 ? q - p : first, groups === 1 ? q - p : second, low, high, allFour && q - p === 4,
      groups === 0 || charAt(text, q) === sep ? charAt(text, q) : -1, steps - 1);
}

function cardStartsBack(text: string, i: number, s: number, steps: number): boolean {
  //@ decreases steps
  if (isDigitAt(text, s - 1)) return false;
  if (opensCard(text, s) && !decimalBefore(text, s) && cardEndsFrom(text, i, s, namesCard(text, s - 1, 32), false, s, 0, 0, 0, 0, 0, 0, true, 0, 19)) return true;
  const gap = gapStart(text, s, 6);
  return steps > 0 && gap < s && isDigitAt(text, gap - 1) && cardStartsBack(text, i, runStart(text, gap - 1, 20), steps - 1);
}

function isCardDigit(text: string, i: number): boolean {
  return isDigitAt(text, i) && cardStartsBack(text, i, runStart(text, i, 20), 19);
}

function codeCue(word: string): number {
  if (word === "cvv" || word === "cvc" || word === "cvv2" || word === "cvc2" || word === "csc" || word === "cid") return 3;
  if (word === "enter" || word === "type" || word === "input" || word === "key") return 6;
  return word === "code" || word === "codes" || word === "pin" || word === "pins" || word === "otp" || word === "otps"
    || word === "passcode" || word === "passcodes" || word === "password" || word === "passwords"
    || word === "verification" || word === "verify" || word === "authentication" || word === "token" || word === "tokens"
    || word === "routing" || word === "ssn"
    || word === "verificacion" || word === "verificaci\u00f3n" || word === "contrasena" || word === "contrase\u00f1a" || word === "clave" ? 4 : 0;
}

function meets(cue: number, length: number): boolean {
  return cue > 0 && length >= cue;
}

function fits(cue: number, length: number, dialled: boolean): boolean {
  return meets(cue, length) && (cue <= 4 || !dialled);
}

function wordBefore(text: string, start: number): string {
  const end = isSpaceAt(text, start - 1) || charAt(text, start - 1) === 45 ? start - 1 : 0;
  return end > 0 && isLetterAt(text, end - 1) ? wordBetween(text, wordStart(text, end, 12), end) : "";
}

function cueAt(text: string, start: number, end: number): number {
  const word = wordBetween(text, start, end);
  const before = word === "code" || word === "codes" || word === "number" || word === "key" || word === "security" ? wordBefore(text, start) : "";
  if (word === "security") return before === "social" ? 9 : 0;
  if (word === "social") return wordAfter(text, end) === "" || isFiller(wordAfter(text, end)) ? 9 : 0;
  if (word === "key") return before === "product" || before === "license" || before === "licence" || before === "activation" || before === "recovery" ? 4 : 6;
  if (word === "number") return before === "time" || before === "account" || before === "routing" || before === "security" || (before === "in" && wordBefore(text, start - 3) === "sign") ? 4 : 0;
  if (word === "codigo" || word === "c\u00f3digo" || word === "codice") return isPlaceWord(wordAfter(text, end)) || (wordAfter(text, end) === "de" && isPlaceWord(wordAfter(text, end + 3))) ? 0 : 4;
  if (word !== "code" && word !== "codes") return codeCue(word);
  return before === "zip" || before === "postal" || before === "area" || before === "country" ? 0 : before === "security" ? 3 : 4;
}

function isPlaceWord(word: string): boolean {
  return word === "postal" || word === "postale" || word === "area" || word === "\u00e1rea" || word === "pa\u00eds" || word === "pais";
}

function isFiller(word: string): boolean {
  return word === "is" || word === "was" || word === "are" || word === "number" || word === "no" || word === "it" || word === "s"
    || word === "its" || word === "here" || word === "the" || word === "your" || word === "my" || word === "this" || word === "be"
    || word === "will" || word === "now" || word === "again" || word === "just" || word === "on" || word === "back" || word === "es" || word === "est" || word === "ist";
}

function cueBefore(text: string, j: number, words: number, numbers: boolean, lines: boolean, sentences: boolean, steps: number): number {
  //@ decreases steps
  if (steps <= 0 || j < 0 || (!sentences && endsSentenceAt(text, j)) || (!lines && charAt(text, j) === 10)) return 0;
  if (!isWordAt(text, j)) return cueBefore(text, j - 1, words, numbers, lines, sentences, steps - 1);
  const start = wordStart(text, j, 16);
  if (!isLetterAt(text, start)) return numbers && words > 0 ? cueBefore(text, start - 1, words - 1, numbers, lines, sentences, steps - 1) : 0;
  const word = wordBetween(text, start, j + 1);
  const cue = numbers && word === "texted" ? 4 : cueAt(text, start, j + 1);
  if (cue > 4 && numbers) {
    const behind = words > 0 ? cueBefore(text, start - 1, words - 1, numbers, lines, sentences, steps - 1) : 0;
    return behind > 0 || sentences ? behind : cue;
  }
  if (cue > 0) return cue;
  if (isFiller(word) || (start === j && !isAsciiLetterAt(text, j))) return cueBefore(text, start - 1, words, numbers, lines, sentences, steps - 1);
  return words > 0 ? cueBefore(text, start - 1, words - 1, numbers, lines, sentences, steps - 1) : 0;
}

function cueAfter(text: string, j: number, words: number, lines: boolean, steps: number): number {
  //@ decreases steps
  if (steps <= 0 || j >= text.length || endsSentenceAt(text, j) || (!lines && charAt(text, j) === 10)) return 0;
  if (!isWordAt(text, j)) return cueAfter(text, j + 1, words, lines, steps - 1);
  const end = wordEnd(text, j, 16);
  const cue = isLetterAt(text, j) ? cueAt(text, j, end) : 0;
  if (cue === 3) return 3;
  const further = !isDigitAt(text, j) && words > 0 ? cueAfter(text, end, words - 1, lines, steps - 1) : 0;
  return (cue === 4 && further !== 3) || (cue === 9 && further === 0) ? cue : further;
}

function wordAfter(text: string, e: number): string {
  return charAt(text, e) === 32 && isLetterAt(text, e + 1) ? wordBetween(text, e + 1, wordEnd(text, e + 1, 12)) : "";
}

function skipBack(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && j > 0 && !isWordAt(text, j - 1) && charAt(text, j - 1) !== 10 ? skipBack(text, j - 1, steps - 1) : j;
}

function dialledAt(text: string, s: number): boolean {
  const end = skipBack(text, s, 3);
  const word = isLetterAt(text, end - 1) ? wordBetween(text, wordStart(text, end, 12), end) : "";
  return word === "call" || word === "calling" || word === "called" || word === "at" || word === "to" || word === "dial"
    || word === "text" || word === "texted" || word === "phone" || word === "tel" || word === "fax" || word === "cell"
    || word === "mobile" || word === "ending" || word === "ends" || word === "ext" || word === "extension";
}

function followsColon(text: string, j: number, steps: number): boolean {
  //@ decreases steps
  if (charAt(text, j) === 58) return true;
  return steps > 0 && (isSpaceAt(text, j) || isDigitAt(text, j)) && followsColon(text, j - 1, steps - 1);
}

function endsLine(text: string, e: number): boolean {
  const c = charAt(text, e);
  return c < 0 || c === 10 || c === 13 || endsSentenceAt(text, e);
}

function isMarkupAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return isSpaceAt(text, i) || c === 42 || c === 95 || c === 96 || c === 34 || c === 39;
}

function blankBack(text: string, j: number, steps: number): boolean {
  //@ decreases steps
  if (j < 0 || charAt(text, j) === 10) return true;
  const c = charAt(text, j);
  return steps > 0 && (isMarkupAt(text, j) || isDigitAt(text, j) || c === 45 || c === 62 || c === 35 || c === 43 || c === 46 || c === 41 || c === 124 || c === 8226)
    && blankBack(text, j - 1, steps - 1);
}

function blankAhead(text: string, j: number, steps: number): boolean {
  //@ decreases steps
  if (j >= text.length || charAt(text, j) === 10) return true;
  return steps > 0 && (isMarkupAt(text, j) || charAt(text, j) === 46 || charAt(text, j) === 124) && blankAhead(text, j + 1, steps - 1);
}

function attachedBefore(text: string, s: number): boolean {
  const c = charAt(text, s - 1);
  return isAsciiLetterAt(text, s - 1) || c === 36 || c === 43 || c === 163 || c === 8364 || markedBefore(text, s);
}

function attachedAfter(text: string, e: number): boolean {
  return isAsciiLetterAt(text, e) || charAt(text, e) === 37 || markedAfter(text, e);
}

function runsOn(text: string, s: number, e: number, group: number): boolean {
  const before = (charAt(text, s - 1) === 32 || charAt(text, s - 1) === 160) && isDigitAt(text, s - 2) ? s - 1 - runStart(text, s - 1, 13) : group;
  const after = (charAt(text, e) === 32 || charAt(text, e) === 160) && isDigitAt(text, e + 1) ? runEnd(text, e + 1, 13) - e - 1 : group;
  return (group === 3 && after === 4) || (group === 4 && before === 3);
}

function codeFrom(text: string, i: number, s: number): boolean {
  if (isDigitAt(text, s - 1) || attachedBefore(text, s)) return false;
  const q = runEnd(text, s, 13);
  const second = isCodeJoinAt(text, q) && isDigitAt(text, q + 1) ? runEnd(text, q + 1, 13) : q;
  const pair = second - q - 1 === q - s && (q - s === 3 || q - s === 4);
  const e = pair ? second : q;
  const length = pair ? 2 * (q - s) : q - s;
  const tenths = length >= 6 && charAt(text, e) === 46 && isDigitAt(text, e + 1) && !isDigitAt(text, e + 2);
  if (i >= e || isDigitAt(text, e) || (attachedAfter(text, e) && !tenths) || length < 3 || length > 12 || runsOn(text, s, e, pair ? q - s : length)) return false;
  const said = wordBefore(text, s);
  const tight = cueBefore(text, s - 1, 0, false, true, false, 40);
  const dialled = length === 10 || (length === 11 && digitValue(text, s) === 1);
  const next = wordAfter(text, e);
  if (fits(tight, length, dialled) || (tight === 4 && length === 3 && next === "" && !isDigitAt(text, e + 1) && (said === "is" || said === "was"))) return true;
  if (tenths || charAt(text, s - 1) === 35 || dialledAt(text, s)) return false;
  const alone = blankBack(text, s - 1, 24) && blankAhead(text, e, 24);
  const year = length === 4 && ((digitValue(text, s) === 1 && digitValue(text, s + 1) === 9) || (digitValue(text, s) === 2 && digitValue(text, s + 1) === 0));
  if (length >= 4 && alone && meets(cueBefore(text, s - 1, 120, true, true, true, 900), length)) return true;
  const owned = next === "is" && (wordAfter(text, e + 3) === "your" || wordAfter(text, e + 3) === "my");
  if (year && owned && meets(cueAfter(text, e, 2, alone, 40), length)) return true;
  const after = cueAfter(text, e, 12, alone, 160);
  if (fits(after, length, dialled) && length !== 4) return true;
  return length >= 4 && !year && ((after > 0 && after <= 4 && length === 4)
    || ((followsColon(text, s - 1, 40) || endsLine(text, e)) && meets(cueBefore(text, s - 1, 12, true, false, true, 160), length))
    || (followsColon(text, s - 1, 40) && fits(cueBefore(text, s - 1, 12, true, false, false, 160), length, dialled))
    || ((said === "is" || said === "was" || said === "are") && fits(cueBefore(text, s - 1, 40, true, false, false, 300), length, dialled))
    || ((next === "is" || next === "was") && meets(cueBefore(text, s - 1, 40, true, true, true, 300), length)));
}

function isCodeDigit(text: string, i: number): boolean {
  if (!isDigitAt(text, i)) return false;
  const s = runStart(text, i, 13);
  const first = isCodeJoinAt(text, s - 1) && isDigitAt(text, s - 2) ? runStart(text, s - 1, 13) : s;
  return codeFrom(text, i, s) || (first < s && codeFrom(text, i, first));
}

function isJoinAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 32 || c === 44 || c === 45 || (c === 46 && !isSpaceAt(text, i + 1)) || c === 160 || c === 8209 || c === 8211;
}

function joinStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isJoinAt(text, j - 1) ? joinStart(text, j - 1, steps - 1) : j;
}

function joinEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isJoinAt(text, j) ? joinEnd(text, j + 1, steps - 1) : j;
}

function chainStart(text: string, s: number, steps: number): number {
  //@ decreases steps
  const gap = joinStart(text, s, 3);
  const start = runStart(text, gap, 9);
  return steps > 0 && gap < s && isDigitAt(text, gap - 1) && !isDigitAt(text, start - 1) ? chainStart(text, start, steps - 1) : s;
}

function chainEnd(text: string, p: number, steps: number): number {
  //@ decreases steps
  const q = runEnd(text, p, 9);
  const next = joinEnd(text, q, 3);
  return steps > 0 && next > q && isDigitAt(text, next) && !isDigitAt(text, runEnd(text, next, 9)) ? chainEnd(text, next, steps - 1) : q;
}

function digitsBetween(text: string, j: number, e: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && j < e ? (isDigitAt(text, j) ? 1 : 0) + digitsBetween(text, j + 1, e, steps - 1) : 0;
}

function evenFrom(text: string, p: number, e: number, width: number, steps: number): boolean {
  //@ decreases steps
  const q = runEnd(text, p, 9);
  const join = charAt(text, q);
  return q - p === width && (q >= e || (steps > 0 && (width >= 4 || join !== 44) && evenFrom(text, joinEnd(text, q, 3), e, width, steps - 1)));
}

function isChainCodeDigit(text: string, i: number): boolean {
  if (!isDigitAt(text, i)) return false;
  const s = chainStart(text, runStart(text, i, 9), 15);
  const e = chainEnd(text, s, 15);
  if (isDigitAt(text, s - 1) || i >= e || e === runEnd(text, s, 9) || attachedBefore(text, s) || isLetterAt(text, e)) return false;
  const width = runEnd(text, s, 9) - s;
  const digits = digitsBetween(text, s, e, 96);
  const cue = cueBefore(text, s - 1, 0, false, true, false, 40);
  return (width === 1 || digits >= 6) && evenFrom(text, s, e, width, 15) && (cue <= 4 || cue === 9) && meets(cue, digits);
}

function isCodeCharAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 90);
}

function codeCharStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isCodeCharAt(text, j - 1) ? codeCharStart(text, j - 1, steps - 1) : j;
}

function codeCharEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isCodeCharAt(text, j) ? codeCharEnd(text, j + 1, steps - 1) : j;
}

function spelled(text: string, j: number, e: number, run: number, steps: number): boolean {
  //@ decreases steps
  return run >= 3 || (steps > 0 && j < e && spelled(text, j + 1, e, isLetterAt(text, j) ? run + 1 : 0, steps - 1));
}

function letterAfterDigit(text: string, j: number, e: number, digit: boolean, steps: number): boolean {
  //@ decreases steps
  return steps > 0 && j < e && ((digit && isLetterAt(text, j)) || letterAfterDigit(text, j + 1, e, digit || isDigitAt(text, j), steps - 1));
}

function isLetteredCodeAt(text: string, i: number): boolean {
  if (!isCodeCharAt(text, i)) return false;
  const s = codeCharStart(text, i, 13);
  const e = codeCharEnd(text, i, 13);
  if (e - s < 5 || e - s > 12 || isWordAt(text, s - 1) || isWordAt(text, e)) return false;
  const digits = digitsBetween(text, s, e, 13);
  const cue = cueBefore(text, s - 1, 0, false, true, false, 40);
  return digits * 2 >= e - s && digits < e - s && !spelled(text, s, e, 0, 13) && letterAfterDigit(text, s, e, false, 13) && cue > 0 && cue <= 4;
}

function ssnFrom(text: string, i: number, s: number): boolean {
  const join = charAt(text, s + 3);
  return (join === 45 || join === 32) && s <= i && i < s + 11 && !isDigitAt(text, s - 1) && !isLetterAt(text, s - 1) && !markedBefore(text, s)
    && runEnd(text, s, 4) === s + 3 && runEnd(text, s + 4, 3) === s + 6 && charAt(text, s + 6) === join && runEnd(text, s + 7, 5) === s + 11
    && !isLetterAt(text, s + 11) && !markedAfter(text, s + 11);
}

function isSsnDigit(text: string, i: number): boolean {
  const s = runStart(text, i, 5);
  return isDigitAt(text, i) && (ssnFrom(text, i, s) || ssnFrom(text, i, s - 4) || ssnFrom(text, i, s - 7));
}

function tokenStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && j > 0 && !isSpaceAt(text, j - 1) ? tokenStart(text, j - 1, steps - 1) : j;
}

function tokenEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && j < text.length && !isSpaceAt(text, j) ? tokenEnd(text, j + 1, steps - 1) : j;
}

function spaceStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  const c = charAt(text, j - 1);
  return steps > 0 && (c === 32 || c === 9 || c === 160) ? spaceStart(text, j - 1, steps - 1) : j;
}

function isClosingAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 46 || c === 44 || c === 33 || c === 63 || c === 59 || c === 58 || c === 41 || c === 34 || c === 39;
}

function strongFrom(text: string, s: number, j: number, e: number, steps: number): boolean {
  //@ decreases steps
  if (steps <= 0 || j >= e) return false;
  const c = charAt(text, j);
  return !isAsciiLetterAt(text, j) || (j > s && c >= 65 && c <= 90) || strongFrom(text, s, j + 1, e, steps - 1);
}

function wordEndingAt(text: string, end: number): string {
  return wordBetween(text, wordStart(text, end, 16), end);
}

function wordCloseFrom(text: string, i: number): number {
  const end = tokenEnd(text, i, 64);
  return end - 1 > tokenStart(text, i, 64) && isClosingAt(text, end - 1) ? end - 1 : end;
}

function isStatedAt(text: string, i: number): boolean {
  if (i < 0 || i >= text.length || isSpaceAt(text, i)) return false;
  const s = tokenStart(text, i, 64);
  const e = wordCloseFrom(text, i);
  const gap = spaceStart(text, s, 8);
  if (gap === s || i >= e) return false;
  const labelled = charAt(text, gap - 1) === 58 || charAt(text, gap - 1) === 61;
  const w = labelled ? spaceStart(text, gap - 1, 8) : gap;
  const said = wordEndingAt(text, w);
  const cue = said === "is" || said === "was" ? wordEndingAt(text, spaceStart(text, wordStart(text, w, 16), 8)) : said;
  return (cue === "password" || cue === "passcode" || cue === "passphrase" || cue === "pwd") && (labelled || strongFrom(text, s, s, e, 64));
}

function foldAt(text: string, i: number): number {
  const c = charAt(text, i);
  return c >= 65 && c <= 90 ? c + 32 : c;
}

function matchesFrom(text: string, word: string, at: number, k: number): boolean {
  //@ decreases word.length - k
  return k >= word.length || (foldAt(text, at + k) === foldAt(word, k) && matchesFrom(text, word, at, k + 1));
}

function occursAt(text: string, word: string, at: number): boolean {
  return word.length > 0 && 0 <= at && at + word.length <= text.length && foldAt(text, at) === foldAt(word, 0) && matchesFrom(text, word, at, 1);
}

function covers(text: string, word: string, i: number, back: number): boolean {
  //@ decreases word.length - back
  if (back < 0 || back >= word.length) return false;
  return occursAt(text, word, i - back) || covers(text, word, i, back + 1);
}

function joinedWordAfter(text: string, e: number): string {
  return (charAt(text, e) === 32 || charAt(text, e) === 45) && isLetterAt(text, e + 1) ? wordBetween(text, e + 1, wordEnd(text, e + 1, 12)) : "";
}

function namesCodeAt(text: string, j: number): boolean {
  const end = wordEnd(text, j, 16);
  const word = wordBetween(text, j, end);
  const next = joinedWordAfter(text, end);
  const cue = cueAt(text, j, end);
  return (cue > 0 && cue <= 4) || word === "login" || word === "logon" || word === "signin" || word === "mfa"
    || ((word === "sign" || word === "signing" || word === "log" || word === "logging") && (next === "in" || next === "on"))
    || (word === "one" && next === "time") || (word === "two" && (next === "factor" || next === "step"));
}

export function namesCode(text: string): boolean {
  let j = 0;
  while (j < text.length) {
    //@ invariant 0 <= j && j <= text.length
    //@ decreases text.length - j
    if (isLetterAt(text, j) && !isLetterAt(text, j - 1) && namesCodeAt(text, j)) return true;
    j = j + 1;
  }
  return false;
}

const ORDINARY_A = " not no wrong incorrect invalid right correct working broken expired expiring old new too very so the a an my your our his her in on at for to of about from with by under over written saved ";
const ORDINARY_B = " stored kept locked blocked reset changed changing missing lost gone forgotten safe secure strong weak short long longer same different being going supposed required needed asked asking ";
const ORDINARY_C = " accepted rejected refused hard difficult easy simple still now always never already really actually probably maybe what where when why how who somewhere something someone anything ";
const ORDINARY_D = " everything nothing unknown hidden showing shown fine ok okay good great bad private secret acting causing giving all just up out off that this these those it its they there here like as ";
const ORDINARY_E = " because or and but if then than set turned compromised stolen hacked known empty blank case protected only also more less again due used using ready temporary one is was are has had have ";
const ORDINARY_F = " did does do can could should would will shall must might may stuck confusing important complicated impossible annoying terrible ";
const ORDINARY_G = " getting coming becoming starting taking making keeping failing ";
const STATE_A = " wrong incorrect invalid right correct working broken expired expiring old outdated rejected accepted refused denied declined locked blocked reset changed changing missing lost gone ";
const STATE_B = " forgotten stuck hacked stolen compromised weak strong safe secure hard difficult easy confusing annoying complicated impossible short long longer different failing required needed useless ";
const PASSING = " almost not too very so still always never already up out back down somehow often quite just ";
const TALK = " please thanks thank you we he she me us i grace open sign log help tell write remember save put use go let need want think know today yesterday tomorrow which while who whose hello ";
const PIN_KINDS = " wedding safety hat lapel tie hair bobby bowling rolling push drawing firing cotter clothes brooch ";

function listsFrom(list: string, word: string, at: number): boolean {
  //@ decreases list.length - at
  if (at < 0 || at + word.length >= list.length) return false;
  return (charAt(list, at) === 32 && occursAt(list, word, at + 1) && charAt(list, at + 1 + word.length) === 32) || listsFrom(list, word, at + 1);
}

function isOrdinaryState(word: string): boolean {
  return word.length === 0 || listsFrom(ORDINARY_A, word, 0) || listsFrom(ORDINARY_B, word, 0) || listsFrom(ORDINARY_C, word, 0) || listsFrom(ORDINARY_D, word, 0) || listsFrom(ORDINARY_E, word, 0) || listsFrom(ORDINARY_F, word, 0) || listsFrom(ORDINARY_G, word, 0);
}

function isPassingWord(word: string): boolean {
  return listsFrom(PASSING, word, 0) || (word.length >= 5 && (occursAt(word, "ing", word.length - 3) || occursAt(word, "ly", word.length - 2)));
}

function reachesState(text: string, s: number, words: number): boolean {
  //@ decreases words
  const end = wordEnd(text, s, 64);
  const word = wordBetween(text, s, end);
  if (word === "") return false;
  if (listsFrom(STATE_A, word, 0) || listsFrom(STATE_B, word, 0)) return true;
  return words > 0 && isPassingWord(word) && charAt(text, end) === 32 && isLetterAt(text, end + 1) && reachesState(text, end + 1, words - 1);
}

function isTalkFrom(text: string, s: number): boolean {
  const word = wordBetween(text, s, wordEnd(text, s, 64));
  return isOrdinaryState(word) || (isPassingWord(word) && reachesState(text, s, 4));
}

function isStatingWord(word: string): boolean {
  return word === "is" || word === "was" || word === "are" || word === "were" || word === "be";
}

function statedFrom(text: string, s: number): number {
  const gap = spaceStart(text, s, 8);
  if (gap === s) return -1;
  if (charAt(text, gap - 1) === 58 || charAt(text, gap - 1) === 61) return spaceStart(text, gap - 1, 8);
  const start = wordStart(text, gap, 16);
  const word = wordBetween(text, start, gap);
  if (word === "now" || word === "actually" || word === "just") {
    const before = spaceStart(text, start, 8);
    return isStatingWord(wordEndingAt(text, before)) ? spaceStart(text, wordStart(text, before, 16), 8) : -1;
  }
  if (word === "s" && (charAt(text, start - 1) === 39 || charAt(text, start - 1) === 8217)) return start - 1;
  return isStatingWord(word) ? spaceStart(text, start, 8) : -1;
}

function isPasswordWord(word: string): boolean {
  return word === "password" || word === "passcode" || word === "passphrase" || word === "passwords" || word === "pwd" || word === "pin";
}

function isTopicAt(text: string, start: number, word: string, topic: number): boolean {
  if (topic === 2) return word === "social" || word === "ssn";
  const before = wordBefore(text, start);
  if (topic === 1) return isPasswordWord(word) && !(word === "pin" && before !== "" && listsFrom(PIN_KINDS, before, 0));
  if (topic === 3) return word === "account" && (before === "bank" || before === "checking" || before === "savings" || before === "my");
  return word === "passport" || ((word === "license" || word === "licence") && (before === "s" || before === "driver" || before === "drivers" || before === "driving"));
}

function isTopicLink(word: string): boolean {
  return word === "for" || word === "to" || word === "on" || word === "at" || word === "with" || word === "in" || word === "number" || word === "no" || word === "security";
}

function topicFrom(text: string, j: number, topic: number, words: number, joined: boolean, steps: number): number {
  //@ decreases steps
  if (steps <= 0 || j < 0 || charAt(text, j) === 10 || endsSentenceAt(text, j)) return -1;
  if (!isWordAt(text, j)) return topicFrom(text, j - 1, topic, words, joined, steps - 1);
  const start = wordStart(text, j, 16);
  const word = wordBetween(text, start, j + 1);
  if (isTopicAt(text, start, word, topic)) return joined ? start : -1;
  return words > 0 ? topicFrom(text, start - 1, topic, words - 1, isTopicLink(word), steps - 1) : -1;
}

function namesTopic(text: string, k: number, topic: number): boolean {
  return k > 0 && topicFrom(text, k - 1, topic, 6, true, 120) >= 0;
}

function isOwnedFrom(text: string, start: number, words: number): boolean {
  //@ decreases words
  const word = wordBefore(text, start);
  if (words <= 0 || word === "") return false;
  return word === "my" || word === "our" || isOwnedFrom(text, wordStart(text, start - 1, 16), words - 1);
}

function isMaidenName(text: string, k: number): boolean {
  const start = wordStart(text, k, 16);
  return k > 0 && wordBetween(text, start, k) === "name" && wordBefore(text, start) === "maiden";
}

function digitsIn(text: string, s: number, e: number): number {
  return digitsBetween(text, s, e, 64);
}

function carriesOn(text: string, s: number): boolean {
  if (isDigitAt(text, s) || isStarredAt(text, s)) return true;
  const word = wordBetween(text, s, wordEnd(text, s, 64));
  return word !== "" && !isOrdinaryState(word) && !listsFrom(TALK, word, 0);
}

function carriesOnAfter(text: string, end: number): boolean {
  return charAt(text, end) === 32 && !isClosingAt(text, end - 1) && carriesOn(text, end + 1);
}

function startsSaid(text: string, s: number): boolean {
  const k = statedFrom(text, s);
  if (k <= 0) return false;
  if (isMaidenName(text, k)) return !isTalkFrom(text, s);
  const topic = topicFrom(text, k - 1, 1, 6, true, 120);
  if (topic < 0 || !isOwnedFrom(text, topic, 4)) return false;
  const end = tokenEnd(text, s, 64);
  const e = end - 1 > s && isClosingAt(text, end - 1) ? end - 1 : end;
  return (e - s >= 4 && strongFrom(text, s, s, e, 64)) || (!isTalkFrom(text, s) && (e - s >= 4 || carriesOnAfter(text, end)));
}

function isWithinSaid(text: string, s: number, words: number): boolean {
  //@ decreases words
  if (startsSaid(text, s)) return true;
  const gap = spaceStart(text, s, 8);
  return words > 0 && 0 < gap && gap < s && !isClosingAt(text, gap - 1) && carriesOn(text, s) && isWithinSaid(text, tokenStart(text, gap, 64), words - 1);
}

function isSaidSecretAt(text: string, i: number): boolean {
  if (i < 0 || i >= text.length || isSpaceAt(text, i)) return false;
  const s = tokenStart(text, i, 64);
  const e = wordCloseFrom(text, i);
  if (i >= e) return false;
  if (isWithinSaid(text, s, 7)) return true;
  const k = statedFrom(text, s);
  if (k <= 0) return false;
  if (e - s >= 6 && digitsIn(text, s, e) >= 5 && namesTopic(text, k, 4)) return true;
  return e - s >= 4 && topicFrom(text, k - 1, 1, 6, true, 120) >= 0 && strongFrom(text, s, s, e, 64);
}

function mentionsBack(text: string, j: number, back: boolean, digits: boolean, steps: number): boolean {
  //@ decreases steps
  if (back && digits) return true;
  if (steps <= 0 || j < 0 || charAt(text, j) === 10 || endsSentenceAt(text, j)) return false;
  if (!isWordAt(text, j)) return mentionsBack(text, j - 1, back, digits, steps - 1);
  const start = wordStart(text, j, 16);
  const word = wordBetween(text, start, j + 1);
  return mentionsBack(text, start - 1, back || (word === "back" && wordBefore(text, start) === "the"),
    digits || word === "digit" || word === "digits" || word === "number" || word === "numbers" || word === "code" || word === "card", steps - 1);
}

function isSaidNumber(text: string, k: number, digits: number): boolean {
  return k > 0 && ((digits === 9 && namesTopic(text, k, 2)) || (digits >= 6 && digits <= 17 && namesTopic(text, k, 3))
    || ((digits === 3 || digits === 4) && mentionsBack(text, k - 1, false, false, 160)));
}

function isAmountWord(word: string): boolean {
  return word === "dollars" || word === "dollar" || word === "cents" || word === "points" || word === "percent" || word === "miles";
}

function isSaidDigit(text: string, i: number): boolean {
  if (!isDigitAt(text, i)) return false;
  const run = runStart(text, i, 20);
  const s = chainStart(text, run, 20);
  const long = runEnd(text, run, 20);
  const e = long - run > 9 ? long : chainEnd(text, s, 20);
  const from = long - run > 9 ? run : s;
  if (isDigitAt(text, from - 1) || i >= e || attachedBefore(text, from) || attachedAfter(text, e) || isAmountWord(wordAfter(text, e))) return false;
  const k = statedFrom(text, from);
  return isSaidNumber(text, k < 0 ? spaceStart(text, from, 8) : k, digitsBetween(text, from, e, 96));
}

function isMedicareGapAt(text: string, i: number): boolean {
  return charAt(text, i) === 45 || charAt(text, i) === 32;
}

function isAsciiWordAt(text: string, i: number): boolean {
  return isAsciiLetterAt(text, i) || (isDigitAt(text, i) && charAt(text, i) < 58);
}

function isMedicareFrom(text: string, i: number, s: number): boolean {
  const b = isMedicareGapAt(text, s + 4) ? s + 5 : s + 4;
  const c = isMedicareGapAt(text, b + 3) ? b + 4 : b + 3;
  return s <= i && i < c + 4 && !isWordAt(text, s - 1) && !isWordAt(text, c + 4)
    && isDigitAt(text, s) && charAt(text, s) !== 48 && isAsciiLetterAt(text, s + 1) && isAsciiWordAt(text, s + 2) && isDigitAt(text, s + 3)
    && isAsciiLetterAt(text, b) && isAsciiWordAt(text, b + 1) && isDigitAt(text, b + 2)
    && isAsciiLetterAt(text, c) && isAsciiLetterAt(text, c + 1) && isDigitAt(text, c + 2) && isDigitAt(text, c + 3);
}

function isMedicareAt(text: string, i: number, back: number): boolean {
  //@ decreases 13 - back
  return isAsciiWordAt(text, i) && back >= 0 && back < 13 && (isMedicareFrom(text, i, i - back) || isMedicareAt(text, i, back + 1));
}

function spokenDigits(word: string): number {
  if (word === "zero" || word === "oh" || word === "one" || word === "two" || word === "three" || word === "four" || word === "five"
    || word === "six" || word === "seven" || word === "eight" || word === "nine") return 1;
  return word === "ten" || word === "eleven" || word === "twelve" || word === "thirteen" || word === "fourteen" || word === "fifteen"
    || word === "sixteen" || word === "seventeen" || word === "eighteen" || word === "nineteen" || word === "twenty" || word === "thirty"
    || word === "forty" || word === "fifty" || word === "sixty" || word === "seventy" || word === "eighty" || word === "ninety" ? 2 : 0;
}

function isSpokenHelper(word: string): boolean {
  return word === "capital" || word === "uppercase" || word === "lowercase" || word === "double" || word === "triple" || word === "dash"
    || word === "dot" || word === "underscore" || word === "exclamation" || word === "hundred";
}

function isSpokenAt(text: string, start: number, end: number): boolean {
  const word = wordBetween(text, start, end);
  return end > start && (end - start === 1 || spokenDigits(word) > 0 || isSpokenHelper(word));
}

function isSpokenGapAt(text: string, i: number): boolean {
  const c = charAt(text, i);
  return c === 32 || c === 44 || c === 45 || c === 160 || c === 8209 || c === 8211;
}

function spokenGapStart(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isSpokenGapAt(text, j - 1) ? spokenGapStart(text, j - 1, steps - 1) : j;
}

function spokenGapEnd(text: string, j: number, steps: number): number {
  //@ decreases steps
  return steps > 0 && isSpokenGapAt(text, j) ? spokenGapEnd(text, j + 1, steps - 1) : j;
}

function spokenStart(text: string, s: number, steps: number): number {
  //@ decreases steps
  const end = spokenGapStart(text, s, 3);
  const start = wordStart(text, end, 16);
  return steps > 0 && end < s && isSpokenAt(text, start, end) ? spokenStart(text, start, steps - 1) : s;
}

function spokenCount(text: string, s: number, count: number, steps: number): number {
  //@ decreases steps
  const end = wordEnd(text, s, 16);
  if (steps <= 0 || !isSpokenAt(text, s, end)) return count;
  const word = wordBetween(text, s, end);
  return spokenCount(text, spokenGapEnd(text, end, 3), count + (end - s === 1 ? 1 : spokenDigits(word)), steps - 1);
}

function allSpokenDigits(text: string, s: number, steps: number): boolean {
  //@ decreases steps
  const end = wordEnd(text, s, 16);
  if (steps <= 0 || !isSpokenAt(text, s, end)) return true;
  return (spokenDigits(wordBetween(text, s, end)) > 0 || isDigitAt(text, s)) && allSpokenDigits(text, spokenGapEnd(text, end, 3), steps - 1);
}

function hasNumberWord(text: string, s: number, steps: number): boolean {
  //@ decreases steps
  const end = wordEnd(text, s, 16);
  if (steps <= 0 || !isSpokenAt(text, s, end)) return false;
  return end - s > 1 || hasNumberWord(text, spokenGapEnd(text, end, 3), steps - 1);
}

function isSpokenSecretAt(text: string, i: number): boolean {
  if (!isWordAt(text, i)) return false;
  const word = wordStart(text, i, 16);
  if (!isSpokenAt(text, word, wordEnd(text, word, 16))) return false;
  const s = spokenStart(text, word, 40);
  const count = spokenCount(text, s, 0, 40);
  if (count < 3) return false;
  const digits = allSpokenDigits(text, s, 40) && hasNumberWord(text, s, 40);
  if (digits && count >= 13) return true;
  const gap = spaceStart(text, s, 8);
  const stated = statedFrom(text, s);
  const k = stated < 0 ? gap : stated;
  if (k > 0 && count >= 4 && namesTopic(text, k, 1)) return true;
  if (!digits || k <= 0) return false;
  const cue = cueBefore(text, s - 1, 0, false, true, false, 40);
  return cue === 3 || (cue === 4 && count >= 4) || isSaidNumber(text, k, count);
}

function isToldAt(text: string, i: number): boolean {
  return isSaidSecretAt(text, i) || isSaidDigit(text, i) || isMedicareAt(text, i, 0) || isSpokenSecretAt(text, i);
}

function isDetectedAt(text: string, i: number): boolean {
  return isCardDigit(text, i) || isCodeDigit(text, i) || isChainCodeDigit(text, i) || isLetteredCodeAt(text, i)
    || isSsnDigit(text, i) || isStatedAt(text, i) || isToldAt(text, i);
}

export function isPrivateAt(text: string, passwords: string[], i: number): boolean {
  return isDetectedAt(text, i) || passwords.some((word) => word.length >= 4 && covers(text, word, i, 0));
}

function hidesPassword(text: string, passwords: string[], i: number): boolean {
  //@ ensures \result === exists(m, 0 <= m && m < passwords.length && passwords[m].length >= 4 && covers(text, passwords[m], i, 0))
  let j = 0;
  while (j < passwords.length) {
    //@ invariant 0 <= j && j <= passwords.length
    //@ invariant forall(m, 0 <= m && m < j ==> !(passwords[m].length >= 4 && covers(text, passwords[m], i, 0)))
    const word = passwords[j];
    let back = 0;
    while (word.length >= 4 && back < word.length) {
      //@ invariant 0 <= back && back <= word.length
      //@ invariant covers(text, word, i, 0) === covers(text, word, i, back)
      if (occursAt(text, word, i - back)) return true;
      back = back + 1;
    }
    j = j + 1;
  }
  return false;
}

function mustHide(text: string, passwords: string[], i: number): boolean {
  //@ ensures \result === isPrivateAt(text, passwords, i)
  return isDetectedAt(text, i) || hidesPassword(text, passwords, i);
}

function privateMarks(text: string, passwords: string[]): boolean[] {
  //@ ensures \result.length === text.length
  //@ ensures forall(k, 0 <= k && k < text.length ==> \result[k] === isPrivateAt(text, passwords, k))
  const marks: boolean[] = [];
  let i = 0;
  while (i < text.length) {
    //@ invariant 0 <= i && i <= text.length
    //@ invariant marks.length === i
    //@ invariant forall(k, 0 <= k && k < i ==> marks[k] === isPrivateAt(text, passwords, k))
    const mark = mustHide(text, passwords, i);
    marks.push(mark);
    i = i + 1;
  }
  return marks;
}

function starMarked(text: string, marks: boolean[]): string {
  //@ requires marks.length === text.length
  //@ ensures \result.length === text.length
  //@ ensures forall(k, 0 <= k && k < text.length ==> (marks[k] ? \result.charCodeAt(k) === 42 : \result.charCodeAt(k) === text.charCodeAt(k)))
  let out = "";
  let i = 0;
  while (i < text.length) {
    //@ invariant 0 <= i && i <= text.length
    //@ invariant out.length === i
    //@ invariant forall(k, 0 <= k && k < i ==> (marks[k] ? out.charCodeAt(k) === 42 : out.charCodeAt(k) === text.charCodeAt(k)))
    out = out + (marks[i] ? "*" : text.slice(i, i + 1));
    i = i + 1;
  }
  return out;
}

function maskOnce(text: string, passwords: string[]): string {
  //@ ensures \result.length === text.length
  //@ ensures forall(k, 0 <= k && k < text.length ==> (isPrivateAt(text, passwords, k) ? \result.charCodeAt(k) === 42 : \result.charCodeAt(k) === text.charCodeAt(k)))
  return starMarked(text, privateMarks(text, passwords));
}

function hidden(length: number): string {
  //@ ensures \result.length === length || length < 0
  //@ ensures forall(k, 0 <= k && k < \result.length ==> \result.charCodeAt(k) === 42)
  let out = "";
  while (out.length < length) {
    //@ invariant out.length <= length || length < 0
    //@ invariant forall(k, 0 <= k && k < out.length ==> out.charCodeAt(k) === 42)
    //@ decreases length - out.length
    out = out + "*";
  }
  return out;
}

export function withhold(leaving: Leaving): string {
  //@ ensures \result.length === leaving.text.length
  //@ ensures forall(k, 0 <= k && k < leaving.text.length ==> \result.charCodeAt(k) === 42 || \result.charCodeAt(k) === leaving.text.charCodeAt(k))
  //@ ensures forall(k, 0 <= k && k < leaving.text.length && isPrivateAt(leaving.text, leaving.passwords, k) ==> \result.charCodeAt(k) === 42)
  //@ ensures forall(k, 0 <= k && k < leaving.text.length ==> !isPrivateAt(leaving.text, leaving.passwords, k)) ==> \result === leaving.text
  //@ ensures forall(k, 0 <= k && k < \result.length && isPrivateAt(\result, leaving.passwords, k) ==> \result.charCodeAt(k) === 42)
  //@ ensures forall(j, forall(at, 0 <= j && j < leaving.passwords.length && leaving.passwords[j].length >= 4 && forall(k, 0 <= k && k < leaving.passwords[j].length ==> leaving.passwords[j].charCodeAt(k) !== 42) ==> !occursAt(\result, leaving.passwords[j], at)))
  const text = leaving.text;
  const passwords = leaving.passwords;
  let out = text;
  let next = maskOnce(text, passwords);
  let rounds = 0;
  while (next !== out && rounds < text.length) {
    //@ invariant out.length === text.length && next.length === text.length
    //@ invariant forall(k, 0 <= k && k < text.length ==> out.charCodeAt(k) === 42 || out.charCodeAt(k) === text.charCodeAt(k))
    //@ invariant forall(k, 0 <= k && k < text.length && isPrivateAt(text, passwords, k) ==> next.charCodeAt(k) === 42)
    //@ invariant forall(k, 0 <= k && k < text.length ==> (isPrivateAt(out, passwords, k) ? next.charCodeAt(k) === 42 : next.charCodeAt(k) === out.charCodeAt(k)))
    //@ invariant forall(k, 0 <= k && k < text.length ==> !isPrivateAt(text, passwords, k)) ==> out === text && next === out
    //@ decreases text.length - rounds
    out = next;
    next = maskOnce(out, passwords);
    rounds = rounds + 1;
  }
  if (next !== out) return hidden(text.length);
  //@ assert forall(k, 0 <= k && k < out.length && isPrivateAt(out, passwords, k) ==> out.charCodeAt(k) === 42)
  //@ assert forall(j, forall(at, 0 <= j && j < passwords.length && passwords[j].length >= 4 && occursAt(out, passwords[j], at) ==> covers(out, passwords[j], at, 0)))
  return out;
}
