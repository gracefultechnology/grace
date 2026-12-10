// spec/app/setup.md, "Google's sign-in opens over Email and calendar, and Back or Not now leaves it"
package technology.graceful.grace;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.IBinder;

public final class GraceListening extends Service {
 private static final String CHANNEL = "grace-listening";
 private static final int SHOWN = 7302;

 static void start(Context context) {
  if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return;
  try { context.startForegroundService(new Intent(context, GraceListening.class)); }
  catch (IllegalStateException | SecurityException notAllowed) { }
 }

 static void stop(Context context) {
  context.stopService(new Intent(context, GraceListening.class));
 }

 @Override public int onStartCommand(Intent intent, int flags, int startId) {
  var notifications = getSystemService(NotificationManager.class);
  notifications.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.grace_listening_channel), NotificationManager.IMPORTANCE_LOW));
  var shown = new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.notification_icon)
    .setContentText(getString(R.string.grace_listening)).setOngoing(true).build();
  try { startForeground(SHOWN, shown, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); }
  catch (IllegalStateException | SecurityException notAllowed) { stopSelf(); }
  return START_NOT_STICKY;
 }

 @Override public IBinder onBind(Intent intent) { return null; }
}
