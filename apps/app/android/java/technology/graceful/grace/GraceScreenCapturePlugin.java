// spec/shared/calling.md, "Story: Help on the screen during a call"; spec/shared/calling.md, "Story: Stop sharing at once and keep talking"; spec/platform/deviceHardening.md, "Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic"
package technology.graceful.grace;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "GraceScreenCapture")
public final class GraceScreenCapturePlugin extends Plugin {
 static final String REMOTE_AGENT_PACKAGE = "technology.graceful.grace.remoteagent";
 static final String REMOTE_AGENT_SERVICE = "technology.graceful.grace.remoteagent.GraceRemoteAgentService";
 private static final String CONTROL_REMOTE_SESSION = "technology.graceful.grace.permission.CONTROL_REMOTE_SESSION";
 static final String ACTION_START_REMOTE_SESSION = "technology.graceful.grace.ACTION_START_REMOTE_SESSION";
 static final String ACTION_TERMINATE_REMOTE_SESSION = "technology.graceful.grace.ACTION_TERMINATE_REMOTE_SESSION";
 static final String ACTION_PAUSE_REMOTE_SESSION = "technology.graceful.grace.ACTION_PAUSE_REMOTE_SESSION";
 static final String ACTION_INJECT_REMOTE_ACTION = "technology.graceful.grace.ACTION_INJECT_REMOTE_ACTION";
 static final String ACTION_REMOTE_SESSION_TERMINATED = "technology.graceful.grace.ACTION_REMOTE_SESSION_TERMINATED";
 static final String ACTION_REMOTE_SESSION_STATUS = "technology.graceful.grace.ACTION_REMOTE_SESSION_STATUS";
 static final String ACTION_REMOTE_ACTION_RESULT = "technology.graceful.grace.ACTION_REMOTE_ACTION_RESULT";

 private static final int MSG_INJECT_ACTION = 1;
 private static final int MSG_PAUSE_SESSION = 2;
 private static final int MSG_TERMINATE_SESSION = 3;
 private static final int MSG_ACTION_RESULT = 101;
 private static final int MSG_STATUS_REPLY = 102;
 private static final long MAX_TEARDOWN_MS = 150L;
 private static final long ACTION_ANSWER_MS = 5_000L;

 private static final AtomicBoolean ACTIVE_SESSION = new AtomicBoolean(false);

 private record AskedAction(PluginCall call, String kind) {}

 private final Object lock = new Object();
 private final Handler mainHandler = new Handler(Looper.getMainLooper());
 private final Map<String, AskedAction> askedActions = new ConcurrentHashMap<>();
 private volatile boolean videoCallingEnabled;
 private volatile boolean remoteControlEnabled;
 private volatile boolean privacyPaused;
 private volatile String pauseReason = "";
 private volatile String sessionToken;
 private volatile long lastTeardownMs;
 private volatile String lastKillTrigger = "";
 private volatile Messenger serviceMessenger;
 private volatile boolean bound;
 private boolean receiverRegistered;
 private Messenger replyMessenger;

 private final ServiceConnection agentConnection = new ServiceConnection() {
  @Override public void onServiceConnected(ComponentName name, IBinder service) {
   synchronized (lock) {
    serviceMessenger = new Messenger(service);
    bound = true;
   }
   if (ACTIVE_SESSION.get()) setProtectedScreenPaused(isProtectedScreenActive(), "ProtectedSurface");
  }

  @Override public void onServiceDisconnected(ComponentName name) {
   synchronized (lock) {
    serviceMessenger = null;
    bound = false;
   }
  }
 };

 private final BroadcastReceiver agentReceiver = new BroadcastReceiver() {
  @Override public void onReceive(Context context, Intent intent) {
   if (intent == null) return;
   String action = intent.getAction();
   if (ACTION_REMOTE_SESSION_TERMINATED.equals(action)) {
    ACTIVE_SESSION.set(false);
    videoCallingEnabled = false;
    remoteControlEnabled = false;
    privacyPaused = false;
    pauseReason = "";
    sessionToken = null;
    unbindAgent();
    long teardownMs = intent.getLongExtra("teardownMs", 1L);
    boolean slaMet = intent.getBooleanExtra("slaMet", teardownMs < MAX_TEARDOWN_MS);
    String trigger = intent.getStringExtra("trigger");
    lastTeardownMs = teardownMs;
    lastKillTrigger = trigger == null ? "" : trigger;
    GraceUpdaterPlugin.setInCallState(false);
    notifyListeners("remoteSessionTerminated", new JSObject()
     .put("trigger", lastKillTrigger)
     .put("teardownMs", teardownMs)
     .put("slaMet", slaMet));
   } else if (ACTION_REMOTE_ACTION_RESULT.equals(action)) {
    notifyActionResult(intent.getExtras());
   } else if (ACTION_REMOTE_SESSION_STATUS.equals(action)) {
    boolean active = intent.getBooleanExtra("active", false);
    ACTIVE_SESSION.set(active);
    privacyPaused = intent.getBooleanExtra("paused", false);
    String reason = intent.getStringExtra("reason");
    pauseReason = reason == null ? "" : reason;
    notifyListeners("remoteSessionStatus", buildStatusSnapshot());
   }
  }
 };

 static boolean isSessionActive() {
  return ACTIVE_SESSION.get();
 }

 static void sendEmergencyTermination(Context context, String trigger) {
  if (context == null) return;
  ACTIVE_SESSION.set(false);
  GraceUpdaterPlugin.setInCallState(false);
  String resolved = trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger;
  Intent teardown = new Intent(ACTION_TERMINATE_REMOTE_SESSION)
   .setPackage(REMOTE_AGENT_PACKAGE)
   .putExtra("trigger", resolved);
  context.sendBroadcast(teardown);
  try {
   Intent stopIntent = new Intent(ACTION_TERMINATE_REMOTE_SESSION)
    .setComponent(new ComponentName(REMOTE_AGENT_PACKAGE, REMOTE_AGENT_SERVICE))
    .putExtra("trigger", resolved);
   context.startService(stopIntent);
  } catch (RuntimeException ignored) { }
 }

 @Override public void load() {
  replyMessenger = new Messenger(new Handler(Looper.getMainLooper()) {
   @Override public void handleMessage(Message msg) {
    if (msg.what == MSG_ACTION_RESULT) {
     notifyActionResult(msg.getData());
    } else if (msg.what == MSG_STATUS_REPLY && msg.getData() != null) {
     Bundle data = msg.getData();
     ACTIVE_SESSION.set(data.getBoolean("active", false));
     privacyPaused = data.getBoolean("paused", false);
     pauseReason = data.getString("reason", "");
    }
   }
  });
  IntentFilter filter = new IntentFilter(ACTION_REMOTE_SESSION_TERMINATED);
  filter.addAction(ACTION_REMOTE_ACTION_RESULT);
  filter.addAction(ACTION_REMOTE_SESSION_STATUS);
  ContextCompat.registerReceiver(getContext(), agentReceiver, filter, CONTROL_REMOTE_SESSION, null, ContextCompat.RECEIVER_EXPORTED);
  receiverRegistered = true;
 }

 @Override protected void handleOnDestroy() {
  if (ACTIVE_SESSION.get()) {
   forceStop("PluginDestroyed");
  }
  unbindAgent();
  if (receiverRegistered) {
   receiverRegistered = false;
   try { getContext().unregisterReceiver(agentReceiver); } catch (IllegalArgumentException ignored) { }
  }
  super.handleOnDestroy();
 }

 @PluginMethod public void startRemoteSession(PluginCall call) {
  boolean videoEnabled = Boolean.TRUE.equals(call.getBoolean("videoCallingEnabled", false));
  boolean remoteEnabled = Boolean.TRUE.equals(call.getBoolean("remoteControlEnabled", false));
  if (!videoEnabled || !remoteEnabled) {
   call.reject("Remote control requires both videoCallingEnabled and remoteControlEnabled", "remote_control_disabled");
   return;
  }
  Context context = getContext();
  Activity activity = getActivity();
  if (context == null || activity == null || activity.isFinishing() || activity.isDestroyed()) {
   call.reject("Screen capture unavailable", "unavailable");
   return;
  }
  if (GraceDeviceOwner.isWipedOrStolenLocked(context) || !GraceAttestation.isRemoteControlAllowed(context)) {
   call.reject("Remote control is suspended by device hardening", "hardening_suspended");
   return;
  }
  if (!isRemoteAgentInstalled(context)) {
   call.reject("GraceRemoteAgent is not installed on this image", "remote_agent_unavailable");
   return;
  }
  String requestedToken = call.getString("sessionToken");
  String token = requestedToken != null && !requestedToken.trim().isEmpty() ? requestedToken.trim() : UUID.randomUUID().toString();
  call.getData().put("resolvedSessionToken", token);
  MediaProjectionManager manager = context.getSystemService(MediaProjectionManager.class);
  if (manager == null) {
   call.reject("MediaProjection unavailable", "unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   try {
    startActivityForResult(call, manager.createScreenCaptureIntent(), "onProjectionGranted");
   } catch (RuntimeException failed) {
    call.reject("Screen capture permission could not open", "unavailable");
   }
  });
 }

 @ActivityCallback private void onProjectionGranted(PluginCall call, ActivityResult result) {
  if (call == null) return;
  Context context = getContext();
  if (context == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
   call.reject("Screen sharing was declined", "cancelled");
   return;
  }
  if (GraceDeviceOwner.isWipedOrStolenLocked(context) || !GraceAttestation.isRemoteControlAllowed(context)) {
   call.reject("Remote control is suspended by device hardening", "hardening_suspended");
   return;
  }
  String token = call.getString("resolvedSessionToken", UUID.randomUUID().toString());
  DisplayMetrics metrics = context.getResources().getDisplayMetrics();
  int width = Math.max(1, call.getInt("width", metrics.widthPixels > 0 ? metrics.widthPixels : 1280));
  int height = Math.max(1, call.getInt("height", metrics.heightPixels > 0 ? metrics.heightPixels : 800));
  int dpi = Math.max(1, call.getInt("dpi", metrics.densityDpi > 0 ? metrics.densityDpi : DisplayMetrics.DENSITY_MEDIUM));
  boolean protectedActive = isProtectedScreenActive();
  Intent start = new Intent(ACTION_START_REMOTE_SESSION)
   .setComponent(new ComponentName(REMOTE_AGENT_PACKAGE, REMOTE_AGENT_SERVICE))
   .putExtra("resultCode", result.getResultCode())
   .putExtra("resultData", result.getData())
   .putExtra("width", width)
   .putExtra("height", height)
   .putExtra("dpi", dpi)
   .putExtra("videoCallingEnabled", true)
   .putExtra("remoteControlEnabled", true)
   .putExtra("sessionToken", token)
   .putExtra("paused", protectedActive)
   .putExtra("reason", protectedActive ? "ProtectedSurface" : "");
  try {
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(start);
   else context.startService(start);
  } catch (RuntimeException failed) {
   call.reject("Could not start GraceRemoteAgentService", "start_failed");
   return;
  }
  videoCallingEnabled = true;
  remoteControlEnabled = true;
  sessionToken = token;
  privacyPaused = protectedActive;
  pauseReason = protectedActive ? "ProtectedSurface" : "";
  ACTIVE_SESSION.set(true);
  GraceUpdaterPlugin.setInCallState(true);
  bindAgent(context);
  JSObject out = buildStatusSnapshot()
   .put("sessionToken", token)
   .put("width", width)
   .put("height", height);
  call.resolve(out);
 }

 @PluginMethod public void stopRemoteSession(PluginCall call) {
  String trigger = call.getString("trigger", "CallEnded");
  long teardownMs = forceStop(trigger);
  call.resolve(new JSObject()
   .put("stopped", true)
   .put("trigger", trigger)
   .put("teardownMs", teardownMs)
   .put("slaMet", teardownMs < MAX_TEARDOWN_MS));
 }

 @PluginMethod public void injectRemoteAction(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Screen capture unavailable", "unavailable");
   return;
  }
  if (!ACTIVE_SESSION.get() || !videoCallingEnabled || !remoteControlEnabled) {
   call.reject("No active remote session", "session_inactive");
   return;
  }
  if (privacyPaused || isProtectedScreenActive()) {
   call.reject("Remote session is paused for a protected screen", "privacy_paused");
   return;
  }
  if (GraceDeviceOwner.isWipedOrStolenLocked(context) || !GraceAttestation.isRemoteControlAllowed(context)) {
   forceStop("HardeningSuspended");
   call.reject("Remote control is suspended by device hardening", "hardening_suspended");
   return;
  }
  String rawKind = call.getString("kind", "");
  String normalizedKind = normalizeActionKind(rawKind);
  if (normalizedKind == null) {
   call.reject("Unsupported remote action", "unsupported_action");
   return;
  }
  String actionId = call.getString("actionId");
  if (actionId == null || actionId.isEmpty()) actionId = UUID.randomUUID().toString();
  Bundle extras = new Bundle();
  extras.putString("actionId", actionId);
  extras.putString("actionKind", normalizedKind);
  if (sessionToken != null) extras.putString("sessionToken", sessionToken);
  extras.putBoolean("normalized", Boolean.TRUE.equals(call.getBoolean("normalized", false)));
  putOptionalFloat(call, extras, "x");
  putOptionalFloat(call, extras, "y");
  putOptionalFloat(call, extras, "x2");
  putOptionalFloat(call, extras, "y2");
  putOptionalFloat(call, extras, "dx");
  putOptionalFloat(call, extras, "dy");
  Integer durationMs = call.getInt("durationMs");
  if (durationMs != null) extras.putLong("durationMs", durationMs.longValue());
  String text = call.getString("text");
  if (text != null) extras.putString("text", text);
  Object keyCode = call.getData().opt("keyCode");
  if (keyCode instanceof Number numeric) extras.putInt("keyCode", numeric.intValue());
  else if (keyCode instanceof String keyName) extras.putString("keyCode", keyName);
  String navigateTarget = call.getString("navigateTarget");
  if (navigateTarget == null) navigateTarget = call.getString("target");
  if (navigateTarget != null) extras.putString("navigateTarget", navigateTarget);
  JSArray safeZone = call.getArray("safeZoneRect");
  if (safeZone != null && safeZone.length() >= 4) {
   try {
    extras.putIntArray("safeZoneRect", new int[]{
     safeZone.getInt(0), safeZone.getInt(1), safeZone.getInt(2), safeZone.getInt(3)
    });
   } catch (Exception ignored) { }
  }
  String asked = actionId;
  AskedAction action = new AskedAction(call, normalizedKind);
  if (askedActions.putIfAbsent(asked, action) != null) {
   call.reject("This remote action was already asked for", "duplicate_action");
   return;
  }
  if (!sendActionToAgent(context, extras)) {
   askedActions.remove(asked);
   call.reject("Could not dispatch remote action to GraceRemoteAgentService", "dispatch_failed");
   return;
  }
  mainHandler.postDelayed(() -> answerAction(asked, action, false, "no_answer"), ACTION_ANSWER_MS);
 }

 private void answerAction(String actionId, AskedAction asked, boolean accepted, String reason) {
  if (asked == null || !askedActions.remove(actionId, asked)) return;
  asked.call().resolve(new JSObject().put("accepted", accepted).put("actionId", actionId).put("kind", asked.kind()).put("reason", reason));
 }

 @PluginMethod public void getRemoteSessionStatus(PluginCall call) {
  call.resolve(buildStatusSnapshot());
 }

 @PluginMethod public void pauseForProtectedScreen(PluginCall call) {
  boolean paused = !Boolean.FALSE.equals(call.getBoolean("paused", true)) || isProtectedScreenActive();
  String reason = call.getString("reason", "ProtectedSurface");
  setProtectedScreenPaused(paused, reason);
  call.resolve(buildStatusSnapshot());
 }

 long forceStop(String trigger) {
  long startedAt = SystemClock.elapsedRealtime();
  String resolved = trigger == null || trigger.isEmpty() ? "StopSafeZonePill" : trigger;
  ACTIVE_SESSION.set(false);
  videoCallingEnabled = false;
  remoteControlEnabled = false;
  privacyPaused = false;
  pauseReason = "";
  sessionToken = null;
  GraceUpdaterPlugin.setInCallState(false);
  Messenger messenger;
  synchronized (lock) {
   messenger = serviceMessenger;
  }
  if (messenger != null) {
   try {
    Message msg = Message.obtain(null, MSG_TERMINATE_SESSION);
    Bundle data = new Bundle();
    data.putString("trigger", resolved);
    msg.setData(data);
    messenger.send(msg);
   } catch (RemoteException ignored) { }
  }
  Context context = getContext();
  if (context != null) {
   sendEmergencyTermination(context, resolved);
  }
  unbindAgent();
  long teardownMs = Math.max(1L, SystemClock.elapsedRealtime() - startedAt);
  lastTeardownMs = teardownMs;
  lastKillTrigger = resolved;
  return teardownMs;
 }

 void setProtectedScreenPaused(boolean paused, String reason) {
  privacyPaused = paused;
  pauseReason = paused ? (reason == null ? "ProtectedSurface" : reason) : "";
  if (!ACTIVE_SESSION.get()) return;
  Messenger messenger;
  synchronized (lock) {
   messenger = serviceMessenger;
  }
  Bundle data = new Bundle();
  data.putBoolean("paused", paused);
  data.putString("reason", pauseReason);
  if (messenger != null) {
   try {
    Message msg = Message.obtain(null, MSG_PAUSE_SESSION);
    msg.setData(data);
    msg.replyTo = replyMessenger;
    messenger.send(msg);
    return;
   } catch (RemoteException ignored) { }
  }
  Context context = getContext();
  if (context == null) return;
  Intent pause = new Intent(ACTION_PAUSE_REMOTE_SESSION)
   .setPackage(REMOTE_AGENT_PACKAGE)
   .putExtras(data);
  context.sendBroadcast(pause);
 }

 private boolean sendActionToAgent(Context context, Bundle extras) {
  Messenger messenger;
  synchronized (lock) {
   messenger = serviceMessenger;
  }
  if (messenger != null) {
   try {
    Message msg = Message.obtain(null, MSG_INJECT_ACTION);
    msg.setData(extras);
    msg.replyTo = replyMessenger;
    messenger.send(msg);
    return true;
   } catch (RemoteException ignored) { }
  }
  try {
   Intent inject = new Intent(ACTION_INJECT_REMOTE_ACTION)
    .setComponent(new ComponentName(REMOTE_AGENT_PACKAGE, REMOTE_AGENT_SERVICE))
    .putExtras(extras);
   context.startService(inject);
   return true;
  } catch (RuntimeException failed) {
   return false;
  }
 }

 private void bindAgent(Context context) {
  synchronized (lock) {
   if (bound) return;
  }
  Intent bind = new Intent()
   .setComponent(new ComponentName(REMOTE_AGENT_PACKAGE, REMOTE_AGENT_SERVICE));
  try {
   context.bindService(bind, agentConnection, Context.BIND_AUTO_CREATE);
  } catch (SecurityException | IllegalArgumentException ignored) { }
 }

 private void unbindAgent() {
  Context context = getContext();
  synchronized (lock) {
   if (!bound) {
    serviceMessenger = null;
    return;
   }
   bound = false;
   serviceMessenger = null;
  }
  if (context != null) {
   try { context.unbindService(agentConnection); } catch (IllegalArgumentException ignored) { }
  }
 }

 private boolean isProtectedScreenActive() {
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GracePrivateView");
  return handle != null && handle.getInstance() instanceof PrivateViewPlugin privacy && privacy.isProtectedViewActive();
 }

 private void notifyActionResult(Bundle data) {
  if (data == null) return;
  String actionId = data.getString("actionId", "");
  answerAction(actionId, askedActions.get(actionId), data.getBoolean("accepted", false), data.getString("reason", ""));
  notifyListeners("remoteActionResult", new JSObject()
   .put("actionId", actionId)
   .put("accepted", data.getBoolean("accepted", false))
   .put("reason", data.getString("reason", ""))
   .put("elapsedMs", data.getLong("elapsedMs", 0L)));
 }

 private JSObject buildStatusSnapshot() {
  Context context = getContext();
  return new JSObject()
   .put("active", ACTIVE_SESSION.get())
   .put("paused", privacyPaused)
   .put("pauseReason", pauseReason)
   .put("videoCallingEnabled", videoCallingEnabled)
   .put("remoteControlEnabled", remoteControlEnabled)
   .put("remoteAgentInstalled", context != null && isRemoteAgentInstalled(context))
   .put("lastTeardownMs", lastTeardownMs)
   .put("lastKillTrigger", lastKillTrigger);
 }

 private static boolean isRemoteAgentInstalled(Context context) {
  try {
   context.getPackageManager().getPackageInfo(REMOTE_AGENT_PACKAGE, 0);
   return true;
  } catch (PackageManager.NameNotFoundException | RuntimeException missing) {
   return false;
  }
 }

 private static String normalizeActionKind(String raw) {
  if (raw == null) return null;
  return switch (raw.trim().toLowerCase(Locale.ROOT)) {
   case "tap" -> "tap";
   case "longpress" -> "longPress";
   case "drag" -> "drag";
   case "scroll" -> "scroll";
   case "typetext" -> "typeText";
   case "presskey" -> "pressKey";
   case "navigate" -> "navigate";
   default -> null;
  };
 }

 private static void putOptionalFloat(PluginCall call, Bundle target, String key) {
  Float value = call.getFloat(key);
  if (value != null && Float.isFinite(value)) target.putFloat(key, value);
 }
}
