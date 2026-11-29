// spec/app/shell.md, "A managed tablet opens only Grace and the web browser"; spec/app/shell.md, "The person keeps the power menu, the lock screen and Home, and nothing that shares the screen"; spec/app/shell.md, "Safe mode and apps from outside an app store are refused, and support keeps USB debugging"
package technology.graceful.grace;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.UserManager;
import java.util.TreeSet;

public final class GraceDeviceOwner extends DeviceAdminReceiver {
 private static final String[] HELD = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.RECORD_AUDIO };

 static boolean manages(Context context) {
  return context.getSystemService(DevicePolicyManager.class).isDeviceOwnerApp(context.getPackageName());
 }

 static void apply(Context context) {
  if (!manages(context)) return;
  DevicePolicyManager policy = context.getSystemService(DevicePolicyManager.class);
  ComponentName admin = new ComponentName(context, GraceDeviceOwner.class);
  for (String permission : HELD) {
   policy.setPermissionGrantState(admin, context.getPackageName(), permission, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
  }
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) policy.setLocationEnabled(admin, true);
  policy.addUserRestriction(admin, UserManager.DISALLOW_CONFIG_LOCATION);
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
  policy.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT);
  policy.addUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY);
  policy.setLockTaskPackages(admin, opened(context));
  policy.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
   | DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);
  policy.setStatusBarDisabled(admin, true);
 }

 static void pin(Activity activity) {
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && manages(activity) && !pinned(activity)) activity.startLockTask();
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

 @Override public void onEnabled(Context context, Intent intent) { apply(context); }

 @Override public void onProfileProvisioningComplete(Context context, Intent intent) { apply(context); }
}
