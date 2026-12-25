package technology.graceful.grace;

import android.Manifest;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

// spec/app/shell.md, "Preparing a tablet shows every change first, and stops when the tablet is someone's"
public final class GraceProvisioningInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();

 private Intent answer(Integer... allowed) {
  Intent asked = new Intent(DevicePolicyManager.ACTION_GET_PROVISIONING_MODE).putIntegerArrayListExtra(
   DevicePolicyManager.EXTRA_PROVISIONING_ALLOWED_PROVISIONING_MODES, new ArrayList<>(List.of(allowed)));
  return GraceProvisioning.answer(target, asked);
 }

 private static int mode(Intent answer) { return answer.getIntExtra(DevicePolicyManager.EXTRA_PROVISIONING_MODE, -1); }

 @Test public void graceManagesTheWholeTabletOnlyWhenAndroidAllowsIt() {
  assertEquals(DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE, mode(answer(
   DevicePolicyManager.PROVISIONING_MODE_MANAGED_PROFILE, DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE)));
  assertEquals(DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE,
   mode(GraceProvisioning.answer(target, new Intent(DevicePolicyManager.ACTION_GET_PROVISIONING_MODE))));
  assertNull(answer(DevicePolicyManager.PROVISIONING_MODE_MANAGED_PROFILE));
  assertNull(answer());
 }

 @Test public void setUpEndsOnlyWhenGraceIsTheOwner() {
  Intent answer = GraceProvisioning.answer(target, new Intent(DevicePolicyManager.ACTION_ADMIN_POLICY_COMPLIANCE));
  assertEquals(GraceDeviceOwner.manages(target), answer != null);
  assertNull(GraceProvisioning.answer(target, new Intent(Intent.ACTION_MAIN)));
 }

 @Test public void onlyAndroidsOwnSetUpCanAsk() {
  for (String action : List.of(DevicePolicyManager.ACTION_GET_PROVISIONING_MODE, DevicePolicyManager.ACTION_ADMIN_POLICY_COMPLIANCE)) {
   ActivityInfo asked = target.getPackageManager()
    .resolveActivity(new Intent(action).setPackage(target.getPackageName()), PackageManager.MATCH_DEFAULT_ONLY).activityInfo;
   assertEquals(GraceProvisioning.class.getName(), asked.name);
   assertEquals(Manifest.permission.BIND_DEVICE_ADMIN, asked.permission);
   assertTrue(asked.exported);
  }
 }
}
