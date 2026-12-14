// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
package technology.graceful.grace;

import ai.eliza.os.launcherupdate.LauncherSelfUpdateAuthority;
import ai.eliza.os.launcherupdate.LauncherUpdateConfig;
import ai.eliza.os.launcherupdate.LauncherUpdateCoordinator;
import ai.eliza.os.launcherupdate.LauncherUpdatePolicy;
import ai.eliza.os.launcherupdate.LauncherUpdateScheduler;
import ai.eliza.os.launcherupdate.LauncherUpdateUtil;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

@CapacitorPlugin(name = "GraceUpdater")
public class GraceUpdaterPlugin extends Plugin {
 private static final String RELEASE_SCHEMA = "grace-update/v1";
 private static final String INDEX_SCHEMA = "grace-update/index-v1";
 private static final String VARIANT = "launcher";
 private static final String SYSTEM_UPDATER_PACKAGE = "ai.eliza.systemupdater";
 private static final String SYSTEM_UPDATE_ACTION = "android.settings.SYSTEM_UPDATE_SETTINGS";
 private static final AtomicBoolean BUSY = new AtomicBoolean(false);
 private static final AtomicBoolean IN_CALL = new AtomicBoolean(false);
 private static final LauncherUpdateConfig.ActivityGuard BUSY_GUARD = new LauncherUpdateConfig.ActivityGuard() {
  @Override public boolean isInCall(Context context) { return isInCallActive(context); }
  @Override public boolean isCapturing(Context context) { return BUSY.get(); }
 };

 static void setInCallState(boolean active) {
  IN_CALL.set(active);
 }

 static boolean isInCallActive(Context context) {
  if (IN_CALL.get() || GraceScreenCapturePlugin.isSessionActive()) return true;
  if (context == null) return false;
  AudioManager audio = context.getSystemService(AudioManager.class);
  if (audio == null) return false;
  int mode = audio.getMode();
  return mode == AudioManager.MODE_IN_CALL
   || mode == AudioManager.MODE_IN_COMMUNICATION
   || mode == AudioManager.MODE_RINGTONE;
 }

 private record Candidate(
  long versionCode,
  String versionName,
  String signerSha256,
  String apkUrl,
  String sha256,
  long sizeBytes,
  String manifestSha256
 ) {}

 private final ExecutorService executor = Executors.newSingleThreadExecutor(task -> {
  Thread thread = new Thread(task, "GraceUpdater");
  thread.setDaemon(true);
  return thread;
 });
 private final String bridgeId = UUID.randomUUID().toString();
 private final Object stateLock = new Object();
 private volatile boolean destroyed;
 private volatile boolean inFront;
 private String status = "up-to-date";
 private Candidate candidate;
 private Integer downloadProgressPercent;
 private String errorMessage;
 private String osStatus = "unavailable";
 private String osCurrentVersion;
 private String osTargetVersion;
 private String osErrorMessage;
 private volatile LauncherUpdateCoordinator coordinator;
 private volatile LauncherUpdateCoordinator.BridgeClient bridgeClient;

 static LauncherUpdateCoordinator configureAndSchedule(Context context) {
  LauncherUpdateCoordinator configured = ensureConfigured(context);
  if (configured != null) {
   try { LauncherUpdateScheduler.ensureScheduled(context); }
   catch (RuntimeException ignored) { }
  }
  return configured;
 }

 static LauncherUpdateCoordinator ensureConfigured(Context context) {
  LauncherUpdateCoordinator existing = LauncherUpdateCoordinator.getIfConfigured();
  if (existing != null) return existing;
  String manifestUrl = BuildConfig.GRACE_UPDATE_MANIFEST_URL == null ? "" : BuildConfig.GRACE_UPDATE_MANIFEST_URL.trim();
  if (manifestUrl.isEmpty()) return null;
  LauncherUpdateConfig.Builder builder = LauncherUpdateConfig.builder(manifestUrl)
   .allowedHosts(parseAllowedHosts(BuildConfig.GRACE_UPDATE_ALLOWED_HOSTS))
   .releaseSchema(RELEASE_SCHEMA)
   .indexSchema(INDEX_SCHEMA)
   .variant(VARIANT)
   .debugBuild(BuildConfig.DEBUG)
   .allowCleartextLoopbackInDebug(BuildConfig.DEBUG && BuildConfig.GRACE_UPDATE_ALLOW_LOOPBACK_HTTP)
   .currentVersionCode(installedVersionCode(context))
   .activityGuard(BUSY_GUARD);
  String pinned = resolveExpectedSigner(context);
  if (LauncherUpdateUtil.isSha256Hex(pinned)) builder.pinnedSignerSha256(pinned);
  return LauncherUpdateCoordinator.configure(context.getApplicationContext(), builder.build());
 }

 @Override public void load() {
  destroyed = false;
  refreshOsState(getContext(), false);
  coordinator = ensureConfigured(getContext());
  bridgeClient = new LauncherUpdateCoordinator.BridgeClient() {
   @Override public String bridgeId() { return bridgeId; }
   @Override public Activity activity() { return getActivity(); }
   @Override public boolean isDestroyed() { return destroyed; }
   @Override public boolean inFront() { return inFront; }
   @Override public boolean automaticUpdateReady() { return !BUSY.get() && !isInCallActive(getContext()); }
   @Override public void notifyListeners(String event, JSObject data) { onCoordinatorEvent(event, data); }
   @Override public void openInstallSourceSettings(PluginCall call, JSObject result) {
    launchInstallPermissionSettings(getContext(), getActivity());
    call.resolve(result);
   }
  };
  if (coordinator != null) coordinator.registerBridge(bridgeClient);
 }

 @Override protected void handleOnResume() {
  super.handleOnResume();
  inFront = true;
  Context context = getContext();
  if (context != null && LauncherSelfUpdateAuthority.selfUpdateAdmitted(context)) {
   synchronized (stateLock) {
    if ("permission-needed".equals(status) && candidate != null) {
     status = "ready-to-install";
     errorMessage = null;
    }
   }
  }
  LauncherUpdateCoordinator active = coordinator;
  LauncherUpdateCoordinator.BridgeClient client = bridgeClient;
  if (active != null && client != null) active.onBridgeResume(client);
  emitSnapshot();
 }

 @Override protected void handleOnPause() {
  inFront = false;
  super.handleOnPause();
 }

 @Override protected void handleOnDestroy() {
  destroyed = true;
  LauncherUpdateCoordinator active = coordinator;
  LauncherUpdateCoordinator.BridgeClient client = bridgeClient;
  bridgeClient = null;
  if (active != null && client != null) active.retireBridge(client);
  executor.shutdownNow();
  super.handleOnDestroy();
 }

 @PluginMethod public void getStatus(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Context unavailable");
   return;
  }
  refreshOsState(context, false);
  call.resolve(snapshot(context));
 }

 @PluginMethod public void setBusy(PluginCall call) {
  BUSY.set(Boolean.TRUE.equals(call.getBoolean("busy", false)));
  Boolean inCall = call.getBoolean("inCall");
  if (inCall != null) IN_CALL.set(inCall);
  call.resolve();
 }

 @PluginMethod public void setInCall(PluginCall call) {
  IN_CALL.set(Boolean.TRUE.equals(call.getBoolean("inCall", false)));
  call.resolve();
 }

 @PluginMethod public void openInstallPermissionSettings(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Context unavailable");
   return;
  }
  launchInstallPermissionSettings(context, getActivity());
  call.resolve();
 }

 @PluginMethod public void checkNow(PluginCall call) {
  Context context = getContext();
  if (context == null || destroyed || executor.isShutdown()) {
   call.reject("Updater is unavailable");
   return;
  }
  LauncherUpdateCoordinator active = coordinator != null ? coordinator : ensureConfigured(context);
  coordinator = active;
  if (active == null) {
   synchronized (stateLock) {
    status = "up-to-date";
    candidate = null;
    downloadProgressPercent = null;
    errorMessage = null;
   }
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  synchronized (stateLock) {
   status = "checking";
   errorMessage = null;
   downloadProgressPercent = null;
  }
  emitSnapshot();
  try {
   executor.execute(() -> {
    try {
     JSObject response = active.checkForUpdateHeadless();
     String manifestText = response.getString("manifest");
     String manifestSha256 = response.getString("manifestSha256");
     String expectedSigner = resolveExpectedSigner(context);
     long installedCode = installedVersionCode(context);
     Candidate found = parseCandidate(manifestText, manifestSha256, expectedSigner, installedCode, active.config());
     synchronized (stateLock) {
      if (found != null) {
       candidate = found;
       status = "ready-to-install";
       downloadProgressPercent = null;
       errorMessage = null;
      } else {
       candidate = null;
       status = "up-to-date";
       downloadProgressPercent = null;
       errorMessage = null;
      }
     }
    } catch (Exception failed) {
     synchronized (stateLock) {
      candidate = null;
      status = "failed";
      downloadProgressPercent = null;
      errorMessage = failed.getMessage() == null || failed.getMessage().isBlank() ? "Could not check for updates" : failed.getMessage();
     }
    }
    JSObject updated = snapshot(context);
    emitSnapshot(updated);
    call.resolve(updated);
   });
  } catch (RejectedExecutionException stopped) {
   synchronized (stateLock) {
    status = "failed";
    errorMessage = "Update check was interrupted";
   }
   call.reject("Updater is unavailable");
  }
 }

 @PluginMethod public void installNow(PluginCall call) {
  Context context = getContext();
  if (context == null || destroyed) {
   call.reject("Updater is unavailable");
   return;
  }
  if (BUSY.get() || isInCallActive(context)) {
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  Candidate selected;
  synchronized (stateLock) { selected = candidate; }
  String expectedSigner = resolveExpectedSigner(context);
  long installedCode = installedVersionCode(context);
  if (selected == null || selected.versionCode <= installedCode || !selected.signerSha256.equals(expectedSigner)) {
   synchronized (stateLock) {
    candidate = null;
    status = "up-to-date";
    errorMessage = null;
   }
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  if (!LauncherSelfUpdateAuthority.selfUpdateAdmitted(context)) {
   synchronized (stateLock) {
    status = "permission-needed";
    errorMessage = null;
   }
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  LauncherUpdateCoordinator active = coordinator != null ? coordinator : ensureConfigured(context);
  coordinator = active;
  LauncherUpdateCoordinator.BridgeClient client = bridgeClient;
  if (active == null || client == null) {
   synchronized (stateLock) {
    status = "failed";
    errorMessage = "Update service is unavailable";
   }
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  synchronized (stateLock) {
   status = "installing";
   errorMessage = null;
  }
  emitSnapshot();
  String authority = resolveAuthority(context);
  boolean automatic = Build.VERSION.SDK_INT >= 31
   && ("os-privileged".equals(authority)
    || "managed-device-owner".equals(authority)
    || (LauncherSelfUpdateAuthority.canRequestPackageInstalls(context)
     && LauncherSelfUpdateAuthority.hasUpdateWithoutUserAction(context)));
  JSObject payload = new JSObject()
   .put("apkUrl", selected.apkUrl)
   .put("sha256", selected.sha256)
   .put("sizeBytes", selected.sizeBytes)
   .put("versionCode", selected.versionCode)
   .put("automatic", automatic);
  if (selected.manifestSha256 != null) payload.put("manifestSha256", selected.manifestSha256);
  PluginCall delegated = new PluginCall(null, call.getPluginId(), call.getCallbackId(), "installUpdate", payload) {
   @Override public void resolve(JSObject data) {
    String resultStatus = data == null ? null : data.getString("status");
    synchronized (stateLock) {
     if ("permission-required".equals(resultStatus)) {
      status = "permission-needed";
      errorMessage = null;
     } else if (resultStatus != null && !resultStatus.isEmpty()) {
      status = "failed";
      errorMessage = "Update could not start (" + resultStatus + ")";
     }
    }
    JSObject updated = snapshot(context);
    emitSnapshot(updated);
    call.resolve(updated);
   }

   @Override public void resolve() {
    JSObject updated = snapshot(context);
    emitSnapshot(updated);
    call.resolve(updated);
   }

   @Override public void reject(String message, String code, Exception ignored, JSObject data) {
    synchronized (stateLock) {
     status = "failed";
     errorMessage = message == null || message.isBlank() ? "Update installation failed" : message;
    }
    JSObject updated = snapshot(context);
    emitSnapshot(updated);
    call.resolve(updated);
   }
  };
  active.installUpdate(client, delegated);
 }

 @PluginMethod public void checkOsUpdate(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Context unavailable");
   return;
  }
  if (!GraceImageCapability.isActive(context)) {
   refreshOsState(context, false);
   JSObject current = snapshot(context);
   emitSnapshot(current);
   call.resolve(current);
   return;
  }
  refreshOsState(context, true);
  JSObject updated = snapshot(context);
  emitSnapshot(updated);
  call.resolve(updated);
 }

 private void onCoordinatorEvent(String event, JSObject data) {
  LauncherUpdateCoordinator active = coordinator;
  LauncherUpdateCoordinator.BridgeClient client = bridgeClient;
  if (destroyed || active == null || client == null || data == null) return;
  if (active.config().readyEventName().equals(event)) {
   JSObject ack = new JSObject()
    .put("activationId", data.getString("activationId"))
    .put("bridgeId", data.getString("bridgeId"))
    .put("ready", !BUSY.get() && !isInCallActive(getContext()))
    .put("resumeEligible", true);
   active.activateUpdate(client, new PluginCall(null, "GraceUpdater", PluginCall.CALLBACK_ID_DANGLING, "activateUpdate", ack) {
    @Override public void resolve(JSObject ignored) {}
    @Override public void resolve() {}
    @Override public void reject(String message, String code, Exception ignored, JSObject ignoredData) {}
   });
  } else if (active.config().settledEventName().equals(event)) {
   String outcome = data.getString("outcome");
   synchronized (stateLock) {
    if ("installed".equals(outcome)) {
     status = "up-to-date";
     candidate = null;
     errorMessage = null;
    } else if ("failed".equals(outcome) || "canceled".equals(outcome)) {
     status = "failed";
     errorMessage = "canceled".equals(outcome) ? "Update was canceled" : "Update did not complete";
    }
   }
   emitSnapshot();
  }
 }

 private void refreshOsState(Context context, boolean openUpdaterUi) {
  if (!GraceImageCapability.isActive(context)) {
   synchronized (stateLock) {
    osStatus = "unavailable";
    osCurrentVersion = null;
    osTargetVersion = null;
    osErrorMessage = null;
   }
   return;
  }
  String currentVersion = Build.DISPLAY != null && !Build.DISPLAY.isBlank() ? Build.DISPLAY : Build.FINGERPRINT;
  PackageManager pm = context.getPackageManager();
  Intent updaterIntent = new Intent(SYSTEM_UPDATE_ACTION).setPackage(SYSTEM_UPDATER_PACKAGE);
  boolean installed;
  try {
   pm.getPackageInfo(SYSTEM_UPDATER_PACKAGE, 0);
   installed = true;
  } catch (PackageManager.NameNotFoundException | RuntimeException missing) {
   installed = false;
  }
  ResolveInfo activity = installed ? pm.resolveActivity(updaterIntent, 0) : null;
  if (openUpdaterUi && activity != null) {
   Activity host = getActivity();
   try {
    if (host != null && !host.isFinishing() && !host.isDestroyed()) {
     host.startActivity(updaterIntent);
    } else {
     context.startActivity(updaterIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
   } catch (RuntimeException ignored) { }
  }
  synchronized (stateLock) {
   osCurrentVersion = currentVersion;
   if (!installed) {
    osStatus = "failed";
    osErrorMessage = "System updater is not installed on this image";
   } else if (openUpdaterUi && activity == null) {
    osStatus = "failed";
    osErrorMessage = "System updates are not enabled on this image";
   } else {
    osStatus = "up-to-date";
    osErrorMessage = null;
   }
  }
 }

 private void emitSnapshot() {
  Context context = getContext();
  if (context == null || destroyed) return;
  emitSnapshot(snapshot(context));
 }

 private void emitSnapshot(JSObject current) {
  if (destroyed) return;
  notifyListeners("statusChanged", current);
 }

 private JSObject snapshot(Context context) {
  boolean osImage = GraceImageCapability.isActive(context);
  String authority = resolveAuthority(context);
  boolean installPermissionGranted = "os-privileged".equals(authority)
   || "managed-device-owner".equals(authority)
   || LauncherSelfUpdateAuthority.canRequestPackageInstalls(context);
  long versionCode = installedVersionCode(context);
  String versionName = installedVersionName(context);
  String expectedSigner = resolveExpectedSigner(context);
  JSObject out = new JSObject()
   .put("authority", authority)
   .put("osImage", osImage)
   .put("installPermissionGranted", installPermissionGranted)
   .put("installedVersionCode", versionCode)
   .put("installedVersionName", versionName)
   .put("expectedSignerSha256", expectedSigner);
  synchronized (stateLock) {
   out.put("status", status);
   if (candidate != null) {
    out.put("candidateVersionCode", candidate.versionCode);
    if (candidate.versionName != null && !candidate.versionName.isBlank()) {
     out.put("candidateVersionName", candidate.versionName);
    }
    out.put("candidateSignerSha256", candidate.signerSha256);
   }
   if (downloadProgressPercent != null) out.put("downloadProgressPercent", downloadProgressPercent);
   if (errorMessage != null) out.put("errorMessage", errorMessage);
   out.put("osStatus", osImage ? osStatus : "unavailable");
   if (osImage) {
    if (osCurrentVersion != null) out.put("osCurrentVersion", osCurrentVersion);
    if (osTargetVersion != null) out.put("osTargetVersion", osTargetVersion);
    if (osErrorMessage != null) out.put("osErrorMessage", osErrorMessage);
   }
  }
  return out;
 }

 private static Candidate parseCandidate(
  String manifestText,
  String manifestSha256,
  String expectedSigner,
  long installedCode,
  LauncherUpdateConfig config
 ) throws IOException {
  if (manifestText == null || manifestText.isBlank()) return null;
  Object raw;
  try {
   JSONTokener tokener = new JSONTokener(manifestText);
   raw = tokener.nextValue();
   if (!(raw instanceof JSONObject) || tokener.nextClean() != 0) throw new IOException("Malformed update manifest");
  } catch (Exception invalid) {
   throw new IOException("Malformed update manifest", invalid);
  }
  JSONObject document = (JSONObject) raw;
  JSONObject offer = selectOffer(document, expectedSigner);
  if (offer == null) return null;
  if (!VARIANT.equals(offer.optString("variant"))) return null;
  String signer = offer.optString("signerSha256", "").trim().toLowerCase(Locale.ROOT);
  if (!LauncherUpdateUtil.isSha256Hex(signer) || !signer.equals(expectedSigner)) return null;
  long versionCode = offer.optLong("versionCode", -1);
  if (versionCode <= installedCode || versionCode > 2_100_000_000L) return null;
  String versionName = offer.optString("versionName", "").trim();
  String apkUrl = offer.optString("apkUrl", "").trim();
  String sha256 = offer.optString("sha256", "").trim().toLowerCase(Locale.ROOT);
  long sizeBytes = offer.optLong("sizeBytes", -1);
  if (!LauncherUpdateUtil.isSha256Hex(sha256) || sizeBytes <= 0 || sizeBytes > LauncherUpdatePolicy.UPDATE_MAX_BYTES) {
   throw new IOException("Invalid update artifact metadata");
  }
  LauncherUpdatePolicy.requireUpdateUri(apkUrl, config.allowedHosts(), config.allowCleartextLoopbackInDebug());
  return new Candidate(versionCode, versionName, signer, apkUrl, sha256, sizeBytes, manifestSha256);
 }

 private static JSONObject selectOffer(JSONObject document, String expectedSigner) {
  String schema = document.optString("schema", "");
  if (RELEASE_SCHEMA.equals(schema)) return document;
  if (!INDEX_SCHEMA.equals(schema)) return null;
  JSONArray releases = document.optJSONArray("releases");
  if (releases != null) {
   for (int i = 0; i < releases.length(); i++) {
    JSONObject row = releases.optJSONObject(i);
    if (row != null && RELEASE_SCHEMA.equals(row.optString("schema"))
      && VARIANT.equals(row.optString("variant"))
      && expectedSigner.equals(row.optString("signerSha256", "").trim().toLowerCase(Locale.ROOT))) {
     return row;
    }
   }
   return null;
  }
  JSONObject variants = document.optJSONObject("variants");
  return variants == null ? null : variants.optJSONObject(VARIANT);
 }

 private static String resolveAuthority(Context context) {
  if (GraceImageCapability.isActive(context) && LauncherSelfUpdateAuthority.hasInstallSelfUpdates(context)) {
   return "os-privileged";
  }
  if (GraceDeviceOwner.manages(context)) return "managed-device-owner";
  return "standard-apk";
 }

 private static String resolveExpectedSigner(Context context) {
  String configured = BuildConfig.GRACE_UPDATE_SIGNER_SHA256 == null ? "" : BuildConfig.GRACE_UPDATE_SIGNER_SHA256.trim().toLowerCase(Locale.ROOT);
  if (LauncherUpdateUtil.isSha256Hex(configured)) return configured;
  try {
   String installed = LauncherUpdateCoordinator.appSigner(context);
   if (LauncherUpdateUtil.isSha256Hex(installed)) return installed;
  } catch (Exception ignored) { }
  return "grace-release-pin";
 }

 private static long installedVersionCode(Context context) {
  try {
   PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
   return Math.max(1L, info.getLongVersionCode());
  } catch (Exception unavailable) {
   return Math.max(1L, BuildConfig.VERSION_CODE);
  }
 }

 private static String installedVersionName(Context context) {
  try {
   PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
   if (info.versionName != null && !info.versionName.isBlank()) return info.versionName;
  } catch (Exception ignored) { }
  return BuildConfig.VERSION_NAME != null && !BuildConfig.VERSION_NAME.isBlank() ? BuildConfig.VERSION_NAME : "0.1.0";
 }

 private static List<String> parseAllowedHosts(String raw) {
  List<String> hosts = new ArrayList<>();
  if (raw == null || raw.isBlank()) return hosts;
  for (String entry : raw.split(",")) {
   String host = entry.trim().toLowerCase(Locale.ROOT);
   if (!host.isEmpty()) hosts.add(host);
  }
  return hosts;
 }

 private static void launchInstallPermissionSettings(Context context, Activity activity) {
  Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.getPackageName()));
  try {
   if (activity != null && !activity.isFinishing() && !activity.isDestroyed()) {
    activity.startActivity(intent);
   } else {
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
   }
  } catch (RuntimeException ignored) { }
 }
}
