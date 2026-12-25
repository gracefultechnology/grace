// spec/app/deviceEdition.md, "Story: Know what Grace can do on this tablet"
package technology.graceful.grace;

import ai.eliza.os.launcherupdate.LauncherSelfUpdateAuthority;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.Context;
import android.view.accessibility.AccessibilityManager;
import com.getcapacitor.JSObject;

final class GraceDeviceEdition {
 private static final boolean CAPTURES_SCREEN = false;

 private GraceDeviceEdition() {}

 static JSObject facts(Context context) {
  return new JSObject()
   .put("osImage", GraceImageCapability.isActive(context))
   .put("managed", GraceDeviceOwner.manages(context))
   .put("selfUpdates", LauncherSelfUpdateAuthority.hasInstallSelfUpdates(context))
   .put("otherAppAccess", seesOtherApps(context))
   .put("screenCapture", CAPTURES_SCREEN);
 }

 // spec/app/deviceEdition.md, "Being Grace OS is not enough: each ability needs the right Android gives for it"
 static boolean updatesSilently(Context context) {
  return GraceDeviceOwner.manages(context)
   || GraceImageCapability.isActive(context) && LauncherSelfUpdateAuthority.hasInstallSelfUpdates(context);
 }

 private static boolean seesOtherApps(Context context) {
  for (AccessibilityServiceInfo service : context.getSystemService(AccessibilityManager.class)
    .getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
   if (context.getPackageName().equals(service.getResolveInfo().serviceInfo.packageName)) return true;
  }
  return false;
 }
}
