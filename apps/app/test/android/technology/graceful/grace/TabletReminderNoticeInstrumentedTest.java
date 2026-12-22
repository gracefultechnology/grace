package technology.graceful.grace;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Arrays;
import org.json.JSONArray;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
public final class TabletReminderNoticeInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();

 @Before public void allowNotifications() {
  if (Build.VERSION.SDK_INT >= 33) InstrumentationRegistry.getInstrumentation().getUiAutomation()
   .grantRuntimePermission(target.getPackageName(), Manifest.permission.POST_NOTIFICATIONS);
  GraceRemindersPlugin.reminderEngine(target).restore();
  TabletReminderAlarms.clearNotice(target);
  assertPosted(false);
 }

 @After public void removeNotice() { TabletReminderAlarms.clearNotice(target); }

 private boolean posted() {
  return Arrays.stream(target.getSystemService(NotificationManager.class).getActiveNotifications())
   .anyMatch(shown -> shown.getId() == TabletReminderAlarms.ID);
 }

 private void assertPosted(boolean expected) {
  long deadline = SystemClock.elapsedRealtime() + 5_000;
  while (posted() != expected && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(50);
  assertEquals(expected, posted());
 }

 @Test public void anAlarmInTheBackgroundPostsANoticeThatOnlyAClearRemoves() throws Exception {
  assertFalse(TabletReminderAlarms.announce(target, GraceDueWake.Delivery.ANDROID_NOTIFICATION, TabletReminderAlarms.Due.REMINDER));
  assertPosted(true);
  var session = GracePasswordsOwner.stableSession(target);
  TabletReminderAlarms.sync(target, session == null ? "" : session.accountId(), new JSONArray());
  SystemClock.sleep(500);
  assertPosted(true);
  TabletReminderAlarms.clearNotice(target);
  assertPosted(false);
 }

 // spec/app/notices.md, "A due reminder chimes softly once each time it asks, even on a muted tablet"
 @Test public void onlyAReminderLeavesItsSoundToGracesChime() {
  var manager = target.getSystemService(NotificationManager.class);
  assertFalse(TabletReminderAlarms.announce(target, GraceDueWake.Delivery.ANDROID_NOTIFICATION, TabletReminderAlarms.Due.APPOINTMENT));
  assertPosted(true);
  assertEquals(GraceRemindersPlugin.reminderEngine(target).dueChannelId(), notice().getChannelId());
  assertNull(notice().fullScreenIntent);
  TabletReminderAlarms.clearNotice(target);
  assertPosted(false);
  TabletReminderAlarms.announce(target, GraceDueWake.Delivery.ANDROID_NOTIFICATION, TabletReminderAlarms.Due.REMINDER);
  assertPosted(true);
  assertNull(manager.getNotificationChannel(notice().getChannelId()).getSound());
  assertEquals(Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent(), notice().fullScreenIntent != null);
 }

 private Notification notice() {
  return Arrays.stream(target.getSystemService(NotificationManager.class).getActiveNotifications())
   .filter(shown -> shown.getId() == TabletReminderAlarms.ID).findFirst().orElseThrow().getNotification();
 }

 @Test public void anAlarmInFrontOrOnAManagedTabletPostsNothing() {
  assertFalse(TabletReminderAlarms.announce(target, GraceDueWake.Delivery.IN_GRACE, TabletReminderAlarms.Due.REMINDER));
  assertTrue(TabletReminderAlarms.announce(target, GraceDueWake.Delivery.BRING_FORWARD, TabletReminderAlarms.Due.REMINDER));
  SystemClock.sleep(500);
  assertPosted(false);
 }
}
