package technology.graceful.grace;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "GracePrivateView")
public final class PrivateViewPlugin extends Plugin {
 private static final String ACTION_TERMINATE_REMOTE_SESSION = "technology.graceful.grace.ACTION_TERMINATE_REMOTE_SESSION";
 private static final long DIALER_OPEN_WAIT_MS = 3000L;
 private final Handler mainHandler = new Handler(Looper.getMainLooper());
 private final Set<PluginCall> openingDialer = new HashSet<>();
 private boolean vault;
 private boolean browser;
 private boolean account;
 private boolean remoteRedacted;

 private void applyWindowProtection(Activity current) {
  boolean protectedView = vault || browser || account || remoteRedacted;
  if (protectedView) current.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  else current.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
   current.getWindow().getDecorView().setAccessibilityDataSensitive(
    protectedView ? View.ACCESSIBILITY_DATA_SENSITIVE_YES : View.ACCESSIBILITY_DATA_SENSITIVE_AUTO);
  }
 }

 private long performLocalRemoteTeardown(Activity current, String trigger) {
  long startedAt = SystemClock.elapsedRealtime();
  remoteRedacted = false;
  applyWindowProtection(current);
  Intent teardown = new Intent(ACTION_TERMINATE_REMOTE_SESSION)
   .setPackage(current.getPackageName())
   .putExtra("trigger", trigger);
  current.sendBroadcast(teardown);
  return Math.max(1L, SystemClock.elapsedRealtime() - startedAt);
 }

 void emitHardwareKillSwitch() {
  emitLocalKillSwitch("HardwareVolumeChord1s");
 }

 private void runOnMain(Activity activity, Runnable action) {
  if (Looper.myLooper() == Looper.getMainLooper()) action.run();
  else activity.runOnUiThread(action);
 }

 void tearDownLocalSharing(String trigger) {
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) return;
  runOnMain(activity, () -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) return;
   performLocalRemoteTeardown(current, trigger);
  });
 }

 void emitLocalKillSwitch(String trigger) {
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) return;
  runOnMain(activity, () -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) return;
   long teardownMs = performLocalRemoteTeardown(current, trigger);
   notifyListeners("remoteKillSwitch", new JSObject()
    .put("trigger", trigger)
    .put("teardownMs", teardownMs));
  });
 }

 @PluginMethod public void protect(PluginCall call) {
  String view = call.getString("view");
  Boolean active = call.getBoolean("active");
  if (active == null || !("vault".equals(view) || "browser".equals(view) || "account".equals(view) || "remoteRedacted".equals(view))) {
   call.reject("Invalid private view");
   return;
  }
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
   call.reject("Private view is unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) {
    call.reject("Private view is unavailable");
    return;
   }
   switch (view) {
    case "vault" -> vault = active;
    case "browser" -> browser = active;
    case "account" -> account = active;
    default -> remoteRedacted = active;
   }
   applyWindowProtection(current);
   call.resolve();
  });
 }

 @PluginMethod public void terminateRemoteSession(PluginCall call) {
  String trigger = call.getString("trigger");
  if (!("StopSafeZonePill".equals(trigger) || "HardwareVolumeChord1s".equals(trigger) || "LocalVoiceStopCommand".equals(trigger))) {
   call.reject("Invalid kill trigger");
   return;
  }
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
   call.reject("Private view is unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) {
    call.reject("Private view is unavailable");
    return;
   }
   long teardownMs = performLocalRemoteTeardown(current, trigger);
   call.resolve(new JSObject().put("teardownMs", teardownMs));
  });
 }

 @PluginMethod public void setHostSurface(PluginCall call) {
  Boolean transparent = call.getBoolean("transparent");
  if (transparent == null) {
   call.reject("Invalid host surface");
   return;
  }
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
   call.reject("Host surface is unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) {
    call.reject("Host surface is unavailable");
    return;
   }
   if (current instanceof MainActivity host) host.setHostTransparent(transparent);
   call.resolve();
  });
 }

 private boolean canCall(Activity current) {
  PackageManager packages = current.getPackageManager();
  return packages.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
   || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && packages.hasSystemFeature(PackageManager.FEATURE_TELEPHONY_CALLING));
 }

 private boolean openDialer(Activity current) {
  for (String dialer : GraceDeviceOwner.dialers(current)) {
   try {
    current.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", "911", null))
     .setPackage(dialer).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    return true;
   } catch (ActivityNotFoundException | SecurityException unavailable) { }
  }
  return false;
 }

 private void resolveDial(PluginCall call, String status) {
  call.resolve(new JSObject().put("status", status));
 }

 @Override protected void handleOnPause() {
  super.handleOnPause();
  openingDialer.forEach(call -> resolveDial(call, "opened"));
  openingDialer.clear();
 }

 @Override protected void handleOnDestroy() {
  mainHandler.removeCallbacksAndMessages(null);
  openingDialer.clear();
  super.handleOnDestroy();
 }

 @PluginMethod public void dialEmergency(PluginCall call) {
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
   resolveDial(call, "unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   Activity current = getActivity();
   if (current == null || current.isFinishing() || current.isDestroyed()) {
    resolveDial(call, "unavailable");
    return;
   }
   if (!canCall(current)) {
    resolveDial(call, "unavailable");
    return;
   }
   boolean inFront = getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED);
   if (!openDialer(current)) {
    resolveDial(call, "unavailable");
    return;
   }
   if (!inFront) {
    resolveDial(call, "unconfirmed");
    return;
   }
   openingDialer.add(call);
   mainHandler.postDelayed(() -> {
    if (openingDialer.remove(call)) resolveDial(call, "unconfirmed");
   }, DIALER_OPEN_WAIT_MS);
  });
 }

 @PluginMethod public void openVerificationApp(PluginCall call) {
  String app = call.getString("app", "");
  String category = switch (app) {
   case "email" -> Intent.CATEGORY_APP_EMAIL;
   case "messages" -> Intent.CATEGORY_APP_MESSAGING;
   default -> null;
  };
  if (category == null) {
   call.reject("Unknown verification app");
   return;
  }
  Activity activity = getActivity();
  if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
   call.reject("Private sign-in is unavailable");
   return;
  }
  activity.runOnUiThread(() -> {
   Activity current = getActivity();
   if (!browser || vault || current == null || current.isFinishing() || current.isDestroyed() || !current.hasWindowFocus()) {
    call.reject("Private sign-in is unavailable");
    return;
   }
   if (GraceDeviceOwner.pinned(current)) {
    call.reject("No verification app could open");
    return;
   }
   try {
    current.startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, category)
     .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    call.resolve();
   } catch (ActivityNotFoundException | SecurityException unavailable) {
    call.reject("No verification app could open");
   }
  });
 }
}
