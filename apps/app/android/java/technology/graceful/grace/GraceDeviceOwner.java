// spec/app/shell.md, "A pinned tablet starts only Grace and the web browser"; spec/app/shell.md, "A pinned tablet keeps the power menu and Home, and nothing that shares the screen"; spec/app/shell.md, "A managed tablet refuses safe mode and apps from outside an app store"; spec/app/shell.md, "A managed tablet opens Grace when it starts, and Home returns to her"; spec/app/shell.md, "Support with the tablet in hand can unpin Grace until she next starts"
package technology.graceful.grace;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.KeyguardManager;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.UserManager;
import java.util.TreeSet;

public final class GraceDeviceOwner extends DeviceAdminReceiver {
 static final String LOCK_TASK_CHANGED = "technology.graceful.grace.action.LOCK_TASK_CHANGED";
 private static volatile boolean heldForSupport;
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

 // spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
 static void sleepDisplay(Activity activity) {
  if (heldForSupport || !manages(activity) || activity.getSystemService(KeyguardManager.class).isDeviceSecure()) return;
  try { activity.getSystemService(DevicePolicyManager.class).lockNow(); }
  catch (SecurityException | UnsupportedOperationException unavailable) { }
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
  keepHome(context, policy, admin);
  policy.setKeyguardDisabled(admin, true);
  policy.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);
  policy.setLockTaskPackages(admin, heldForSupport ? new String[0] : opened(context));
  policy.setStatusBarDisabled(admin, !heldForSupport);
 }

 private static void keepHome(Context context, DevicePolicyManager policy, ComponentName admin) {
  SharedPreferences kept = context.createDeviceProtectedStorageContext().getSharedPreferences("grace-device-owner", Context.MODE_PRIVATE);
  ComponentName grace = new ComponentName(context, MainActivity.class);
  Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
  ResolveInfo opens = context.getPackageManager().resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY);
  if (kept.getBoolean("home", false) && opens != null
    && grace.equals(new ComponentName(opens.activityInfo.packageName, opens.activityInfo.name))) return;
  IntentFilter filter = new IntentFilter(Intent.ACTION_MAIN);
  filter.addCategory(Intent.CATEGORY_HOME);
  filter.addCategory(Intent.CATEGORY_DEFAULT);
  policy.addPersistentPreferredActivity(admin, filter, grace);
  kept.edit().putBoolean("home", true).apply();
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

 private static String[] opened(Context context) {
  TreeSet<String> packages = new TreeSet<>();
  packages.add(context.getPackageName());
  Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https:")).addCategory(Intent.CATEGORY_BROWSABLE);
  for (ResolveInfo browser : context.getPackageManager().queryIntentActivities(web, PackageManager.MATCH_ALL)) packages.add(browser.activityInfo.packageName);
  return packages.toArray(new String[0]);
 }

 private static void lockTaskChanged(Context context) {
  context.sendBroadcast(new Intent(LOCK_TASK_CHANGED).setPackage(context.getPackageName()));
 }

 @Override public void onLockTaskModeEntering(Context context, Intent intent, String packageName) { lockTaskChanged(context); }

 @Override public void onLockTaskModeExiting(Context context, Intent intent) { lockTaskChanged(context); }

 @Override public void onEnabled(Context context, Intent intent) { apply(context); }

 @Override public void onProfileProvisioningComplete(Context context, Intent intent) { apply(context); }
}
