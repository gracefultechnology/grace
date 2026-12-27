package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import android.content.Context;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import javax.crypto.AEADBadTagException;
import org.json.JSONException;
import org.json.JSONObject;

final class GracePasswordsOwner {
 private static final String OWNER = "password-owner";
 private static final long FRESH_SIGN_IN_MS = TimeUnit.MINUTES.toMillis(10);
 private record SignIn(CloudDeviceAccount.Session owner, long at) {}
 private static SignIn signIn;
 private static volatile boolean changingAccount;
 private static volatile long generation;
 private static Enrollment enrollment;
 private static Runnable closeCards;

 static synchronized boolean claimCards(long expected, Runnable close) {
  if (generation != expected || changingAccount || enrollment != null || closeCards != null) return false;
  closeCards = close;
  return true;
 }

 static synchronized void releaseCards(Runnable close) {
  if (closeCards == close) closeCards = null;
 }

 private static void invalidateOwner() {
  generation++;
  signIn = null;
  GraceKnownSecretRedactor.invalidate();
  if (closeCards != null) closeCards.run();
 }

 static final class Enrollment implements AutoCloseable {
  @Override public void close() {
   synchronized (GracePasswordsOwner.class) {
    if (enrollment == this) enrollment = null;
   }
  }
 }

 static Enrollment beginEnrollment(Context context) throws Exception {
  var lease = new Enrollment();
  synchronized (GracePasswordsOwner.class) {
   if (enrollment != null || changingAccount) throw new IllegalStateException("Sign-in is already in progress");
   enrollment = lease;
   invalidateOwner();
  }
  try {
   PasswordVaultAccess.get(context).lockAndClose();
   return lease;
  } catch (Exception unavailable) {
   lease.close();
   throw unavailable;
  }
 }

 private GracePasswordsOwner() {}

 private static JsonCredentialSlots custody(Context context) {
  return new JsonCredentialSlots(new File(context.getNoBackupFilesDir(), "standalone-password-account"),
    "technology.graceful.grace.password.standalone-owner.v1", slot -> slot != null ? 1024 : 0);
 }

 private static boolean hasNoPriorOwner(Context context) {
  var directory = context.getNoBackupFilesDir().toPath();
  return Files.notExists(directory.resolve("grace-passwords-owner.json"), LinkOption.NOFOLLOW_LINKS)
    && Files.notExists(directory.resolve("grace-passwords-owner.json.bak"), LinkOption.NOFOLLOW_LINKS)
    && Files.notExists(directory.resolve("password-account"), LinkOption.NOFOLLOW_LINKS)
    && Files.notExists(directory.resolve("local-runtime").resolve("verified-account"), LinkOption.NOFOLLOW_LINKS);
 }

 static synchronized CloudDeviceAccount.Session stableSession(Context context) throws Exception {
  if (changingAccount) throw new IllegalStateException("Account change in progress");
  return GraceAccount.session(context);
 }

 static JSObject accountStatus(CloudDeviceAccount.Session session) {
  if (session == null) return new JSObject().put("kind", "signedOut");
  return new JSObject().put("kind", "signedIn").put("voiceDisclosureScope", voiceDisclosureScope(session));
 }

 static synchronized CloudDeviceAccount.Session speechPreparationOwner(Context context, String disclosedScope, long expectedGeneration) throws Exception {
  if (disclosedScope == null || expectedGeneration != generation || changingAccount) return null;
  var session = stableSession(context);
  return session != null && voiceDisclosureScope(session).equals(disclosedScope) ? session : null;
 }

 private static String voiceDisclosureScope(CloudDeviceAccount.Session session) {
  String profile = "standalone-production".equals(BuildConfig.CLOUD_PROFILE) ? "" : BuildConfig.CLOUD_PROFILE + "\u0000";
  String identity = "grace-voice-disclosure\u0000" + profile + session.organizationId() + "\u0000" + session.accountId();
  try {
   byte[] digest = MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8));
   var scope = new StringBuilder(64);
   for (byte value : digest) scope.append(String.format(Locale.ROOT, "%02x", value & 0xff));
   return scope.toString();
  } catch (NoSuchAlgorithmException unsupported) { throw new IllegalStateException(unsupported); }
 }

 static String storageOwner(CloudDeviceAccount.Session session) {
  if ("standalone-production".equals(BuildConfig.CLOUD_PROFILE)) return session.accountId();
  return BuildConfig.CLOUD_PROFILE + "\u0000" + session.organizationId() + "\u0000" + session.accountId();
 }

 private static boolean sameOwner(JSONObject owner, CloudDeviceAccount.Session session) throws Exception {
  String profile = owner.optString("profile", "standalone-production");
  String originalIssuer = switch (profile) {
   case "standalone-production" -> "https://api.graceforseniors.com";
   case "shared-staging" -> "https://cloud-staging.eliza.app";
   case "shared-production" -> "https://cloud.eliza.app";
   default -> "";
  };
  return BuildConfig.CLOUD_PROFILE.equals(profile) && BuildConfig.CLOUD_API_ORIGIN.equals(owner.optString("issuer", originalIssuer))
   && session.accountId().equals(owner.getString("accountId")) && session.organizationId().equals(owner.getString("organizationId"));
 }

 private static String credentialId(Context context, CloudDeviceAccount.Session current) throws Exception {
  String binding = GraceAccount.vaultCredentialBinding(context, current);
  if (binding == null) throw new IllegalStateException("The device account changed");
  return binding;
 }

 private static JSONObject ownerRecord(Context context, CloudDeviceAccount.Session current) throws Exception {
  return new JSONObject().put("profile", BuildConfig.CLOUD_PROFILE).put("issuer", BuildConfig.CLOUD_API_ORIGIN).put("accountId", current.accountId())
    .put("organizationId", current.organizationId()).put("credentialId", credentialId(context, current));
 }

 static long generation() { return generation; }

 static synchronized boolean enrollmentInProgress() { return enrollment != null; }

 static boolean accountChanging() { return changingAccount; }

 enum Admission { ADMITTED, REFUSED, UNKNOWN }

 static boolean admitted(Context context) { return admission(context) == Admission.ADMITTED; }

 // spec/app/localPii.md, "A turn that could not be checked for her saved passwords is not sent"
 static synchronized Admission admission(Context context) {
  if (changingAccount || enrollment != null) return Admission.UNKNOWN;
  if (!hasNoPriorOwner(context) || !GraceAttestation.isVaultAllowed(context)) return Admission.REFUSED;
  try {
   var current = stableSession(context);
   String stored = custody(context).read(OWNER);
   boolean owns;
   if (stored == null) owns = current == null && GraceAccount.deviceOnly(context);
   else {
    var owner = new JSONObject(stored);
    owns = current != null && sameOwner(owner, current) && credentialId(context, current).equals(owner.optString("credentialId"));
   }
   if (changingAccount) return Admission.UNKNOWN;
   return owns ? Admission.ADMITTED : Admission.REFUSED;
  } catch (AEADBadTagException | JSONException damaged) {
   return Admission.REFUSED;
  } catch (Exception unavailable) {
   return Admission.UNKNOWN;
  }
 }

 // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
 static synchronized boolean unlinked(Context context) {
  if (changingAccount || enrollment != null || !hasNoPriorOwner(context) || !GraceAttestation.isVaultAllowed(context)) return false;
  try {
   return custody(context).read(OWNER) == null && stableSession(context) != null && PasswordVaultAccess.get(context).exists();
  } catch (Exception unavailable) {
   return false;
  }
 }

 static synchronized boolean freshlySignedIn(Context context) {
  try {
   return signIn != null && SystemClock.elapsedRealtime() - signIn.at() < FRESH_SIGN_IN_MS && signIn.owner().equals(stableSession(context));
  } catch (Exception unavailable) {
   return false;
  }
 }

 static synchronized void linkFreshSignIn(Context context) throws Exception {
  if (!unlinked(context) || !freshlySignedIn(context)) throw new IllegalStateException("Account verification changed");
  custody(context).write(OWNER, ownerRecord(context, signIn.owner()).toString());
  signIn = null;
 }

 static synchronized void bindVerified(Context context, GracePasswordRecovery.Approval approval, boolean linkExisting) throws Exception {
  if (changingAccount || !hasNoPriorOwner(context) || !approval.current()) throw new IllegalStateException("Account verification changed");
  var current = stableSession(context);
  if (current == null || !current.accountId().equals(approval.ownerId())) throw new IllegalStateException("Account verification changed");
  var store = custody(context);
  String existing = store.read(OWNER);
  if (existing != null) {
   var owner = new JSONObject(existing);
   if (!sameOwner(owner, current)
       || (owner.has("scope") && !approval.scope().equals(owner.getString("scope")))) {
    throw new IllegalStateException("This vault belongs to another account");
   }
  } else if (PasswordVaultAccess.get(context).exists() && !linkExisting) {
   throw new IllegalStateException("Confirm linking the saved passwords");
  }
  if (changingAccount || !approval.current()) throw new IllegalStateException("Account verification changed");
  store.write(OWNER, ownerRecord(context, current).put("scope", approval.scope()).toString());
 }

 static void enteringAccountChange(Context context) throws Exception {
  synchronized (GracePasswordsOwner.class) { changingAccount = true; invalidateOwner(); }
  TabletReminderAlarms.clearNotice(context);
  GraceLibraryProvider.changed(context);
  PasswordVaultAccess.get(context).lockAndClose();
 }

 static void leavingAccountChange(Context context) {
  synchronized (GracePasswordsOwner.class) { changingAccount = false; }
  GraceLibraryProvider.changed(context);
 }

 // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
 static synchronized void confirmFreshSignIn(Context context) {
  try {
   var verified = GraceAccount.session(context);
   bindVerifiedAccount(context, verified);
   if (verified != null) signIn = new SignIn(verified, SystemClock.elapsedRealtime());
  } catch (Exception unavailable) { signIn = null; }
 }

 static void confirmVerifiedAccount(Context context, CloudDeviceAccount.Session verified) {
  try { bindVerifiedAccount(context, verified); }
  catch (Exception unavailable) { }
 }

 private static synchronized void bindVerifiedAccount(Context context, CloudDeviceAccount.Session verified) throws Exception {
  if (verified == null || !hasNoPriorOwner(context) || !verified.equals(GraceAccount.session(context))) return;
  var store = custody(context);
  String stored = store.read(OWNER);
  if (stored == null) {
   if (!PasswordVaultAccess.get(context).exists()) store.write(OWNER, ownerRecord(context, verified).toString());
   return;
  }
  var owner = new JSONObject(stored);
  if (sameOwner(owner, verified)) {
   store.write(OWNER, owner.put("credentialId", credentialId(context, verified)).put("issuer", BuildConfig.CLOUD_API_ORIGIN).toString());
  }
 }
}
