package technology.graceful.grace;

import android.media.AudioManager;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.time.LocalTime;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"; spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"
public final class GraceDueWakeInstrumentedTest {
 @Test public void onlyAManagedTabletBringsGraceForward() {
  assertEquals(GraceDueWake.Delivery.BRING_FORWARD, GraceDueWake.delivery(true, false));
  assertEquals(GraceDueWake.Delivery.ANDROID_NOTIFICATION, GraceDueWake.delivery(false, false));
  assertEquals(GraceDueWake.Delivery.IN_GRACE, GraceDueWake.delivery(true, true));
  assertEquals(GraceDueWake.Delivery.IN_GRACE, GraceDueWake.delivery(false, true));
 }

 @Test public void aLaunchThatArrivesSoundsOnce() {
  var attempts = new AtomicInteger();
  var looks = new AtomicInteger();
  assertTrue(GraceDueWake.deliver(attempts::incrementAndGet, () -> looks.incrementAndGet() > 2, 5_000));
  assertEquals(1, attempts.get());
 }

 @Test public void aRefusedLaunchSoundsAndTriesOnceMore() {
  var attempts = new AtomicInteger();
  assertFalse(GraceDueWake.deliver(attempts::incrementAndGet, () -> false, 200));
  assertEquals(2, attempts.get());
 }

 @Test public void onlyADueReminderAsksForTheFullScreen() {
  assertTrue(TabletReminderAlarms.asksForTheFullScreen(TabletReminderAlarms.Due.REMINDER, true));
  assertFalse(TabletReminderAlarms.asksForTheFullScreen(TabletReminderAlarms.Due.REMINDER, false));
  assertFalse(TabletReminderAlarms.asksForTheFullScreen(TabletReminderAlarms.Due.APPOINTMENT, true));
 }

 @Test public void theAlarmsChimeStandsForTheSheetItOpens() {
  assertTrue(GraceDueChime.alarmChimes(true, true, false));
  assertFalse(GraceDueChime.alarmChimes(true, true, true));
  assertFalse(GraceDueChime.alarmChimes(true, false, false));
  assertTrue(GraceDueChime.sheetChimes(true, false, 0));
  assertFalse(GraceDueChime.sheetChimes(true, true, BuildConfig.DUE_DISPLAY_MS));
  assertTrue(GraceDueChime.sheetChimes(true, true, BuildConfig.DUE_DISPLAY_MS + 1L));
  assertFalse(GraceDueChime.sheetChimes(false, false, 0));
 }

 @Test public void theReminderChimeSettingLeavesAnAppointmentsAlarmAlone() {
  assertTrue(GraceDueChime.alarmChimes(false, false, false));
  assertTrue(GraceDueChime.alarmChimes(false, true, false));
  assertFalse(GraceDueChime.alarmChimes(false, false, true));
 }

 @Test public void aMutedTabletChimesGentlyAndGetsItsVolumeBack() {
  var target = InstrumentationRegistry.getInstrumentation().getTargetContext();
  var audio = target.getSystemService(AudioManager.class);
  int before = audio.getStreamVolume(AudioManager.STREAM_ALARM);
  int least = audio.getStreamMinVolume(AudioManager.STREAM_ALARM);
  int floor = GraceDueChime.floor(audio.getStreamMaxVolume(AudioManager.STREAM_ALARM));
  boolean chosen = GraceDueChime.on(target);
  try {
   GraceDueChime.keep(target, true);
   audio.setStreamVolume(AudioManager.STREAM_ALARM, least, 0);
   GraceDueChime.sheet(target);
   assertEquals(Math.max(least, floor), audio.getStreamVolume(AudioManager.STREAM_ALARM));
   assertVolume(audio, least);
   GraceDueChime.keep(target, false);
   GraceDueChime.sheet(target);
   assertEquals(least, audio.getStreamVolume(AudioManager.STREAM_ALARM));
  } finally {
   GraceDueChime.keep(target, chosen);
   audio.setStreamVolume(AudioManager.STREAM_ALARM, before, 0);
  }
 }

 private static void assertVolume(AudioManager audio, int expected) {
  long deadline = SystemClock.elapsedRealtime() + 5_000;
  while (audio.getStreamVolume(AudioManager.STREAM_ALARM) != expected && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(50);
  assertEquals(expected, audio.getStreamVolume(AudioManager.STREAM_ALARM));
 }

 // spec/app/wake.md, "A due reminder, a ringing call or the car at the door wakes the sleeping screen, dimmed at night for a reminder"
 @Test public void aNightWakeIsDimmedAndNeverBrighter() {
  assertFalse(GraceDueWake.atNight(LocalTime.of(20, 59)));
  assertTrue(GraceDueWake.atNight(LocalTime.of(21, 0)));
  assertTrue(GraceDueWake.atNight(LocalTime.of(6, 59)));
  assertFalse(GraceDueWake.atNight(LocalTime.of(7, 0)));
  assertEquals(.5f, GraceDueWake.shownBrightness(1f, .5f, true), 0f);
  assertEquals(1f, GraceDueWake.shownBrightness(1f, .5f, false), 0f);
  assertEquals(.2f, GraceDueWake.shownBrightness(.2f, .5f, true), 0f);
  assertEquals(-1f, GraceDueWake.shownBrightness(-1f, -1f, true), 0f);
 }
}
