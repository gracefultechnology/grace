package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import android.content.Context;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.AEADBadTagException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// spec/app/localPii.md, "Disabled state never keeps the PII model loaded or scanning, and secret protection stays active"; spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
final class GraceKnownSecretRedactor {
 static final String PLACEHOLDER = "[redacted credential]";
 private static final Pattern ELIZA_PLACEHOLDER = Pattern.compile("__ELIZA_(?:SECRET|CONTACT)_(?:[0-9a-f]{8,}_)?\\d+__");
 private static final int MIN_SECRET_LENGTH = 4;
 private static final int SHORT_SECRET_MAX = 7;
 private static final int MIN_DIGIT_SECRET_LENGTH = 8;

 static final class Result {
  final String redacted;
  final int replacementCount;
  final String outcome;

  Result(String redacted, int replacementCount, String outcome) {
   this.redacted = redacted;
   this.replacementCount = replacementCount;
   this.outcome = outcome;
  }

  static Result checked(String text) { return new Result(text, 0, "checked"); }
  static Result closed(String text) { return new Result(text, 0, "closed"); }
  static Result unavailable(String text) { return new Result(text, 0, "unavailable"); }
 }

 private static final class Node {
  final int[] ascii = new int[128];
  Map<Character, Integer> extra;
  int fail;
  int matchLength;

  Node() {
   Arrays.fill(ascii, -1);
  }
 }

 private static final class Compiled {
  final long generation;
  final long fingerprint;
  final List<Node> nodes;
  final Set<String> digitSecrets;
  final int minDigitLen;
  final int maxDigitLen;
  final String outcome;

  Compiled(long generation, long fingerprint, List<Node> nodes, Set<String> digitSecrets, int minDigitLen, int maxDigitLen, String outcome) {
   this.generation = generation;
   this.fingerprint = fingerprint;
   this.nodes = nodes;
   this.digitSecrets = digitSecrets;
   this.minDigitLen = minDigitLen;
   this.maxDigitLen = maxDigitLen;
   this.outcome = outcome;
  }
 }

 private static final Object LOCK = new Object();
 private static volatile Compiled cached;

 private GraceKnownSecretRedactor() {}

 static void invalidate() {
  synchronized (LOCK) {
   cached = null;
  }
 }

 static Result redact(Context context, String text) {
  if (text == null || text.isEmpty()) return Result.checked("");
  if (context == null) return Result.unavailable(text);
  long generation = GracePasswordsOwner.generation();
  Result unread = Result.unavailable(text);
  try {
   PasswordVaultAccess vault = PasswordVaultAccess.get(context);
   if (!vault.exists() && !PaymentCards.saved(context)) {
    invalidate();
    return Result.checked(text);
   }
   var admission = GracePasswordsOwner.admission(context);
   if (admission == GracePasswordsOwner.Admission.REFUSED
       || admission == GracePasswordsOwner.Admission.ADMITTED && vault.needsLegacyAuthorization()) unread = Result.closed(text);
   else if (admission == GracePasswordsOwner.Admission.ADMITTED) {
    Compiled matcher = loadOrCompile(context, vault, generation);
    if (generation == GracePasswordsOwner.generation() && vault.unlocked() && GracePasswordsOwner.admitted(context)) return apply(matcher, text);
   }
  } catch (PasswordVaultAccess.KeyInvalidated | AEADBadTagException | JSONException lasting) {
   unread = Result.closed(text);
  } catch (Exception passing) {
   unread = Result.unavailable(text);
  }
  invalidate();
  return unread;
 }

 private static Compiled loadOrCompile(Context context, PasswordVaultAccess vault, long generation) throws Exception {
  List<String> secrets = new ArrayList<>();
  long[] fingerprintBox = new long[]{1469598103934665603L};
  vault.use(store -> {
   JSONArray entries = store.exportEntries();
   fingerprintBox[0] = mix(fingerprintBox[0], entries.length());
   for (int i = 0; i < entries.length(); i++) {
    JSONObject entry = entries.getJSONObject(i);
    fingerprintBox[0] = mix(fingerprintBox[0], entry.optLong("revision", 0));
    fingerprintBox[0] = mix(fingerprintBox[0], entry.optLong("updatedAt", 0));
    collectSecret(secrets, entry.optString("password", ""));
    collectSecret(secrets, entry.optString("apiKey", ""));
    collectSecret(secrets, entry.optString("pin", ""));
    collectSecret(secrets, entry.optString("cvv", ""));
    collectArraySecrets(secrets, entry.optJSONArray("recoveryCodes"));
    collectArraySecrets(secrets, entry.optJSONArray("securityAnswers"));
   }
   return null;
  });
  List<String> cards;
  String outcome = "checked";
  try { cards = PaymentCards.cardNumbersForOwner(context); }
  catch (PaymentCards.CannotOpen lasting) {
   cards = List.of();
   outcome = "closed";
  }
  fingerprintBox[0] = mix(fingerprintBox[0], outcome.hashCode());
  fingerprintBox[0] = mix(fingerprintBox[0], cards.size());
  for (String number : cards) {
   collectSecret(secrets, number);
   fingerprintBox[0] = mix(fingerprintBox[0], number.hashCode());
  }
  long fingerprint = fingerprintBox[0];
  Compiled current = cached;
  if (current != null && current.generation == generation && current.fingerprint == fingerprint) {
   return current;
  }
  Compiled built = compile(generation, fingerprint, secrets, outcome);
  synchronized (LOCK) {
   if (generation == GracePasswordsOwner.generation()) {
    cached = built;
   }
  }
  return built;
 }

 private static void collectArraySecrets(List<String> out, JSONArray items) {
  if (items == null) return;
  for (int i = 0; i < items.length(); i++) {
   collectSecret(out, items.optString(i, ""));
  }
 }

 private static void collectSecret(List<String> out, String value) {
  if (value == null) return;
  String trimmed = value.trim();
  if (trimmed.length() >= MIN_SECRET_LENGTH) {
   out.add(trimmed);
  }
 }

 private static long mix(long hash, long value) {
  hash ^= value;
  hash *= 1099511628211L;
  return hash;
 }

 private static Compiled compile(long generation, long fingerprint, List<String> rawSecrets, String outcome) {
  List<Node> nodes = new ArrayList<>();
  nodes.add(new Node());
  Set<String> seen = new HashSet<>();
  Set<String> digitSecrets = new HashSet<>();
  int minDigitLen = Integer.MAX_VALUE;
  int maxDigitLen = 0;

  for (String secret : rawSecrets) {
   if (secret.length() < MIN_SECRET_LENGTH) continue;
   String digits = digitsOnly(secret);
   if (digits.length() >= MIN_DIGIT_SECRET_LENGTH && digits.length() == nonSeparatorLength(secret)) {
    digitSecrets.add(digits);
    if (digits.length() < minDigitLen) minDigitLen = digits.length();
    if (digits.length() > maxDigitLen) maxDigitLen = digits.length();
    continue;
   }
   if (seen.add(secret)) {
    insert(nodes, secret);
   }
  }

  ArrayDeque<Integer> queue = new ArrayDeque<>();
  Node root = nodes.get(0);
  for (int ch = 0; ch < 128; ch++) {
   int next = root.ascii[ch];
   if (next != -1) {
    nodes.get(next).fail = 0;
    queue.add(next);
   } else {
    root.ascii[ch] = 0;
   }
  }
  if (root.extra != null) {
   for (int next : root.extra.values()) {
    nodes.get(next).fail = 0;
    queue.add(next);
   }
  }

  while (!queue.isEmpty()) {
   int state = queue.poll();
   Node current = nodes.get(state);
   for (int ch = 0; ch < 128; ch++) {
    int next = current.ascii[ch];
    if (next != -1) {
     int failState = transition(nodes, current.fail, (char) ch);
     Node nextNode = nodes.get(next);
     nextNode.fail = failState;
     if (nodes.get(failState).matchLength > nextNode.matchLength) {
      nextNode.matchLength = nodes.get(failState).matchLength;
     }
     queue.add(next);
    }
   }
   if (current.extra != null) {
    for (Map.Entry<Character, Integer> entry : current.extra.entrySet()) {
     char ch = entry.getKey();
     int next = entry.getValue();
     int failState = transition(nodes, current.fail, ch);
     Node nextNode = nodes.get(next);
     nextNode.fail = failState;
     if (nodes.get(failState).matchLength > nextNode.matchLength) {
      nextNode.matchLength = nodes.get(failState).matchLength;
     }
     queue.add(next);
    }
   }
  }

  return new Compiled(generation, fingerprint, nodes, digitSecrets, minDigitLen, maxDigitLen, outcome);
 }

 private static void insert(List<Node> nodes, String secret) {
  int state = 0;
  for (int i = 0; i < secret.length(); i++) {
   char ch = secret.charAt(i);
   Node node = nodes.get(state);
   int next;
   if (ch < 128) {
    next = node.ascii[ch];
    if (next == -1) {
     next = nodes.size();
     nodes.add(new Node());
     node.ascii[ch] = next;
    }
   } else {
    if (node.extra == null) node.extra = new HashMap<>();
    Integer existing = node.extra.get(ch);
    if (existing == null) {
     next = nodes.size();
     nodes.add(new Node());
     node.extra.put(ch, next);
    } else {
     next = existing;
    }
   }
   state = next;
  }
  Node terminal = nodes.get(state);
  if (secret.length() > terminal.matchLength) {
   terminal.matchLength = secret.length();
  }
 }

 private static int transition(List<Node> nodes, int state, char ch) {
  while (true) {
   Node node = nodes.get(state);
   if (ch < 128) {
    if (node.ascii[ch] != -1) return node.ascii[ch];
   } else if (node.extra != null) {
    Integer next = node.extra.get(ch);
    if (next != null) return next;
   }
   if (state == 0) return 0;
   state = node.fail;
  }
 }

 private static Result apply(Compiled compiled, String text) {
  List<int[]> protectedRanges = findProtectedRanges(text);
  List<int[]> spans = new ArrayList<>();
  int state = 0;
  for (int i = 0; i < text.length(); i++) {
   state = transition(compiled.nodes, state, text.charAt(i));
   int matchLen = compiled.nodes.get(state).matchLength;
   if (matchLen > 0) {
    int start = i - matchLen + 1;
    int end = i + 1;
    if (!overlapsProtected(protectedRanges, start, end)
        && (matchLen > SHORT_SECRET_MAX || hasWordBoundaries(text, start, end))) {
     spans.add(new int[]{start, end});
    }
   }
  }
  if (!compiled.digitSecrets.isEmpty()) {
   collectDigitSpans(compiled, text, protectedRanges, spans);
  }
  if (spans.isEmpty()) {
   return new Result(text, 0, compiled.outcome);
  }
  spans.sort(Comparator.<int[]>comparingInt(span -> span[0]).thenComparingInt(span -> -(span[1] - span[0])));
  StringBuilder out = new StringBuilder(text.length());
  int cursor = 0;
  int replacements = 0;
  for (int[] span : spans) {
   if (span[0] < cursor) continue;
   out.append(text, cursor, span[0]);
   out.append(PLACEHOLDER);
   cursor = span[1];
   replacements += 1;
  }
  out.append(text, cursor, text.length());
  return new Result(out.toString(), replacements, compiled.outcome);
 }

 private static List<int[]> findProtectedRanges(String text) {
  if (!text.contains("__ELIZA_")) return java.util.Collections.emptyList();
  List<int[]> ranges = new ArrayList<>();
  Matcher matcher = ELIZA_PLACEHOLDER.matcher(text);
  while (matcher.find()) {
   ranges.add(new int[]{matcher.start(), matcher.end()});
  }
  return ranges;
 }

 private static boolean overlapsProtected(List<int[]> ranges, int start, int end) {
  for (int[] range : ranges) {
   if (start < range[1] && end > range[0]) return true;
  }
  return false;
 }

 private static void collectDigitSpans(Compiled compiled, String text, List<int[]> protectedRanges, List<int[]> spans) {
  int length = text.length();
  int[] digitPositions = new int[length];
  char[] digits = new char[length];
  int runStart = 0;
  while (runStart < length) {
   if (!isAsciiDigit(text.charAt(runStart))) {
    runStart += 1;
    continue;
   }
   int count = 0;
   int cursor = runStart;
   while (cursor < length) {
    char ch = text.charAt(cursor);
    if (isAsciiDigit(ch)) {
     digits[count] = ch;
     digitPositions[count] = cursor;
     count += 1;
     cursor += 1;
    } else if (isDigitSeparator(ch) && cursor + 1 < length && isAsciiDigit(text.charAt(cursor + 1))) {
     cursor += 1;
    } else {
     break;
    }
   }
   if (count >= compiled.minDigitLen && count <= compiled.maxDigitLen) {
    String runDigits = new String(digits, 0, count);
    if (compiled.digitSecrets.contains(runDigits)) {
     int start = digitPositions[0];
     int end = digitPositions[count - 1] + 1;
     boolean leftOk = start == 0 || !isAsciiDigit(text.charAt(start - 1));
     boolean rightOk = end == length || !isAsciiDigit(text.charAt(end));
     if (leftOk && rightOk && !overlapsProtected(protectedRanges, start, end)) {
      spans.add(new int[]{start, end});
     }
    }
   }
   runStart = cursor;
  }
 }

 private static boolean hasWordBoundaries(String text, int start, int end) {
  boolean leftOk = start == 0 || !isWordChar(text.charAt(start - 1));
  boolean rightOk = end == text.length() || !isWordChar(text.charAt(end));
  return leftOk && rightOk;
 }

 private static boolean isWordChar(char ch) {
  return Character.isLetterOrDigit(ch) || ch == '_';
 }

 private static boolean isAsciiDigit(char ch) {
  return ch >= '0' && ch <= '9';
 }

 private static boolean isDigitSeparator(char ch) {
  return ch == ' ' || ch == '-' || ch == '.' || ch == '/' || ch == '\u00a0';
 }

 private static String digitsOnly(String value) {
  StringBuilder out = new StringBuilder(value.length());
  for (int i = 0; i < value.length(); i++) {
   char ch = value.charAt(i);
   if (isAsciiDigit(ch)) out.append(ch);
  }
  return out.toString();
 }

 private static int nonSeparatorLength(String value) {
  int count = 0;
  for (int i = 0; i < value.length(); i++) {
   if (!isDigitSeparator(value.charAt(i))) count += 1;
  }
  return count;
 }
}
