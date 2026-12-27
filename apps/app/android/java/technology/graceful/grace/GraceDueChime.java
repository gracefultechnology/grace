// spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"
package technology.graceful.grace;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;

final class GraceDueChime {
 private static final String TAG = "GraceDueChime";
 private static final String CHOICE = "grace-due-chime", ON = "on";
 private static final int UNRAISED = -1;
 private static MediaPlayer sounding;
 private static int volumeBefore = UNRAISED;
 private static boolean alarmChimed;
 private static long chimedAt;

 private GraceDueChime() {}

 static boolean on(Context context) {
  return context.getSharedPreferences(CHOICE, Context.MODE_PRIVATE).getBoolean(ON, true);
 }

 static void keep(Context context, boolean on) {
  context.getSharedPreferences(CHOICE, Context.MODE_PRIVATE).edit().putBoolean(ON, on).apply();
  if (!on) finish(context, sounding);
 }

 static boolean alarmChimes(boolean reminder, boolean on, boolean calling) { return !calling && (on || !reminder); }

 static boolean sheetChimes(boolean on, boolean alarmChimed, long sinceChime) {
  return on && !(alarmChimed && sinceChime <= BuildConfig.DUE_DISPLAY_MS);
 }

 static int floor(int most) { return Math.max(1, (most * BuildConfig.CHIME_FLOOR_PERCENT + 99) / 100); }

 static synchronized void alarm(Context context, boolean reminder) {
  boolean calling = context.getSystemService(AudioManager.class).getMode() != AudioManager.MODE_NORMAL || GraceUpdaterPlugin.isInCallActive(context);
  if (!alarmChimes(reminder, on(context), calling) || !play(context) || !reminder) return;
  alarmChimed = true;
  chimedAt = SystemClock.elapsedRealtime();
 }

 static synchronized void sheet(Context context) {
  boolean told = alarmChimed;
  alarmChimed = false;
  if (sheetChimes(on(context), told, SystemClock.elapsedRealtime() - chimedAt)) play(context);
 }

 private static boolean play(Context context) {
  finish(context, sounding);
  try {
   var player = MediaPlayer.create(context, R.raw.grace_reminder_chime, new AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), 0);
   if (player == null) return false;
   sounding = player;
   player.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK);
   player.setOnCompletionListener(ended -> finish(context, ended));
   player.setOnErrorListener((failed, what, extra) -> { finish(context, failed); return true; });
   raise(context.getSystemService(AudioManager.class));
   player.start();
   return true;
  } catch (RuntimeException failure) {
   Log.w(TAG, "The reminder chime could not play", failure);
   finish(context, sounding);
   return false;
  }
 }

 private static void raise(AudioManager audio) {
  int set = audio.getStreamVolume(AudioManager.STREAM_ALARM);
  int floor = floor(audio.getStreamMaxVolume(AudioManager.STREAM_ALARM));
  if (audio.isVolumeFixed() || set >= floor) return;
  try {
   audio.setStreamVolume(AudioManager.STREAM_ALARM, floor, 0);
   volumeBefore = set;
  } catch (SecurityException refused) { Log.w(TAG, "Android kept the alarm volume for the reminder chime", refused); }
 }

 private static synchronized void finish(Context context, MediaPlayer player) {
  if (player == null || player != sounding) return;
  sounding = null;
  player.release();
  if (volumeBefore == UNRAISED) return;
  var audio = context.getSystemService(AudioManager.class);
  try {
   if (audio.getStreamVolume(AudioManager.STREAM_ALARM) == floor(audio.getStreamMaxVolume(AudioManager.STREAM_ALARM)))
    audio.setStreamVolume(AudioManager.STREAM_ALARM, volumeBefore, 0);
  } catch (SecurityException refused) { Log.w(TAG, "Android kept the alarm volume after the reminder chime", refused); }
  volumeBefore = UNRAISED;
 }
}
