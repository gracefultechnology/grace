package technology.graceful.grace;

import java.time.LocalTime;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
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
