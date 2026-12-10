package technology.graceful.grace;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

final class GraceSpelledPassword {
 enum Kind { ADDED, TAKEN_OFF, STARTED_OVER, DONE, NOTHING_YET, UNCHANGED }

 private static final Pattern FINISHED = Pattern.compile("\\b(done|finished|that'?s it|that'?s all)\\b", Pattern.CASE_INSENSITIVE);
 private static final Pattern FINISH_TAIL = Pattern.compile("\\b(i'?m|i am|i'?ve|i have|we'?re|ok(ay)?|all)?\\s*\\b(done|finished|that'?s it|that'?s all)\\b.*$", Pattern.CASE_INSENSITIVE);
 private static final Pattern START_OVER = Pattern.compile("\\b(start (over|again)|clear( it)?|erase( it| all)?)\\b", Pattern.CASE_INSENSITIVE);
 private static final Pattern TAKE_OFF = Pattern.compile("\\b(that'?s wrong|wrong|delete|oops|remove|undo|backspace|take (that|it) off|not that)\\b", Pattern.CASE_INSENSITIVE);
 private static final Map<String, String> DIGITS = Map.ofEntries(
  Map.entry("zero", "0"), Map.entry("oh", "0"), Map.entry("o", "0"), Map.entry("one", "1"), Map.entry("won", "1"),
  Map.entry("two", "2"), Map.entry("to", "2"), Map.entry("too", "2"), Map.entry("three", "3"), Map.entry("four", "4"),
  Map.entry("for", "4"), Map.entry("five", "5"), Map.entry("six", "6"), Map.entry("seven", "7"), Map.entry("eight", "8"),
  Map.entry("ate", "8"), Map.entry("nine", "9"));
 private static final Map<String, String> LETTERS = Map.ofEntries(
  Map.entry("cee", "c"), Map.entry("si", "c"), Map.entry("aye", "a"), Map.entry("ay", "a"), Map.entry("be", "b"), Map.entry("bee", "b"),
  Map.entry("see", "c"), Map.entry("sea", "c"), Map.entry("dee", "d"), Map.entry("gee", "g"), Map.entry("eye", "i"), Map.entry("jay", "j"),
  Map.entry("kay", "k"), Map.entry("el", "l"), Map.entry("ell", "l"), Map.entry("em", "m"), Map.entry("en", "n"), Map.entry("pee", "p"),
  Map.entry("queue", "q"), Map.entry("cue", "q"), Map.entry("are", "r"), Map.entry("ess", "s"), Map.entry("tea", "t"), Map.entry("tee", "t"),
  Map.entry("you", "u"), Map.entry("vee", "v"), Map.entry("ex", "x"), Map.entry("why", "y"), Map.entry("zed", "z"), Map.entry("zee", "z"),
  Map.entry("dash", "-"), Map.entry("hyphen", "-"), Map.entry("underscore", "_"), Map.entry("at", "@"), Map.entry("dot", "."),
  Map.entry("period", "."), Map.entry("space", " "), Map.entry("exclamation", "!"), Map.entry("hash", "#"), Map.entry("star", "*"));
 private static final Map<Character, String> SYMBOLS = Map.ofEntries(
  Map.entry(' ', "space"), Map.entry('.', "dot"), Map.entry(',', "comma"), Map.entry('!', "exclamation mark"), Map.entry('?', "question mark"),
  Map.entry('@', "at"), Map.entry('-', "dash"), Map.entry('_', "underscore"), Map.entry('#', "hash"), Map.entry('*', "star"),
  Map.entry('&', "and"), Map.entry('$', "dollar"), Map.entry('%', "percent"), Map.entry('/', "slash"), Map.entry('+', "plus"),
  Map.entry('=', "equals"), Map.entry('\'', "apostrophe"));

 private final StringBuilder held = new StringBuilder();

 int length() { return held.length(); }

 void clear() { held.setLength(0); }

 String take() {
  String password = held.toString();
  held.setLength(0);
  return password;
 }

 Kind hear(String said) {
  if (START_OVER.matcher(said).find()) {
   held.setLength(0);
   return Kind.STARTED_OVER;
  }
  if (TAKE_OFF.matcher(said).find()) {
   if (held.length() > 0) held.setLength(held.length() - 1);
   return Kind.TAKEN_OFF;
  }
  int before = held.length();
  held.append(spelled(FINISH_TAIL.matcher(said).replaceAll("")));
  if (FINISHED.matcher(said).find()) return held.length() > 0 ? Kind.DONE : Kind.NOTHING_YET;
  return held.length() == before ? Kind.UNCHANGED : Kind.ADDED;
 }

 String readBack() {
  var out = new StringBuilder("I have ");
  for (int i = 0; i < held.length(); i++) {
   char c = held.charAt(i);
   if (i > 0) out.append(", ");
   if (Character.isLetter(c)) out.append(Character.isUpperCase(c) ? "capital " : "").append(Character.toUpperCase(c));
   else out.append(SYMBOLS.getOrDefault(c, String.valueOf(c)));
  }
  return out.append(".").toString();
 }

 private static String spelled(String said) {
  String[] words = said.replaceAll("[,.]", " ").trim().split("\\s+");
  var out = new StringBuilder();
  boolean upper = false;
  for (int i = 0; i < words.length; i++) {
   String raw = words[i];
   if (raw.isEmpty()) continue;
   String word = raw.toLowerCase(Locale.US);
   if (word.matches("capital|big|uppercase|upper")) {
    upper = true;
    continue;
   }
   if (word.equals("double") && i + 1 < words.length && words[i + 1].equalsIgnoreCase("you")) {
    out.append(upper ? "W" : "w");
    upper = false;
    i++;
    continue;
   }
   String piece = word.matches("\\d+") ? word
    : DIGITS.containsKey(word) && word.length() > 2 ? DIGITS.get(word)
    : LETTERS.containsKey(word) ? LETTERS.get(word)
    : raw.matches("[A-Za-z]") ? word : "";
   if (upper && !piece.isEmpty()) piece = piece.substring(0, 1).toUpperCase(Locale.US) + piece.substring(1);
   upper = false;
   out.append(piece);
  }
  return out.toString();
 }
}
