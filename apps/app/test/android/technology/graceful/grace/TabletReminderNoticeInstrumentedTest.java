package technology.graceful.grace;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Arrays;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;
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

 // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
 @Test public void aLookTakesNewTimesAndKeepsAppointmentsAndNoTitle() throws Exception {
  var held = new JSONObject().put("owner", "hers").put("zone", "Asia/Tokyo").put("alarms", new JSONArray()
   .put(new JSONObject().put("at", 100L).put("weekly", true))
   .put(new JSONObject().put("at", 200L).put("weekly", false).put("fixed", true))).toString();
  var plans = new JSONArray().put(new JSONObject().put("at", 300L).put("weekly", true).put("title", "Private walk"));
  var looked = TabletReminderAlarms.lookedFor("hers", plans, held);
  assertEquals(TimeZone.getDefault().getID(), looked.getString("zone"));
  var alarms = looked.getJSONArray("alarms");
  assertEquals(2, alarms.length());
  assertEquals(300L, alarms.getJSONObject(0).getLong("at"));
  assertEquals(200L, alarms.getJSONObject(1).getLong("at"));
  assertTrue(alarms.getJSONObject(1).getBoolean("fixed"));
  assertFalse(looked.toString().contains("Private walk"));
  assertEquals(1, TabletReminderAlarms.lookedFor("someone else", plans, held).getJSONArray("alarms").length());
  assertTrue(TabletReminderAlarms.ringing(held, 100L));
  assertFalse(TabletReminderAlarms.ringing(held, 99L));
  assertFalse(TabletReminderAlarms.ringing(null, 99L));
 }

 // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
 @Test public void aLookKeepsTheAlarmsUnlessTheHouseholdAnswers() {
  assertEquals(TabletReminderAlarms.Look.TAKE, TabletReminderAlarms.afterLook(200, false, false, false));
  assertEquals(TabletReminderAlarms.Look.CLEAR, TabletReminderAlarms.afterLook(403, false, false, false));
  for (int status : new int[] {401, 404, 429, 503}) assertEquals(TabletReminderAlarms.Look.KEEP, TabletReminderAlarms.afterLook(status, false, false, false));
  for (int status : new int[] {200, 403}) {
   assertEquals(TabletReminderAlarms.Look.KEEP, TabletReminderAlarms.afterLook(status, true, false, false));
   assertEquals(TabletReminderAlarms.Look.KEEP, TabletReminderAlarms.afterLook(status, false, true, false));
   assertEquals(TabletReminderAlarms.Look.KEEP, TabletReminderAlarms.afterLook(status, false, false, true));
  }
 }

 private static GraceOwnerRead.Reply household(int revision, JSONArray alarms) throws Exception {
  return new GraceOwnerRead.Reply(200, new JSONObject().put("householdId", "home").put("revision", revision)
   .put("reminders", new JSONArray().put(new JSONObject().put("id", "walk").put("title", "Private walk").put("timeIso", "08:00")))
   .put("tabletAlarms", alarms).toString());
 }

 private static JSONArray once(long at) throws Exception {
  return new JSONArray().put(new JSONObject().put("at", at).put("weekly", false));
 }

 private interface Looking { void run() throws Exception; }

 private void withNothingHeld(Looking look) throws Exception {
  var answers = GraceRecordStorePlugin.record(target, "reminders");
  var plans = GraceRecordStorePlugin.record(target, "reminder-plans");
  String waiting = GraceRecordStorePlugin.load(answers).value();
  String kept = GraceRecordStorePlugin.load(plans).value();
  var session = GracePasswordsOwner.stableSession(target);
  String account = session == null ? "" : session.accountId();
  try {
   GraceRecordStorePlugin.overwrite(answers, "");
   GraceRecordStorePlugin.overwrite(plans, "");
   TabletReminderAlarms.sync(target, account, new JSONArray());
   look.run();
  } finally {
   TabletReminderAlarms.sync(target, account, new JSONArray());
   GraceRecordStorePlugin.overwrite(answers, waiting == null ? "" : waiting);
   GraceRecordStorePlugin.overwrite(plans, kept == null ? "" : kept);
  }
 }

 // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
 // spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
 @Test public void aLookKeepsTheListWithItsTimesAndARefusalErasesBoth() throws Exception {
  withNothingHeld(() -> {
   long later = System.currentTimeMillis() + 3_600_000;
   var before = TabletReminderAlarms.held(target);
   TabletReminderAlarms.take(target, "hers", "device", household(7, once(later)), before);
   var taken = TabletReminderAlarms.held(target);
   assertEquals(later, new JSONObject(taken.alarms()).getJSONArray("alarms").getJSONObject(0).getLong("at"));
   assertFalse(taken.alarms().contains("Private walk"));
   var kept = new JSONObject(taken.plans().value());
   assertEquals("hers", kept.getString("account"));
   assertEquals("home", kept.getJSONObject("reply").getString("householdId"));
   assertEquals(7, kept.getJSONObject("reply").getInt("revision"));
   assertEquals("Private walk", kept.getJSONObject("reply").getJSONArray("reminders").getJSONObject(0).getString("title"));
   TabletReminderAlarms.take(target, "hers", "device", household(8, new JSONArray()), before);
   assertEquals(taken, TabletReminderAlarms.held(target));
   TabletReminderAlarms.take(target, "hers", "device", new GraceOwnerRead.Reply(403, "{}"), taken);
   assertNull(TabletReminderAlarms.held(target).alarms());
   assertEquals("", TabletReminderAlarms.held(target).plans().value());
  });
 }

 // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
 @Test public void aReminderThatComesDueDuringTheLookIsAskedAtOnce() throws Exception {
  screen(false);
  try {
   withNothingHeld(() -> {
    var due = TabletReminderAlarms.take(target, "hers", "device", household(7, once(System.currentTimeMillis() - 1_000)), TabletReminderAlarms.held(target));
    if (GraceDeviceOwner.manages(target)) assertEquals(TabletReminderAlarms.Due.REMINDER, due);
    else assertPosted(true);
    assertNull(TabletReminderAlarms.held(target).alarms());
   });
  } finally {
   screen(true);
  }
 }

 private void screen(boolean awake) throws Exception {
  var power = target.getSystemService(PowerManager.class);
  long deadline = SystemClock.elapsedRealtime() + 10_000;
  while (power.isInteractive() != awake && SystemClock.elapsedRealtime() < deadline) {
   InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(awake ? KeyEvent.KEYCODE_WAKEUP : KeyEvent.KEYCODE_SLEEP);
   SystemClock.sleep(500);
  }
  assertEquals(awake, power.isInteractive());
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
