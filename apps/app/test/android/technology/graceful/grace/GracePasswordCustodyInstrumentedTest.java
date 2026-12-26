package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import ai.eliza.plugins.securestore.nativeonly.PasswordBackupApproval;
import android.app.Instrumentation;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.File;
import java.time.Instant;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.Predicate;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.assertThrows;

public final class GracePasswordCustodyInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 @Rule public final TemporaryFolder files = new TemporaryFolder(target.getCacheDir());

 // spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
 @Test public void pendingReadKeepsOnlyTheSameOwnersPlanTimes() throws Exception {
  var plan = new JSONObject().put("at", 100L).put("weekly", true);
  var old = new JSONObject().put("at", 200L).put("weekly", false).put("fixed", true);
  var changed = new JSONObject().put("at", 300L).put("weekly", false).put("fixed", true);
  var initial = TabletReminderAlarms.scheduleFor("first", new JSONArray().put(plan).put(old), null);
  String saved = initial.put("zone", "America/Chicago").toString();
  var pending = TabletReminderAlarms.scheduleFor("first", new JSONArray().put(changed), saved);
  assertEquals("America/Chicago", pending.getString("zone"));
  var alarms = pending.getJSONArray("alarms");
  assertEquals(2, alarms.length());
  assertEquals(300L, alarms.getJSONObject(0).getLong("at"));
  assertEquals(100L, alarms.getJSONObject(1).getLong("at"));
  assertTrue(alarms.getJSONObject(1).getBoolean("weekly"));
  assertEquals(1, TabletReminderAlarms.scheduleFor("first", new JSONArray(), saved).getJSONArray("alarms").length());
  assertEquals(0, TabletReminderAlarms.scheduleFor("second", new JSONArray(), saved).getJSONArray("alarms").length());
  assertEquals(0, TabletReminderAlarms.scheduleFor("first", new JSONArray(), null).getJSONArray("alarms").length());
  assertThrows(IllegalStateException.class, () -> TabletReminderAlarms.scheduleFor("first", new JSONArray().put(plan), saved));
 }

 // spec/app/index.md, "Payment cards stay in the private Android vault"
 @Test public void cardNumbersNeedAValidChecksumAndLength() {
  var now = java.time.YearMonth.of(2030, 6);
  assertTrue(PaymentCards.validExpiration("06", "2030", now));
  assertTrue(PaymentCards.validExpiration("1", "2031", now));
  assertFalse(PaymentCards.validExpiration("05", "2030", now));
  assertFalse(PaymentCards.validExpiration("13", "2031", now));
  assertFalse(PaymentCards.validExpiration("", "2031", now));
  assertFalse(PaymentCards.validExpiration("10", "xx", now));
  assertTrue(PaymentCards.validNumber("4242".repeat(4)));
  assertFalse(PaymentCards.validNumber("4242".repeat(3) + "4241"));
  assertFalse(PaymentCards.validNumber("0".repeat(16)));
  assertFalse(PaymentCards.validNumber("4242".repeat(2)));
  assertFalse(PaymentCards.validNumber("4242".repeat(5)));
  assertFalse(PaymentCards.validNumber("4242".repeat(3) + " 4242"));
 }

 @Test public void replacingTheDeviceCredentialKeepsItsPreviouslyBoundVaultLocked() throws Exception {
  var application = new AtomicReference<Context>();
  Context context = Instrumentation.newApplication(GraceApplication.class, new ContextWrapper(target) {
   @Override public File getNoBackupFilesDir() { return files.getRoot(); }
   @Override public Context getApplicationContext() { return application.get(); }
  });
  application.set(context);
  var sessions = new JsonCredentialSlots(new File(files.getRoot(), "eliza-cloud-device-account"),
    "eliza-cloud-device-account.v1", slot -> slot != null ? 1024 : 0);
  var owners = new JsonCredentialSlots(new File(files.getRoot(), "standalone-password-account"),
    "technology.graceful.grace.password.standalone-owner.v1", slot -> slot != null ? 1024 : 0);
  var identity = new JSONObject().put("accountId", UUID.randomUUID().toString())
    .put("organizationId", UUID.randomUUID().toString());
  var credential = new JSONObject(identity.toString()).put("expiresAt", System.currentTimeMillis() + TimeUnit.HOURS.toMillis(1));
  assertEquals(1, GraceAccount.projection(GracePasswordsOwner.stableSession(context)).length());
  sessions.write("credential", credential.put("token", freshToken()).toString());
  var originalSession = GracePasswordsOwner.stableSession(context);
  var status = GraceAccount.projection(originalSession);
  String scope = status.getString("voiceDisclosureScope");
  assertEquals("signedIn", status.getString("kind"));
  assertEquals(2, status.length());
  assertTrue(scope.matches("[0-9a-f]{64}"));
  GracePasswordsOwner.confirmVerifiedAccount(context, null);
  assertFalse(GracePasswordsOwner.admitted(context));
  completeVerifiedSignIn(context);
  assertTrue(GracePasswordsOwner.admitted(context));

  sessions.write("credential", credential.put("token", freshToken()).toString());
  GracePasswordsOwner.confirmVerifiedAccount(context, originalSession);
  assertFalse(GracePasswordsOwner.admitted(context));

  completeVerifiedSignIn(context);
  assertTrue(GracePasswordsOwner.admitted(context));
  assertEquals(scope, GraceAccount.projection(GracePasswordsOwner.stableSession(context)).getString("voiceDisclosureScope"));

  owners.write("password-owner", identity.toString());
  GracePasswordsOwner.confirmVerifiedAccount(context, originalSession);
  assertFalse(GracePasswordsOwner.admitted(context));

  completeVerifiedSignIn(context);
  assertTrue(GracePasswordsOwner.admitted(context));
  owners.write("password-owner", identity.put("issuer", "https://other.example").toString());
  completeVerifiedSignIn(context);
  assertFalse(GracePasswordsOwner.admitted(context));
  // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
  assertFalse(GracePasswordsOwner.unlinked(context));
  assertThrows(IllegalStateException.class, () -> GracePasswordsOwner.linkFreshSignIn(context));
  assertFalse(GracePasswordsOwner.admitted(context));
  owners.write("password-owner", identity.put("issuer", BuildConfig.CLOUD_API_ORIGIN).toString());
  sessions.write("credential", credential.put("organizationId", UUID.randomUUID().toString()).toString());
  completeVerifiedSignIn(context);
  assertFalse(GracePasswordsOwner.admitted(context));
  var replacement = GracePasswordsOwner.stableSession(context);
  var currentScope = GraceAccount.projection(replacement).getString("voiceDisclosureScope");
  assertNotEquals(scope, currentScope);

  var minted = new ArrayList<String>();
  var requests = java.util.Collections.synchronizedList(new ArrayList<String>());
  var inFront = new AtomicBoolean(true);
  var leaveDuringMint = new AtomicBoolean(false);
  var revocation = new AtomicReference<>(new CountDownLatch(0));
  var speech = new GraceCloudSpeech(context, (owner, path, body) -> {
   assertEquals(replacement, owner);
   requests.add(path);
   if (path.endsWith("/revoke")) {
    assertTrue(revocation.get().await(10, TimeUnit.SECONDS));
    return new JSONObject().put("revoked", true);
   }
   assertEquals("/session", path);
   assertEquals(true, body.get("consent"));
   if (leaveDuringMint.getAndSet(false)) inFront.set(false);
   String id = UUID.randomUUID().toString();
   minted.add(id);
   return new JSONObject().put("version", 1).put("sessionId", id).put("token", "t".repeat(43))
     .put("expiresAt", Instant.now().plusSeconds(60).toString())
     .put("wsUrl", BuildConfig.CLOUD_API_ORIGIN.replace("https://", "wss://") + "/api/v1/voice/speech/ws?sessionId=" + id);
  }, ignored -> inFront.get());
  assertFalse(call(speech::prepare, new JSObject().put("voiceDisclosureScope", scope)).getBoolean("ready"));
  assertFalse(call(speech::prepare, new JSObject()).getBoolean("ready"));
  assertTrue(requests.isEmpty());
  var agreed = new JSObject().put("voiceDisclosureScope", currentScope);
  inFront.set(false);
  assertFalse(call(speech::prepare, agreed).getBoolean("ready"));
  assertTrue(requests.isEmpty());
  inFront.set(true);
  leaveDuringMint.set(true);
  assertThrows(ExecutionException.class, () -> call(speech::prepare, agreed));
  assertThrows(ExecutionException.class, () -> call(speech::stop, new JSObject()));
  assertEquals(java.util.List.of("/session", "/session/" + minted.get(0) + "/revoke"), requests);
  requests.clear();
  minted.clear();
  inFront.set(true);
  assertTrue(call(speech::prepare, agreed).getBoolean("ready"));
  assertFalse(call(speech::prepare, new JSObject().put("voiceDisclosureScope", scope)).getBoolean("ready"));
  assertTrue(call(speech::prepare, agreed).getBoolean("ready"));
  assertEquals(minted.get(0), call(speech::start, new JSObject()).getString("sessionId"));
  assertEquals(java.util.List.of("/session"), requests);
  assertNotEquals(minted.get(0), call(speech::start, new JSObject()).getString("sessionId"));

  // spec/app/conversation.md, "Talk and the wake phrase open cloud capture only for the current exchange"
  var ended = minted.get(1);
  revocation.set(new CountDownLatch(1));
  var stopping = begin(speech::stop, new JSObject().put("sessionId", ended));
  assertEquals(currentScope, call(pending -> speech.disclosure(pending, () -> replacement), new JSObject()).getString("voiceDisclosureScope"));
  assertNotEquals(ended, call(speech::start, new JSObject()).getString("sessionId"));
  assertFalse(stopping.isDone());
  revocation.get().countDown();
  stopping.get(10, TimeUnit.SECONDS);
 }

 // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
 @Test public void onlyASignInSheJustFinishedLinksPasswordsSavedBeforeIt() throws Exception {
  Context context = new ContextWrapper(target) {
   @Override public File getNoBackupFilesDir() { return files.getRoot(); }
   @Override public Context getApplicationContext() { return this; }
  };
  var vault = new File(PasswordVaultAccess.get(target).config.directory, "device-unlocked-v1/vault.enc");
  boolean held = PasswordVaultAccess.get(target).exists();
  if (!held) assertTrue(vault.getParentFile().isDirectory() && vault.createNewFile());
  try {
   new JsonCredentialSlots(new File(files.getRoot(), "eliza-cloud-device-account"), "eliza-cloud-device-account.v1", slot -> slot != null ? 1024 : 0)
    .write("credential", new JSONObject().put("accountId", UUID.randomUUID().toString()).put("organizationId", UUID.randomUUID().toString())
     .put("expiresAt", System.currentTimeMillis() + TimeUnit.HOURS.toMillis(1)).put("token", freshToken()).toString());

   completeVerifiedSignIn(context);
   assertTrue(GracePasswordsOwner.unlinked(context));
   assertFalse(GracePasswordsOwner.freshlySignedIn(context));
   assertThrows(IllegalStateException.class, () -> GracePasswordsOwner.linkFreshSignIn(context));

   GracePasswordsOwner.confirmFreshSignIn(context);
   assertTrue(GracePasswordsOwner.freshlySignedIn(context));

   completeVerifiedSignIn(context);
   assertFalse(GracePasswordsOwner.freshlySignedIn(context));
   assertThrows(IllegalStateException.class, () -> GracePasswordsOwner.linkFreshSignIn(context));

   GracePasswordsOwner.confirmFreshSignIn(context);
   GracePasswordsOwner.linkFreshSignIn(context);
   assertTrue(GracePasswordsOwner.admitted(context));
   assertFalse(GracePasswordsOwner.freshlySignedIn(context));
  } finally {
   if (!held) assertTrue(vault.delete());
  }
 }

 // spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
 @Test public void aPassingFailureHoldsTheTurnAndALastingOneDoesNot() throws Exception {
  Context context = new ContextWrapper(target) {
   @Override public File getNoBackupFilesDir() { return files.getRoot(); }
   @Override public Context getApplicationContext() { return this; }
  };
  assertEquals(PasswordVaultAccess.get(target).exists() ? "unavailable" : "checked", GraceKnownSecretRedactor.redact(context, "my card").outcome);
  assertTrue(new File(files.getRoot(), "payment-cards").mkdirs());
  assertTrue(new File(files.getRoot(), "payment-cards/record").createNewFile());
  assertEquals("unavailable", GraceKnownSecretRedactor.redact(context, "my card").outcome);
  try (var signingIn = GracePasswordsOwner.beginEnrollment(context)) {
   assertEquals("unavailable", GraceKnownSecretRedactor.redact(context, "my card").outcome);
  }
  new JsonCredentialSlots(new File(files.getRoot(), "standalone-password-account"), "technology.graceful.grace.password.standalone-owner.v1",
   slot -> slot != null ? 1024 : 0).write("password-owner", new JSONObject().put("accountId", "a").put("organizationId", "b").toString());
  assertEquals("closed", GraceKnownSecretRedactor.redact(context, "my card").outcome);
 }

 // spec/app/setup.md, "A grant can be used once for the current request"
 @Test public void recoveryKeyIsWrittenDownBeforeApprovalIsAskedFor() throws Exception {
  var instrumentation = InstrumentationRegistry.getInstrumentation();
  var activity = (MainActivity) instrumentation.startActivitySync(
   new Intent(target, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  var asked = java.util.Collections.synchronizedList(new ArrayList<byte[]>());
  var recovery = new AtomicReference<GracePasswordRecovery>();
  instrumentation.runOnMainSync(() -> recovery.set(new GracePasswordRecovery(activity,
   (controller, operation) -> {
    byte[] held = operation.recoveryKey.get();
    asked.add(held == null ? null : held.clone());
   }, () -> {}, Runnable::run, () -> {})));
  try {
   instrumentation.runOnMainSync(() -> recovery.get().begin(PasswordBackupApproval.Purpose.SAVE));
   var first = recovery.get().pending();
   assertTrue(shown("Your recovery key").isVisibleToUser());
   assertTrue(asked.isEmpty());
   press("Cancel");
   instrumentation.waitForIdleSync();
   assertTrue(asked.isEmpty());
   assertFalse(recovery.get().isCurrent(first));

   instrumentation.runOnMainSync(() -> recovery.get().begin(PasswordBackupApproval.Purpose.SAVE));
   var written = java.util.regex.Pattern.compile("(?:[A-Za-z0-9_-]{5} ){8}[A-Za-z0-9_-]{3}");
   String key = found(node -> node.getText() != null && written.matcher(node.getText()).matches()).getText().toString().replace(" ", "");
   assertTrue(asked.isEmpty());
   press("I wrote it down");
   instrumentation.waitForIdleSync();
   assertEquals(1, asked.size());
   assertEquals(key, java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(asked.get(0)));

   var second = recovery.get().pending();
   assertTrue(recovery.get().isCurrent(second));
   instrumentation.runOnMainSync(() -> recovery.get().accountChanged());
   assertNull(second.recoveryKey.get());

   instrumentation.runOnMainSync(() -> recovery.get().begin(PasswordBackupApproval.Purpose.READ));
   found(node -> node.isEditable()).performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, text(key));
   assertEquals(1, asked.size());
   press("Continue");
   instrumentation.waitForIdleSync();
   assertEquals(2, asked.size());
   assertEquals(key, java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(asked.get(1)));
  } finally {
   instrumentation.runOnMainSync(() -> recovery.get().accountChanged());
   GraceDeviceOwner.holdForSupport(target);
   awaitFalse(() -> GraceDeviceOwner.pinned(target));
   target.startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
   instrumentation.runOnMainSync(activity::finish);
   awaitFalse(() -> GraceRemindersPlugin.isForeground(target));
  }
 }

 private static void awaitFalse(BooleanSupplier state) throws Exception {
  long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
  while (state.getAsBoolean() && System.nanoTime() < until) Thread.sleep(100);
  assertFalse(state.getAsBoolean());
 }

 private static Bundle text(String value) {
  var words = new Bundle();
  words.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value);
  return words;
 }

 private static void press(String label) throws Exception { assertTrue(shown(label).performAction(AccessibilityNodeInfo.ACTION_CLICK)); }

 private static AccessibilityNodeInfo shown(String label) throws Exception {
  return found(node -> node.getText() != null && label.equalsIgnoreCase(node.getText().toString()));
 }

 private static AccessibilityNodeInfo found(Predicate<AccessibilityNodeInfo> wanted) throws Exception {
  var screen = InstrumentationRegistry.getInstrumentation().getUiAutomation();
  long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
  while (System.nanoTime() < until) {
   var nodes = new java.util.ArrayDeque<AccessibilityNodeInfo>();
   var root = screen.getRootInActiveWindow();
   if (root != null) nodes.add(root);
   while (!nodes.isEmpty()) {
    var node = nodes.remove();
    if (wanted.test(node)) return node;
    for (int at = 0; at < node.getChildCount(); at++) if (node.getChild(at) != null) nodes.add(node.getChild(at));
   }
   Thread.sleep(100);
  }
  throw new AssertionError("The recovery key screen did not show what was expected");
 }

 private static JSObject call(Consumer<PluginCall> method, JSObject input) throws Exception {
  return begin(method, input).get(10, TimeUnit.SECONDS);
 }

 private static CompletableFuture<JSObject> begin(Consumer<PluginCall> method, JSObject input) {
  var result = new CompletableFuture<JSObject>();
  method.accept(new PluginCall(null, "GraceAccount", "fixture", "speech", input) {
   @Override public void resolve() { result.complete(null); }
   @Override public void resolve(JSObject value) { result.complete(value); }
   @Override public void reject(String message) { result.completeExceptionally(new IllegalStateException(message)); }
  });
  return result;
 }

 private static void completeVerifiedSignIn(Context context) throws Exception {
  try {
   GracePasswordsOwner.enteringAccountChange(context);
   GracePasswordsOwner.confirmVerifiedAccount(context, GraceAccount.session(context));
  } finally {
   GracePasswordsOwner.leavingAccountChange(context);
  }
 }

 private static String freshToken() {
  return UUID.randomUUID().toString() + UUID.randomUUID().toString();
 }
}
