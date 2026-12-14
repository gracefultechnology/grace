// spec/app/shell.md, "A pinned tablet starts only Grace and the web browser"; spec/app/shell.md, "A pinned tablet keeps the power menu and Home, and nothing that shares the screen"; spec/app/shell.md, "A managed tablet refuses safe mode and apps from outside an app store"; spec/app/shell.md, "Support with the tablet in hand can unpin Grace until she next starts"; spec/platform/deviceHardening.md, "Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe"
package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.UserManager;
import android.provider.MediaStore;
import java.io.File;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.TreeSet;

public final class GraceDeviceOwner extends DeviceAdminReceiver {
 static final String LOCK_TASK_CHANGED = "technology.graceful.grace.action.LOCK_TASK_CHANGED";
 static final String ACTION_VAULT_AUTO_LOCKED = "technology.graceful.grace.action.VAULT_AUTO_LOCKED";
 static final String ACTION_AMBIENT_PRIVACY_BLANKED = "technology.graceful.grace.action.AMBIENT_PRIVACY_BLANKED";
 static final String ACTION_REMOTE_LOCK_APPLIED = "technology.graceful.grace.action.REMOTE_LOCK_APPLIED";
 static final String ACTION_REMOTE_WIPE_COMPLETED = "technology.graceful.grace.action.REMOTE_WIPE_COMPLETED";

 static final long VAULT_AUTO_LOCK_MS = 180_000L;
 static final long AMBIENT_AUTO_BLANK_MS = 300_000L;
 static final long STOLEN_DEAD_MAN_DAYS = 14L;
 private static final long DAY_MS = 86_400_000L;

 private static final String HARDENING_PREFS = "grace_device_hardening";
 private static final String KEY_LAST_ONLINE_MS = "last_verified_online_ms";
 private static final String KEY_REPORTED_STOLEN = "reported_stolen";
 private static final String KEY_WIPE_PHASE = "wipe_phase";
 private static final String KEY_KEYSTORE_DESTROYED = "keystore_destroyed";
 private static final String KEY_LOCAL_FILES_ERASED = "local_files_erased";

 private static volatile boolean heldForSupport;
 private static final Handler AUTO_LOCK_HANDLER = new Handler(Looper.getMainLooper());
 private static final Object LOCK = new Object();
 private static volatile Context appContext;
 private static volatile long lastUserActivityElapsedMs = SystemClock.elapsedRealtime();
 private static volatile boolean vaultAutoLocked;
 private static volatile boolean ambientPrivacyBlanked;
 private static Runnable vaultLockRunnable;
 private static Runnable ambientBlankRunnable;

 private static final String[] HELD = {
  Manifest.permission.ACCESS_FINE_LOCATION,
  Manifest.permission.ACCESS_COARSE_LOCATION,
  Manifest.permission.RECORD_AUDIO,
  Manifest.permission.CAMERA
 };
 private static final String[] RESTRICTIONS = {
  UserManager.DISALLOW_CONFIG_LOCATION,
  UserManager.DISALLOW_SAFE_BOOT,
  UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY
 };

 static boolean manages(Context context) {
  DevicePolicyManager policy = context.getSystemService(DevicePolicyManager.class);
  return policy != null && policy.isDeviceOwnerApp(context.getPackageName());
 }

 static void installAutoLock(Context context) {
  if (context == null) return;
  synchronized (LOCK) {
   appContext = context.getApplicationContext();
   SharedPreferences prefs = hardeningPrefs(appContext);
   if (prefs.getLong(KEY_LAST_ONLINE_MS, 0L) <= 0L) {
    prefs.edit().putLong(KEY_LAST_ONLINE_MS, System.currentTimeMillis()).apply();
   }
  }
  recordUserActivity(context);
  checkDeadManLock(context);
 }

 static void recordUserActivity(Context context) {
  if (context == null) return;
  Context app = context.getApplicationContext();
  if (isWipedOrStolenLocked(app)) return;
  synchronized (LOCK) {
   appContext = app;
   lastUserActivityElapsedMs = SystemClock.elapsedRealtime();
   vaultAutoLocked = false;
   ambientPrivacyBlanked = false;
   if (vaultLockRunnable != null) AUTO_LOCK_HANDLER.removeCallbacks(vaultLockRunnable);
   if (ambientBlankRunnable != null) AUTO_LOCK_HANDLER.removeCallbacks(ambientBlankRunnable);
   vaultLockRunnable = () -> triggerVaultAutoLock(app);
   ambientBlankRunnable = () -> triggerAmbientPrivacyBlank(app);
   AUTO_LOCK_HANDLER.postDelayed(vaultLockRunnable, VAULT_AUTO_LOCK_MS);
   AUTO_LOCK_HANDLER.postDelayed(ambientBlankRunnable, AMBIENT_AUTO_BLANK_MS);
  }
 }

 private static void triggerVaultAutoLock(Context context) {
  if (idleSeconds() * 1000L < VAULT_AUTO_LOCK_MS) return;
  vaultAutoLocked = true;
  try { PasswordVaultAccess.get(context).lockAndClose(); } catch (Exception ignored) { }
  context.sendBroadcast(new Intent(ACTION_VAULT_AUTO_LOCKED)
   .setPackage(context.getPackageName())
   .putExtra("idleSeconds", idleSeconds()));
 }

 private static void triggerAmbientPrivacyBlank(Context context) {
  if (idleSeconds() * 1000L < AMBIENT_AUTO_BLANK_MS) return;
  vaultAutoLocked = true;
  ambientPrivacyBlanked = true;
  try { PasswordVaultAccess.get(context).lockAndClose(); } catch (Exception ignored) { }
  context.sendBroadcast(new Intent(ACTION_AMBIENT_PRIVACY_BLANKED)
   .setPackage(context.getPackageName())
   .putExtra("idleSeconds", idleSeconds()));
 }

 static long idleSeconds() {
  return Math.max(0L, (SystemClock.elapsedRealtime() - lastUserActivityElapsedMs) / 1000L);
 }

 static boolean isVaultAutoLocked() {
  return vaultAutoLocked || idleSeconds() >= (VAULT_AUTO_LOCK_MS / 1000L);
 }

 static boolean isAmbientPrivacyBlanked() {
  return ambientPrivacyBlanked || idleSeconds() >= (AMBIENT_AUTO_BLANK_MS / 1000L);
 }

 static void recordVerifiedEnclaveContact(Context context) {
  if (context == null) return;
  hardeningPrefs(context).edit().putLong(KEY_LAST_ONLINE_MS, System.currentTimeMillis()).apply();
 }

 static long offlineDays(Context context) {
  if (context == null) return 0L;
  long lastOnline = hardeningPrefs(context).getLong(KEY_LAST_ONLINE_MS, 0L);
  if (lastOnline <= 0L) return 0L;
  return Math.max(0L, (System.currentTimeMillis() - lastOnline) / DAY_MS);
 }

 static boolean isReportedStolen(Context context) {
  return context != null && hardeningPrefs(context).getBoolean(KEY_REPORTED_STOLEN, false);
 }

 static String wipePhase(Context context) {
  return context == null ? "WipeIdle" : hardeningPrefs(context).getString(KEY_WIPE_PHASE, "WipeIdle");
 }

 static boolean isWipedOrStolenLocked(Context context) {
  if (context == null) return false;
  SharedPreferences prefs = hardeningPrefs(context);
  if (!"WipeIdle".equals(prefs.getString(KEY_WIPE_PHASE, "WipeIdle"))) return true;
  if (prefs.getBoolean(KEY_KEYSTORE_DESTROYED, false)) return true;
  return prefs.getBoolean(KEY_REPORTED_STOLEN, false) && offlineDays(context) >= STOLEN_DEAD_MAN_DAYS;
 }

 static boolean checkDeadManLock(Context context) {
  if (context == null) return false;
  if (!isReportedStolen(context) || offlineDays(context) < STOLEN_DEAD_MAN_DAYS) return false;
  applyStolenLock(context);
  return true;
 }

 static void remoteLockStolenDevice(Context context, long reportedOfflineDays) {
  if (context == null) return;
  Context app = context.getApplicationContext();
  SharedPreferences.Editor editor = hardeningPrefs(app).edit().putBoolean(KEY_REPORTED_STOLEN, true);
  if (reportedOfflineDays > 0L) {
   long syntheticLastOnline = Math.max(1L, System.currentTimeMillis() - reportedOfflineDays * DAY_MS);
   editor.putLong(KEY_LAST_ONLINE_MS, syntheticLastOnline);
  }
  editor.apply();
  applyStolenLock(app);
 }

 private static void applyStolenLock(Context context) {
  vaultAutoLocked = true;
  ambientPrivacyBlanked = true;
  GraceAttestation.suspendAll(context, "AttestFailed");
  try { PasswordVaultAccess.get(context).lockAndClose(); } catch (Exception ignored) { }
  GraceScreenCapturePlugin.sendEmergencyTermination(context, "RemoteLockApplied");
  context.sendBroadcast(new Intent(ACTION_REMOTE_LOCK_APPLIED).setPackage(context.getPackageName()));
  if (manages(context)) {
   DevicePolicyManager policy = context.getSystemService(DevicePolicyManager.class);
   if (policy != null) {
    try { policy.lockNow(); } catch (SecurityException ignored) { }
   }
  }
 }

 static boolean performKeystoreFirstRemoteWipe(Context context, boolean factoryReset) {
  if (context == null) return false;
  Context app = context.getApplicationContext();
  vaultAutoLocked = true;
  ambientPrivacyBlanked = true;
  GraceAttestation.suspendAll(app, "AttestFailed");
  GraceScreenCapturePlugin.sendEmergencyTermination(app, "RemoteWipe");
  try { PasswordVaultAccess.get(app).lockAndClose(); } catch (Exception ignored) { }
  boolean keystoreDestroyed = destroyAllHardwareKeystoreKeys();
  if (!keystoreDestroyed) return false;
  hardeningPrefs(app).edit()
   .putBoolean(KEY_KEYSTORE_DESTROYED, true)
   .putString(KEY_WIPE_PHASE, "KeystoreDestroyedPhase")
   .apply();
  eraseAllLocalGraceFiles(app);
  hardeningPrefs(app).edit()
   .putBoolean(KEY_KEYSTORE_DESTROYED, true)
   .putBoolean(KEY_LOCAL_FILES_ERASED, true)
   .putString(KEY_WIPE_PHASE, "FullyWipedPhase")
   .apply();
  app.sendBroadcast(new Intent(ACTION_REMOTE_WIPE_COMPLETED).setPackage(app.getPackageName()));
  if (manages(app)) {
   DevicePolicyManager policy = app.getSystemService(DevicePolicyManager.class);
   if (policy != null) {
    try {
     if (factoryReset) policy.wipeData(0);
     else policy.lockNow();
    } catch (SecurityException ignored) { }
   }
  }
  return true;
 }

 private static boolean destroyAllHardwareKeystoreKeys() {
  GraceEnclaveRequest.destroyMtlsKey();
  GraceAttestation.destroyAttestationKeys();
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   List<String> aliases = new ArrayList<>();
   Enumeration<String> entries = store.aliases();
   while (entries.hasMoreElements()) {
    aliases.add(entries.nextElement());
   }
   for (String alias : aliases) {
    try { store.deleteEntry(alias); } catch (Exception ignored) { }
   }
   return true;
  } catch (Exception unavailable) {
   return false;
  }
 }

 private static void eraseAllLocalGraceFiles(Context context) {
  deleteTree(new File(context.getFilesDir(), "records"));
  deleteTree(new File(context.getFilesDir(), "reminders"));
  deleteTree(new File(context.getFilesDir(), "calendar-reminder-bindings"));
  deleteTree(new File(context.getFilesDir(), "files"));
  deleteTree(new File(context.getNoBackupFilesDir(), "standalone-password-account"));
  deleteTree(new File(context.getNoBackupFilesDir(), "password-account"));
  deleteTree(new File(context.getCacheDir(), "grace-capture"));
 }

 private static void deleteTree(File target) {
  if (target == null || !target.exists()) return;
  if (target.isDirectory()) {
   File[] children = target.listFiles();
   if (children != null) {
    for (File child : children) deleteTree(child);
   }
  }
  target.delete();
 }

 private static SharedPreferences hardeningPrefs(Context context) {
  return context.getApplicationContext().getSharedPreferences(HARDENING_PREFS, Context.MODE_PRIVATE);
 }

 static void apply(Context context) {
  if (!manages(context)) return;
  DevicePolicyManager policy = context.getSystemService(DevicePolicyManager.class);
  ComponentName admin = new ComponentName(context, GraceDeviceOwner.class);
  for (String permission : HELD) {
   policy.setPermissionGrantState(admin, context.getPackageName(), permission, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
  }
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
   policy.setPermissionGrantState(admin, context.getPackageName(), Manifest.permission.POST_NOTIFICATIONS, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
  }
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) policy.setLocationEnabled(admin, true);
  for (String restriction : RESTRICTIONS) {
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q || !UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY.equals(restriction)) {
    policy.addUserRestriction(admin, restriction);
   }
  }
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
  policy.setKeyguardDisabled(admin, false);
  policy.setMaximumTimeToLock(admin, AMBIENT_AUTO_BLANK_MS);
  policy.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);
  policy.setLockTaskPackages(admin, heldForSupport ? new String[0] : opened(context));
  policy.setStatusBarDisabled(admin, !heldForSupport);
 }

 static void holdForSupport(Context context) {
  if (!manages(context)) return;
  heldForSupport = true;
  apply(context);
 }

 static void pin(Activity activity) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || heldForSupport || !manages(activity) || pinned(activity)) return;
  ComponentName admin = new ComponentName(activity, GraceDeviceOwner.class);
  activity.getSystemService(DevicePolicyManager.class).setLockTaskPackages(admin, opened(activity));
  try { activity.startLockTask(); }
  catch (IllegalArgumentException | IllegalStateException notInFront) { }
 }

 static boolean pinned(Context context) {
  return context.getSystemService(ActivityManager.class).getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
 }

 static boolean isLockTaskPermitted(Context context, String packageName) {
  if (context == null || packageName == null || packageName.isEmpty()) return false;
  DevicePolicyManager policy = context.getSystemService(DevicePolicyManager.class);
  if (policy != null && policy.isLockTaskPermitted(packageName)) return true;
  for (String allowed : opened(context)) {
   if (packageName.equals(allowed)) return true;
  }
  return false;
 }

 private static String[] opened(Context context) {
  TreeSet<String> packages = new TreeSet<>();
  packages.add(context.getPackageName());
  PackageManager pm = context.getPackageManager();
  addResolvedPackages(pm, packages, new Intent(Intent.ACTION_VIEW, Uri.parse("https:")).addCategory(Intent.CATEGORY_BROWSABLE));
  addResolvedPackages(pm, packages, new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"));
  addResolvedPackages(pm, packages, new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"));
  addResolvedPackages(pm, packages, new Intent(MediaStore.ACTION_IMAGE_CAPTURE));
  addResolvedPackages(pm, packages, Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL));
  addResolvedPackages(pm, packages, Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MESSAGING));
  try {
   pm.getPackageInfo(GraceScreenCapturePlugin.REMOTE_AGENT_PACKAGE, 0);
   packages.add(GraceScreenCapturePlugin.REMOTE_AGENT_PACKAGE);
  } catch (PackageManager.NameNotFoundException ignored) { }
  return packages.toArray(new String[0]);
 }

 private static void addResolvedPackages(PackageManager pm, TreeSet<String> packages, Intent intent) {
  try {
   for (ResolveInfo info : pm.queryIntentActivities(intent, PackageManager.MATCH_ALL)) {
    if (info != null && info.activityInfo != null && info.activityInfo.packageName != null) {
     packages.add(info.activityInfo.packageName);
    }
   }
  } catch (RuntimeException ignored) { }
 }

 private static void lockTaskChanged(Context context) {
  context.sendBroadcast(new Intent(LOCK_TASK_CHANGED).setPackage(context.getPackageName()));
 }

 @Override public void onLockTaskModeEntering(Context context, Intent intent, String packageName) { lockTaskChanged(context); }

 @Override public void onLockTaskModeExiting(Context context, Intent intent) { lockTaskChanged(context); }

 @Override public void onEnabled(Context context, Intent intent) { apply(context); }

 @Override public void onProfileProvisioningComplete(Context context, Intent intent) { apply(context); }
}
