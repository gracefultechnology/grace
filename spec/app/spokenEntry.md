# Characters she says into a box

Some boxes need exact characters: a password, a texted code, a phone number,
a membership code. This library turns the words the recogniser returns into
those characters, and nothing else. It holds no state of its own, keeps
nothing and sends nothing. The shell keeps one entry for the box she tapped,
hands it the words of each update and draws what it returns.

The words of a box are private, whatever they spell. They stay in that box's
entry. They are never a message in the [conversation](./conversation.md),
never part of what Grace is told, and never logged. No box in the app listens
yet: every password, code and card number is still typed, and the rules that
say so stand until a box that listens replaces them.

## Story: Say a password or code one character at a time

> As Margaret filling in a password or a code, I want to say it one character
> at a time, with my capitals, dashes and pauses, and to put a slip right by
> saying so, so that the box holds exactly what I mean.

### Spoken letters, numbers and symbols become the characters she means

A letter is small unless she says capital, uppercase or big, or has said all
caps. The recogniser's own capitals mean nothing. A letter can be said by its
name, as in "bee" and "zee", with a word that starts with it, as in "D as in
boy", or by two or more alphabet words in a row, as in "Bravo Tango". When the
letter and its word disagree and sound alike, the word wins, so "D as in boy"
is b. "Double" and "triple" repeat the next character, and "double u" is w.

Numbers are typed digit by digit: "twenty four" is 24 and "nineteen forty two"
is 1942. "Oh" is a zero beside a digit and in a box that takes numbers, and
the letter o otherwise. The letter O on its own stays a letter in a password.
Symbols go by their common names, in one word or two.

Some words are also ordinary words: a, I, be, see, are, you, why, at, to, for,
ate. They count only beside a character that is sure, or after "letter",
"number" or "capital". Quint has no way to write a double quotation mark or
to escape a backslash, so those two characters are named here and the shell
writes them.

```quint
type EntryKind = PasswordEntry | NumberCode | PhoneNumber | MembershipCode
type SpokenWord = { said: str, starts: str }
type Naming = { said: str, types: str }
type TwoDigits = { said: str, tens: str, units: str }
type Meaning = { types: List[str], sure: bool }

pure val quotationCharacter = "quotation mark"
pure val backslashCharacter = "backslash"
pure val letterCases: List[Naming] = List(
  { said: "a", types: "A" }, { said: "b", types: "B" }, { said: "c", types: "C" }, { said: "d", types: "D" },
  { said: "e", types: "E" }, { said: "f", types: "F" }, { said: "g", types: "G" }, { said: "h", types: "H" },
  { said: "i", types: "I" }, { said: "j", types: "J" }, { said: "k", types: "K" }, { said: "l", types: "L" },
  { said: "m", types: "M" }, { said: "n", types: "N" }, { said: "o", types: "O" }, { said: "p", types: "P" },
  { said: "q", types: "Q" }, { said: "r", types: "R" }, { said: "s", types: "S" }, { said: "t", types: "T" },
  { said: "u", types: "U" }, { said: "v", types: "V" }, { said: "w", types: "W" }, { said: "x", types: "X" },
  { said: "y", types: "Y" }, { said: "z", types: "Z" })
pure val letterNames: List[Naming] = List(
  { said: "bee", types: "b" }, { said: "cee", types: "c" }, { said: "dee", types: "d" }, { said: "eff", types: "f" },
  { said: "gee", types: "g" }, { said: "aitch", types: "h" }, { said: "jay", types: "j" }, { said: "kay", types: "k" },
  { said: "el", types: "l" }, { said: "ell", types: "l" }, { said: "em", types: "m" }, { said: "en", types: "n" },
  { said: "pee", types: "p" }, { said: "cue", types: "q" }, { said: "queue", types: "q" }, { said: "ess", types: "s" },
  { said: "tee", types: "t" }, { said: "vee", types: "v" }, { said: "ex", types: "x" }, { said: "wye", types: "y" },
  { said: "zee", types: "z" }, { said: "zed", types: "z" })
pure val digitNames: List[Naming] = List(
  { said: "0", types: "0" }, { said: "1", types: "1" }, { said: "2", types: "2" }, { said: "3", types: "3" },
  { said: "4", types: "4" }, { said: "5", types: "5" }, { said: "6", types: "6" }, { said: "7", types: "7" },
  { said: "8", types: "8" }, { said: "9", types: "9" },
  { said: "zero", types: "0" }, { said: "one", types: "1" }, { said: "two", types: "2" }, { said: "three", types: "3" },
  { said: "four", types: "4" }, { said: "five", types: "5" }, { said: "six", types: "6" }, { said: "seven", types: "7" },
  { said: "eight", types: "8" }, { said: "nine", types: "9" })
pure val numberNames: List[TwoDigits] = List(
  { said: "ten", tens: "1", units: "0" }, { said: "eleven", tens: "1", units: "1" }, { said: "twelve", tens: "1", units: "2" },
  { said: "thirteen", tens: "1", units: "3" }, { said: "fourteen", tens: "1", units: "4" }, { said: "fifteen", tens: "1", units: "5" },
  { said: "sixteen", tens: "1", units: "6" }, { said: "seventeen", tens: "1", units: "7" }, { said: "eighteen", tens: "1", units: "8" },
  { said: "nineteen", tens: "1", units: "9" }, { said: "twenty", tens: "2", units: "0" }, { said: "thirty", tens: "3", units: "0" },
  { said: "forty", tens: "4", units: "0" }, { said: "fifty", tens: "5", units: "0" }, { said: "sixty", tens: "6", units: "0" },
  { said: "seventy", tens: "7", units: "0" }, { said: "eighty", tens: "8", units: "0" }, { said: "ninety", tens: "9", units: "0" })
pure val symbolNames: List[Naming] = List(
  { said: "dot", types: "." }, { said: "period", types: "." }, { said: "dash", types: "-" }, { said: "hyphen", types: "-" },
  { said: "minus", types: "-" }, { said: "underscore", types: "_" }, { said: "hash", types: "#" }, { said: "hashtag", types: "#" },
  { said: "pound", types: "#" }, { said: "star", types: "*" }, { said: "asterisk", types: "*" }, { said: "ampersand", types: "&" },
  { said: "percent", types: "%" }, { said: "dollar", types: "$" }, { said: "plus", types: "+" }, { said: "equal", types: "=" },
  { said: "equals", types: "=" }, { said: "slash", types: "/" }, { said: "backslash", types: backslashCharacter },
  { said: "comma", types: "," }, { said: "colon", types: ":" }, { said: "semicolon", types: ";" }, { said: "apostrophe", types: "'" },
  { said: "quote", types: quotationCharacter }, { said: "tilde", types: "~" }, { said: "caret", types: "^" },
  { said: "pipe", types: "|" }, { said: "backtick", types: "`" }, { said: "bang", types: "!" }, { said: "space", types: " " })
pure val symbolCharacters: List[str] = List(".", "-", "_", "#", "*", "&", "%", "$", "+", "=", "/", backslashCharacter, ",", ":", ";",
  "'", quotationCharacter, "~", "^", "|", "`", "!", " ", "@", "?", "(", ")", "[", "]", "{", "}", "<", ">")
pure val soundsLike: List[Naming] = List(
  { said: "a", types: "a" }, { said: "i", types: "i" }, { said: "be", types: "b" }, { said: "see", types: "c" },
  { said: "sea", types: "c" }, { said: "eye", types: "i" }, { said: "oh", types: "o" }, { said: "pea", types: "p" },
  { said: "are", types: "r" }, { said: "tea", types: "t" }, { said: "you", types: "u" }, { said: "why", types: "y" },
  { said: "at", types: "@" }, { said: "point", types: "." }, { said: "won", types: "1" }, { said: "to", types: "2" },
  { said: "too", types: "2" }, { said: "for", types: "4" }, { said: "ate", types: "8" })

pure def typesFor(names: List[Naming], said: str): str =
  names.foldl("", (found, n) => if (n.said == said) n.types else found)
pure def capitalOf(c: str): str = {
  val upper = typesFor(letterCases, c)
  if (upper == "") c else upper
}
pure def isCapital(c: str): bool = letterCases.some(n => n.types == c)
pure def isLetter(c: str): bool = letterCases.some(n => n.said == c or n.types == c)
pure def isDigit(c: str): bool = digitNames.some(n => n.types == c)
pure def takesOnlyNumbers(kind: EntryKind): bool = kind == NumberCode or kind == PhoneNumber
pure def surely(types: str): Meaning = { types: List(types), sure: true }
pure val nothingMeant: Meaning = { types: List(), sure: false }
pure def meaningOf(said: str): Meaning = {
  val number = numberNames.foldl({ said: "", tens: "", units: "" }, (found, n) => if (n.said == said) n else found)
  val alike = typesFor(soundsLike, said)
  if (alike != "") { types: List(alike), sure: false }
  else if (typesFor(letterCases, said) != "") surely(said)
  else if (typesFor(digitNames, said) != "") surely(typesFor(digitNames, said))
  else if (number.said != "") { types: List(number.tens, number.units), sure: true }
  else if (typesFor(letterNames, said) != "") surely(typesFor(letterNames, said))
  else if (typesFor(symbolNames, said) != "") surely(typesFor(symbolNames, said))
  else if (symbolCharacters.includes(said)) surely(said)
  else nothingMeant
}
pure def meaningIn(kind: EntryKind, said: str): Meaning = {
  val meant = meaningOf(said)
  if (kind == PasswordEntry) meant
  else if (kind == MembershipCode) (if (meant.types.every(c => isLetter(c) or isDigit(c))) meant else nothingMeant)
  else if (said == "o") surely("0")
  else if (said == "oh") { types: List("0"), sure: false }
  else if (meant.types.every(c => isDigit(c))) meant
  else nothingMeant
}
pure val alphabetWords: List[str] = List("alpha", "alfa", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india",
  "juliet", "juliett", "kilo", "lima", "mike", "november", "oscar", "papa", "quebec", "romeo", "sierra", "tango", "uniform",
  "victor", "whiskey", "whisky", "xray", "yankee", "zulu")
pure val likeSounding: List[List[str]] = List(
  List("b", "c", "d", "e", "g", "p", "t", "v", "z"), List("a", "h", "j", "k"), List("m", "n"), List("f", "s", "x"),
  List("i", "y"), List("q", "u", "w"))
pure def soundAlike(one: str, other: str): bool =
  one == other or likeSounding.some(group => group.includes(one) and group.includes(other))
pure def letterMeant(letter: str, starts: str): str = if (starts != "" and soundAlike(letter, starts)) starts else letter

pure def lawTheWordWinsOnlyWhenTheySoundAlike(letter: str, starts: str): bool =
  (letterMeant(letter, starts) == starts and starts != "" and soundAlike(letter, starts)) or letterMeant(letter, starts) == letter
pure def lawANumberBoxTakesOnlyDigits(kind: EntryKind, said: str): bool =
  takesOnlyNumbers(kind) implies (said == "o" or said == "oh" or meaningIn(kind, said).types.every(c => isDigit(c)))
pure val saidValues = Set("a", "b", "seven", "twenty", "oh", "o", "dash", "at", "biscuit", "?")
pure val letterValues = Set("b", "d", "k", "m")
pure val startsValues = Set("", "b", "n", "o")
```

### Every character she says stays in order and none is cut without a word

What she has said so far is in two parts. The settled characters are done.
The latest ones are drawn lighter, because the next word may still show what
they were: "twenty" then "four", "D" then "as in boy", "Z" then "instead of a
Y". A capital, a double or half of a symbol's name shows no character until
the next word, only a mark that it is waiting.

A code has a length and a phone number has ten digits. A digit that does not
fit is refused, and the entry says so, never dropped quietly. The leading 1 of
a United States phone number is not one of the ten. Dashes, spaces and
brackets she says in a number are left out.

```quint
type Shift = AsSaid | NextCapital
type EntryNotice = QuietNotice | NoSuchCharacter | NoMoreRoom
type LatestPiece = { types: List[str], letter: str, heard: List[SpokenWord], tens: bool, ohs: bool, alphabet: bool, under: List[str] }
type LastSwap = { at: int, was: str, becomes: str }
type SpokenEntry = {
  kind: EntryKind, room: int, settled: List[str], latest: LatestPiece, loose: List[SpokenWord],
  half: str, shift: Shift, times: int, named: bool, caps: bool, beside: bool,
  held: bool, talk: List[SpokenWord], corrected: bool, before: List[str], swap: LastSwap, notice: EntryNotice
}
type Filled = { box: List[str], full: bool }

pure val noPiece: LatestPiece = { types: List(), letter: "", heard: List(), tens: false, ohs: false, alphabet: false, under: List() }
pure val noSwap: LastSwap = { at: -1, was: "", becomes: "" }
pure def roomIn(kind: EntryKind, codeLength: int): int =
  if (kind == PhoneNumber) 10 else if (kind == MembershipCode) 16 else if (kind == NumberCode) codeLength else 0
pure def entryHolding(kind: EntryKind, codeLength: int, box: List[str]): SpokenEntry = {
  kind: kind, room: roomIn(kind, codeLength), settled: box, latest: noPiece, loose: List(),
  half: "", shift: AsSaid, times: 1, named: false, caps: false, beside: false,
  held: false, talk: List(), corrected: false, before: box, swap: noSwap, notice: QuietNotice
}
pure def sureBox(entry: SpokenEntry): List[str] = entry.settled.concat(entry.latest.types)
pure def placed(kind: EntryKind, room: int, sofar: Filled, c: str): Filled =
  if (kind == PhoneNumber and sofar.box.length() == 0 and c == "1") sofar
  else if (room > 0 and sofar.box.length() >= room) { ...sofar, full: true }
  else { ...sofar, box: sofar.box.append(c) }
pure def filled(kind: EntryKind, room: int, box: List[str], types: List[str]): Filled =
  types.foldl({ box: box, full: false }, (r, c) => placed(kind, room, r, c))
pure def cased(entry: SpokenEntry, c: str): str =
  if (entry.shift == NextCapital or entry.caps or entry.kind == MembershipCode) capitalOf(c) else c
pure def withLoose(entry: SpokenEntry, zero: bool, types: List[str], w: SpokenWord): List[str] = {
  val meant = meaningIn(entry.kind, w.said)
  if (meant.sure) types
  else if (w.said == "oh" and zero) types.append("0")
  else types.concat(meant.types.listMap(c => if (entry.caps or entry.kind == MembershipCode) capitalOf(c) else c))
}
pure def looseTypes(entry: SpokenEntry, zero: bool): List[str] =
  entry.loose.foldl(List(), (types, w) => withLoose(entry, zero, types, w))
pure def repeated(types: List[str], times: int): List[str] =
  if (times == 3) types.concat(types).concat(types) else if (times == 2) types.concat(types) else types
pure def firstOf(types: List[str], count: int): List[str] =
  types.foldl(List(), (kept, c) => if (kept.length() < count) kept.append(c) else kept)
pure def typeOn(entry: SpokenEntry, heard: List[SpokenWord], meant: List[str], alphabet: bool): SpokenEntry = {
  val zero = isDigit(meant.nthOr(0, ""))
  val under = if (entry.latest.ohs and zero) entry.settled.concat(entry.latest.types.listMap(c => "0")) else sureBox(entry)
  val steady = filled(entry.kind, entry.room, under, looseTypes(entry, zero))
  val typed = repeated(meant.listMap(c => cased(entry, c)), entry.times)
  val after = filled(entry.kind, entry.room, steady.box, typed)
  { ...entry, settled: steady.box,
    latest: { types: firstOf(typed, after.box.length() - steady.box.length()),
      letter: if (meant.length() == 1 and isLetter(meant.nthOr(0, ""))) meant.nthOr(0, "") else "",
      heard: heard, tens: meant.length() == 2 and meant.nthOr(1, "") == "0" and meant.nthOr(0, "") != "1" and entry.times == 1,
      ohs: heard.some(w => w.said == "oh") and meant == List("o") and entry.shift == AsSaid, alphabet: alphabet, under: steady.box },
    loose: List(), half: "", shift: AsSaid, times: 1, named: false, beside: true, before: steady.box,
    notice: if (steady.full or after.full) NoMoreRoom else QuietNotice }
}
pure def lawACharacterGoesLastOrIsRefusedAloud(kind: EntryKind, room: int, sofar: Filled, c: str): bool = {
  val after = placed(kind, room, sofar, c)
  after.box == sofar.box.append(c) or
    (after.box == sofar.box and (after.full or (kind == PhoneNumber and sofar.box.length() == 0 and c == "1")))
}
pure val roomValues = Set(0, 1, 2)
pure val sofarValues = Set({ box: List(), full: false }, { box: List("1", "2"), full: false })
pure val boxValues = Set(List(), List("a"), List("a", "b", "a"))
```

### Ordinary speech adds nothing to the box

The first ordinary word holds everything from there on. Nothing more is typed,
and any sound-alike before it goes, so "hold on, let me find my glasses" and
"you are at the store" leave the box as it was. A number that turns out to
count something, as in "one moment" and "five hundred", is held with what it
counts. Punctuation from the recogniser never ends a held sentence. When she
is quiet, the shell takes the held words, whole, and the entry is ready for
the next character.

"Um", "please" and the like are skipped. "And", "then" and "it's" are skipped
when a sure character comes straight after them. "Done" shows nothing: it
finishes the box only when nothing follows it and the box is not empty.

```quint
type HalfName = { first: str, second: str, types: str, opens: str, turns: str }
pure val halfNames: List[HalfName] = List(
  { first: "exclamation", second: "point", types: "!", opens: "", turns: "" },
  { first: "exclamation", second: "mark", types: "!", opens: "", turns: "" },
  { first: "question", second: "mark", types: "?", opens: "", turns: "" },
  { first: "back", second: "slash", types: backslashCharacter, opens: "", turns: "" },
  { first: "forward", second: "slash", types: "/", opens: "", turns: "" },
  { first: "full", second: "stop", types: ".", opens: "", turns: "" },
  { first: "under", second: "score", types: "_", opens: "", turns: "" },
  { first: "semi", second: "colon", types: ";", opens: "", turns: "" },
  { first: "back", second: "tick", types: "`", opens: "", turns: "" },
  { first: "back", second: "quote", types: "`", opens: "", turns: "" },
  { first: "vertical", second: "bar", types: "|", opens: "", turns: "" },
  { first: "quotation", second: "mark", types: quotationCharacter, opens: "", turns: "" },
  { first: "double", second: "quote", types: quotationCharacter, opens: "", turns: "" },
  { first: "single", second: "quote", types: "'", opens: "", turns: "" },
  { first: "double", second: "u", types: "w", opens: "", turns: "" },
  { first: "double", second: "you", types: "w", opens: "", turns: "" },
  { first: "less", second: "than", types: "<", opens: "", turns: "" },
  { first: "greater", second: "than", types: ">", opens: "", turns: "" },
  { first: "number", second: "sign", types: "#", opens: "", turns: "" },
  { first: "and", second: "sign", types: "&", opens: "", turns: "" },
  { first: "at", second: "sign", types: "@", opens: "", turns: "" },
  { first: "at", second: "symbol", types: "@", opens: "", turns: "" },
  { first: "open", second: "parenthesis", types: "(", opens: "", turns: "" },
  { first: "left", second: "parenthesis", types: "(", opens: "", turns: "" },
  { first: "close", second: "parenthesis", types: ")", opens: "", turns: "" },
  { first: "right", second: "parenthesis", types: ")", opens: "", turns: "" },
  { first: "open", second: "bracket", types: "[", opens: "", turns: "" },
  { first: "left", second: "bracket", types: "[", opens: "", turns: "" },
  { first: "close", second: "bracket", types: "]", opens: "", turns: "" },
  { first: "right", second: "bracket", types: "]", opens: "", turns: "" },
  { first: "open", second: "square", types: "", opens: "open", turns: "" },
  { first: "left", second: "square", types: "", opens: "open", turns: "" },
  { first: "close", second: "square", types: "", opens: "close", turns: "" },
  { first: "right", second: "square", types: "", opens: "close", turns: "" },
  { first: "open", second: "curly", types: "", opens: "open curly", turns: "" },
  { first: "left", second: "curly", types: "", opens: "open curly", turns: "" },
  { first: "close", second: "curly", types: "", opens: "close curly", turns: "" },
  { first: "right", second: "curly", types: "", opens: "close curly", turns: "" },
  { first: "open", second: "brace", types: "{", opens: "", turns: "" },
  { first: "close", second: "brace", types: "}", opens: "", turns: "" },
  { first: "open curly", second: "brace", types: "{", opens: "", turns: "" },
  { first: "open curly", second: "bracket", types: "{", opens: "", turns: "" },
  { first: "close curly", second: "brace", types: "}", opens: "", turns: "" },
  { first: "close curly", second: "bracket", types: "}", opens: "", turns: "" },
  { first: "as", second: "in", types: "", opens: "as in", turns: "" },
  { first: "upper", second: "case", types: "", opens: "", turns: "capital" },
  { first: "lower", second: "case", types: "", opens: "", turns: "small" },
  { first: "all", second: "caps", types: "", opens: "", turns: "caps on" },
  { first: "all", second: "capitals", types: "", opens: "", turns: "caps on" },
  { first: "all", second: "uppercase", types: "", opens: "", turns: "caps on" },
  { first: "caps", second: "on", types: "", opens: "", turns: "caps on" },
  { first: "caps", second: "lock", types: "", opens: "", turns: "caps on" },
  { first: "caps", second: "off", types: "", opens: "", turns: "small" })
pure val noHalfName: HalfName = { first: "", second: "", types: "", opens: "", turns: "" }
pure def halfNamed(first: str, second: str): HalfName =
  halfNames.foldl(noHalfName, (found, h) => if (h.first == first and h.second == second) h else found)
pure def opensAName(said: str): bool =
  said != "and" and said != "at" and said != "number" and said != "as" and halfNames.some(h => h.first == said)
pure def skipped(said: str): bool =
  List("um", "uh", "er", "erm", "ah", "hmm", "please", "sorry", "thanks").includes(said)
pure def leftOut(kind: EntryKind, said: str): bool =
  kind != PasswordEntry and List("-", "dash", "hyphen", "minus", " ", "space", "(", ")", "+", "plus", ".", "dot").includes(said)
pure def namesASign(said: str): bool = List("sign", "symbol", "mark", "tag").includes(said)
pure def introduces(said: str): bool = List("it's", "its", "that's", "and", "then", "next").includes(said)
pure def finishes(said: str): bool = said == "done" or said == "finished"
pure def passesBy(said: str): bool = introduces(said) or finishes(said) or List("okay", "ok", "so", "now").includes(said)
pure def countsThings(said: str): bool = List("moment", "second", "seconds", "sec", "minute", "minutes", "hour", "hours", "day", "days",
  "time", "times", "thing", "things", "more", "of", "hundred", "thousand", "million").includes(said)
pure def saidLast(words: List[SpokenWord]): str = words.nthOr(words.length() - 1, { said: "", starts: "" }).said
pure def askedForACharacter(entry: SpokenEntry): bool = entry.shift != AsSaid or entry.times > 1 or entry.named
pure def isAlphabetWord(entry: SpokenEntry, w: SpokenWord): bool = not(takesOnlyNumbers(entry.kind)) and alphabetWords.includes(w.said)
pure def soundAlikesWaiting(entry: SpokenEntry): int =
  entry.loose.select(w => w.said != "a" and w.said != "i" and typesFor(soundsLike, w.said) != "").length()
pure def waitFor(entry: SpokenEntry, w: SpokenWord): SpokenEntry = { ...entry, loose: entry.loose.append(w) }
pure def talked(entry: SpokenEntry, w: SpokenWord): SpokenEntry =
  readTalk({ ...entry, held: true, talk: entry.talk.append(w), half: "", shift: AsSaid, times: 1, named: false }, false)
pure def turned(entry: SpokenEntry, w: SpokenWord, turns: str): SpokenEntry = {
  val waiting = waitFor({ ...entry, half: "" }, w)
  if (turns == "capital") { ...waiting, shift: NextCapital }
  else if (turns == "small") { ...waiting, shift: AsSaid, caps: false }
  else { ...waiting, caps: true }
}
pure def meantLetter(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val letter = letterMeant(entry.latest.letter, w.starts)
  { ...entry, loose: List(), half: "", latest: { ...entry.latest, letter: letter, ohs: false,
    types: entry.latest.types.listMap(c => if (isCapital(c)) capitalOf(letter) else letter) } }
}
pure def withLooseLetter(entry: SpokenEntry): SpokenEntry = {
  val spoken = saidLast(entry.loose)
  val meant = meaningIn(entry.kind, spoken)
  if (entry.loose.length() == 0 or meant.types.length() != 1 or not(isLetter(meant.types.nthOr(0, "")))) entry
  else typeOn({ ...entry, loose: entry.loose.removeAt(entry.loose.length() - 1) }, List({ said: spoken, starts: "" }), meant.types, false)
}
pure def characterHeard(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val meant = meaningIn(entry.kind, w.said)
  val latest = entry.latest
  val nextToDigit = entry.loose.length() == 0 and latest.types.length() > 0 and latest.types.every(c => isDigit(c))
  if (entry.loose.some(l => isAlphabetWord(entry, l)) and not(askedForACharacter(entry))) talked(entry, w)
  else if (latest.tens and latest.types.length() == 2 and entry.loose.length() == 0 and meant.sure and meant.types.length() == 1 and
      isDigit(meant.types.nthOr(0, "")) and meant.types != List("0") and w.said != "0" and not(askedForACharacter(entry)))
    { ...entry, latest: { ...latest, tens: false, heard: latest.heard.append(w), types: List(latest.types.nthOr(0, "")).concat(meant.types) } }
  else if (meant.types.length() == 2 and entry.times > 1) talked(entry, w)
  else if (w.said == "oh" and nextToDigit and not(askedForACharacter(entry))) typeOn(entry, List(w), List("0"), false)
  else if (meant.sure or askedForACharacter(entry)) typeOn(entry, List(w), meant.types, false)
  else if (w.said == "a" and introduces(saidLast(entry.loose))) talked(entry, w)
  else if (w.said != "a" and w.said != "i" and soundAlikesWaiting(entry) >= 2) talked(entry, w)
  else waitFor(entry, w)
}
pure def wordHeard(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val latest = entry.latest
  val named = halfNamed(saidLast(entry.loose), w.said)
  val lettered = withLooseLetter(entry)
  val before = entry.loose.nthOr(entry.loose.length() - 1, w)
  if (entry.half == "as in") meantLetter(entry, w)
  else if (entry.half == "" and named.types != "" and meaningIn(entry.kind, "@").sure)
    typeOn({ ...entry, loose: entry.loose.removeAt(entry.loose.length() - 1), named: false }, List(w), List(named.types), false)
  else if (saidLast(entry.loose) == "for" and entry.loose.length() == 1 and latest.letter != "" and w.starts != "" and
      soundAlike(latest.letter, w.starts) and (meaningIn(entry.kind, w.said) == nothingMeant or isAlphabetWord(entry, w)))
    meantLetter(entry, w)
  else if (namesASign(w.said) and entry.loose.length() == 0 and latest.types.length() == 1 and
      not(isLetter(latest.types.nthOr(0, ""))) and not(isDigit(latest.types.nthOr(0, "")))) entry
  else if (w.said == "as" and lettered.latest.letter != "" and lettered.loose.length() == 0) waitFor({ ...lettered, half: "as" }, w)
  else if (w.said == "like" and lettered.latest.letter != "" and lettered.loose.length() == 0) waitFor({ ...lettered, half: "as in" }, w)
  else if (isAlphabetWord(entry, w))
    (if (askedForACharacter(entry) or (latest.alphabet and entry.loose.length() == 0)) typeOn(entry, List(w), List(w.starts), true)
    else if (isAlphabetWord(entry, { said: saidLast(entry.loose), starts: "" }))
      typeOn(typeOn({ ...entry, loose: entry.loose.removeAt(entry.loose.length() - 1) }, List(before), List(before.starts), true),
        List(w), List(w.starts), true)
    else waitFor(entry, w))
  else if (meaningIn(entry.kind, w.said).types.length() > 0) characterHeard(entry, w)
  else if (w.said == "capital" or w.said == "uppercase" or w.said == "cap" or w.said == "big") turned(entry, w, "capital")
  else if (w.said == "lowercase" or w.said == "small" or w.said == "little") turned(entry, w, "small")
  else if (w.said == "double") waitFor({ ...entry, times: 2, half: "double" }, w)
  else if (w.said == "triple") waitFor({ ...entry, times: 3 }, w)
  else if (w.said == "letter" or w.said == "number" or w.said == "digit") waitFor({ ...entry, named: true }, w)
  else if (opensAName(w.said) and not(askedForACharacter(entry))) waitFor({ ...entry, half: w.said }, w)
  else if (passesBy(w.said) and not(askedForACharacter(entry))) waitFor(entry, w)
  else if (countsThings(w.said) and entry.loose.length() == 0 and latest.types.length() > 0 and latest.types.every(c => isDigit(c)))
    talked({ ...entry, latest: noPiece, loose: latest.heard }, w)
  else talked(entry, w)
}
pure def nextWord(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val named = halfNamed(entry.half, w.said)
  if (entry.half == "" or entry.half == "as in") wordHeard(entry, w)
  else if (named.types != "") typeOn({ ...entry, times: 1 }, List(w), List(named.types), false)
  else if (named.opens != "") waitFor({ ...entry, half: named.opens }, w)
  else if (named.turns != "") turned(entry, w, named.turns)
  else if (entry.half == "double") wordHeard({ ...entry, half: "" }, w)
  else talked(entry, w)
}
pure def hearWord(entry: SpokenEntry, w: SpokenWord): SpokenEntry =
  if (skipped(w.said)) entry
  else if (entry.held) talked(entry, w)
  else if (entry.corrected and followsACorrection(w.said)) entry
  else if (leftOut(entry.kind, w.said)) entry
  else nextWord({ ...entry, corrected: false, notice: QuietNotice }, w)

pure def heldWords(entry: SpokenEntry): List[SpokenWord] = if (entry.held) entry.loose.concat(entry.talk) else List()
pure def rested(entry: SpokenEntry): SpokenEntry = {
  val read = readTalk(entry, true)
  if (not(entry.held)) entry
  else if (read.held) { ...entry, held: false, talk: List(), loose: List(), beside: false }
  else read
}
pure def onlyLettersWait(entry: SpokenEntry): bool = entry.loose.every(w => w.said == "a" or w.said == "i")
pure def lighterCharacters(entry: SpokenEntry, quiet: bool): List[str] =
  if (entry.held or not(entry.beside or (quiet and onlyLettersWait(entry)))) entry.latest.types
  else entry.latest.types.concat(looseTypes(entry, false))
pure def boxCharacters(entry: SpokenEntry, quiet: bool): List[str] =
  filled(entry.kind, entry.room, entry.settled, lighterCharacters(entry, quiet)).box
pure def mayFinish(entry: SpokenEntry): bool =
  not(entry.held) and finishes(saidLast(entry.loose)) and boxCharacters(entry, true).length() > 0

pure def lawOrdinarySpeechAddsNothing(entry: SpokenEntry, w: SpokenWord): bool = {
  val after = hearWord(entry, w)
  (entry.held and after.held) implies (after.settled == entry.settled and after.latest == entry.latest and after.loose == entry.loose)
}
pure def lawDroppedTalkLeavesTheBox(entry: SpokenEntry): bool = {
  val after = rested(entry)
  (entry.held and readTalk(entry, true).held) implies (sureBox(after) == sureBox(entry) and after.loose.length() == 0 and not(after.held))
}
pure val exampleEntry: SpokenEntry = entryHolding(PasswordEntry, 0, List("a", "b"))
pure val entryValues = Set(exampleEntry, entryHolding(PhoneNumber, 0, List()), entryHolding(NumberCode, 2, List("1", "2")),
  { ...exampleEntry, held: true, talk: List({ said: "hold", starts: "h" }) })
pure val wValues = Set({ said: "b", starts: "b" }, { said: "twenty", starts: "t" }, { said: "four", starts: "f" },
  { said: "a", starts: "a" }, { said: "capital", starts: "c" }, { said: "undo", starts: "u" }, { said: "glasses", starts: "g" })
```

### A correction changes only what she names

"Delete that", "oops" and "backspace" take away the last character, "delete
the last three" takes three, and "start over" empties the box. "Undo" brings
back the box as it was before the last change. "No, Z" and "I said Z" replace
the last character. "It should be a Z instead of a Y" and "change the Y to a
Z" replace the latest Y and keep its case, and "the other one" moves that
change to the Y before it. "The S should be a capital", "the first letter is a
capital" and "make it all capitals" change only case. A character that is not
in the box changes nothing, and the entry says so. While she is still saying a
correction, no character from it is typed.

```quint
type Gist = { sense: str, types: str, sure: bool }
type Correction = NoCorrection | StartOver | TakeBack | DropLast({ count: int }) | DropNamed({ was: str })
  | SwapLast({ becomes: str }) | SwapNamed({ was: str, becomes: str }) | LatestInstead({ was: str }) | MoveSwap | TypeIt({ types: str })
  | CapitalNamed({ was: str }) | CapitalAt({ first: bool }) | AllCapitals | AllSmall
pure val senses: List[Naming] = List(
  { said: "delete", types: "delete" }, { said: "erase", types: "delete" }, { said: "remove", types: "delete" }, { said: "scratch", types: "delete" },
  { said: "change", types: "change" }, { said: "make", types: "change" }, { said: "switch", types: "change" }, { said: "replace", types: "change" },
  { said: "turn", types: "change" }, { said: "that", types: "that" }, { said: "that's", types: "that" }, { said: "it", types: "that" },
  { said: "it's", types: "that" }, { said: "its", types: "that" }, { said: "last", types: "last" }, { said: "first", types: "first" },
  { said: "one", types: "one" }, { said: "instead", types: "instead" }, { said: "not", types: "instead" }, { said: "no", types: "no" },
  { said: "nope", types: "no" }, { said: "said", types: "said" }, { said: "meant", types: "said" }, { said: "to", types: "to" },
  { said: "into", types: "to" }, { said: "with", types: "to" }, { said: "all", types: "all" }, { said: "everything", types: "all" },
  { said: "capital", types: "capital" }, { said: "capitals", types: "capital" }, { said: "caps", types: "capital" },
  { said: "uppercase", types: "capital" }, { said: "capitalized", types: "capital" }, { said: "capitalize", types: "capitalize" },
  { said: "lowercase", types: "small" }, { said: "small", types: "small" }, { said: "start", types: "start" }, { said: "over", types: "over" },
  { said: "again", types: "over" }, { said: "clear", types: "clear" }, { said: "other", types: "other" }, { said: "oops", types: "oops" },
  { said: "whoops", types: "oops" }, { said: "backspace", types: "oops" }, { said: "undo", types: "undo" })
pure def saysNothing(said: str): bool = List("the", "should", "be", "is", "was", "of", "an", "just").includes(said)
pure def followsACorrection(said: str): bool = List("that", "it", "them", "again", "letters", "characters", "numbers", "digits").includes(said)
pure def namesOne(said: str): bool = List("letter", "character", "number", "digit", "symbol").includes(said)
pure val noGist: Gist = { sense: "", types: "", sure: false }
pure val oneGist: Gist = { sense: "one", types: "", sure: false }
pure val articleGist: Gist = { sense: "article", types: "a", sure: false }
pure def gistOfWord(kind: EntryKind, said: str, sure: bool): Gist = {
  val meant = meaningIn(kind, said)
  val sense = typesFor(senses, said)
  { sense: if (sense != "") sense else if (meant.types.length() == 1) "character" else "talk",
    types: if (meant.types.length() == 1) meant.types.nthOr(0, "") else "", sure: sure or meant.sure }
}
pure def namesACharacter(g: Gist): bool = g.types != "" and g.sense != "to"
type GistsRead = { gists: List[Gist], one: bool, article: bool }
pure def withGist(kind: EntryKind, ended: bool, r: GistsRead, w: SpokenWord): GistsRead = {
  val g = gistOfWord(kind, w.said, ended or r.one)
  val before = r.gists.nthOr(r.gists.length() - 1, noGist).sense
  val position = before == "last" or before == "first"
  if (saysNothing(w.said)) r
  else if (w.said == "a" and r.one and not(position)) { ...r, gists: r.gists.append(g), one: false }
  else if (w.said == "a") { gists: if (r.one) r.gists.append(oneGist) else r.gists, one: false, article: true }
  else if (namesOne(w.said)) { gists: if (r.one) r.gists.append(oneGist) else r.gists, one: true, article: false }
  else if (r.article)
    { gists: if (namesACharacter(g) or g.sense == "capital") r.gists.append(g) else r.gists.append({ ...articleGist, sure: true }).append(g), one: false, article: false }
  else if (r.one) { ...r, gists: if (namesACharacter(g) and not(position)) r.gists.append(g) else r.gists.append(oneGist).append(g), one: false }
  else { ...r, gists: r.gists.append(g) }
}
pure def gistOf(kind: EntryKind, words: List[SpokenWord], ended: bool): List[Gist] = {
  val read = words.foldl({ gists: List(), one: false, article: false }, (r, w) => withGist(kind, ended, r, w))
  if (read.article) read.gists.append({ ...articleGist, sense: if (ended) "character" else "article", types: if (ended) "a" else "", sure: ended })
  else if (read.one) read.gists.append(oneGist)
  else read.gists
}
pure def countSaid(c: str): int =
  if (c == "2") 2 else if (c == "3") 3 else if (c == "4") 4 else if (c == "5") 5 else if (c == "6") 6
  else if (c == "7") 7 else if (c == "8") 8 else if (c == "9") 9 else 0
pure def opensACorrection(sense: str): bool = sense == "no" or sense == "that"
pure def correctionIn(g: List[Gist], ended: bool): Correction = {
  val k = if (not(opensACorrection(g.nthOr(0, noGist).sense))) 0 else if (opensACorrection(g.nthOr(1, noGist).sense)) 2 else 1
  val said = g.length() - k
  val refused = g.nthOr(0, noGist).sense == "no" or (k == 2 and g.nthOr(1, noGist).sense == "no")
  val one = g.nthOr(k, noGist)
  val two = g.nthOr(k + 1, noGist)
  val three = g.nthOr(k + 2, noGist)
  val four = g.nthOr(k + 3, noGist)
  val ending = g.nthOr(g.length() - 1, noGist)
  val named = if (ending.sure and ending.sense != "to") ending.types else ""
  val turning = g.foldl({ at: -1, seen: 0 }, (r, x) => { at: if (r.at < 0 and x.sense == "instead") r.seen else r.at, seen: r.seen + 1 }).at
  val wanted = g.nthOr(turning - 1, noGist)
  if (said == 1 and one.sense == "undo") TakeBack
  else if (said == 1 and one.sense == "oops") DropLast({ count: 1 })
  else if (said == 2 and one.sense == "start" and two.sense == "over") StartOver
  else if (said == 2 and (one.sense == "clear" or one.sense == "delete") and two.sense == "all") StartOver
  else if (said == 2 and one.sense == "clear" and two.sense == "that") StartOver
  else if (said == 2 and one.sense == "delete" and two.sense == "that") DropLast({ count: 1 })
  else if (said == 3 and one.sense == "delete" and two.sense == "last" and three.sense == "one") DropLast({ count: 1 })
  else if (said == 3 and one.sense == "delete" and two.sense == "last" and countSaid(named) > 0) DropLast({ count: countSaid(named) })
  else if (said == 2 and one.sense == "delete" and two.sense != "one" and named != "") DropNamed({ was: named })
  else if (said == 2 and one.sense == "other" and two.sense == "one") MoveSwap
  else if (turning >= 0 and g.length() == turning + 2 and named != "")
    (if (namesACharacter(wanted)) SwapNamed({ was: named, becomes: wanted.types }) else if (turning <= k) LatestInstead({ was: named }) else NoCorrection)
  else if (said == 3 and two.sense == "said" and named != "") SwapLast({ becomes: named })
  else if (said == 1 and refused and named != "") SwapLast({ becomes: named })
  else if (one.sense == "change" and ending.sense == "capital")
    (if (said == 4 and three.sense == "one" and (two.sense == "first" or two.sense == "last")) CapitalAt({ first: two.sense == "first" })
    else if ((said == 3 and two.sense == "all") or (said == 4 and two.sense == "that" and three.sense == "all")) AllCapitals
    else if (said == 3 and two.sense == "that") CapitalAt({ first: false })
    else if (said == 3 and namesACharacter(two)) CapitalNamed({ was: two.types })
    else NoCorrection)
  else if (one.sense == "change" and ending.sense == "small" and ((said == 3 and two.sense == "all") or (said == 4 and three.sense == "all"))) AllSmall
  else if (one.sense == "change" and named != "" and
      ((two.sense == "last" and three.sense == "one" and (said == 4 or (said == 5 and four.sense == "to"))) or
        (two.sense == "that" and (said == 3 or (said == 4 and three.sense == "to"))))) SwapLast({ becomes: named })
  else if (one.sense == "change" and named != "" and namesACharacter(two) and
      (said == 3 or (said == 4 and three.sense == "to"))) SwapNamed({ was: two.types, becomes: named })
  else if (one.sense == "change" and named != "" and namesACharacter(two) and said == 5 and three.sense == "to" and four.sense == "capital")
    SwapNamed({ was: two.types, becomes: capitalOf(named) })
  else if (said == 2 and one.sense == "capitalize" and two.sense == "that") CapitalAt({ first: false })
  else if (said == 2 and one.sense == "capitalize" and named != "") CapitalNamed({ was: named })
  else if (said == 3 and (one.sense == "first" or one.sense == "last") and two.sense == "one" and three.sense == "capital")
    CapitalAt({ first: one.sense == "first" })
  else if (said == 2 and namesACharacter(one) and two.sense == "capital") CapitalNamed({ was: one.types })
  else if (said == 1 and one.sense == "capital") CapitalAt({ first: false })
  else if (ended and g.length() == 1 and named != "") TypeIt({ types: named })
  else NoCorrection
}
pure def sameLetter(one: str, other: str): bool = one == other or capitalOf(one) == capitalOf(other)
pure def lastAt(box: List[str], c: str, before: int): int =
  box.foldl({ at: -1, seen: 0 }, (r, x) => { at: if (r.seen < before and sameLetter(x, c)) r.seen else r.at, seen: r.seen + 1 }).at
pure def swapAt(box: List[str], at: int, c: str): List[str] =
  box.foldl(List(), (kept, x) => kept.append(if (kept.length() == at) c else x))
pure def dropFrom(box: List[str], count: int): List[str] = firstOf(box, box.length() - count)
pure def likeBefore(entry: SpokenEntry, was: str, becomes: str): str =
  if (isCapital(was) or entry.kind == MembershipCode) capitalOf(becomes) else becomes
pure def smallOf(c: str): str = letterCases.foldl(c, (found, n) => if (n.types == c) n.said else found)
pure def nowHolding(entry: SpokenEntry, box: List[str]): SpokenEntry =
  { ...entry, settled: box, latest: noPiece, loose: List(), held: false, talk: List(), corrected: true, beside: true,
    before: sureBox(entry), swap: noSwap, notice: QuietNotice }
pure def nothingNamed(entry: SpokenEntry): SpokenEntry = { ...nowHolding(entry, sureBox(entry)), before: entry.before, swap: entry.swap, notice: NoSuchCharacter }
pure def swapIn(entry: SpokenEntry, box: List[str], at: int, becomes: str): SpokenEntry = {
  val was = box.nthOr(at, "")
  if (at < 0) nothingNamed(entry)
  else { ...nowHolding(entry, swapAt(box, at, likeBefore(entry, was, becomes))), swap: { at: at, was: was, becomes: becomes } }
}
pure def corrects(entry: SpokenEntry, change: Correction): SpokenEntry = {
  val box = sureBox(entry)
  val end = box.length() - 1
  match change {
    | NoCorrection => entry
    | StartOver => nowHolding(entry, List())
    | TakeBack => { ...nowHolding(entry, entry.before), before: entry.before }
    | DropLast(drop) => if (end < 0) nothingNamed(entry) else nowHolding(entry, dropFrom(box, drop.count))
    | DropNamed(drop) => if (lastAt(box, drop.was, box.length()) < 0) nothingNamed(entry) else nowHolding(entry, box.removeAt(lastAt(box, drop.was, box.length())))
    | SwapLast(swapped) =>
      if (end < 0) nothingNamed(entry)
      else { ...nowHolding(entry, dropFrom(box, 1)), latest: { ...noPiece, types: List(likeBefore(entry, box.nthOr(end, ""), swapped.becomes)),
        letter: if (isLetter(swapped.becomes)) swapped.becomes else "", under: box } }
    | SwapNamed(swapped) => swapIn(entry, box, lastAt(box, swapped.was, box.length()), swapped.becomes)
    | LatestInstead(swapped) =>
      if (entry.latest.types.length() != 1) nothingNamed(entry)
      else swapIn({ ...entry, settled: entry.latest.under, latest: noPiece }, entry.latest.under,
        lastAt(entry.latest.under, swapped.was, entry.latest.under.length()), entry.latest.types.nthOr(0, ""))
    | MoveSwap =>
      if (entry.swap.at < 0 or lastAt(box, entry.swap.was, entry.swap.at) < 0) nothingNamed(entry)
      else swapIn(entry, swapAt(box, entry.swap.at, entry.swap.was), lastAt(box, entry.swap.was, entry.swap.at), entry.swap.becomes)
    | TypeIt(typed) => typeOn({ ...entry, held: false, talk: List(), loose: List() }, List(), List(typed.types), false)
    | CapitalNamed(capital) =>
      if (lastAt(box, capital.was, box.length()) < 0) nothingNamed(entry)
      else nowHolding(entry, swapAt(box, lastAt(box, capital.was, box.length()), capitalOf(box.nthOr(lastAt(box, capital.was, box.length()), ""))))
    | CapitalAt(capital) =>
      if (end < 0) nothingNamed(entry)
      else if (capital.first) nowHolding(entry, swapAt(box, 0, capitalOf(box.nthOr(0, ""))))
      else nowHolding(entry, swapAt(box, end, capitalOf(box.nthOr(end, ""))))
    | AllCapitals => nowHolding(entry, box.listMap(c => capitalOf(c)))
    | AllSmall => nowHolding(entry, box.listMap(c => smallOf(c)))
  }
}
pure def readTalk(entry: SpokenEntry, ended: bool): SpokenEntry = {
  val whole = correctionIn(gistOf(entry.kind, entry.loose.concat(entry.talk), ended), ended)
  val ending = correctionIn(gistOf(entry.kind, entry.talk, ended), false)
  val steady = filled(entry.kind, entry.room, sureBox(entry), looseTypes(entry, false)).box
  if (whole != NoCorrection) corrects({ ...entry, loose: List() }, whole)
  else if (ending != NoCorrection)
    corrects(if (looseTypes(entry, false).length() == 0) entry else { ...entry, settled: steady, latest: noPiece, loose: List(), before: sureBox(entry) }, ending)
  else entry
}
pure def lawASwapLeavesTheOthers(box: List[str], at: int, c: str, elsewhere: int): bool =
  swapAt(box, at, c).length() == box.length() and
    (elsewhere != at implies swapAt(box, at, c).nthOr(elsewhere, "") == box.nthOr(elsewhere, ""))
pure val atValues = Set(-1, 0, 1, 2)
pure val elsewhereValues = Set(-1, 0, 1, 2, 3)
```

### Where a pause falls never changes the result

A pause is not a word. The recogniser may end its turn between "twenty" and
"four", or between "capital" and "S": the entry carries what is waiting and
the box ends up the same. Quiet matters only to a held sentence, which it
ends. She can also type: the shell then starts a new entry holding what the
box shows, so a late result never changes what she typed.

```quint
pure def hearWords(entry: SpokenEntry, words: List[SpokenWord]): SpokenEntry =
  words.foldl(entry, (e, w) => hearWord(e, w))
type EntryWaiting = NothingWaiting | CapitalWaiting | RepeatWaiting
pure def waitingMark(entry: SpokenEntry): EntryWaiting =
  if (entry.held) NothingWaiting else if (entry.shift == NextCapital) CapitalWaiting else if (entry.times > 1) RepeatWaiting else NothingWaiting
pure def lawQuietChangesOnlyAHeldSentence(entry: SpokenEntry): bool = not(entry.held) implies rested(entry) == entry
pure def lawWhereAPauseFallsNeverChangesTheResult(entry: SpokenEntry, words: List[SpokenWord], more: List[SpokenWord]): bool = {
  val paused = hearWords(entry, words)
  not(paused.held) implies hearWords(rested(paused), more) == hearWords(entry, words.concat(more))
}
pure val wordsValues = Set(List(), List({ said: "twenty", starts: "t" }), List({ said: "capital", starts: "c" }),
  List({ said: "d", starts: "d" }, { said: "as", starts: "a" }))
pure val moreValues = Set(List(), List({ said: "four", starts: "f" }), List({ said: "in", starts: "i" }, { said: "boy", starts: "b" }))
```

### A measurement counts what happened and never says what she said

Grace is measured by how soon a character appears after it is spoken, how many
are wrong and how often the recogniser stopped too early. A character is in
time when it appears before she starts the next word. A measurement holds
those numbers and nothing else, never a word or a character. Recordings use
invented values only.

```quint
type EntryMeasure = { characters: int, wrong: int, delays: List[int], timed: int, inTime: int, endedEarly: int }
pure val nothingMeasured: EntryMeasure = { characters: 0, wrong: 0, delays: List(), timed: 0, inTime: 0, endedEarly: 0 }
pure def withMeasure(sum: EntryMeasure, latest: EntryMeasure): EntryMeasure = {
  characters: sum.characters + latest.characters, wrong: sum.wrong + latest.wrong, delays: sum.delays.concat(latest.delays),
  timed: sum.timed + latest.timed, inTime: sum.inTime + latest.inTime, endedEarly: sum.endedEarly + latest.endedEarly
}
pure def mostArriveInTime(m: EntryMeasure): bool = m.timed > 0 and 2 * m.inTime > m.timed
pure def lawNothingMeasuredIsNotAPass(m: EntryMeasure): bool = m.timed == 0 implies not(mostArriveInTime(m))
pure val mValues = Set(nothingMeasured, { characters: 5, wrong: 0, delays: List(300, 900), timed: 4, inTime: 3, endedEarly: 1 })
```
