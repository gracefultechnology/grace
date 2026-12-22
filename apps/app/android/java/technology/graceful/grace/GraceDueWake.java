// spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
package technology.graceful.grace;

import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import java.time.LocalTime;
import java.util.function.BooleanSupplier;

final class GraceDueWake {
 static final String DUE = "technology.graceful.grace.extra.DUE";
 enum Delivery { IN_GRACE, BRING_FORWARD, ANDROID_NOTIFICATION }

 private static final String TAG = "GraceDueWake";
 private static final long LOOK_AGAIN_MS = 100;
 private static PowerManager.WakeLock processor, display;
 private static MediaPlayer sounding;

 private GraceDueWake() {}

 static Delivery delivery(boolean managed, boolean inFront) {
  if (inFront) return Delivery.IN_GRACE;
  return managed ? Delivery.BRING_FORWARD : Delivery.ANDROID_NOTIFICATION;
 }

 static Delivery delivery(Context context) {
  return delivery(GraceDeviceOwner.manages(context), GraceRemindersPlugin.isForeground(context));
 }

 // spec/app/wake.md, "A due reminder, a ringing call or the car at the door wakes the sleeping screen, dimmed at night for a reminder"
 static boolean atNight(LocalTime now) {
  return now.getHour() >= BuildConfig.NIGHT_STARTS_HOUR || now.getHour() < BuildConfig.NIGHT_ENDS_HOUR;
 }

 static float shownBrightness(float chosen, float night, boolean dimmed) {
  return dimmed && night >= 0 ? Math.min(chosen, night) : chosen;
 }

 static void bringForward(Context context) {
  deliver(() -> {
   light(context);
   chime(context);
   launch(context);
  }, () -> GraceRemindersPlugin.isForeground(context), BuildConfig.DUE_ARRIVAL_MS);
 }

 static boolean deliver(Runnable attempt, BooleanSupplier inFront, long arrivalMs) {
  attempt.run();
  if (arrives(inFront, arrivalMs)) return true;
  Log.w(TAG, "Grace did not come forward for a due reminder; sounding again");
  attempt.run();
  return false;
 }

 private static boolean arrives(BooleanSupplier inFront, long arrivalMs) {
  long deadline = SystemClock.elapsedRealtime() + arrivalMs;
  while (!inFront.getAsBoolean()) {
   if (SystemClock.elapsedRealtime() >= deadline) return false;
   SystemClock.sleep(LOOK_AGAIN_MS);
  }
  return true;
 }

 @SuppressWarnings("deprecation")
 private static synchronized void light(Context context) {
  var power = context.getSystemService(PowerManager.class);
  try {
   if (processor == null) {
    processor = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "grace:due");
    display = power.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "grace:due-display");
    processor.setReferenceCounted(false);
    display.setReferenceCounted(false);
   }
   processor.acquire(BuildConfig.DUE_DISPLAY_MS);
   display.acquire(BuildConfig.DUE_DISPLAY_MS);
  } catch (RuntimeException refused) { Log.w(TAG, "Android did not light the display for a due reminder", refused); }
 }

 private static void launch(Context context) {
  try {
   context.startActivity(new Intent(context, MainActivity.class)
    .putExtra(DUE, true)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
  } catch (RuntimeException refused) { Log.w(TAG, "Android refused to bring Grace forward for a due reminder", refused); }
 }

 private static synchronized void chime(Context context) {
  try {
   finish(sounding);
   sounding = MediaPlayer.create(context, R.raw.grace_wake_chime, new AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), 0);
   if (sounding == null) return;
   sounding.setOnCompletionListener(GraceDueWake::finish);
   sounding.setOnErrorListener((player, what, extra) -> { finish(player); return true; });
   sounding.start();
  } catch (RuntimeException failure) { Log.w(TAG, "The reminder chime could not play", failure); }
 }

 private static synchronized void finish(MediaPlayer player) {
  if (player == null || player != sounding) return;
  sounding = null;
  player.release();
 }
}
