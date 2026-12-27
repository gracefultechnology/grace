// spec/app/shell.md, "Preparing a tablet shows every change first, and stops when the tablet is someone's"
package technology.graceful.grace;

import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import java.util.List;

public final class GraceProvisioning extends Activity {
 @Override protected void onCreate(Bundle state) {
  super.onCreate(state);
  Intent answer = answer(this, getIntent());
  setResult(answer == null ? RESULT_CANCELED : RESULT_OK, answer);
  finish();
 }

 static Intent answer(Context context, Intent asked) {
  String action = asked.getAction();
  if (DevicePolicyManager.ACTION_GET_PROVISIONING_MODE.equals(action) && wholeTabletAllowed(asked)) {
   return new Intent().putExtra(DevicePolicyManager.EXTRA_PROVISIONING_MODE, DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE);
  }
  if (DevicePolicyManager.ACTION_ADMIN_POLICY_COMPLIANCE.equals(action) && GraceDeviceOwner.manages(context)) {
   GraceDeviceOwner.apply(context);
   return new Intent();
  }
  return null;
 }

 private static boolean wholeTabletAllowed(Intent asked) {
  List<Integer> allowed = asked.getIntegerArrayListExtra(DevicePolicyManager.EXTRA_PROVISIONING_ALLOWED_PROVISIONING_MODES);
  return allowed == null || allowed.contains(DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE);
 }
}
