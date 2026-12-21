// spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
package technology.graceful.grace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;

final class GracePower extends BroadcastReceiver {
 private final Handler main = new Handler(Looper.getMainLooper());
 private SharedPreferences history;
 private MainActivity visible;
 private volatile boolean saving;
 private volatile boolean kept;
 private boolean asked;
 private boolean working;
 private boolean known;
 private long restingSince;
 private int percent = -1;
 private Runnable rest;

 static GracePower get(Context context) {
  return ((GraceApplication) context.getApplicationContext()).power;
 }

 static boolean keepsAgent(boolean saving, boolean asked, boolean working, long restedMs) {
  return !saving || asked || restedMs < (working ? BuildConfig.AGENT_WORK_MS : BuildConfig.AGENT_REST_MS);
 }

 void observe(Context context) {
  history = context.createDeviceProtectedStorageContext().getSharedPreferences("grace-power", Context.MODE_PRIVATE);
  saving = history.getBoolean("saving", false);
  Context application = context.getApplicationContext();
  rest = () -> reconcile(application);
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
  }
  reconcile(context);
 }

 int percent() { return percent; }
 boolean saving() { return saving; }
 boolean allowsAgent() { return !saving || kept; }

 void start(MainActivity activity) {
  visible = activity;
  reconcile(activity);
 }

 void stop(MainActivity activity) {
  if (visible != activity) return;
  visible = null;
  reconcile(activity);
 }

 void demand(MainActivity activity, boolean opened, boolean live) {
  if (live && !working) restFrom();
  working = live;
  if (saving) reconcile(activity);
  else {
   track(activity);
   if (opened) GraceAgentService.recover(activity);
  }
 }

 private void restFrom() {
  known = true;
  restingSince = SystemClock.elapsedRealtime();
 }

 private boolean track(Context context) {
  boolean interactive = visible != null && context.getSystemService(PowerManager.class).isInteractive();
  boolean asks = interactive && visible.agentRequested();
  if (asked && !asks) restFrom();
  asked = asks;
  return interactive;
 }

 void reconcile(Context context) {
  main.removeCallbacks(rest);
  boolean interactive = track(context);
  long rested = known ? SystemClock.elapsedRealtime() - restingSince : Long.MAX_VALUE;
  kept = keepsAgent(true, asked, working, rested);
  if (!allowsAgent()) GraceAgentService.suspend(context);
  else if (interactive) GraceAgentService.resume(context);
  if (saving && kept && !asked) main.postDelayed(rest, (working ? BuildConfig.AGENT_WORK_MS : BuildConfig.AGENT_REST_MS) - rested);
 }
}
