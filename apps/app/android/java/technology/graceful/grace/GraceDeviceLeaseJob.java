// spec/app/setup.md, "Subscription actions belong to the Grace account that is signed in"
package technology.graceful.grace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import androidx.core.content.ContextCompat;
import java.util.concurrent.TimeUnit;

public final class GraceDeviceLeaseJob extends GraceBackgroundJob {
 private static final int JOB_ID = 0x47524c;
 private static final String LEASE_CHANGED = BuildConfig.APPLICATION_ID + ".LEASE_CHANGED";

 static void schedule(Context context) {
  schedule(context, GraceDeviceLeaseJob.class, JOB_ID, TimeUnit.HOURS.toMillis(6));
 }

 static void leaseChanged(Context context) {
  context.sendBroadcast(new Intent(LEASE_CHANGED).setPackage(context.getPackageName()));
 }

 static Runnable listen(Context context, Runnable changed) {
  var receiver = new BroadcastReceiver() {
   @Override public void onReceive(Context source, Intent intent) { changed.run(); }
  };
  ContextCompat.registerReceiver(context, receiver, new IntentFilter(LEASE_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED);
  return () -> context.unregisterReceiver(receiver);
 }

 @Override void work(Context context) throws Exception {
  try {
   GraceAccount.maintainDeviceLease(context);
   GraceDeviceOwner.recordVerifiedEnclaveContact(context);
  } catch (Exception unavailable) {
   GraceDeviceOwner.checkDeadManLock(context);
   throw unavailable;
  }
 }
}
