// spec/app/updates.md, "Busy activity defers installation and system updates appear only on Grace OS"
package technology.graceful.grace;

import ai.eliza.plugins.system.ImageCapability;
import android.content.Context;

final class GraceImageCapability {
 static final String FEATURE = ImageCapability.featureName("technology.graceful.grace");
 private static final ImageCapability CAPABILITY = new ImageCapability(
  true,
  BuildConfig.DEBUG,
  false,
  R.bool.grace_aosp_image_capability
 );

 private GraceImageCapability() {}

 static boolean isActive(Context context) {
  return CAPABILITY.admitted(context);
 }

 static boolean isProvisioned(Context context) {
  return CAPABILITY.provisioned(context);
 }
}
