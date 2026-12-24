package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.io.File;
import java.time.Instant;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

// spec/app/calendarView.md, "Reminder native bridge calls use only GraceReminders and admitted calendar steps"
final class TabletReminderAlarms {
 static final String ACTION = "technology.graceful.grace.TABLET_REMINDER";
 private static final String KEY = "tablet-reminders";
 static final int ID = 42161;
 private static final int FULL_SCREEN = 42162;
 private static final String CHIMED = "grace-reminders-due-chimed";
 enum Due { NOTHING, APPOINTMENT, REMINDER }
 private TabletReminderAlarms() {}

 private static String owner(Context context, String expected) throws Exception {
  var session = GracePasswordsOwner.stableSession(context);
  String account = session == null ? "" : session.accountId();
  if (expected != null && !expected.equals(account)) throw new IllegalStateException();
  return session == null ? "device" : ManagedCalendarReminders.ownerPrefix(session);
 }

 private static JsonCredentialSlots store(Context context) {
  return new JsonCredentialSlots(new File(context.getNoBackupFilesDir(), "tablet-alarm-times"),
    "technology.graceful.grace.tablet-alarms.v1", slot -> KEY.equals(slot) ? 262144 : 0);
 }

 private static PendingIntent token(Context context) {
  return PendingIntent.getBroadcast(context, ID,
    new Intent(context, GraceRemindersPlugin.Receiver.class).setAction(ACTION),
    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
 }

 static void clearNotice(Context context) {
  context.getSystemService(NotificationManager.class).cancel(KEY, ID);
 }

 private static String chimedChannel(NotificationManager manager) {
  var channel = new NotificationChannel(CHIMED, "Reminders with Grace’s chime", NotificationManager.IMPORTANCE_HIGH);
  channel.setSound(null, null);
  channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
  manager.createNotificationChannel(channel);
  return CHIMED;
 }

 static boolean asksForTheFullScreen(Due due, boolean androidAllows) { return due == Due.REMINDER && androidAllows; }

 // spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
 private static boolean post(Context context, Due due) {
  var engine = GraceRemindersPlugin.reminderEngine(context);
  if (!engine.notificationsAllowed()) return false;
  var manager = context.getSystemService(NotificationManager.class);
  var intent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
  var open = PendingIntent.getActivity(context, ID, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  var notice = new Notification.Builder(context, due == Due.REMINDER ? chimedChannel(manager) : engine.dueChannelId())
    .setSmallIcon(R.drawable.notification_icon).setContentTitle("Reminder")
    .setContentText("Open Grace to see your reminder.").setContentIntent(open)
    .setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER)
    .setVisibility(Notification.VISIBILITY_PRIVATE);
  if (asksForTheFullScreen(due, Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent())) {
   notice.setFullScreenIntent(PendingIntent.getActivity(context, FULL_SCREEN,
     new Intent(intent).putExtra(GraceDueWake.DUE, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
     PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT), true);
  }
  manager.notify(KEY, ID, notice.build());
  return true;
 }

 static JSONObject scheduleFor(String owner, JSONArray alarms, String pending) throws Exception {
  var zone = ZoneId.systemDefault().getId();
  var times = new JSONArray();
  for (int i = 0; i < alarms.length(); i++) {
   var item = alarms.getJSONObject(i);
   if (pending != null && !item.optBoolean("fixed")) throw new IllegalStateException();
   times.put(item);
  }
  if (pending != null) {
   var previous = new JSONObject(pending);
   if (owner.equals(previous.getString("owner"))) {
    zone = previous.getString("zone");
    var saved = previous.getJSONArray("alarms");
    for (int i = 0; i < saved.length(); i++) {
     var item = saved.getJSONObject(i);
     if (!item.optBoolean("fixed")) times.put(item);
    }
   }
  }
  return new JSONObject().put("owner", owner).put("alarms", times).put("zone", zone);
 }

 static void sync(Context context, String account, JSONArray alarms) throws Exception {
  sync(context, account, alarms, false);
 }

 static void sync(Context context, String account, JSONArray alarms, boolean preservePlans) throws Exception {
  synchronized (GracePasswordsOwner.class) {
   var current = owner(context, account);
   String pending = preservePlans && !account.isEmpty() ? store(context).read(KEY) : null;
   update(context, scheduleFor(current, alarms, pending));
  }
 }

 // spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
 enum Look { KEEP, TAKE, CLEAR }

 static Look afterLook(int status, boolean answersWait, boolean ringing, boolean changedMeanwhile) {
  if (answersWait || ringing || changedMeanwhile) return Look.KEEP;
  return status == 200 ? Look.TAKE : status == 403 ? Look.CLEAR : Look.KEEP;
 }

 static boolean ringing(String held, long now) throws Exception {
  if (held == null) return false;
  var saved = new JSONObject(held).getJSONArray("alarms");
  for (int i = 0; i < saved.length(); i++) if (saved.getJSONObject(i).getLong("at") <= now) return true;
  return false;
 }

 static JSONObject lookedFor(String owner, JSONArray plans, String held) throws Exception {
  var times = new JSONArray();
  for (int i = 0; i < plans.length(); i++) {
   var item = plans.getJSONObject(i);
   times.put(new JSONObject().put("at", item.getLong("at")).put("weekly", item.getBoolean("weekly")));
  }
  if (held != null) {
   var previous = new JSONObject(held);
   if (owner.equals(previous.getString("owner"))) {
    var saved = previous.getJSONArray("alarms");
    for (int i = 0; i < saved.length(); i++) {
     var item = saved.getJSONObject(i);
     if (item.optBoolean("fixed")) times.put(item);
    }
   }
  }
  return new JSONObject().put("owner", owner).put("alarms", times).put("zone", ZoneId.systemDefault().getId());
 }

 private static boolean answersWait(Context context) throws Exception {
  String waiting = GraceRecordStorePlugin.load(GraceRecordStorePlugin.record(context, "reminders")).value();
  return waiting != null && !waiting.isEmpty();
 }

 record Held(String alarms, GraceRecordStorePlugin.Stored plans) {}

 static Held held(Context context) throws Exception {
  return new Held(store(context).read(KEY), GraceRecordStorePlugin.load(plansRecord(context)));
 }

 private static File plansRecord(Context context) { return GraceRecordStorePlugin.record(context, "reminder-plans"); }

 // spec/app/calendar.md, "A tablet that starts without internet keeps the last list the household confirmed"
 static String keptList(String account, JSONObject reply) throws Exception {
  return new JSONObject().put("account", account).put("reply", new JSONObject().put("householdId", String.valueOf(reply.get("householdId")))
   .put("revision", reply.getInt("revision")).put("reminders", reply.getJSONArray("reminders"))).toString();
 }

 static Due take(Context context, String account, String owner, GraceOwnerRead.Reply reply, Held before) throws Exception {
  var body = reply.status() == 200 ? new JSONObject(reply.body()) : null;
  var times = body == null ? new JSONArray() : body.optJSONArray("tabletAlarms");
  var look = afterLook(reply.status(), answersWait(context), ringing(before.alarms(), System.currentTimeMillis()), !before.equals(held(context)));
  if (times == null || look == Look.KEEP) return Due.NOTHING;
  GraceRecordStorePlugin.commit(plansRecord(context), before.plans().revision(), look == Look.TAKE ? keptList(account, body) : "");
  return delivered(context, update(context, lookedFor(owner, times, before.alarms())));
 }

 static Due look(Context context) throws Exception {
  CloudDeviceAccount.Session session;
  Held before;
  synchronized (GracePasswordsOwner.class) {
   session = GracePasswordsOwner.stableSession(context);
   before = held(context);
  }
  if (session == null || BuildConfig.ENCLAVE_API_ORIGIN.isBlank() || answersWait(context)) return Due.NOTHING;
  var reply = GraceEnclaveRequest.send(context, session.accountId(), "GET", "/api/product/enclave/reminders", null);
  if (reply.status() >= 500) throw new IllegalStateException("The household did not answer");
  synchronized (GracePasswordsOwner.class) {
   if (!session.equals(GracePasswordsOwner.stableSession(context)) || GraceRemindersPlugin.isForeground(context)) return Due.NOTHING;
   return take(context, session.accountId(), ManagedCalendarReminders.ownerPrefix(session), reply, before);
  }
 }

 // spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"
 static Due receive(Context context) throws Exception {
  synchronized (GracePasswordsOwner.class) {
   String raw = store(context).read(KEY);
   if (raw == null) return Due.NOTHING;
   var state = new JSONObject(raw);
   if (!owner(context, null).equals(state.getString("owner"))) {
    clearNotice(context);
    store(context).remove(KEY);
    context.getSystemService(AlarmManager.class).cancel(token(context));
    return Due.NOTHING;
   }
   return delivered(context, update(context, state));
  }
 }

 private static Due delivered(Context context, Due due) {
  return due != Due.NOTHING && announce(context, GraceDueWake.delivery(context), due) ? due : Due.NOTHING;
 }

 static boolean announce(Context context, GraceDueWake.Delivery delivery, Due due) {
  if (delivery == GraceDueWake.Delivery.ANDROID_NOTIFICATION && post(context, due) && due == Due.REMINDER) GraceDueChime.alarm(context, true);
  if (delivery == GraceDueWake.Delivery.IN_GRACE) GraceRemindersPlugin.tabletDue();
  return delivery == GraceDueWake.Delivery.BRING_FORWARD;
 }

 private static Due update(Context context, JSONObject state) throws Exception {
  var times = state.getJSONArray("alarms");
  var zone = ZoneId.systemDefault();
  var from = ZoneId.of(state.getString("zone"));
  long now = System.currentTimeMillis();
  long next = Long.MAX_VALUE;
  var due = Due.NOTHING;
  var remaining = new JSONArray();
  for (int i = 0; i < times.length(); i++) {
   var item = times.getJSONObject(i);
   long epoch = item.getLong("at");
   boolean repeat = item.getBoolean("weekly");
   var local = Instant.ofEpochMilli(epoch).atZone(item.optBoolean("fixed") ? zone : from).withZoneSameLocal(zone);
   long at = local.toInstant().toEpochMilli();
   if (at <= now) {
    if (now - at < 3_600_000 && due != Due.REMINDER) due = item.optBoolean("fixed") ? Due.APPOINTMENT : Due.REMINDER;
    if (!repeat) continue;
    do { local = local.plusWeeks(1); } while (local.toInstant().toEpochMilli() <= now);
    at = local.toInstant().toEpochMilli();
   }
   remaining.put(item.put("at", at));
   next = Math.min(next, at);
  }
  var manager = context.getSystemService(AlarmManager.class);
  if (remaining.length() == 0) {
   store(context).remove(KEY);
   manager.cancel(token(context));
  } else {
   store(context).write(KEY, state.put("zone", zone.getId()).put("alarms", remaining).toString());
   if (Build.VERSION.SDK_INT < 31 || manager.canScheduleExactAlarms()) {
    manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, token(context));
   } else {
    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, token(context));
   }
  }
  return due;
 }
}
