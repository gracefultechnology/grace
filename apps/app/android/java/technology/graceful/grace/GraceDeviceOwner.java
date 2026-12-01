// spec/app/shell.md, "A pinned tablet starts only Grace, the web browser and the system dialer"; spec/app/shell.md, "A pinned tablet keeps the power menu, the lock screen and Home, and nothing that shares the screen"; spec/app/shell.md, "A managed tablet refuses safe mode and apps from outside an app store"; spec/app/shell.md, "Support with the tablet in hand can unpin Grace until she next starts"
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
import android.telecom.TelecomManager;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

public final class GraceDeviceOwner extends DeviceAdminReceiver {
 static final String LOCK_TASK_CHANGED = "technology.graceful.grace.action.LOCK_TASK_CHANGED";
 private static volatile boolean heldForSupport;
 private static final String[] HELD = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.RECORD_AUDIO };
 private static final String[] RESTRICTIONS = { UserManager.DISALLOW_CONFIG_LOCATION, UserManager.DISALLOW_USB_FILE_TRANSFER };
 private static final String[] RESTRICTIONS_FROM_Q = { UserManager.DISALLOW_SAFE_BOOT, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY };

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
  for (String restriction : RESTRICTIONS) {
   policy.addUserRestriction(admin, restriction);
  }
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
  for (String restriction : RESTRICTIONS_FROM_Q) {
   policy.addUserRestriction(admin, restriction);
  }
  policy.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
   | DevicePolicyManager.LOCK_TASK_FEATURE_KEYGUARD | DevicePolicyManager.LOCK_TASK_FEATURE_HOME);
  policy.setLockTaskPackages(admin, heldForSupport ? new String[0] : opened(context));
  policy.setStatusBarDisabled(admin, !heldForSupport);
 }

 static void holdForSupport(Context context) {
  if (!manages(context)) return;
  heldForSupport = true;
  apply(context);
 }

 static void pin(Activity activity) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || heldForSupport || !manages(activity)) return;
  ComponentName admin = new ComponentName(activity, GraceDeviceOwner.class);
  activity.getSystemService(DevicePolicyManager.class).setLockTaskPackages(admin, opened(activity));
  if (pinned(activity)) return;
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
  Intent dial = new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", "911", null));
  for (ResolveInfo dialer : context.getPackageManager().queryIntentActivities(dial, PackageManager.MATCH_ALL)) packages.add(dialer.activityInfo.packageName);
  packages.addAll(dialers(context));
  return packages.toArray(new String[0]);
 }

 static List<String> dialers(Context context) {
  List<String> dialers = new ArrayList<>();
  TelecomManager telecom = context.getSystemService(TelecomManager.class);
  if (telecom == null) return dialers;
  if (telecom.getDefaultDialerPackage() != null) dialers.add(telecom.getDefaultDialerPackage());
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && telecom.getSystemDialerPackage() != null) dialers.add(telecom.getSystemDialerPackage());
  return dialers;
 }

 private static void lockTaskChanged(Context context) {
  context.sendBroadcast(new Intent(LOCK_TASK_CHANGED).setPackage(context.getPackageName()));
 }

 @Override public void onLockTaskModeEntering(Context context, Intent intent, String packageName) { lockTaskChanged(context); }

 @Override public void onLockTaskModeExiting(Context context, Intent intent) { lockTaskChanged(context); }

 @Override public void onEnabled(Context context, Intent intent) { apply(context); }

 @Override public void onProfileProvisioningComplete(Context context, Intent intent) { apply(context); }
}
