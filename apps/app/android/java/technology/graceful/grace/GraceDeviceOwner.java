// spec/platform/deviceHardening.md, "A release build restricts debugging, USB files, safe boot and unknown sources, and a debug build does not"
package technology.graceful.grace;

import android.Manifest;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.UserManager;

public final class GraceDeviceOwner extends DeviceAdminReceiver {
 private static final String[] HELD = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.RECORD_AUDIO };
 private static final String[] RELEASE_RESTRICTIONS = {
  UserManager.DISALLOW_DEBUGGING_FEATURES,
  UserManager.DISALLOW_USB_FILE_TRANSFER,
  UserManager.DISALLOW_SAFE_BOOT,
  UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY
 };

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
  for (String restriction : RELEASE_RESTRICTIONS) {
   if (BuildConfig.DEBUG) policy.clearUserRestriction(admin, restriction);
   else policy.addUserRestriction(admin, restriction);
  }
 }

 @Override public void onEnabled(Context context, Intent intent) { apply(context); }

 @Override public void onProfileProvisioningComplete(Context context, Intent intent) { apply(context); }
}
