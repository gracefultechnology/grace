//@ backend dafny
// spec/app/conversation.md, "Grace never hears herself"; spec/app/conversation.md, "Words she adds before Grace replies join the same request"; spec/app/conversation.md, "A spoken answer is a clear yes or no or the words of an offered answer"

function lowerAt(text: string, i: number): number {
  if (i < 0 || i >= text.length) return 32;
  const c = text.charCodeAt(i);
  if (c >= 65 && c <= 90) return c + 32;
  if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || (c >= 192 && c <= 591 && c !== 215 && c !== 247)) return c;
  if (c === 39 || c === 8217) return 39;
  return 32;
}

function inWord(text: string, i: number): boolean {
  return lowerAt(text, i) !== 32;
}

function startsWord(text: string, i: number): boolean {
  return inWord(text, i) && !inWord(text, i - 1);
}

function wordEnd(text: string, i: number): number {
  //@ decreases text.length - i
  if (i < 0 || i >= text.length || !inWord(text, i)) return i;
  return wordEnd(text, i + 1);
}

function sameFrom(a: string, i: number, b: string, k: number, n: number): boolean {
  //@ requires n >= 0
  //@ decreases n
  if (n === 0) return true;
  return lowerAt(a, i) === lowerAt(b, k) && sameFrom(a, i + 1, b, k + 1, n - 1);
}

function wordIs(text: string, i: number, j: number, word: string): boolean {
  return j - i === word.length && sameFrom(text, i, word, 0, word.length);
}

function wordAtIs(text: string, at: number, a: string, i: number, j: number): boolean {
  return j - i > 0 && startsWord(text, at) && wordEnd(text, at) - at === j - i && sameFrom(text, at, a, i, j - i);
}

function hasWordFrom(text: string, at: number, a: string, i: number, j: number): boolean {
  //@ decreases text.length - at
  if (at >= text.length) return false;
  return wordAtIs(text, at, a, i, j) || hasWordFrom(text, at + 1, a, i, j);
}

function hasWord(text: string, a: string, i: number, j: number): boolean {
  return hasWordFrom(text, 0, a, i, j);
}

function wordsFrom(text: string, at: number): number {
  //@ decreases text.length - at
  if (at >= text.length) return 0;
  return (startsWord(text, at) ? 1 : 0) + wordsFrom(text, at + 1);
}

function sharedFrom(heard: string, at: number, other: string): number {
  //@ decreases heard.length - at
  if (at >= heard.length) return 0;
  const here = startsWord(heard, at) && hasWord(other, heard, at, wordEnd(heard, at)) ? 1 : 0;
  return here + sharedFrom(heard, at + 1, other);
}

export function echoes(heard: string, spoken: string): boolean {
  //@ ensures \result ==> wordsFrom(heard, 0) > 0 && sharedFrom(heard, 0, spoken) * 10 >= wordsFrom(heard, 0) * 7
  const total = wordsFrom(heard, 0);
  return total > 0 && sharedFrom(heard, 0, spoken) * 10 >= total * 7;
}

function lastWordsStart(text: string, at: number, count: number): number {
  //@ decreases at
  if (at <= 0 || count <= 0) return at;
  return lastWordsStart(text, at - 1, startsWord(text, at - 1) ? count - 1 : count);
}

function onlyWordsFrom(heard: string, at: number, spoken: string, from: number): boolean {
  //@ decreases heard.length - at
  if (at >= heard.length) return true;
  const fits = !startsWord(heard, at) || hasWordFrom(spoken, from, heard, at, wordEnd(heard, at));
  return fits && onlyWordsFrom(heard, at + 1, spoken, from);
}

export function repeatsLastWords(heard: string, spoken: string): boolean {
  const total = wordsFrom(heard, 0);
  return total > 0 && onlyWordsFrom(heard, 0, spoken, lastWordsStart(spoken, spoken.length, total));
}

function isYes(text: string, i: number, j: number): boolean {
  return wordIs(text, i, j, "yes") || wordIs(text, i, j, "yeah") || wordIs(text, i, j, "yep") || wordIs(text, i, j, "yup") ||
    wordIs(text, i, j, "sure") || wordIs(text, i, j, "okay") || wordIs(text, i, j, "ok");
}

function isNo(text: string, i: number, j: number): boolean {
  return wordIs(text, i, j, "no") || wordIs(text, i, j, "nope") || wordIs(text, i, j, "don't") || wordIs(text, i, j, "dont") ||
    wordIs(text, i, j, "cancel") || wordIs(text, i, j, "stop");
}

function isNot(text: string, i: number, j: number): boolean {
  return wordIs(text, i, j, "not") || wordIs(text, i, j, "maybe") || wordIs(text, i, j, "isn't") || wordIs(text, i, j, "isnt");
}

function isFiller(text: string, i: number, j: number): boolean {
  return j - i < 4 || wordIs(text, i, j, "that") || wordIs(text, i, j, "this") || wordIs(text, i, j, "with") ||
    wordIs(text, i, j, "what") || wordIs(text, i, j, "would") || wordIs(text, i, j, "could") || wordIs(text, i, j, "should") ||
    wordIs(text, i, j, "shall") || wordIs(text, i, j, "want") || wordIs(text, i, j, "like") || wordIs(text, i, j, "please") ||
    wordIs(text, i, j, "just") || wordIs(text, i, j, "about") || wordIs(text, i, j, "have") || wordIs(text, i, j, "from") ||
    wordIs(text, i, j, "your") || wordIs(text, i, j, "there") || wordIs(text, i, j, "then") || wordIs(text, i, j, "when") ||
    wordIs(text, i, j, "okay") || wordIs(text, i, j, "yeah") || wordIs(text, i, j, "nope") || wordIs(text, i, j, "sure") ||
    wordIs(text, i, j, "don't") || wordIs(text, i, j, "dont") || wordIs(text, i, j, "cancel");
}

function anyWord(text: string, at: number, kind: number): boolean {
  //@ decreases text.length - at
  if (at >= text.length) return false;
  const end = wordEnd(text, at);
  const here = startsWord(text, at) &&
    (kind === 0 ? isYes(text, at, end) : kind === 1 ? isNo(text, at, end) : isNot(text, at, end));
  return here || anyWord(text, at + 1, kind);
}

function isThatIsRight(text: string, i: number, j: number): boolean {
  return wordIs(text, i, j, "right") || wordIs(text, i, j, "correct") || wordIs(text, i, j, "that's") || wordIs(text, i, j, "thats") ||
    wordIs(text, i, j, "that") || wordIs(text, i, j, "is") || wordIs(text, i, j, "it") || wordIs(text, i, j, "please") ||
    wordIs(text, i, j, "grace") || wordIs(text, i, j, "thanks") || wordIs(text, i, j, "thank") || wordIs(text, i, j, "you") ||
    isYes(text, i, j);
}

function onlyThatIsRight(text: string, at: number): boolean {
  //@ decreases text.length - at
  if (at >= text.length) return true;
  return (!startsWord(text, at) || isThatIsRight(text, at, wordEnd(text, at))) && onlyThatIsRight(text, at + 1);
}

function saysRight(text: string): boolean {
  return hasWord(text, "right", 0, 5) || hasWord(text, "correct", 0, 7);
}

function agrees(text: string): boolean {
  const start = firstWordStart(text, 0);
  const asks = wordIs(text, start, wordEnd(text, start), "is");
  const it = hasWord(text, "it", 0, 2) && (hasWord(text, "that's", 0, 6) || hasWord(text, "thats", 0, 5) || hasWord(text, "that is", 0, 4));
  return onlyThatIsRight(text, 0) && !asks && (saysRight(text) || it);
}

function isPoliteNo(text: string, i: number, j: number): boolean {
  return isNo(text, i, j) || isNot(text, i, j) || wordIs(text, i, j, "thanks") || wordIs(text, i, j, "thank") ||
    wordIs(text, i, j, "you") || wordIs(text, i, j, "please") || wordIs(text, i, j, "grace") || wordIs(text, i, j, "i") ||
    wordIs(text, i, j, "i'm") || wordIs(text, i, j, "i'd") || wordIs(text, i, j, "me") || wordIs(text, i, j, "it") ||
    wordIs(text, i, j, "it's") || wordIs(text, i, j, "that") || wordIs(text, i, j, "that's") || wordIs(text, i, j, "this") ||
    wordIs(text, i, j, "do") || wordIs(text, i, j, "want") || wordIs(text, i, j, "to") || wordIs(text, i, j, "need") ||
    wordIs(text, i, j, "now") || wordIs(text, i, j, "today") || wordIs(text, i, j, "a") || wordIs(text, i, j, "the") ||
    wordIs(text, i, j, "all") || wordIs(text, i, j, "right") || wordIs(text, i, j, "okay") || wordIs(text, i, j, "ok") ||
    wordIs(text, i, j, "good") || wordIs(text, i, j, "fine") || wordIs(text, i, j, "well") || wordIs(text, i, j, "oh") ||
    wordIs(text, i, j, "um") || wordIs(text, i, j, "uh") || wordIs(text, i, j, "just") || wordIs(text, i, j, "really");
}

function anyAnswerHas(answers: string[], k: number, heard: string, i: number, j: number): boolean {
  //@ decreases answers.length - k
  if (k < 0 || k >= answers.length) return false;
  return hasWord(answers[k], heard, i, j) || anyAnswerHas(answers, k + 1, heard, i, j);
}

function saysMoreThanNo(heard: string, at: number, question: string, answers: string[]): boolean {
  //@ decreases heard.length - at
  if (at >= heard.length) return false;
  const end = wordEnd(heard, at);
  const here = startsWord(heard, at) && !isPoliteNo(heard, at, end) && !isYes(heard, at, end) && !hasWord(question, heard, at, end) && !anyAnswerHas(answers, 0, heard, at, end);
  return here || saysMoreThanNo(heard, at + 1, question, answers);
}

export function stopsShort(text: string): boolean {
  const start = lastWordsStart(text, text.length, 1);
  const end = wordEnd(text, start);
  return wordsFrom(text, 0) > 1 && (wordIs(text, start, end, "is") || wordIs(text, start, end, "it's") ||
    wordIs(text, start, end, "and") || wordIs(text, start, end, "or") || wordIs(text, start, end, "but") ||
    wordIs(text, start, end, "because") || wordIs(text, start, end, "the") || wordIs(text, start, end, "a") ||
    wordIs(text, start, end, "an") || wordIs(text, start, end, "my") || wordIs(text, start, end, "our") ||
    wordIs(text, start, end, "of") || wordIs(text, start, end, "to") || wordIs(text, start, end, "at"));
}

function firstWordStart(text: string, at: number): number {
  //@ decreases text.length - at
  if (at >= text.length || startsWord(text, at)) return at;
  return firstWordStart(text, at + 1);
}

function opensWith(text: string, kind: number): boolean {
  const start = firstWordStart(text, 0);
  const end = wordEnd(text, start);
  return start < end && (kind === 0 ? isYes(text, start, end) : isNo(text, start, end) || isNot(text, start, end));
}

function containsAll(heard: string, answer: string, at: number): boolean {
  //@ decreases answer.length - at
  if (at >= answer.length) return true;
  const fits = !startsWord(answer, at) || hasWord(heard, answer, at, wordEnd(answer, at));
  return fits && containsAll(heard, answer, at + 1);
}

function says(heard: string, answer: string): boolean {
  return wordsFrom(answer, 0) > 0 && containsAll(heard, answer, 0);
}

function onlyMatch(heard: string, answers: string[], kind: number, i: number, found: number): number {
  //@ decreases answers.length - i
  if (i < 0 || i >= answers.length) return found;
  const hit = kind === 2 ? says(heard, answers[i]) : opensWith(answers[i], kind);
  if (!hit) return onlyMatch(heard, answers, kind, i + 1, found);
  if (found === -1) return onlyMatch(heard, answers, kind, i + 1, i);
  return onlyMatch(heard, answers, kind, i + 1, -2);
}

function sharesContent(heard: string, at: number, other: string): boolean {
  //@ decreases heard.length - at
  if (at >= heard.length) return false;
  const end = wordEnd(heard, at);
  const here = startsWord(heard, at) && !isFiller(heard, at, end) && hasWord(other, heard, at, end);
  return here || sharesContent(heard, at + 1, other);
}

function aboutAnswers(heard: string, answers: string[], i: number): boolean {
  //@ decreases answers.length - i
  if (i < 0 || i >= answers.length) return false;
  return sharesContent(heard, 0, answers[i]) || aboutAnswers(heard, answers, i + 1);
}

export interface SpokenAnswer { kind: "Answer" | "Unclear" | "Request"; index: number }

export function spokenAnswer(heard: string, question: string, answers: string[]): SpokenAnswer {
  //@ ensures \result.kind === "Answer" ==> 0 <= \result.index && \result.index < answers.length
  //@ ensures \result.kind !== "Answer" ==> \result.index === -1
  //@ ensures answers.length === 0 ==> \result.kind === "Request"
  //@ ensures \result.kind === "Answer" ==> says(heard, answers[\result.index]) || ((anyWord(heard, 0, 0) || agrees(heard)) !== anyWord(heard, 0, 1) && !anyWord(heard, 0, 2))
  if (answers.length === 0) return { kind: "Request", index: -1 };
  const named = onlyMatch(heard, answers, 2, 0, -1);
  if (0 <= named && named < answers.length && says(heard, answers[named])) return { kind: "Answer", index: named };
  const right = agrees(heard);
  const yes = anyWord(heard, 0, 0) || right;
  const no = anyWord(heard, 0, 1);
  const more = saysMoreThanNo(heard, 0, question, answers);
  if (no && !yes && more) return { kind: "Request", index: -1 };
  if (yes !== no && !anyWord(heard, 0, 2)) {
    const chosen = onlyMatch(heard, answers, yes ? 0 : 1, 0, -1);
    if (0 <= chosen && chosen < answers.length) return { kind: "Answer", index: chosen };
  }
  const notRight = saysRight(heard) && anyWord(heard, 0, 2);
  const repeats = yes || no || notRight || sharesContent(heard, 0, question) || aboutAnswers(heard, answers, 0);
  if (named === -2 || (yes && (no || anyWord(heard, 0, 2))) || (repeats && (right || !more))) return { kind: "Unclear", index: -1 };
  return { kind: "Request", index: -1 };
}
