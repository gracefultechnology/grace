// spec/app/calendar.md, "A sleeping tablet looks for changed reminders about every fifteen minutes"
package technology.graceful.grace;

import android.content.Context;

public final class GraceReminderRefreshJob extends GraceBackgroundJob {
 private static final int JOB_ID = 0x475252;

 static void schedule(Context context) {
  schedule(context, GraceReminderRefreshJob.class, JOB_ID, BuildConfig.REMINDER_LOOK_EVERY_MS);
 }

 @Override void work(Context context) throws Exception {
  if (GracePower.get(context).saving() || GraceRemindersPlugin.isForeground(context)) return;
  ManagedCalendarReminders.reconcile(context).get();
  GraceDueWake.bringForward(context, TabletReminderAlarms.look(context));
 }
}
