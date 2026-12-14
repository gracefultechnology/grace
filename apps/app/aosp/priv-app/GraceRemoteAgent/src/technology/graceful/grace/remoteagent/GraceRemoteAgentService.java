// spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/app/shell.md, "A managed tablet refuses safe mode and apps from outside an app store"
package technology.graceful.grace.remoteagent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Surface;

public final class GraceRemoteAgentService extends Service {
 public static final String ACTION_START_REMOTE_SESSION = "technology.graceful.grace.ACTION_START_REMOTE_SESSION";
 public static final String ACTION_TERMINATE_REMOTE_SESSION = "technology.graceful.grace.ACTION_TERMINATE_REMOTE_SESSION";
 public static final String ACTION_REMOTE_SESSION_TERMINATED = "technology.graceful.grace.ACTION_REMOTE_SESSION_TERMINATED";
 public static final String EXTRA_TRIGGER = "trigger";
 public static final String EXTRA_TEARDOWN_MS = "teardownMs";
 public static final String EXTRA_SLA_MET = "slaMet";
 public static final String EXTRA_RESULT_CODE = "resultCode";
 public static final String EXTRA_RESULT_DATA = "resultData";
 public static final String EXTRA_WIDTH = "width";
 public static final String EXTRA_HEIGHT = "height";
 public static final String EXTRA_DPI = "dpi";
 public static final String EXTRA_SURFACE = "surface";

 private static final String TAG = "GraceRemoteAgent";
 private static final String GRACE_PACKAGE = "technology.graceful.grace";
 private static final String META_VIRTUAL_DISPLAY_FLAG_SECURE = "grace.remote.virtual_display_flag_secure";
 private static final String META_KILL_SWITCH_MAX_TEARDOWN_MS = "grace.remote.kill_switch_max_teardown_ms";
 private static final long DEFAULT_MAX_TEARDOWN_MS = 150L;
 private static final String VIRTUAL_DISPLAY_NAME = "GraceRemoteScreenShare";
 private static final String NOTIFICATION_CHANNEL_ID = "grace_remote_screen_share";
 private static final int NOTIFICATION_ID = 4102;
 private static final int DEFAULT_WIDTH = 1280;
 private static final int DEFAULT_HEIGHT = 800;
 private static final int DEFAULT_DPI = DisplayMetrics.DENSITY_MEDIUM;

 private final Object sessionLock = new Object();
 private MediaProjection mediaProjection;
 private MediaProjection.Callback projectionCallback;
 private VirtualDisplay virtualDisplay;
 private Surface captureSurface;
 private volatile boolean sessionActive;
 private volatile boolean foregroundActive;
 private boolean receiverRegistered;
 private boolean manifestAllowsSecureCapture;
 private long maxTeardownMs = DEFAULT_MAX_TEARDOWN_MS;

 private final BroadcastReceiver terminationReceiver = new BroadcastReceiver() {
  @Override public void onReceive(Context context, Intent intent) {
   if (intent == null || !ACTION_TERMINATE_REMOTE_SESSION.equals(intent.getAction())) return;
   String trigger = intent.getStringExtra(EXTRA_TRIGGER);
   terminateSession(trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger, true);
  }
 };

 @Override public void onCreate() {
  super.onCreate();
  loadManifestPolicy();
  IntentFilter filter = new IntentFilter(ACTION_TERMINATE_REMOTE_SESSION);
  registerReceiver(terminationReceiver, filter, Context.RECEIVER_EXPORTED);
  receiverRegistered = true;
 }

 @Override public int onStartCommand(Intent intent, int flags, int startId) {
  if (intent == null) {
   stopSelf(startId);
   return START_NOT_STICKY;
  }
  String action = intent.getAction();
  if (ACTION_TERMINATE_REMOTE_SESSION.equals(action)) {
   String trigger = intent.getStringExtra(EXTRA_TRIGGER);
   terminateSession(trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger, true);
   return START_NOT_STICKY;
  }
  if (ACTION_START_REMOTE_SESSION.equals(action)) {
   if (!startRemoteSession(intent)) {
    terminateSession("StartFailed", true);
   }
   return START_NOT_STICKY;
  }
  return START_NOT_STICKY;
 }

 @Override public void onDestroy() {
  if (receiverRegistered) {
   try {
    unregisterReceiver(terminationReceiver);
   } catch (IllegalArgumentException ignored) { }
   receiverRegistered = false;
  }
  if (sessionActive || foregroundActive) {
   terminateSession("ServiceDestroyed", false);
  }
  super.onDestroy();
 }

 @Override public IBinder onBind(Intent intent) {
  return null;
 }

 private void loadManifestPolicy() {
  try {
   ApplicationInfo info = getPackageManager().getApplicationInfo(
    getPackageName(),
    PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA)
   );
   Bundle meta = info.metaData;
   if (meta != null) {
    manifestAllowsSecureCapture = meta.getBoolean(META_VIRTUAL_DISPLAY_FLAG_SECURE, false);
    int configuredMax = meta.getInt(META_KILL_SWITCH_MAX_TEARDOWN_MS, (int) DEFAULT_MAX_TEARDOWN_MS);
    maxTeardownMs = configuredMax > 0 ? configuredMax : DEFAULT_MAX_TEARDOWN_MS;
   }
  } catch (PackageManager.NameNotFoundException ignored) {
   manifestAllowsSecureCapture = false;
   maxTeardownMs = DEFAULT_MAX_TEARDOWN_MS;
  }
 }

 private int virtualDisplayFlags() {
  return DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR & ~DisplayManager.VIRTUAL_DISPLAY_FLAG_SECURE;
 }

 private boolean startRemoteSession(Intent intent) {
  if (manifestAllowsSecureCapture) {
   Log.e(TAG, "Refusing remote session because grace.remote.virtual_display_flag_secure must be false");
   return false;
  }
  int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
  Intent resultData = intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent.class);
  if (resultCode == 0 || resultData == null) {
   Log.w(TAG, "Missing MediaProjection grant for remote session");
   return false;
  }
  enterMediaProjectionForeground();
  MediaProjectionManager manager = getSystemService(MediaProjectionManager.class);
  if (manager == null) {
   return false;
  }
  MediaProjection projection = manager.getMediaProjection(resultCode, resultData);
  if (projection == null) {
   return false;
  }
  Surface surface = intent.getParcelableExtra(EXTRA_SURFACE, Surface.class);
  int width = Math.max(1, intent.getIntExtra(EXTRA_WIDTH, DEFAULT_WIDTH));
  int height = Math.max(1, intent.getIntExtra(EXTRA_HEIGHT, DEFAULT_HEIGHT));
  int dpi = Math.max(1, intent.getIntExtra(EXTRA_DPI, DEFAULT_DPI));
  MediaProjection.Callback callback = new MediaProjection.Callback() {
   @Override public void onStop() {
    terminateSession("MediaProjectionStopped", true);
   }
  };
  projection.registerCallback(callback, null);
  VirtualDisplay display;
  try {
   display = projection.createVirtualDisplay(
    VIRTUAL_DISPLAY_NAME,
    width,
    height,
    dpi,
    virtualDisplayFlags(),
    surface,
    null,
    null
   );
  } catch (RuntimeException failed) {
   projection.unregisterCallback(callback);
   projection.stop();
   if (surface != null) surface.release();
   Log.e(TAG, "Failed to create non-secure virtual display", failed);
   return false;
  }
  if (display == null) {
   projection.unregisterCallback(callback);
   projection.stop();
   if (surface != null) surface.release();
   return false;
  }
  synchronized (sessionLock) {
   releaseLocked();
   mediaProjection = projection;
   projectionCallback = callback;
   virtualDisplay = display;
   captureSurface = surface;
   sessionActive = true;
  }
  return true;
 }

 private void enterMediaProjectionForeground() {
  NotificationManager manager = getSystemService(NotificationManager.class);
  if (manager != null && manager.getNotificationChannel(NOTIFICATION_CHANNEL_ID) == null) {
   NotificationChannel channel = new NotificationChannel(
    NOTIFICATION_CHANNEL_ID,
    "Screen sharing",
    NotificationManager.IMPORTANCE_LOW
   );
   manager.createNotificationChannel(channel);
  }
  Notification notification = new Notification.Builder(this, NOTIFICATION_CHANNEL_ID)
   .setContentTitle("Screen sharing is active")
   .setContentText("Tap Stop on your screen at any time to stop sharing.")
   .setSmallIcon(android.R.drawable.ic_menu_view)
   .setOngoing(true)
   .build();
  startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
  foregroundActive = true;
 }

 private void releaseLocked() {
  VirtualDisplay display = virtualDisplay;
  virtualDisplay = null;
  MediaProjection projection = mediaProjection;
  mediaProjection = null;
  MediaProjection.Callback callback = projectionCallback;
  projectionCallback = null;
  Surface surface = captureSurface;
  captureSurface = null;
  sessionActive = false;
  if (display != null) {
   try {
    display.release();
   } catch (RuntimeException ignored) { }
  }
  if (projection != null) {
   if (callback != null) {
    try {
     projection.unregisterCallback(callback);
    } catch (RuntimeException ignored) { }
   }
   try {
    projection.stop();
   } catch (RuntimeException ignored) { }
  }
  if (surface != null) {
   try {
    surface.release();
   } catch (RuntimeException ignored) { }
  }
 }

 private void terminateSession(String trigger, boolean stopService) {
  long startedAt = SystemClock.elapsedRealtime();
  synchronized (sessionLock) {
   releaseLocked();
  }
  if (foregroundActive) {
   foregroundActive = false;
   stopForeground(STOP_FOREGROUND_REMOVE);
  }
  long teardownMs = Math.max(1L, SystemClock.elapsedRealtime() - startedAt);
  boolean slaMet = teardownMs < maxTeardownMs;
  if (!slaMet) {
   Log.e(TAG, "Remote session teardown exceeded " + maxTeardownMs + "ms SLA: " + teardownMs + "ms");
  }
  Intent ack = new Intent(ACTION_REMOTE_SESSION_TERMINATED)
   .setPackage(GRACE_PACKAGE)
   .putExtra(EXTRA_TRIGGER, trigger)
   .putExtra(EXTRA_TEARDOWN_MS, teardownMs)
   .putExtra(EXTRA_SLA_MET, slaMet);
  sendBroadcast(ack);
  if (stopService) {
   stopSelf();
  }
 }
}
