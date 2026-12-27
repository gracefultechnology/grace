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
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.hardware.input.InputManager;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Binder;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Display;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.Surface;
import android.view.ViewConfiguration;
import java.lang.reflect.Method;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public final class GraceRemoteAgentService extends Service {
 public static final String PERMISSION_CONTROL_REMOTE_SESSION = "technology.graceful.grace.permission.CONTROL_REMOTE_SESSION";
 public static final String ACTION_START_REMOTE_SESSION = "technology.graceful.grace.ACTION_START_REMOTE_SESSION";
 public static final String ACTION_TERMINATE_REMOTE_SESSION = "technology.graceful.grace.ACTION_TERMINATE_REMOTE_SESSION";
 public static final String ACTION_PAUSE_REMOTE_SESSION = "technology.graceful.grace.ACTION_PAUSE_REMOTE_SESSION";
 public static final String ACTION_INJECT_REMOTE_ACTION = "technology.graceful.grace.ACTION_INJECT_REMOTE_ACTION";
 public static final String ACTION_REMOTE_SESSION_TERMINATED = "technology.graceful.grace.ACTION_REMOTE_SESSION_TERMINATED";
 public static final String ACTION_REMOTE_SESSION_STATUS = "technology.graceful.grace.ACTION_REMOTE_SESSION_STATUS";
 public static final String ACTION_REMOTE_ACTION_RESULT = "technology.graceful.grace.ACTION_REMOTE_ACTION_RESULT";

 public static final String EXTRA_TRIGGER = "trigger";
 public static final String EXTRA_TEARDOWN_MS = "teardownMs";
 public static final String EXTRA_SLA_MET = "slaMet";
 public static final String EXTRA_RESULT_CODE = "resultCode";
 public static final String EXTRA_RESULT_DATA = "resultData";
 public static final String EXTRA_WIDTH = "width";
 public static final String EXTRA_HEIGHT = "height";
 public static final String EXTRA_DPI = "dpi";
 public static final String EXTRA_SURFACE = "surface";
 public static final String EXTRA_VIDEO_CALLING_ENABLED = "videoCallingEnabled";
 public static final String EXTRA_REMOTE_CONTROL_ENABLED = "remoteControlEnabled";
 public static final String EXTRA_SESSION_TOKEN = "sessionToken";
 public static final String EXTRA_PAUSED = "paused";
 public static final String EXTRA_REASON = "reason";
 public static final String EXTRA_ACTION_ID = "actionId";
 public static final String EXTRA_ACTION_KIND = "actionKind";
 public static final String EXTRA_X = "x";
 public static final String EXTRA_Y = "y";
 public static final String EXTRA_X2 = "x2";
 public static final String EXTRA_Y2 = "y2";
 public static final String EXTRA_DX = "dx";
 public static final String EXTRA_DY = "dy";
 public static final String EXTRA_DURATION_MS = "durationMs";
 public static final String EXTRA_TEXT = "text";
 public static final String EXTRA_KEY_CODE = "keyCode";
 public static final String EXTRA_NAVIGATE_TARGET = "navigateTarget";
 public static final String EXTRA_NORMALIZED = "normalized";
 public static final String EXTRA_SAFE_ZONE_RECT = "safeZoneRect";
 public static final String EXTRA_ACCEPTED = "accepted";
 public static final String EXTRA_ELAPSED_MS = "elapsedMs";
 public static final String EXTRA_ACTIVE = "active";

 public static final int MSG_INJECT_ACTION = 1;
 public static final int MSG_PAUSE_SESSION = 2;
 public static final int MSG_TERMINATE_SESSION = 3;
 public static final int MSG_QUERY_STATUS = 4;
 public static final int MSG_ACTION_RESULT = 101;
 public static final int MSG_STATUS_REPLY = 102;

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
 private static final int INJECT_INPUT_EVENT_MODE_ASYNC = 0;
 private static final int MAX_TEXT_LENGTH = 512;
 private static final long TAP_DWELL_MS = 25L;
 private static final long MIN_LONG_PRESS_MS = 400L;
 private static final long MAX_LONG_PRESS_MS = 3000L;
 private static final long MIN_DRAG_MS = 80L;
 private static final long MAX_DRAG_MS = 2000L;
 private static final long SCROLL_GESTURE_MS = 180L;
 private static final long STEP_INTERVAL_MS = 16L;

 private final Object sessionLock = new Object();
 private final ExecutorService inputExecutor = Executors.newSingleThreadExecutor(task -> {
  Thread thread = new Thread(task, "GraceRemoteInput");
  thread.setDaemon(true);
  return thread;
 });
 private final AtomicInteger unfinishedActions = new AtomicInteger();
 private MediaProjection mediaProjection;
 private MediaProjection.Callback projectionCallback;
 private VirtualDisplay virtualDisplay;
 private Surface captureSurface;
 private ImageReader frameReader;
 private HandlerThread frameThread;
 private Messenger boundMessenger;
 private int displayWidth = DEFAULT_WIDTH;
 private int displayHeight = DEFAULT_HEIGHT;
 private volatile boolean sessionActive;
 private volatile boolean foregroundActive;
 private volatile boolean videoCallingAuthorized;
 private volatile boolean remoteControlAuthorized;
 private volatile boolean privacyPaused;
 private volatile String activeSessionToken;
 private volatile String pauseReason = "";
 private volatile long sessionGeneration;
 private boolean receiverRegistered;
 private boolean manifestAllowsSecureCapture;
 private long maxTeardownMs = DEFAULT_MAX_TEARDOWN_MS;
 private Method injectInputEventMethod;

 private final BroadcastReceiver controlReceiver = new BroadcastReceiver() {
  @Override public void onReceive(Context context, Intent intent) {
   if (intent == null) return;
   String action = intent.getAction();
   if (ACTION_TERMINATE_REMOTE_SESSION.equals(action)) {
    String trigger = intent.getStringExtra(EXTRA_TRIGGER);
    terminateSession(trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger, true);
   } else if (ACTION_PAUSE_REMOTE_SESSION.equals(action)) {
    boolean paused = intent.getBooleanExtra(EXTRA_PAUSED, true);
    String reason = intent.getStringExtra(EXTRA_REASON);
    setPrivacyPaused(paused, reason == null ? "ProtectedSurface" : reason);
   }
  }
 };

 private final class IncomingHandler extends Handler {
  IncomingHandler(Looper looper) { super(looper); }

  @Override public void handleMessage(Message msg) {
   if (!isAuthorizedCallingUid(Binder.getCallingUid())) {
    Log.w(TAG, "Rejected unauthorized IPC caller uid=" + Binder.getCallingUid());
    return;
   }
   Bundle data = msg.getData();
   Messenger replyTo = msg.replyTo;
   switch (msg.what) {
    case MSG_INJECT_ACTION -> dispatchRemoteAction(data == null ? Bundle.EMPTY : data, replyTo);
    case MSG_PAUSE_SESSION -> {
     boolean paused = data == null || data.getBoolean(EXTRA_PAUSED, true);
     String reason = data == null ? "ProtectedSurface" : data.getString(EXTRA_REASON, "ProtectedSurface");
     setPrivacyPaused(paused, reason);
     sendStatusReply(replyTo);
    }
    case MSG_TERMINATE_SESSION -> {
     String trigger = data == null ? "StopSafeZonePill" : data.getString(EXTRA_TRIGGER, "StopSafeZonePill");
     terminateSession(trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger, true);
    }
    case MSG_QUERY_STATUS -> sendStatusReply(replyTo);
    default -> { }
   }
  }
 }

 @Override public void onCreate() {
  super.onCreate();
  loadManifestPolicy();
  boundMessenger = new Messenger(new IncomingHandler(Looper.getMainLooper()));
  IntentFilter filter = new IntentFilter(ACTION_TERMINATE_REMOTE_SESSION);
  filter.addAction(ACTION_PAUSE_REMOTE_SESSION);
  registerReceiver(controlReceiver, filter, PERMISSION_CONTROL_REMOTE_SESSION, null, Context.RECEIVER_EXPORTED);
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
  if (ACTION_PAUSE_REMOTE_SESSION.equals(action)) {
   boolean paused = intent.getBooleanExtra(EXTRA_PAUSED, true);
   String reason = intent.getStringExtra(EXTRA_REASON);
   setPrivacyPaused(paused, reason == null ? "ProtectedSurface" : reason);
   return START_NOT_STICKY;
  }
  if (ACTION_INJECT_REMOTE_ACTION.equals(action)) {
   Bundle extras = intent.getExtras();
   dispatchRemoteAction(extras == null ? Bundle.EMPTY : extras, null);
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
    unregisterReceiver(controlReceiver);
   } catch (IllegalArgumentException ignored) { }
   receiverRegistered = false;
  }
  if (sessionActive || foregroundActive) {
   terminateSession("ServiceDestroyed", false);
  }
  inputExecutor.shutdownNow();
  super.onDestroy();
 }

 @Override public IBinder onBind(Intent intent) {
  return boundMessenger == null ? null : boundMessenger.getBinder();
 }

 private boolean isAuthorizedCallingUid(int uid) {
  if (uid == android.os.Process.myUid()) return true;
  PackageManager pm = getPackageManager();
  if (pm == null) return false;
  String[] packages = pm.getPackagesForUid(uid);
  if (packages == null) return false;
  for (String pkg : packages) {
   if (GRACE_PACKAGE.equals(pkg)
     && pm.checkPermission(PERMISSION_CONTROL_REMOTE_SESSION, pkg) == PackageManager.PERMISSION_GRANTED) {
    return true;
   }
  }
  return false;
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
  boolean videoCalling = intent.getBooleanExtra(EXTRA_VIDEO_CALLING_ENABLED, false);
  boolean remoteControl = intent.getBooleanExtra(EXTRA_REMOTE_CONTROL_ENABLED, false);
  String token = intent.getStringExtra(EXTRA_SESSION_TOKEN);
  if (!videoCalling || !remoteControl || token == null || token.trim().isEmpty()) {
   Log.w(TAG, "Refusing remote session because dual videoCallingEnabled + remoteControlEnabled authorization is absent");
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
  ImageReader reader = null;
  HandlerThread readerThread = null;
  Surface targetSurface = surface;
  if (targetSurface == null) {
   readerThread = new HandlerThread("GraceRemoteFrames");
   readerThread.start();
   Handler frameHandler = new Handler(readerThread.getLooper());
   reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
   reader.setOnImageAvailableListener(src -> {
    Image image = null;
    try {
     image = src.acquireLatestImage();
    } catch (RuntimeException ignored) {
    } finally {
     if (image != null) image.close();
    }
   }, frameHandler);
   targetSurface = reader.getSurface();
  }
  boolean startPaused = intent.getBooleanExtra(EXTRA_PAUSED, false);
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
    startPaused ? null : targetSurface,
    null,
    null
   );
  } catch (RuntimeException failed) {
   projection.unregisterCallback(callback);
   projection.stop();
   if (reader != null) reader.close();
   if (readerThread != null) readerThread.quitSafely();
   if (surface != null) surface.release();
   Log.e(TAG, "Failed to create non-secure virtual display", failed);
   return false;
  }
  if (display == null) {
   projection.unregisterCallback(callback);
   projection.stop();
   if (reader != null) reader.close();
   if (readerThread != null) readerThread.quitSafely();
   if (surface != null) surface.release();
   return false;
  }
  synchronized (sessionLock) {
   releaseLocked();
   mediaProjection = projection;
   projectionCallback = callback;
   virtualDisplay = display;
   captureSurface = targetSurface;
   frameReader = reader;
   frameThread = readerThread;
   displayWidth = width;
   displayHeight = height;
   videoCallingAuthorized = true;
   remoteControlAuthorized = true;
   activeSessionToken = token.trim();
   privacyPaused = startPaused;
   pauseReason = startPaused ? intent.getStringExtra(EXTRA_REASON) : "";
   sessionGeneration++;
   sessionActive = true;
  }
  broadcastStatus();
  return true;
 }

 private void setPrivacyPaused(boolean paused, String reason) {
  synchronized (sessionLock) {
   privacyPaused = paused;
   pauseReason = paused ? (reason == null ? "ProtectedSurface" : reason) : "";
   if (paused) sessionGeneration++;
   if (virtualDisplay != null && sessionActive) {
    try {
     virtualDisplay.setSurface(paused ? null : captureSurface);
    } catch (RuntimeException ignored) { }
   }
  }
  broadcastStatus();
 }

 // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
 private void dispatchRemoteAction(Bundle extras, Messenger replyTo) {
  String actionId = extras.getString(EXTRA_ACTION_ID, "");
  String kind = extras.getString(EXTRA_ACTION_KIND, "");
  long startedAt = SystemClock.elapsedRealtime();
  if (!sessionActive || !videoCallingAuthorized || !remoteControlAuthorized) {
   reportActionResult(replyTo, actionId, false, "session_inactive", 0L);
   return;
  }
  if (privacyPaused) {
   reportActionResult(replyTo, actionId, false, "privacy_paused", 0L);
   return;
  }
  String token = extras.getString(EXTRA_SESSION_TOKEN, "");
  if (activeSessionToken != null && !token.isEmpty() && !activeSessionToken.equals(token)) {
   reportActionResult(replyTo, actionId, false, "session_token_mismatch", 0L);
   return;
  }
  if (unfinishedActions.getAndIncrement() > 0 && !"scroll".equalsIgnoreCase(kind.trim())) {
   unfinishedActions.decrementAndGet();
   reportActionResult(replyTo, actionId, false, "busy", 0L);
   return;
  }
  long expectedGeneration = sessionGeneration;
  Bundle copy = new Bundle(extras);
  inputExecutor.execute(() -> {
   String failure;
   try { failure = executeAction(kind, copy, expectedGeneration); }
   finally { unfinishedActions.decrementAndGet(); }
   long elapsedMs = Math.max(0L, SystemClock.elapsedRealtime() - startedAt);
   reportActionResult(replyTo, actionId, failure == null, failure == null ? "ok" : failure, elapsedMs);
  });
 }

 private String executeAction(String rawKind, Bundle extras, long expectedGeneration) {
  if (!canContinueInjection(expectedGeneration)) return "session_interrupted";
  String kind = rawKind == null ? "" : rawKind.trim().toLowerCase(Locale.ROOT);
  int[] safeZone = extras.getIntArray(EXTRA_SAFE_ZONE_RECT);
  boolean normalized = extras.getBoolean(EXTRA_NORMALIZED, false);
  return switch (kind) {
   case "tap" -> {
    float x = resolveX(extras.getFloat(EXTRA_X, -1f), normalized);
    float y = resolveY(extras.getFloat(EXTRA_Y, -1f), normalized);
    if (isInsideSafeZone(x, y, safeZone)) yield "safe_zone_blocked";
    yield injectTap(x, y, expectedGeneration) ? null : "inject_failed";
   }
   case "longpress" -> {
    float x = resolveX(extras.getFloat(EXTRA_X, -1f), normalized);
    float y = resolveY(extras.getFloat(EXTRA_Y, -1f), normalized);
    long durationMs = clamp(extras.getLong(EXTRA_DURATION_MS, 600L), MIN_LONG_PRESS_MS, MAX_LONG_PRESS_MS);
    if (isInsideSafeZone(x, y, safeZone)) yield "safe_zone_blocked";
    yield injectLongPress(x, y, durationMs, expectedGeneration) ? null : "inject_failed";
   }
   case "drag" -> {
    float x1 = resolveX(extras.getFloat(EXTRA_X, -1f), normalized);
    float y1 = resolveY(extras.getFloat(EXTRA_Y, -1f), normalized);
    float x2 = resolveX(extras.getFloat(EXTRA_X2, x1), normalized);
    float y2 = resolveY(extras.getFloat(EXTRA_Y2, y1), normalized);
    long durationMs = clamp(extras.getLong(EXTRA_DURATION_MS, 280L), MIN_DRAG_MS, MAX_DRAG_MS);
    if (isInsideSafeZone(x1, y1, safeZone) || isInsideSafeZone(x2, y2, safeZone)) yield "safe_zone_blocked";
    yield injectDrag(x1, y1, x2, y2, durationMs, expectedGeneration) ? null : "inject_failed";
   }
   case "scroll" -> {
    float x = resolveX(extras.getFloat(EXTRA_X, normalized ? 50f : displayWidth / 2f), normalized);
    float y = resolveY(extras.getFloat(EXTRA_Y, normalized ? 50f : displayHeight / 2f), normalized);
    float dx = extras.getFloat(EXTRA_DX, 0f);
    float dy = extras.getFloat(EXTRA_DY, 0f);
    if (isInsideSafeZone(x, y, safeZone)) yield "safe_zone_blocked";
    yield injectScroll(x, y, dx, dy, expectedGeneration) ? null : "inject_failed";
   }
   case "typetext" -> {
    String text = extras.getString(EXTRA_TEXT, "");
    if (text == null || text.isEmpty() || text.length() > MAX_TEXT_LENGTH || typesKeysOfTheirOwn(text)) yield "invalid_text";
    yield injectText(text, expectedGeneration) ? null : "inject_failed";
   }
   case "presskey" -> {
    int keyCode = resolveKeyCode(extras);
    if (keyCode == KeyEvent.KEYCODE_UNKNOWN) yield "unknown_key";
    yield injectKey(keyCode, expectedGeneration) ? null : "inject_failed";
   }
   case "navigate" -> {
    String target = extras.getString(EXTRA_NAVIGATE_TARGET, "");
    int keyCode = resolveNavigateKey(target);
    if (keyCode == KeyEvent.KEYCODE_UNKNOWN) yield "unknown_navigate_target";
    yield injectKey(keyCode, expectedGeneration) ? null : "inject_failed";
   }
   default -> "unsupported_action";
  };
 }

 private boolean canContinueInjection(long expectedGeneration) {
  return sessionActive
   && videoCallingAuthorized
   && remoteControlAuthorized
   && !privacyPaused
   && sessionGeneration == expectedGeneration;
 }

 private float resolveX(float value, boolean normalized) {
  int width = activeDisplayWidth();
  float px = normalized ? (value / 100f) * width : value;
  return Math.max(0f, Math.min(width - 1f, px));
 }

 private float resolveY(float value, boolean normalized) {
  int height = activeDisplayHeight();
  float px = normalized ? (value / 100f) * height : value;
  return Math.max(0f, Math.min(height - 1f, px));
 }

 private int activeDisplayWidth() {
  DisplayManager dm = getSystemService(DisplayManager.class);
  Display display = dm == null ? null : dm.getDisplay(Display.DEFAULT_DISPLAY);
  if (display != null) {
   Display.Mode mode = display.getMode();
   if (mode != null && mode.getPhysicalWidth() > 0) return mode.getPhysicalWidth();
  }
  return displayWidth;
 }

 private int activeDisplayHeight() {
  DisplayManager dm = getSystemService(DisplayManager.class);
  Display display = dm == null ? null : dm.getDisplay(Display.DEFAULT_DISPLAY);
  if (display != null) {
   Display.Mode mode = display.getMode();
   if (mode != null && mode.getPhysicalHeight() > 0) return mode.getPhysicalHeight();
  }
  return displayHeight;
 }

 private static boolean isInsideSafeZone(float x, float y, int[] rect) {
  if (rect == null || rect.length < 4) return false;
  return x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3];
 }

 private static long clamp(long value, long min, long max) {
  return Math.max(min, Math.min(max, value));
 }

 private boolean injectTap(float x, float y, long expectedGeneration) {
  long downTime = SystemClock.uptimeMillis();
  if (!injectTouch(downTime, downTime, MotionEvent.ACTION_DOWN, x, y)) return false;
  if (!sleepGuarded(TAP_DWELL_MS, expectedGeneration)) {
   injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, x, y);
   return false;
  }
  return injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y);
 }

 private boolean injectLongPress(float x, float y, long durationMs, long expectedGeneration) {
  long downTime = SystemClock.uptimeMillis();
  if (!injectTouch(downTime, downTime, MotionEvent.ACTION_DOWN, x, y)) return false;
  if (!sleepGuarded(durationMs, expectedGeneration)) {
   injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, x, y);
   return false;
  }
  return injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y);
 }

 private boolean injectDrag(float x1, float y1, float x2, float y2, long durationMs, long expectedGeneration) {
  long downTime = SystemClock.uptimeMillis();
  if (!injectTouch(downTime, downTime, MotionEvent.ACTION_DOWN, x1, y1)) return false;
  int steps = Math.max(2, (int) (durationMs / STEP_INTERVAL_MS));
  long stepDelay = Math.max(1L, durationMs / steps);
  for (int i = 1; i <= steps; i++) {
   if (!sleepGuarded(stepDelay, expectedGeneration)) {
    float frac = (float) i / steps;
    injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, x1 + (x2 - x1) * frac, y1 + (y2 - y1) * frac);
    return false;
   }
   float frac = (float) i / steps;
   float cx = x1 + (x2 - x1) * frac;
   float cy = y1 + (y2 - y1) * frac;
   if (!injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_MOVE, cx, cy)) {
    injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, cx, cy);
    return false;
   }
  }
  return injectTouch(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x2, y2);
 }

 // spec/shared/calling.md, "A helper's tap on a button only Margaret may press shows as a point and is never dispatched"
 private boolean injectScroll(float x, float y, float dx, float dy, long expectedGeneration) {
  int width = activeDisplayWidth();
  int height = activeDisplayHeight();
  float clampedDx = Math.max(-width * 0.6f, Math.min(width * 0.6f, dx));
  float clampedDy = Math.max(-height * 0.6f, Math.min(height * 0.6f, dy));
  float distance = (float) Math.hypot(clampedDx, clampedDy);
  if (distance < 1f) return true;
  int touchSlop = ViewConfiguration.get(this).getScaledTouchSlop();
  float reach = (distance + touchSlop + 1f) / distance;
  float endX = Math.max(0f, Math.min(width - 1f, x - clampedDx * reach));
  float endY = Math.max(0f, Math.min(height - 1f, y - clampedDy * reach));
  if (Math.hypot(endX - x, endY - y) <= touchSlop) return false;
  return injectDrag(x, y, endX, endY, SCROLL_GESTURE_MS, expectedGeneration);
 }

 private static boolean typesKeysOfTheirOwn(String text) {
  int typed = text.endsWith("\n") ? text.length() - 1 : text.length();
  return text.substring(0, typed).chars().anyMatch(Character::isISOControl);
 }

 private boolean injectText(String text, long expectedGeneration) {
  KeyCharacterMap kcm = KeyCharacterMap.load(KeyCharacterMap.VIRTUAL_KEYBOARD);
  for (int i = 0; i < text.length(); ) {
   if (!canContinueInjection(expectedGeneration)) return false;
   int cp = text.codePointAt(i);
   int count = Character.charCount(cp);
   String chunk = text.substring(i, i + count);
   i += count;
   KeyEvent[] events = kcm.getEvents(chunk.toCharArray());
   if (events != null && events.length > 0) {
    for (KeyEvent event : events) {
     if (!canContinueInjection(expectedGeneration)) return false;
     long now = SystemClock.uptimeMillis();
     KeyEvent stamped = new KeyEvent(
      now,
      now,
      event.getAction(),
      event.getKeyCode(),
      0,
      event.getMetaState(),
      KeyCharacterMap.VIRTUAL_KEYBOARD,
      0,
      KeyEvent.FLAG_FROM_SYSTEM,
      InputDevice.SOURCE_KEYBOARD
     );
     if (!injectInputEvent(stamped)) return false;
    }
   } else {
    long now = SystemClock.uptimeMillis();
    @SuppressWarnings("deprecation")
    KeyEvent unicode = new KeyEvent(now, chunk, KeyCharacterMap.VIRTUAL_KEYBOARD, 0);
    if (!injectInputEvent(unicode)) return false;
   }
  }
  return true;
 }

 private boolean injectKey(int keyCode, long expectedGeneration) {
  if (!canContinueInjection(expectedGeneration)) return false;
  long downTime = SystemClock.uptimeMillis();
  KeyEvent down = new KeyEvent(
   downTime,
   downTime,
   KeyEvent.ACTION_DOWN,
   keyCode,
   0,
   0,
   KeyCharacterMap.VIRTUAL_KEYBOARD,
   0,
   KeyEvent.FLAG_FROM_SYSTEM,
   InputDevice.SOURCE_KEYBOARD
  );
  if (!injectInputEvent(down)) return false;
  if (!canContinueInjection(expectedGeneration)) return false;
  long upTime = SystemClock.uptimeMillis();
  KeyEvent up = new KeyEvent(
   downTime,
   upTime,
   KeyEvent.ACTION_UP,
   keyCode,
   0,
   0,
   KeyCharacterMap.VIRTUAL_KEYBOARD,
   0,
   KeyEvent.FLAG_FROM_SYSTEM,
   InputDevice.SOURCE_KEYBOARD
  );
  return injectInputEvent(up);
 }

 private boolean injectTouch(long downTime, long eventTime, int action, float x, float y) {
  MotionEvent event = MotionEvent.obtain(downTime, eventTime, action, x, y, 0);
  if (event == null) return false;
  try {
   event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
   return injectInputEvent(event);
  } finally {
   event.recycle();
  }
 }

 private boolean sleepGuarded(long totalMs, long expectedGeneration) {
  long deadline = SystemClock.elapsedRealtime() + totalMs;
  while (SystemClock.elapsedRealtime() < deadline) {
   if (!canContinueInjection(expectedGeneration)) return false;
   long remaining = deadline - SystemClock.elapsedRealtime();
   try {
    Thread.sleep(Math.min(25L, Math.max(1L, remaining)));
   } catch (InterruptedException interrupted) {
    Thread.currentThread().interrupt();
    return false;
   }
  }
  return canContinueInjection(expectedGeneration);
 }

 private boolean injectInputEvent(InputEvent event) {
  try {
   InputManager inputManager = getSystemService(InputManager.class);
   if (inputManager == null) {
    Method getInstance = InputManager.class.getMethod("getInstance");
    inputManager = (InputManager) getInstance.invoke(null);
   }
   if (inputManager == null) return false;
   Method method = injectInputEventMethod;
   if (method == null) {
    method = InputManager.class.getMethod("injectInputEvent", InputEvent.class, int.class);
    injectInputEventMethod = method;
   }
   Object result = method.invoke(inputManager, event, INJECT_INPUT_EVENT_MODE_ASYNC);
   return Boolean.TRUE.equals(result);
  } catch (Exception failed) {
   Log.e(TAG, "InputManager.injectInputEvent failed", failed);
   return false;
  }
 }

 private static int resolveKeyCode(Bundle extras) {
  Object raw = extras.get(EXTRA_KEY_CODE);
  if (raw instanceof Integer numeric && numeric > 0) return numeric;
  String name = extras.getString(EXTRA_KEY_CODE, "");
  if (name == null || name.isBlank()) return KeyEvent.KEYCODE_UNKNOWN;
  return switch (name.trim().toLowerCase(Locale.ROOT)) {
   case "back" -> KeyEvent.KEYCODE_BACK;
   case "home" -> KeyEvent.KEYCODE_HOME;
   case "enter", "return" -> KeyEvent.KEYCODE_ENTER;
   case "backspace", "del" -> KeyEvent.KEYCODE_DEL;
   case "delete", "forwarddelete" -> KeyEvent.KEYCODE_FORWARD_DEL;
   case "tab" -> KeyEvent.KEYCODE_TAB;
   case "escape", "esc" -> KeyEvent.KEYCODE_ESCAPE;
   case "arrowup", "up" -> KeyEvent.KEYCODE_DPAD_UP;
   case "arrowdown", "down" -> KeyEvent.KEYCODE_DPAD_DOWN;
   case "arrowleft", "left" -> KeyEvent.KEYCODE_DPAD_LEFT;
   case "arrowright", "right" -> KeyEvent.KEYCODE_DPAD_RIGHT;
   case "space", " " -> KeyEvent.KEYCODE_SPACE;
   default -> {
    try {
     int parsed = Integer.parseInt(name.trim());
     yield parsed > 0 ? parsed : KeyEvent.KEYCODE_UNKNOWN;
    } catch (NumberFormatException ignored) {
     yield KeyEvent.KEYCODE_UNKNOWN;
    }
   }
  };
 }

 private static int resolveNavigateKey(String target) {
  if (target == null) return KeyEvent.KEYCODE_UNKNOWN;
  return switch (target.trim().toLowerCase(Locale.ROOT)) {
   case "back" -> KeyEvent.KEYCODE_BACK;
   case "home" -> KeyEvent.KEYCODE_HOME;
   default -> KeyEvent.KEYCODE_UNKNOWN;
  };
 }

 private void reportActionResult(Messenger replyTo, String actionId, boolean accepted, String reason, long elapsedMs) {
  Bundle payload = new Bundle();
  payload.putString(EXTRA_ACTION_ID, actionId);
  payload.putBoolean(EXTRA_ACCEPTED, accepted);
  payload.putString(EXTRA_REASON, reason);
  payload.putLong(EXTRA_ELAPSED_MS, elapsedMs);
  if (replyTo != null) {
   try {
    Message reply = Message.obtain(null, MSG_ACTION_RESULT);
    reply.setData(payload);
    replyTo.send(reply);
   } catch (RemoteException ignored) { }
  }
  Intent broadcast = new Intent(ACTION_REMOTE_ACTION_RESULT)
   .setPackage(GRACE_PACKAGE)
   .putExtras(payload);
  sendBroadcast(broadcast);
 }

 private void sendStatusReply(Messenger replyTo) {
  if (replyTo == null) return;
  try {
   Message reply = Message.obtain(null, MSG_STATUS_REPLY);
   reply.setData(statusBundle());
   replyTo.send(reply);
  } catch (RemoteException ignored) { }
 }

 private void broadcastStatus() {
  Intent status = new Intent(ACTION_REMOTE_SESSION_STATUS)
   .setPackage(GRACE_PACKAGE)
   .putExtras(statusBundle());
  sendBroadcast(status);
 }

 private Bundle statusBundle() {
  Bundle bundle = new Bundle();
  bundle.putBoolean(EXTRA_ACTIVE, sessionActive);
  bundle.putBoolean(EXTRA_PAUSED, privacyPaused);
  bundle.putString(EXTRA_REASON, pauseReason);
  bundle.putBoolean(EXTRA_VIDEO_CALLING_ENABLED, videoCallingAuthorized);
  bundle.putBoolean(EXTRA_REMOTE_CONTROL_ENABLED, remoteControlAuthorized);
  return bundle;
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
  ImageReader reader = frameReader;
  frameReader = null;
  HandlerThread thread = frameThread;
  frameThread = null;
  sessionActive = false;
  privacyPaused = false;
  pauseReason = "";
  videoCallingAuthorized = false;
  remoteControlAuthorized = false;
  activeSessionToken = null;
  sessionGeneration++;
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
  if (reader != null) {
   try {
    reader.close();
   } catch (RuntimeException ignored) { }
  }
  if (thread != null) {
   try {
    thread.quitSafely();
   } catch (RuntimeException ignored) { }
  }
  if (surface != null && reader == null) {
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
