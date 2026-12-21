// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
package technology.graceful.grace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.BatteryManager;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;

final class GracePower extends BroadcastReceiver {
 private SharedPreferences history;
 private MainActivity visible;
 private volatile boolean saving;
 private volatile boolean requested;
 private int percent = -1;

 static GracePower get(Context context) {
  return ((GraceApplication) context.getApplicationContext()).power;
 }

 void observe(Context context) {
  history = context.createDeviceProtectedStorageContext().getSharedPreferences("grace-power", Context.MODE_PRIVATE);
  saving = history.getBoolean("saving", false);
  IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
  filter.addAction(Intent.ACTION_SCREEN_OFF);
  filter.addAction(Intent.ACTION_SCREEN_ON);
  Intent initial = ContextCompat.registerReceiver(context, this, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
  if (initial != null) onReceive(context, initial);
 }

 @Override public void onReceive(Context context, Intent intent) {
  if (Intent.ACTION_BATTERY_CHANGED.equals(intent.getAction())) {
   int level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
   int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
   if (scale <= 0 || level < 0 || level > scale || !intent.getBooleanExtra(BatteryManager.EXTRA_PRESENT, true)) return;
   percent = (int) (100L * level / scale);
   boolean next = percent <= BuildConfig.LOW_BATTERY_PERCENT || (saving && percent < BuildConfig.RECOVERED_BATTERY_PERCENT);
   if (next == saving) return;
   saving = next;
   history.edit().putBoolean("saving", saving).apply();
   if (visible != null) visible.batteryChanged();
  } else if (!saving && !Intent.ACTION_SCREEN_ON.equals(intent.getAction())) return;
  reconcile(context);
 }

 int percent() { return percent; }
 boolean saving() { return saving; }
 boolean allowsAgent() { return !saving || requested; }

 void start(MainActivity activity) {
  visible = activity;
  reconcile(activity);
 }

 void stop(MainActivity activity) {
  if (visible != activity) return;
  visible = null;
  reconcile(activity);
 }

 void reconcile(Context context) {
  boolean interactive = visible != null && context.getSystemService(PowerManager.class).isInteractive();
  requested = interactive && visible.agentRequested();
  if (!allowsAgent()) GraceAgentService.suspend(context);
  else if (interactive) GraceAgentService.resume(context);
 }
}
