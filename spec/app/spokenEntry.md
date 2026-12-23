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
"Two S's" is ss and "two fives" is 55. Symbols go by their common names, in one
word or two, and can be doubled like any other character.

In a phone number or a code, a digit and "hundred" is that digit and two
zeros, as in "one eight hundred", and "thousand" is three zeros. When "and"
follows, or in a code a number such as "twenty", she may mean one larger
number, so the clause is held. In a password "five hundred" is always held.

Some words are also ordinary words: a, I, be, see, are, you, why, at, to, for,
ate. They count beside a character that is sure, or after "letter", "number",
"capital" or "lowercase". One of them said alone is drawn lighter once she is
quiet, and goes away again if ordinary words follow. Two of them, as in "you
are", or one alphabet word alone, as in "Bravo", type nothing, and a mark says
that Grace is not sure.

After "as in" the example may be a short phrase, as in "the word boy" or "big
boy". It only chooses the letter. A letter said there on its own is typed.

Quint has no way to write a double quotation mark or to escape a backslash, so
those two characters are named here and the shell writes them. The shell also
names any symbol that no keyboard box takes, such as a euro sign.

Three written forms are still open until real recordings of the recogniser
settle them, and no box may listen before that: a hyphen between two letters
is read as spelling, not as a dash; a question mark at the end of a word is
read as punctuation, and an exclamation mark as a character; and letters may
come back joined, with hyphens or apart. This library does not say which sound
each character came from. The filter that keeps secrets out of the
conversation needs that and has to add it.

```quint
type EntryKind = PasswordEntry | NumberCode | PhoneNumber | MembershipCode
type SpokenWord = { said: str, starts: str }
type Naming = { said: str, types: str }
type TwoDigits = { said: str, tens: str, units: str }
type Meaning = { types: List[str], sure: bool }

pure val unknownCharacter = "a character Grace cannot type"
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

pure val pluralNames: List[Naming] = List(
  { said: "a's", types: "a" }, { said: "b's", types: "b" }, { said: "c's", types: "c" }, { said: "d's", types: "d" }, { said: "e's", types: "e" },
  { said: "f's", types: "f" }, { said: "g's", types: "g" }, { said: "h's", types: "h" }, { said: "i's", types: "i" }, { said: "j's", types: "j" },
  { said: "k's", types: "k" }, { said: "l's", types: "l" }, { said: "m's", types: "m" }, { said: "n's", types: "n" }, { said: "o's", types: "o" },
  { said: "p's", types: "p" }, { said: "q's", types: "q" }, { said: "r's", types: "r" }, { said: "s's", types: "s" }, { said: "t's", types: "t" },
  { said: "u's", types: "u" }, { said: "v's", types: "v" }, { said: "w's", types: "w" }, { said: "x's", types: "x" }, { said: "y's", types: "y" },
  { said: "z's", types: "z" }, { said: "ohs", types: "o" }, { said: "zeros", types: "0" }, { said: "ones", types: "1" }, { said: "twos", types: "2" },
  { said: "threes", types: "3" }, { said: "fours", types: "4" }, { said: "fives", types: "5" }, { said: "sixes", types: "6" }, { said: "sevens", types: "7" },
  { said: "eights", types: "8" }, { said: "nines", types: "9" })

pure def typesFor(names: List[Naming], said: str): str =
  names.foldl("", (found, n) => if (n.said == said) n.types else found)
pure def capitalOf(c: str): str = {
  val upper = typesFor(letterCases, c)
  if (upper == "") c else upper
}
pure def isCapital(c: str): bool = letterCases.some(n => n.types == c)
pure def isLetter(c: str): bool = letterCases.some(n => n.said == c or n.types == c)
pure def isDigit(c: str): bool = digitNames.some(n => n.types == c)
pure def allDigits(types: List[str]): bool = types.length() > 0 and types.every(c => isDigit(c))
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
fit is refused, and the entry says so, never dropped quietly. So is a symbol
that cannot be typed. The entry keeps saying so, whatever she says next, until
she corrects something or types, and "done" does not finish the box before
then. The leading 1 of a United States phone number is not one of the ten.
Dashes, spaces and brackets she says in a number are left out.

```quint
type Shift = AsSaid | NextCapital
type EntryNotice = QuietNotice | NoSuchCharacter | CannotType | NoMoreRoom
type LatestPiece = { types: List[str], letter: str, heard: List[SpokenWord], tens: bool, ohs: bool, alphabet: bool, under: List[str] }
type LastSwap = { at: int, was: str, becomes: str }
type SpokenEntry = {
  kind: EntryKind, room: int, settled: List[str], latest: LatestPiece, loose: List[SpokenWord],
  half: str, shift: Shift, times: int, named: bool, caps: bool, beside: bool,
  held: bool, talk: List[SpokenWord], corrected: bool, before: List[str], swap: LastSwap, notice: EntryNotice
}
type Filled = { box: List[str], full: bool }

pure val noWord: SpokenWord = { said: "", starts: "" }
pure val noPiece: LatestPiece = { types: List(), letter: "", heard: List(), tens: false, ohs: false, alphabet: false, under: List() }
pure val noSwap: LastSwap = { at: -1, was: "", becomes: "" }
pure def roomIn(kind: EntryKind, codeLength: int): int =
  if (kind == PhoneNumber) 10 else if (kind == MembershipCode) 16 else if (kind == NumberCode) codeLength else 0
pure def entryHolding(kind: EntryKind, codeLength: int, box: List[str]): SpokenEntry = {
  kind: kind, room: roomIn(kind, codeLength), settled: box, latest: noPiece, loose: List(),
  half: "", shift: AsSaid, times: 1, named: false, caps: false, beside: false,
  held: false, talk: List(), corrected: false, before: box, swap: noSwap, notice: QuietNotice
}
pure def stands(notice: EntryNotice): bool = notice == CannotType or notice == NoMoreRoom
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
    notice: if (steady.full or after.full) NoMoreRoom else if (stands(entry.notice)) entry.notice else QuietNotice }
}
pure def lengthened(entry: SpokenEntry, w: SpokenWord, types: List[str]): SpokenEntry = {
  val after = filled(entry.kind, entry.room, entry.settled, types)
  { ...entry, loose: List(), half: "", shift: AsSaid,
    latest: { ...entry.latest, types: firstOf(types, after.box.length() - entry.settled.length()), heard: entry.latest.heard.append(w), tens: false, ohs: false },
    notice: if (after.full) NoMoreRoom else entry.notice }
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

One ordinary word after an example, as in "B as in big boy", holds nothing back
once the next sure character comes.

"Um", "please" and the like are skipped. "And", "then" and "it's" are skipped
when a sure character comes straight after them. "Done" shows nothing: it
finishes the box only when nothing follows it, the box is not empty, and no
notice or uncertain word stands.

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
  { first: "open", second: "paren", types: "(", opens: "", turns: "" },
  { first: "left", second: "paren", types: "(", opens: "", turns: "" },
  { first: "close", second: "paren", types: ")", opens: "", turns: "" },
  { first: "right", second: "paren", types: ")", opens: "", turns: "" },
  { first: "open", second: "parentheses", types: "(", opens: "", turns: "" },
  { first: "close", second: "parentheses", types: ")", opens: "", turns: "" },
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
  { first: "all", second: "lowercase", types: "", opens: "", turns: "caps off" },
  { first: "all", second: "upper", types: "", opens: "all upper", turns: "" },
  { first: "all", second: "lower", types: "", opens: "all lower", turns: "" },
  { first: "all upper", second: "case", types: "", opens: "", turns: "caps on" },
  { first: "all lower", second: "case", types: "", opens: "", turns: "caps off" },
  { first: "caps", second: "on", types: "", opens: "", turns: "caps on" },
  { first: "caps", second: "lock", types: "", opens: "", turns: "caps on" },
  { first: "caps", second: "off", types: "", opens: "", turns: "caps off" })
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
  "time", "times", "thing", "things", "more", "of", "hundred", "thousand", "million").includes(said) or typesFor(pluralNames, said) != ""
pure def isRound(said: str): bool = said == "hundred" or said == "thousand"
pure def zerosFor(said: str): List[str] = if (said == "hundred") List("0", "0") else List("0", "0", "0")
pure def saysCapital(said: str): bool = List("capital", "uppercase", "cap", "big").includes(said)
pure def saysSmall(said: str): bool = List("lowercase", "small", "little").includes(said)
pure def passedOver(said: str): bool = List("an", "the", "my", "your", "word").includes(said)
pure def describes(said: str): bool = List("letter", "name", "big", "little", "small", "good", "old", "new", "red").includes(said)
pure def saidLast(words: List[SpokenWord]): str = words.nthOr(words.length() - 1, noWord).said
pure def askedForACharacter(entry: SpokenEntry): bool = entry.shift != AsSaid or entry.times > 1 or entry.named
pure def isAlphabetWord(entry: SpokenEntry, w: SpokenWord): bool = not(takesOnlyNumbers(entry.kind)) and alphabetWords.includes(w.said)
pure def soundAlikesWaiting(entry: SpokenEntry): int =
  entry.loose.select(w => w.said != "a" and w.said != "i" and typesFor(soundsLike, w.said) != "").length()
pure def waitFor(entry: SpokenEntry, w: SpokenWord): SpokenEntry = { ...entry, loose: entry.loose.append(w) }
pure def talked(entry: SpokenEntry, w: SpokenWord): SpokenEntry =
  readTalk({ ...entry, held: true, talk: entry.talk.append(w), half: "", shift: AsSaid, times: 1, named: false }, MoreMayCome)
pure def turned(entry: SpokenEntry, w: SpokenWord, turns: str): SpokenEntry = {
  val waiting = waitFor({ ...entry, half: "" }, w)
  if (turns == "capital") { ...waiting, shift: NextCapital }
  else if (turns == "small") { ...waiting, shift: AsSaid, caps: false, named: true }
  else { ...waiting, caps: turns == "caps on" }
}
pure def meantLetter(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val letter = letterMeant(entry.latest.letter, w.starts)
  { ...entry, loose: List(), half: "example", latest: { ...entry.latest, ohs: false,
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
  val many = meaningIn(entry.kind, typesFor(pluralNames, w.said)).types
  val round = saidLast(latest.heard)
  if (entry.half == "" and named.types != "" and meaningIn(entry.kind, "@").sure)
    typeOn({ ...entry, loose: entry.loose.removeAt(entry.loose.length() - 1), named: false }, List(w), List(named.types), false)
  else if (takesOnlyNumbers(entry.kind) and isRound(w.said) and entry.loose.length() == 0 and allDigits(latest.types) and not(isRound(round)))
    lengthened(entry, w, latest.types.concat(zerosFor(w.said)))
  else if (takesOnlyNumbers(entry.kind) and isRound(round) and entry.loose.length() == 0 and
      (w.said == "and" or (entry.kind == NumberCode and meaningIn(entry.kind, w.said).types.length() == 2)))
    talked({ ...entry, latest: noPiece, loose: latest.heard }, w)
  else if (many.length() == 1 and (latest.types == List("2") or latest.types == List("3")) and
      (entry.loose.length() == 0 or (entry.loose.length() == 1 and entry.shift == NextCapital)))
    lengthened(entry, w, repeated(many.listMap(c => cased(entry, c)), if (latest.types == List("2")) 2 else 3))
  else if (saidLast(entry.loose) == "for" and entry.loose.length() == 1 and latest.letter != "" and w.starts != "" and
      soundAlike(latest.letter, w.starts) and (meaningIn(entry.kind, w.said) == nothingMeant or isAlphabetWord(entry, w)))
    meantLetter(entry, w)
  else if (namesASign(w.said) and entry.loose.length() == 0 and latest.types.length() > 0 and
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
  else if (saysCapital(w.said)) turned(entry, w, "capital")
  else if (saysSmall(w.said)) turned(entry, w, "small")
  else if (w.said == "double") waitFor({ ...entry, times: 2, half: "double" }, w)
  else if (w.said == "triple") waitFor({ ...entry, times: 3 }, w)
  else if (w.said == "letter" or w.said == "number" or w.said == "digit") waitFor({ ...entry, named: true }, w)
  else if (opensAName(w.said) and entry.shift == AsSaid and not(entry.named)) waitFor({ ...entry, half: w.said }, w)
  else if (passesBy(w.said) and not(askedForACharacter(entry))) waitFor(entry, w)
  else if (countsThings(w.said) and entry.loose.length() == 0 and allDigits(latest.types))
    talked({ ...entry, latest: noPiece, loose: latest.heard }, w)
  else talked(entry, w)
}
pure def exampleHeard(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val straight = saidLast(entry.loose) == "in" or saidLast(entry.loose) == "like"
  if ((w.said == "a" and straight) or passedOver(w.said)) waitFor(entry, w)
  else if (describes(w.said)) { ...meantLetter(entry, w), loose: entry.loose.append(w), half: "as in" }
  else if (isLetter(w.said) or (isDigit(w.said) and not(straight))) wordHeard({ ...entry, loose: List(), half: "" }, w)
  else meantLetter(entry, w)
}
pure def afterExample(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val onward = wordHeard({ ...entry, half: "" }, w)
  if (onward.held and typesFor(senses, w.said) == "") { ...onward, half: "example" } else onward
}
pure def nextWord(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val named = halfNamed(entry.half, w.said)
  if (entry.half == "") wordHeard(entry, w)
  else if (entry.half == "as in") exampleHeard(entry, w)
  else if (entry.half == "example") afterExample(entry, w)
  else if (named.types != "" and leftOut(entry.kind, named.types)) { ...entry, loose: entry.loose.removeAt(entry.loose.length() - 1), half: "" }
  else if (named.types != "" and meaningIn(entry.kind, named.types).types.length() > 0)
    typeOn({ ...entry, times: if (entry.half == "double") 1 else entry.times }, List(w), List(named.types), false)
  else if (named.opens != "") waitFor({ ...entry, half: named.opens }, w)
  else if (named.turns != "") turned(entry, w, named.turns)
  else if (entry.half == "double") wordHeard({ ...entry, half: "" }, w)
  else talked(entry, w)
}
pure def beginsACharacter(entry: SpokenEntry, w: SpokenWord): bool =
  meaningIn(entry.kind, w.said).sure or ((w.said == "a" or w.said == "i") and saidLast(entry.talk) != "one") or
    (saidLast(entry.talk) != "a" and (isAlphabetWord(entry, w) or saysCapital(w.said) or saysSmall(w.said) or
      w.said == "double" or w.said == "triple" or opensAName(w.said)))
pure def whileTalking(entry: SpokenEntry, w: SpokenWord): SpokenEntry = {
  val more = talked(entry, w)
  val resolved = readTalk(entry, NextBegan)
  val example = nextWord({ ...entry, held: false, talk: List(), loose: List(), half: "" }, w)
  val onward = nextWord({ ...resolved, corrected: false }, w)
  if (leftOut(entry.kind, w.said)) entry
  else if (not(more.held) or not(beginsACharacter(entry, w))) more
  else if (entry.half == "example" and not(example.held)) example
  else if (readTalk(more, WentQuiet).held and not(resolved.held) and not(onward.held)) { ...onward, corrected: true }
  else more
}
pure def refusedAloud(entry: SpokenEntry): SpokenEntry =
  { ...entry, half: "", shift: AsSaid, times: 1, named: false, notice: if (entry.notice == NoMoreRoom) NoMoreRoom else CannotType }
pure def hearWord(entry: SpokenEntry, w: SpokenWord): SpokenEntry =
  if (skipped(w.said)) entry
  else if (entry.held) whileTalking(entry, w)
  else if (w.said == unknownCharacter) refusedAloud(entry)
  else if (entry.corrected and followsACorrection(w.said)) entry
  else if (leftOut(entry.kind, w.said)) { ...entry, latest: { ...entry.latest, tens: false } }
  else nextWord({ ...entry, corrected: false }, w)

pure def heldWords(entry: SpokenEntry): List[SpokenWord] =
  if (entry.held and readTalk(entry, WentQuiet).held) entry.loose.concat(entry.talk) else List()
pure def rested(entry: SpokenEntry): SpokenEntry = {
  val read = readTalk(entry, WentQuiet)
  if (not(entry.held)) entry
  else if (read.held) { ...entry, held: false, talk: List(), loose: List(), half: "", beside: false }
  else read
}
pure def waitingCharacters(entry: SpokenEntry): int = entry.loose.select(w => meaningIn(entry.kind, w.said).types.length() > 0).length()
pure def oneOrLetters(entry: SpokenEntry): bool = waitingCharacters(entry) < 2 or soundAlikesWaiting(entry) == 0
pure def lighterCharacters(entry: SpokenEntry, quiet: bool): List[str] =
  if (entry.held or entry.half == "as in" or not(entry.beside or (quiet and oneOrLetters(entry)))) entry.latest.types
  else entry.latest.types.concat(looseTypes(entry, false))
pure def boxCharacters(entry: SpokenEntry, quiet: bool): List[str] =
  filled(entry.kind, entry.room, entry.settled, lighterCharacters(entry, quiet)).box
pure def noticeShown(entry: SpokenEntry, quiet: bool): EntryNotice =
  if (filled(entry.kind, entry.room, entry.settled, lighterCharacters(entry, quiet)).full) NoMoreRoom else entry.notice
type EntryWaiting = NothingWaiting | CapitalWaiting | RepeatWaiting | UnsureWaiting
pure def waitingMark(entry: SpokenEntry): EntryWaiting =
  if (entry.held) NothingWaiting
  else if (entry.shift == NextCapital) CapitalWaiting
  else if (entry.times > 1) RepeatWaiting
  else if (entry.named or halfNames.some(h => h.first == entry.half and h.types != "") or entry.loose.some(w => isAlphabetWord(entry, w)) or
      not(entry.beside or oneOrLetters(entry))) UnsureWaiting
  else NothingWaiting
pure def mayFinish(entry: SpokenEntry): bool =
  not(entry.held) and finishes(saidLast(entry.loose)) and boxCharacters(entry, true).length() > 0 and
    (entry.beside or soundAlikesWaiting(entry) == 0) and noticeShown(entry, true) == QuietNotice and waitingMark(entry) == NothingWaiting

pure def lawOrdinarySpeechAddsNothing(entry: SpokenEntry, w: SpokenWord): bool = {
  val after = hearWord(entry, w)
  after.held implies (after.settled == entry.settled and (entry.held implies (after.latest == entry.latest and after.loose == entry.loose)))
}
pure def lawDroppedTalkLeavesTheBox(entry: SpokenEntry): bool = {
  val after = rested(entry)
  (entry.held and readTalk(entry, WentQuiet).held) implies (sureBox(after) == sureBox(entry) and after.loose.length() == 0 and not(after.held))
}
pure def lawARefusalStandsUntilSheCorrects(entry: SpokenEntry, w: SpokenWord): bool = {
  val after = hearWord(entry, w)
  (stands(entry.notice) implies (after.corrected or stands(after.notice))) and (stands(after.notice) implies not(mayFinish(after)))
}
pure def lawOnlyACorrectionChangesWhatIsSettled(entry: SpokenEntry, w: SpokenWord): bool = {
  val after = hearWord(entry, w)
  after.corrected or firstOf(after.settled, entry.settled.length()) == entry.settled
}
pure def lawAnExampleOnlyChoosesTheLetter(entry: SpokenEntry, w: SpokenWord): bool = {
  val after = meantLetter(entry, w)
  after.settled == entry.settled and after.latest.types.length() == entry.latest.types.length()
}
pure val exampleEntry: SpokenEntry = entryHolding(PasswordEntry, 0, List("a", "b"))
pure val entryValues = Set(exampleEntry, entryHolding(PhoneNumber, 0, List()), entryHolding(NumberCode, 2, List("1", "2")),
  { ...exampleEntry, held: true, talk: List({ said: "hold", starts: "h" }) },
  { ...exampleEntry, held: true, talk: List({ said: "no", starts: "n" }) },
  { ...exampleEntry, held: true, talk: List({ said: "delete", starts: "d" }, { said: "it", starts: "i" }) },
  { ...entryHolding(NumberCode, 2, List("1", "2")), notice: NoMoreRoom })
pure val wValues = Set({ said: "b", starts: "b" }, { said: "twenty", starts: "t" }, { said: "four", starts: "f" },
  { said: "a", starts: "a" }, { said: "capital", starts: "c" }, { said: "undo", starts: "u" }, { said: "glasses", starts: "g" })
```

### A correction changes only what she names

"Delete that", "oops" and "backspace" take away the last character, "delete
the last three" takes three, and "start over" and "erase it all" empty the
box. "Undo" brings back the box as it was before the last change. "No, Z" and
"I said Z" replace the last character. "It should be a Z instead of a Y" and
"change the Y to a Z" replace the latest Y and keep its case, and "the other
one" moves that change to the Y before it. A case she says aloud is kept, so
"no, capital Z" is Z. "No, A, B" is a then b: "a" is only the word a where one
belongs, as in "no, it's a B". "The S should be a capital", "the first letter
is a capital" and "make it all capitals" change only case.

"Then a capital B" and "it's a capital B" are not corrections: they type B and
leave the character before it alone. So a correction that more words could
still change, such as "that should be a capital", "delete it" or "no, a",
waits. It is made when she goes quiet or when the next character begins.
A question, such as "was that a capital", corrects nothing.

A character that is not in the box changes nothing, and the entry says so.
"Zero, not O" with no O in the box is a zero. While she is still saying a
correction, no character from it is typed.

```quint
type Gist = { sense: str, types: str, sure: bool }
type Heard = MoreMayCome | NextBegan | WentQuiet
type Correction = NoCorrection | StartOver | TakeBack | DropLast({ count: int }) | DropNamed({ was: str })
  | SwapFirst({ becomes: str, loud: str }) | SwapLast({ becomes: str, loud: str })
  | SwapNamed({ was: str, becomes: str, loud: str, typed: bool }) | LatestInstead({ was: str, typed: bool }) | MoveSwap
  | TypeIt({ types: str, loud: str }) | NextCased({ capital: bool })
  | CapitalNamed({ was: str }) | CapitalAt({ first: bool }) | AllCapitals | AllSmall
type Target = NoTarget | NextOne | FirstOne | LastOne | OldOne({ was: str })
pure val senses: List[Naming] = List(
  { said: "delete", types: "delete" }, { said: "erase", types: "delete" }, { said: "remove", types: "delete" }, { said: "scratch", types: "delete" },
  { said: "change", types: "change" }, { said: "make", types: "change" }, { said: "switch", types: "change" }, { said: "replace", types: "change" },
  { said: "turn", types: "change" }, { said: "that", types: "that" }, { said: "that's", types: "that" }, { said: "it", types: "it" },
  { said: "it's", types: "that" }, { said: "its", types: "that" }, { said: "last", types: "last" }, { said: "first", types: "first" },
  { said: "one", types: "one" }, { said: "instead", types: "instead" }, { said: "not", types: "not" }, { said: "no", types: "no" },
  { said: "nope", types: "no" }, { said: "said", types: "said" }, { said: "meant", types: "said" }, { said: "to", types: "to" },
  { said: "into", types: "to" }, { said: "with", types: "to" }, { said: "all", types: "all" }, { said: "everything", types: "all" },
  { said: "capital", types: "capital" }, { said: "capitals", types: "capitals" }, { said: "caps", types: "capitals" },
  { said: "uppercase", types: "capital" }, { said: "cap", types: "capital" }, { said: "big", types: "capital" },
  { said: "little", types: "small" }, { said: "should", types: "should" }, { said: "capitalized", types: "capitals" }, { said: "capitalize", types: "capitalize" },
  { said: "lowercase", types: "small" }, { said: "small", types: "small" }, { said: "start", types: "start" }, { said: "over", types: "over" },
  { said: "again", types: "over" }, { said: "clear", types: "clear" }, { said: "other", types: "other" }, { said: "oops", types: "oops" },
  { said: "whoops", types: "oops" }, { said: "backspace", types: "oops" }, { said: "undo", types: "undo" })
pure def saysNothing(said: str): bool = List("the", "be", "is", "was", "of", "an", "just").includes(said)
pure def followsACorrection(said: str): bool = List("that", "it", "them", "again", "letters", "characters", "numbers", "digits").includes(said)
pure def namesOne(said: str): bool = List("letter", "character", "number", "digit", "symbol").includes(said)
pure val noGist: Gist = { sense: "", types: "", sure: false }
pure val oneGist: Gist = { sense: "one", types: "", sure: false }
pure val articleGist: Gist = { sense: "article", types: "", sure: false }
pure val talkGist: Gist = { sense: "talk", types: "", sure: false }
pure def gistOfWord(kind: EntryKind, said: str, sure: bool): Gist = {
  val meant = meaningIn(kind, said)
  val sense = typesFor(senses, said)
  { sense: if (sense != "") sense else if (meant.types.length() == 1) "character" else "talk",
    types: if (meant.types.length() == 1) meant.types.nthOr(0, "") else "", sure: sure or meant.sure }
}
pure def letterA(kind: EntryKind): Gist = { sense: "character", types: if (takesOnlyNumbers(kind)) "" else "a", sure: true }
pure def choosesCase(sense: str): bool = List("capital", "capitals", "small").includes(sense)
pure def namesACharacter(g: Gist): bool = g.types != "" and g.sense != "to"
type GistsRead = { gists: List[Gist], one: bool, article: bool, asks: bool }
pure def withGist(kind: EntryKind, ended: bool, r: GistsRead, w: SpokenWord): GistsRead = {
  val g = gistOfWord(kind, w.said, ended or r.one)
  val latter = r.gists.nthOr(r.gists.length() - 1, noGist)
  val position = latter.sense == "last" or latter.sense == "first"
  val claims = List("should", "be", "is", "was").includes(w.said)
  if (r.article and (claims or saysNothing(w.said)))
    { ...r, gists: r.gists.append(if (claims) letterA(kind) else talkGist), one: false, article: false }
  else if (claims and r.gists.length() == 0) { ...r, asks: true }
  else if (r.asks and r.gists.length() == 0 and isThat(g.sense)) { ...r, gists: List(talkGist) }
  else if (saysNothing(w.said) or (w.said == "should" and not(isThat(latter.sense)))) r
  else if (g.sense == "said" and latter.types == "i") { ...r, gists: r.gists.removeAt(r.gists.length() - 1).append(g), one: false, article: false }
  else if (w.said == "a" and r.one and not(position)) { ...r, gists: r.gists.append(g), one: false }
  else if (w.said == "a") { ...r, gists: if (r.one) r.gists.append(oneGist) else r.gists, one: false, article: true }
  else if (namesOne(w.said)) { ...r, gists: if (r.one) r.gists.append(oneGist) else r.gists, one: true, article: false }
  else if (r.article)
    { ...r, gists: if (choosesCase(g.sense) or (namesACharacter(g) and latter.sense != "no" and latter.sense != "said")) r.gists.append(g)
        else r.gists.append(letterA(kind)).append(g),
      one: false, article: false }
  else if (r.one) { ...r, gists: if (namesACharacter(g) and not(position)) r.gists.append({ ...g, sense: if (g.sense == "character") "letter" else g.sense })
        else r.gists.append(oneGist).append(g), one: false }
  else { ...r, gists: r.gists.append(g) }
}
pure def gistOf(kind: EntryKind, words: List[SpokenWord], heard: Heard): List[Gist] = {
  val ended = heard != MoreMayCome
  val read = words.foldl({ gists: List(), one: false, article: false, asks: false }, (r, w) => withGist(kind, ended, r, w))
  if (read.article) read.gists.append(if (ended) letterA(kind) else articleGist)
  else if (read.one) read.gists.append(oneGist)
  else read.gists
}
pure def countSaid(c: str): int =
  if (c == "2") 2 else if (c == "3") 3 else if (c == "4") 4 else if (c == "5") 5 else if (c == "6") 6
  else if (c == "7") 7 else if (c == "8") 8 else if (c == "9") 9 else 0
pure def isThat(sense: str): bool = sense == "that" or sense == "it"
pure def refuses(sense: str): bool = List("no", "said", "should").includes(sense)
type Position = { at: int, seen: int }
type LeadCount = { count: int, still: bool }
type GistsKept = { kept: List[Gist], seen: int }
pure def leadsIn(g: List[Gist]): int =
  g.foldl({ count: 0, still: true }, (r, x) => if (r.still and (isThat(x.sense) or refuses(x.sense))) { ...r, count: r.count + 1 } else { ...r, still: false }).count
pure def gistsBetween(g: List[Gist], start: int, end: int): List[Gist] =
  g.foldl({ kept: List(), seen: 0 }, (r, x) => { kept: if (start <= r.seen and r.seen < end and x.sense != "to") r.kept.append(x) else r.kept, seen: r.seen + 1 }).kept
pure def targetIn(named: List[Gist], refused: bool, led: bool): Target = {
  val changes = named.nthOr(0, noGist).sense == "change"
  val count = if (changes) named.length() - 1 else named.length()
  val one = named.nthOr(if (changes) 1 else 0, noGist)
  val two = named.nthOr(if (changes) 2 else 1, noGist)
  if (count == 0) (if (changes) NoTarget else if (refused) LastOne else if (led) NextOne else NoTarget)
  else if (count == 1 and changes and isThat(one.sense)) LastOne
  else if (count == 2 and one.sense == "last" and two.sense == "one") LastOne
  else if (count == 2 and one.sense == "first" and two.sense == "one") FirstOne
  else if (count == 1 and namesACharacter(one)) OldOne({ was: one.types })
  else NoTarget
}
pure def capitalFor(target: Target, asked: bool, plainly: bool, heard: Heard): Correction =
  match target {
    | NoTarget => NoCorrection
    | NextOne =>
      if (plainly or heard == WentQuiet) CapitalAt({ first: false })
      else if (heard == NextBegan) NextCased({ capital: true }) else NoCorrection
    | FirstOne => if (plainly or heard != MoreMayCome) CapitalAt({ first: true }) else NoCorrection
    | LastOne => if (plainly or heard == WentQuiet or (heard == NextBegan and asked)) CapitalAt({ first: false }) else NoCorrection
    | OldOne(old) => if (plainly or not(asked) or heard != MoreMayCome) CapitalNamed({ was: old.was }) else NoCorrection
  }
pure def swapFor(target: Target, asked: bool, changes: bool, becomes: str, loud: str): Correction =
  match target {
    | NoTarget => NoCorrection
    | NextOne => if (loud != "") TypeIt({ types: becomes, loud: loud }) else NoCorrection
    | FirstOne => if (changes or loud != "") SwapFirst({ becomes: becomes, loud: loud }) else NoCorrection
    | LastOne => if (asked) SwapLast({ becomes: becomes, loud: loud }) else NoCorrection
    | OldOne(old) => if (changes or loud != "") SwapNamed({ was: old.was, becomes: becomes, loud: loud, typed: false }) else NoCorrection
  }
pure def loudIn(sense: str): str = if (sense == "capital" or sense == "small") sense else ""
pure def correctionIn(g: List[Gist], heard: Heard): Correction = {
  val k = leadsIn(g)
  val said = g.length() - k
  val leads = gistsBetween(g, 0, k)
  val refused = leads.some(x => refuses(x.sense))
  val hoped = leads.some(x => x.sense == "should")
  val one = g.nthOr(k, noGist)
  val two = g.nthOr(k + 1, noGist)
  val three = g.nthOr(k + 2, noGist)
  val ending = g.nthOr(g.length() - 1, noGist)
  val named = if (ending.sure and ending.sense != "to") ending.types else ""
  val loud = loudIn(g.nthOr(g.length() - 2, noGist).sense)
  val changes = one.sense == "change"
  val rest = gistsBetween(g, k, if (named != "" and loud != "") g.length() - 2 else g.length() - 1)
  val target = targetIn(rest, refused, k > 0)
  val turning = g.foldl({ at: -1, seen: 0 }, (r, x) => { at: if (r.at < 0 and (x.sense == "instead" or x.sense == "not")) r.seen else r.at, seen: r.seen + 1 }).at
  val wanted = g.nthOr(turning - 1, noGist)
  val corrected = g.nthOr(turning, noGist).sense == "not"
  if (said == 1 and one.sense == "undo") TakeBack
  else if (said == 1 and one.sense == "oops") DropLast({ count: 1 })
  else if (said == 2 and one.sense == "start" and two.sense == "over") StartOver
  else if ((one.sense == "clear" or one.sense == "delete") and ((said == 2 and two.sense == "all") or (said == 3 and isThat(two.sense) and three.sense == "all"))) StartOver
  else if (said == 2 and one.sense == "clear" and (two.sense == "that" or (two.sense == "it" and heard != MoreMayCome))) StartOver
  else if (said == 2 and one.sense == "delete" and (two.sense == "that" or (two.sense == "it" and heard != MoreMayCome))) DropLast({ count: 1 })
  else if (said == 3 and one.sense == "delete" and two.sense == "last" and three.sense == "one") DropLast({ count: 1 })
  else if (said == 3 and one.sense == "delete" and two.sense == "last" and countSaid(named) > 0) DropLast({ count: countSaid(named) })
  else if (said == 2 and one.sense == "delete" and two.sense != "one" and named != "") DropNamed({ was: named })
  else if (said == 2 and one.sense == "other" and two.sense == "one") MoveSwap
  else if (turning >= 0)
    (if (g.length() != turning + 2 or named == "") NoCorrection
    else if (namesACharacter(wanted))
      SwapNamed({ was: named, becomes: wanted.types, loud: loudIn(g.nthOr(turning - 2, noGist).sense), typed: corrected and not(refused) })
    else if (turning == 0 or (turning <= k and not(corrected))) LatestInstead({ was: named, typed: corrected })
    else NoCorrection)
  else if (changes and ((said == 3 and two.sense == "all") or (said == 4 and isThat(two.sense) and three.sense == "all")))
    (if (ending.sense == "capital" or ending.sense == "capitals") AllCapitals else if (ending.sense == "small") AllSmall else NoCorrection)
  else if (said == 2 and one.sense == "capitalize" and isThat(two.sense)) CapitalAt({ first: false })
  else if (said == 2 and one.sense == "capitalize" and named != "") CapitalNamed({ was: named })
  else if (g.length() == 1 and loudIn(ending.sense) != "") NextCased({ capital: ending.sense == "capital" })
  else if (ending.sense == "capital") capitalFor(target, refused or changes, false, heard)
  else if (ending.sense == "capitals") (if (refused and not(hoped) and said == 1) NoCorrection else capitalFor(target, true, true, heard))
  else if (named == "" or (target == LastOne and refused and not(hoped) and loud == "" and ending.sense == "character" and named == "i") or
      (target == LastOne and not(changes) and ((hoped and heard == MoreMayCome) or (ending.sense == "one" and heard != WentQuiet)))) NoCorrection
  else if (target == NoTarget) (if (heard == WentQuiet and g.length() == 1) TypeIt({ types: named, loud: "" }) else NoCorrection)
  else swapFor(target, refused or changes, changes, named, loud)
}
pure def sameLetter(one: str, other: str): bool = one == other or capitalOf(one) == capitalOf(other)
pure def lastAt(box: List[str], c: str, before: int): int =
  box.foldl({ at: -1, seen: 0 }, (r, x) => { at: if (r.seen < before and sameLetter(x, c)) r.seen else r.at, seen: r.seen + 1 }).at
pure def swapAt(box: List[str], at: int, c: str): List[str] =
  box.foldl(List(), (kept, x) => kept.append(if (kept.length() == at) c else x))
pure def dropFrom(box: List[str], count: int): List[str] = firstOf(box, box.length() - count)
pure def likeBefore(entry: SpokenEntry, was: str, becomes: str, loud: str): str =
  if (loud == "capital" or entry.kind == MembershipCode) capitalOf(becomes)
  else if (loud == "" and (isCapital(was) or entry.caps)) capitalOf(becomes) else becomes
pure def smallOf(c: str): str = letterCases.foldl(c, (found, n) => if (n.types == c) n.said else found)
pure def nowHolding(entry: SpokenEntry, box: List[str]): SpokenEntry =
  { ...entry, settled: box, latest: noPiece, loose: List(), held: false, talk: List(), corrected: true, beside: true,
    before: sureBox(entry), swap: noSwap, notice: QuietNotice }
pure def nothingNamed(entry: SpokenEntry): SpokenEntry =
  { ...nowHolding(entry, sureBox(entry)), before: entry.before, swap: entry.swap, notice: if (stands(entry.notice)) entry.notice else NoSuchCharacter }
pure def swapIn(entry: SpokenEntry, box: List[str], at: int, becomes: str, loud: str): SpokenEntry = {
  val was = box.nthOr(at, "")
  if (at < 0) nothingNamed(entry)
  else { ...nowHolding(entry, swapAt(box, at, likeBefore(entry, was, becomes, loud))), swap: { at: at, was: was, becomes: becomes } }
}
pure def typedAloud(entry: SpokenEntry, c: str, loud: str): SpokenEntry =
  typeOn({ ...entry, held: false, talk: List(), loose: List(), shift: if (loud == "capital") NextCapital else AsSaid,
    caps: entry.caps and loud != "small" }, List(), List(c), false)
pure def nextCased(entry: SpokenEntry, capital: bool): SpokenEntry =
  turned({ ...entry, held: false, talk: List(), loose: entry.loose.concat(entry.talk).select(w => meaningIn(entry.kind, w.said).types.length() == 0) },
    { said: if (capital) "capital" else "lowercase", starts: "" }, if (capital) "capital" else "small")
pure def corrects(entry: SpokenEntry, change: Correction): SpokenEntry = {
  val box = sureBox(entry)
  val end = box.length() - 1
  match change {
    | NoCorrection => entry
    | StartOver => nowHolding(entry, List())
    | TakeBack => { ...nowHolding(entry, entry.before), before: entry.before }
    | DropLast(drop) => if (end < 0) nothingNamed(entry) else nowHolding(entry, dropFrom(box, drop.count))
    | DropNamed(drop) => if (lastAt(box, drop.was, box.length()) < 0) nothingNamed(entry) else nowHolding(entry, box.removeAt(lastAt(box, drop.was, box.length())))
    | SwapFirst(swapped) => if (end < 0) typedAloud(entry, swapped.becomes, swapped.loud) else swapIn(entry, box, 0, swapped.becomes, swapped.loud)
    | SwapLast(swapped) =>
      if (end < 0) typedAloud(entry, swapped.becomes, swapped.loud)
      else { ...nowHolding(entry, dropFrom(box, 1)), latest: { ...noPiece, types: List(likeBefore(entry, box.nthOr(end, ""), swapped.becomes, swapped.loud)),
        letter: if (isLetter(swapped.becomes)) swapped.becomes else "", under: box } }
    | SwapNamed(swapped) =>
      if (swapped.typed and lastAt(box, swapped.was, box.length()) < 0) typedAloud(entry, swapped.becomes, swapped.loud)
      else swapIn(entry, box, lastAt(box, swapped.was, box.length()), swapped.becomes, swapped.loud)
    | LatestInstead(swapped) =>
      if (entry.latest.types.length() != 1 or lastAt(entry.latest.under, swapped.was, entry.latest.under.length()) < 0)
        (if (swapped.typed and entry.latest.types.length() == 1) { ...nowHolding(entry, box), before: entry.before } else nothingNamed(entry))
      else swapIn({ ...entry, settled: entry.latest.under, latest: noPiece }, entry.latest.under,
        lastAt(entry.latest.under, swapped.was, entry.latest.under.length()), entry.latest.types.nthOr(0, ""), "")
    | MoveSwap =>
      if (entry.swap.at < 0 or lastAt(box, entry.swap.was, entry.swap.at) < 0) nothingNamed(entry)
      else swapIn(entry, swapAt(box, entry.swap.at, entry.swap.was), lastAt(box, entry.swap.was, entry.swap.at), entry.swap.becomes, "")
    | TypeIt(typed) => typedAloud(entry, typed.types, typed.loud)
    | NextCased(said) => nextCased(entry, said.capital)
    | CapitalNamed(capital) =>
      if (lastAt(box, capital.was, box.length()) < 0) nothingNamed(entry)
      else nowHolding(entry, swapAt(box, lastAt(box, capital.was, box.length()), capitalOf(box.nthOr(lastAt(box, capital.was, box.length()), ""))))
    | CapitalAt(capital) =>
      if (end < 0) nextCased(entry, true)
      else if (capital.first) nowHolding(entry, swapAt(box, 0, capitalOf(box.nthOr(0, ""))))
      else nowHolding(entry, swapAt(box, end, capitalOf(box.nthOr(end, ""))))
    | AllCapitals => nowHolding(entry, box.listMap(c => capitalOf(c)))
    | AllSmall => nowHolding(entry, box.listMap(c => smallOf(c)))
  }
}
pure def readTalk(entry: SpokenEntry, heard: Heard): SpokenEntry = {
  val words = entry.loose.concat(entry.talk)
  val whole = correctionIn(gistOf(entry.kind, words, heard), heard)
  val may = correctionIn(gistOf(entry.kind, words, WentQuiet), WentQuiet)
  val within = if (heard == WentQuiet) NextBegan else heard
  val ending = correctionIn(gistOf(entry.kind, entry.talk, within), within)
  val told = typesFor(senses, entry.talk.nthOr(0, noWord).said) == "said" and saidLast(entry.loose) == "i"
  val apart = { ...entry, loose: if (told) entry.loose.removeAt(entry.loose.length() - 1) else entry.loose }
  val steady = filled(entry.kind, entry.room, sureBox(entry), looseTypes(apart, false)).box
  if (whole != NoCorrection) corrects({ ...entry, loose: List() }, whole)
  else if (may != NoCorrection or ending == NoCorrection) entry
  else corrects(if (looseTypes(apart, false).length() == 0) apart else { ...entry, settled: steady, latest: noPiece, loose: List(), before: sureBox(entry) }, ending)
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
the box ends up the same. That holds for number words. If the recogniser
writes "20", ends its turn and then writes "4", nothing shows that she said one
number, and the box is 204. A dash between two numbers keeps them apart.

Quiet matters only to a held sentence, which it ends. Each update of a turn
repeats every word since the turn began. So when quiet ends a held sentence,
the shell keeps how many words of the turn are used and reads only the rest,
and what she says next in the same turn is still read. She can also type: the
shell then starts a new entry holding what the box shows, so a late result
never changes what she typed.

```quint
pure def hearWords(entry: SpokenEntry, words: List[SpokenWord]): SpokenEntry =
  words.foldl(entry, (e, w) => hearWord(e, w))
type HeardTurn = { start: SpokenEntry, used: int }
pure def turnFrom(entry: SpokenEntry): HeardTurn = { start: entry, used: 0 }
type WordsKept = { kept: List[SpokenWord], seen: int }
pure def wordsAfter(words: List[SpokenWord], used: int): List[SpokenWord] =
  words.foldl({ kept: List(), seen: 0 }, (r, w) => { kept: if (r.seen < used) r.kept else r.kept.append(w), seen: r.seen + 1 }).kept
pure def heardIn(turn: HeardTurn, words: List[SpokenWord]): SpokenEntry = hearWords(turn.start, wordsAfter(words, turn.used))
pure def afterQuiet(turn: HeardTurn, words: List[SpokenWord]): HeardTurn = {
  val entry = heardIn(turn, words)
  if (entry.held) { start: rested(entry), used: words.length() } else turn
}
pure def afterTurn(turn: HeardTurn, words: List[SpokenWord]): HeardTurn = turnFrom(heardIn(turn, words))
pure def lawWhatFollowsAQuietIsStillRead(turn: HeardTurn, words: List[SpokenWord], more: List[SpokenWord]): bool =
  turn.used <= words.length() implies
    heardIn(afterQuiet(turn, words), words.concat(more)) == hearWords(rested(heardIn(turn, words)), more)
pure def lawQuietChangesOnlyAHeldSentence(entry: SpokenEntry): bool = not(entry.held) implies rested(entry) == entry
pure def lawWhereAPauseFallsNeverChangesTheResult(entry: SpokenEntry, words: List[SpokenWord], more: List[SpokenWord]): bool = {
  val paused = hearWords(entry, words)
  not(paused.held) implies hearWords(rested(paused), more) == hearWords(entry, words.concat(more))
}
pure val wordsValues = Set(List(), List({ said: "twenty", starts: "t" }), List({ said: "capital", starts: "c" }),
  List({ said: "d", starts: "d" }, { said: "as", starts: "a" }))
pure val turnValues = Set(turnFrom(exampleEntry), { start: exampleEntry, used: 1 })
pure val moreValues = Set(List(), List({ said: "four", starts: "f" }), List({ said: "in", starts: "i" }, { said: "boy", starts: "b" }))
```

### A measurement counts what happened and never says what she said

Grace is measured by how soon a character appears after it is spoken, how many
are wrong and how often the recogniser stopped too early. A character is in
time when it appears before she starts the next word. A measurement holds
those numbers and nothing else, never a word or a character. A setup that asks
for text after a quiet also counts how often it asked, and one that never
asked where there was a pause has measured nothing. Recordings use invented
values only.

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
