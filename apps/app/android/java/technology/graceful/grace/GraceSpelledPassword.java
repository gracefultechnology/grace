package technology.graceful.grace;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.Map;
import java.util.regex.Pattern;

final class GraceSpelledPassword {
 enum Kind { ADDED, TAKEN_OFF, STARTED_OVER, DONE, NOTHING_YET, UNCHANGED }

 private static final Set<String> START_OVER_WORDS = Set.of("start", "over", "again", "clear", "erase", "it", "all");
 private static final Pattern START_OVER = Pattern.compile("^(start (over|again)|clear( it)?|erase( it| all)?)$");
 private static final Set<String> TAKE_OFF_WORDS = Set.of("delete", "back", "backspace", "oops", "undo", "remove", "wrong", "that's", "take", "that", "it", "off", "not");
 private static final Pattern TAKE_OFF = Pattern.compile("\\b(delete|back|backspace|oops|undo|remove|wrong)\\b|take (that|it) off");
 private static final Pattern FINISH_TAIL = Pattern.compile("(?:^|\\s)(?:(?:i'm|i am|i've|i have|we're|ok|okay|all)\\s+)?(?:done|finished|that's it|that's all)$");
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
 private final StringBuilder held = new StringBuilder();
 private String refusal = "";

 int length() { return held.length(); }

 String refusal() { return refusal; }

 void clear() { held.setLength(0); }

 String held() { return held.toString(); }

 Kind hear(String said) {
  refusal = "";
  String text = String.join(" ", words(said));
  List<String> all = words(said);
  if (!all.isEmpty() && START_OVER_WORDS.containsAll(all) && START_OVER.matcher(text).matches()) {
   held.setLength(0);
   return Kind.STARTED_OVER;
  }
  if (!all.isEmpty() && TAKE_OFF_WORDS.containsAll(all) && TAKE_OFF.matcher(text).find()) {
   if (held.length() > 0) held.setLength(held.length() - 1);
   return Kind.TAKEN_OFF;
  }
  var tail = FINISH_TAIL.matcher(text);
  boolean finished = tail.find();
  String spoken = finished ? text.substring(0, tail.start()) : text;
  String letters = spelled(spoken);
  if (letters == null) {
   refusal = "word " + refusedAt(spoken) + " of " + spoken.trim().split("\\s+").length + " is not a letter, digit or symbol name";
   return Kind.UNCHANGED;
  }
  int before = held.length();
  held.append(letters);
  if (finished) return held.length() > 0 ? Kind.DONE : Kind.NOTHING_YET;
  return held.length() == before ? Kind.UNCHANGED : Kind.ADDED;
 }

 private static int refusedAt(String text) {
  String[] words = text.trim().split("\\s+");
  for (int i = 0; i < words.length; i++) {
   if (spelled(words[i]) == null) return i + 1;
  }
  return 0;
 }

 private static List<String> words(String said) {
  var out = new ArrayList<String>();
  for (String w : said.toLowerCase(Locale.US).replace('\u2019', '\'').replaceAll("[,.!?;:]", " ").trim().split("\\s+")) if (!w.isEmpty()) out.add(w);
  return out;
 }

 private static String piece(String word) {
  if (word.matches("\\d+")) return word;
  if (word.length() >= 2 && DIGITS.containsKey(word)) return DIGITS.get(word);
  if (LETTERS.containsKey(word)) return LETTERS.get(word);
  return word.matches("[a-z]") ? word : null;
 }

 private static String spelled(String text) {
  String[] words = text.trim().isEmpty() ? new String[0] : text.trim().split("\\s+");
  var out = new StringBuilder();
  Boolean upper = null;
  for (int i = 0; i < words.length; i++) {
   String word = words[i];
   if (word.matches("capital|big|uppercase|upper")) { upper = true; continue; }
   if (word.matches("small|lowercase|lower")) { upper = false; continue; }
   if (word.equals("letter") || word.equals("number")) continue;
   if (word.equals("as") && i + 2 < words.length && words[i + 1].equals("in") && out.length() > 0) { i += 2; continue; }
   if (word.equals("double") && i + 1 < words.length && (words[i + 1].equals("you") || words[i + 1].equals("u"))) {
    out.append(Boolean.TRUE.equals(upper) ? "W" : "w");
    upper = null;
    i++;
    continue;
   }
   String piece = piece(word);
   if (piece == null) return null;
   out.append(Boolean.TRUE.equals(upper) ? piece.toUpperCase(Locale.US) : piece);
   upper = null;
  }
  return out.toString();
 }
}
