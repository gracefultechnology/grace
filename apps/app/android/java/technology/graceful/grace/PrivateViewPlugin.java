package technology.graceful.grace;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Build;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GracePrivateView")
public final class PrivateViewPlugin extends Plugin {
 private static final String ACTION_TERMINATE_REMOTE_SESSION = GraceScreenCapturePlugin.ACTION_TERMINATE_REMOTE_SESSION;
 private static final String REMOTE_AGENT_PACKAGE = GraceScreenCapturePlugin.REMOTE_AGENT_PACKAGE;
 // spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
 @PluginMethod public void matchingLogin(PluginCall call) {
  String origin = call.getString("origin", "");
  Activity activity = getActivity();
  try {
   var url = java.net.URI.create(origin);
   if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null
       || !url.getPath().isEmpty() || url.getRawQuery() != null || url.getRawFragment() != null
       || activity == null || activity.isDestroyed() || activity.isFinishing()) throw new IllegalArgumentException();
   long generation = GracePasswordsOwner.generation();
   if (!GracePasswordsOwner.admitted(activity)) throw new IllegalStateException();
   var vault = ai.eliza.plugins.passwords.PasswordVaultAccess.get(activity);
   boolean matches = vault.use(store -> {
    var entries = store.entries();
    for (int i = 0; i < entries.length(); i++) {
     var bindings = entries.getJSONObject(i).getJSONArray("bindings");
     for (int j = 0; j < bindings.length(); j++) {
      if (origin.equals(bindings.getString(j))) return true;
     }
    }
    return false;
   });
   call.resolve(new JSObject().put("matches", matches && generation == GracePasswordsOwner.generation() && vault.unlocked() && GracePasswordsOwner.admitted(activity)));
  } catch (Exception unavailable) {
   call.resolve(new JSObject().put("matches", false));
  }
 }

 // spec/app/localPii.md, "Disabled state never keeps the PII model loaded or scanning, and secret protection stays active"
 @PluginMethod public void redactKnownSecrets(PluginCall call) {
  String text = call.getString("text", "");
  Activity activity = getActivity();
  if (activity == null || activity.isDestroyed() || activity.isFinishing() || text.isEmpty()) {
   call.resolve(new JSObject().put("redacted", text).put("replacementCount", 0).put("outcome", text.isEmpty() ? "checked" : "unavailable"));
   return;
  }
  GraceKnownSecretRedactor.Result result = GraceKnownSecretRedactor.redact(activity, text);
  call.resolve(new JSObject()
   .put("redacted", result.redacted)
   .put("replacementCount", result.replacementCount)
   .put("outcome", result.outcome));
 }

 private GracePrivateField fields;

 @Override public void load() {
  fields = new GracePrivateField(getBridge().getWebView(), (website, focused) -> {
   JSObject changed = new JSObject().put("focused", focused);
   for (String key : new String[] { "owner", "session", "epoch", "id" }) changed.put(key, website.opt(key));
   notifyListeners("websiteFieldChanged", changed);
  });
 }

 // spec/app/browser.md, "The browser knows when a password or code box has focus, and each change of focus changes the page"
 @PluginMethod public void expectWebsite(PluginCall call) {
  onTheMainThread(call, () -> {
   fields.expect(call.getData());
   call.resolve();
  });
 }

 @PluginMethod public void websiteField(PluginCall call) {
  onTheMainThread(call, () -> fields.ask(call.getString("id", ""), call::resolve));
 }

 private void onTheMainThread(PluginCall call, Runnable action) {
  Activity activity = getActivity();
  if (activity == null || fields == null) call.reject("Private view is unavailable");
  else runOnMain(activity, action);
 }

 private PaymentCards cards;

 private void closeCards() {
  if (cards != null) cards.close();
  cards = null;
 }

 @Override protected void handleOnPause() {
  closeCards();
  super.handleOnPause();
 }

 @Override protected void handleOnDestroy() {
  closeCards();
  super.handleOnDestroy();
 }

 // spec/app/index.md, "Payment cards stay in the private Android vault"
 @PluginMethod public void managePaymentCards(PluginCall call) {
  Activity activity = getActivity();
  if (activity == null) { call.reject("Passwords unavailable"); return; }
  runOnMain(activity, () -> {
   if (Boolean.TRUE.equals(call.getBoolean("dismiss"))) {
    closeCards();
    call.resolve();
    return;
   }
   if (!vault || browser || account || remoteRedacted || activity != getActivity() || activity.isFinishing()
       || activity.isDestroyed() || !activity.hasWindowFocus() || cards != null) {
    call.reject("Open Passwords first");
    return;
   }
   try {
    cards = new PaymentCards(activity, () -> { cards = null; call.resolve(); });
    cards.show();
   } catch (Exception unavailable) {
    cards = null;
    call.reject("Payment cards unavailable");
   }
  });
 }

 private boolean vault;
 private boolean browser;
 private boolean account;
 private boolean remoteRedacted;
 private boolean filePicker;
 private boolean graceAway;

 boolean isProtectedViewActive() {
  return vault || browser || account || remoteRedacted || filePicker || graceAway;
 }

 // spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
 void filePickerShown(boolean open) {
  Activity activity = getActivity();
  if (activity == null || filePicker == open) return;
  filePicker = open;
  applyWindowProtection(activity);
  notifyListeners("filePickerChanged", new JSObject().put("open", open));
 }

 // spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
 void graceInFront(boolean inFront) {
  Activity activity = getActivity();
  if (activity == null || graceAway != inFront) return;
  graceAway = !inFront;
  applyWindowProtection(activity);
  notifyListeners("graceInFrontChanged", new JSObject().put("inFront", inFront));
 }

 private void applyWindowProtection(Activity current) {
  boolean protectedView = isProtectedViewActive();
  if (protectedView) current.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  else current.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
   current.getWindow().getDecorView().setAccessibilityDataSensitive(
    protectedView ? View.ACCESSIBILITY_DATA_SENSITIVE_YES : View.ACCESSIBILITY_DATA_SENSITIVE_AUTO);
  }
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GraceScreenCapture");
  if (handle != null && handle.getInstance() instanceof GraceScreenCapturePlugin capture) {
   capture.setProtectedScreenPaused(protectedView, protectedView ? "ProtectedSurface" : "");
  }
 }

 // spec/shared/calling.md, "Story: Stop sharing at once and keep talking"
 private long performLocalRemoteTeardown(Activity current, String trigger) {
  long startedAt = SystemClock.elapsedRealtime();
  remoteRedacted = false;
  applyWindowProtection(current);
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GraceScreenCapture");
  if (handle != null && handle.getInstance() instanceof GraceScreenCapturePlugin capture) {
   capture.forceStop(trigger);
  } else {
   Intent teardown = new Intent(ACTION_TERMINATE_REMOTE_SESSION)
    .setPackage(REMOTE_AGENT_PACKAGE)
    .putExtra("trigger", trigger);
   current.sendBroadcast(teardown);
  }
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
   if (!vault || browser || account || remoteRedacted) closeCards();
   applyWindowProtection(current);
   call.resolve();
  });
 }

 @PluginMethod public void terminateRemoteSession(PluginCall call) {
  String trigger = call.getString("trigger");
  if (!("StopSafeZonePill".equals(trigger) || "HardwareVolumeChord1s".equals(trigger)
      || "LocalVoiceStopCommand".equals(trigger) || "ProtectedScreenEntry".equals(trigger)
      || "CallEnded".equals(trigger))) {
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
   Intent verification = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, category)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
   var resolved = current.getPackageManager().resolveActivity(verification, 0);
   String targetPackage = resolved != null && resolved.activityInfo != null ? resolved.activityInfo.packageName : null;
   if (GraceDeviceOwner.pinned(current) && !GraceDeviceOwner.isLockTaskPermitted(current, targetPackage)) {
    call.reject("No verification app could open");
    return;
   }
   try {
    current.startActivity(verification);
    call.resolve();
   } catch (ActivityNotFoundException | SecurityException unavailable) {
    call.reject("No verification app could open");
   }
  });
 }
}
