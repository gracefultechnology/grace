package technology.graceful.grace;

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
}
