package technology.graceful.grace;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiInfo;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;
import ai.eliza.plugins.wifi.WiFiStateReader;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GraceDevice")
public class GraceDevicePlugin extends Plugin {
 private static final int MEDIA = AudioManager.STREAM_MUSIC;
 private GraceDeviceVoice voice;
 private static final String VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";
 private static final String MUTE_CHANGED = "android.media.STREAM_MUTE_CHANGED_ACTION";
 private static final String STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE";
 private final ExecutorService hardeningExecutor = Executors.newSingleThreadExecutor(task -> {
  Thread thread = new Thread(task, "GraceDeviceHardening");
  thread.setDaemon(true);
  return thread;
 });
 private AudioManager audio;
 private final BroadcastReceiver reports = new BroadcastReceiver() {
  @Override public void onReceive(Context context, Intent intent) {
   String action = intent.getAction();
   if (GraceDeviceOwner.LOCK_TASK_CHANGED.equals(action)) {
    getBridge().triggerWindowJSEvent("android-lock-task-changed");
   } else if (GraceDeviceOwner.ACTION_VAULT_AUTO_LOCKED.equals(action)) {
    notifyListeners("vaultAutoLocked", new JSObject().put("idleSeconds", intent.getLongExtra("idleSeconds", 180L)));
   } else if (GraceDeviceOwner.ACTION_AMBIENT_PRIVACY_BLANKED.equals(action)) {
    notifyListeners("ambientPrivacyBlanked", new JSObject().put("idleSeconds", intent.getLongExtra("idleSeconds", 300L)));
   } else if (GraceDeviceOwner.ACTION_REMOTE_LOCK_APPLIED.equals(action)) {
    notifyListeners("remoteLockApplied", new JSObject().put("reportedStolen", true));
   } else if (GraceDeviceOwner.ACTION_REMOTE_WIPE_COMPLETED.equals(action)) {
    notifyListeners("remoteWipeCompleted", new JSObject().put("wipePhase", "FullyWipedPhase"));
   } else if (VOLUME_CHANGED.equals(action) || MUTE_CHANGED.equals(action)) {
    if (intent.getIntExtra(STREAM_TYPE, MEDIA) == MEDIA) notifyListeners("volume", volume());
   } else notifyListeners("screen", new JSObject().put("on", Intent.ACTION_SCREEN_ON.equals(action)));
  }
 };

 @Override public void load() {
  audio = getContext().getSystemService(AudioManager.class);
  IntentFilter changes = new IntentFilter(Intent.ACTION_SCREEN_ON);
  changes.addAction(Intent.ACTION_SCREEN_OFF);
  changes.addAction(VOLUME_CHANGED);
  changes.addAction(MUTE_CHANGED);
  changes.addAction(GraceDeviceOwner.LOCK_TASK_CHANGED);
  changes.addAction(GraceDeviceOwner.ACTION_VAULT_AUTO_LOCKED);
  changes.addAction(GraceDeviceOwner.ACTION_AMBIENT_PRIVACY_BLANKED);
  changes.addAction(GraceDeviceOwner.ACTION_REMOTE_LOCK_APPLIED);
  changes.addAction(GraceDeviceOwner.ACTION_REMOTE_WIPE_COMPLETED);
  ContextCompat.registerReceiver(getContext(), reports, changes, ContextCompat.RECEIVER_NOT_EXPORTED);
  voice = new GraceDeviceVoice(getContext(), new GraceDeviceVoice.Events() {
   @Override public void heard(String words) { notifyListeners("heard", new JSObject().put("text", words)); }
   @Override public void sentence(int index) { notifyListeners("sentence", new JSObject().put("index", index)); }
   @Override public void capturing(boolean on) { notifyListeners("capturing", new JSObject().put("on", on)); }
   @Override public void spelled(int count, String kind) { notifyListeners("spelled", new JSObject().put("count", count).put("kind", kind)); }
   @Override public void level(float level) { notifyListeners("level", new JSObject().put("level", level)); }
   @Override public void partial(String words) { notifyListeners("partial", new JSObject().put("text", words)); }
  });
 }

 @PluginMethod public void voiceStatus(PluginCall call) { voice.status(call); }
 @PluginMethod public void speak(PluginCall call) { voice.speak(call); }
 @PluginMethod public void stopSpeaking(PluginCall call) { voice.stop(call); }
 @PluginMethod public void listen(PluginCall call) { voice.listen(call); }
 @PluginMethod public void stopListening(PluginCall call) { voice.stopListening(call); }
 @PluginMethod public void noteTap(PluginCall call) {
  String label = call.getString("label", "");
  android.util.Log.i("GraceVoice", "tap \"" + (label.length() > 60 ? label.substring(0, 60) : label) + "\"");
  call.resolve();
 }
 @PluginMethod public void clearSpelled(PluginCall call) { voice.clearSpelled(call); }

 @Override protected void handleOnDestroy() {
  getContext().unregisterReceiver(reports);
  voice.destroy();
  hardeningExecutor.shutdownNow();
  super.handleOnDestroy();
 }

 void stepVolume(boolean up) {
  audio.adjustStreamVolume(MEDIA, up ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER, 0);
 }

 // spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
 @PluginMethod public void setPowerDemand(PluginCall call) {
  Boolean agent = call.getBoolean("agent");
  Boolean idle = call.getBoolean("idle");
  if (agent == null || idle == null || (agent && idle)) {
   call.reject("Invalid power demand", "invalid-demand");
   return;
  }
  getBridge().executeOnMainThread(() -> {
   if (!(getActivity() instanceof MainActivity activity) || activity.isDestroyed()) {
    call.reject("Device unavailable", "device_unavailable");
    return;
   }
   activity.setPowerDemand(agent, idle);
   call.resolve();
  });
 }

 @PluginMethod public void getDevice(PluginCall call) {
  getBridge().executeOnMainThread(() -> {
   if (!(getActivity() instanceof MainActivity activity)) {
    call.reject("Device unavailable", "device_unavailable");
    return;
   }
   call.resolve(GraceDeviceEdition.facts(activity)
    .put("volume", volume())
    .put("brightness", brightness(activity))
    .put("lockTaskActive", GraceDeviceOwner.pinned(activity))
    .put("battery", battery())
    .put("screenOn", getContext().getSystemService(PowerManager.class).isInteractive())
    .put("idleSeconds", GraceDeviceOwner.idleSeconds())
    .put("vaultAutoLocked", GraceDeviceOwner.isVaultAutoLocked())
    .put("ambientPrivacyBlanked", GraceDeviceOwner.isAmbientPrivacyBlanked())
    .put("mtlsProvisioned", GraceEnclaveRequest.hasMtlsClientCertificate()));
  });
 }

 // spec/platform/deviceHardening.md, "Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic"
 @PluginMethod public void getAttestationReport(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Device unavailable", "device_unavailable");
   return;
  }
  String nonce = call.getString("nonce");
  Long cloudProjectNumber = call.getLong("cloudProjectNumber");
  hardeningExecutor.execute(() -> {
   try {
    call.resolve(GraceAttestation.buildReport(context.getApplicationContext(), nonce, cloudProjectNumber));
   } catch (Exception failed) {
    call.reject("Attestation unavailable", "attestation_unavailable");
   }
  });
 }

 @PluginMethod public void reportAttestationResult(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Device unavailable", "device_unavailable");
   return;
  }
  boolean verified = Boolean.TRUE.equals(call.getBoolean("verified", false));
  String kind = call.getString("attestation", "AttestFailed");
  boolean avbOk = Boolean.TRUE.equals(call.getBoolean("avbOk", false));
  GraceAttestation.applyAttestationResult(context.getApplicationContext(), verified, kind, avbOk);
  call.resolve(new JSObject()
   .put("vaultAllowed", GraceAttestation.isVaultAllowed(context))
   .put("remoteControlAllowed", GraceAttestation.isRemoteControlAllowed(context)));
 }

 // spec/platform/deviceHardening.md, "Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe"
 @PluginMethod public void recordUserActivity(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Device unavailable", "device_unavailable");
   return;
  }
  if (GraceDeviceOwner.isWipedOrStolenLocked(context)) {
   call.reject("Device is locked", "device_locked");
   return;
  }
  GraceDeviceOwner.recordUserActivity(context);
  call.resolve(new JSObject()
   .put("idleSeconds", GraceDeviceOwner.idleSeconds())
   .put("ambientPrivacyBlanked", GraceDeviceOwner.isAmbientPrivacyBlanked()));
 }

 @PluginMethod public void applyRemoteLock(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Device unavailable", "device_unavailable");
   return;
  }
  long offlineDays = call.getLong("offlineDays", 0L);
  GraceDeviceOwner.remoteLockStolenDevice(context, Math.max(0L, offlineDays));
  call.resolve(new JSObject()
   .put("reportedStolen", true)
   .put("offlineDays", GraceDeviceOwner.offlineDays(context)));
 }

 @PluginMethod public void performRemoteWipe(PluginCall call) {
  Context context = getContext();
  if (context == null) {
   call.reject("Device unavailable", "device_unavailable");
   return;
  }
  boolean factoryReset = Boolean.TRUE.equals(call.getBoolean("factoryReset", false));
  hardeningExecutor.execute(() -> {
   boolean wiped = GraceDeviceOwner.performKeystoreFirstRemoteWipe(context.getApplicationContext(), factoryReset);
   if (wiped) {
    call.resolve(new JSObject()
     .put("keystoreDestroyed", true)
     .put("localFilesErased", GraceDeviceOwner.localFilesErased(context))
     .put("wipePhase", GraceDeviceOwner.wipePhase(context)));
   } else {
    call.reject("Keystore destruction failed before local wipe", "wipe_failed");
   }
  });
 }

 // spec/app/shortcuts.md, "The Spotify tile asks only where Spotify's own app can open"
 @PluginMethod public void officialApp(PluginCall call) {
  call.resolve(GraceOfficialApps.facts(getContext(), call.getString("app", "")));
 }

 // spec/app/shortcuts.md, "Only her own tap on that question opens the app, and Grace does nothing inside it"
 @PluginMethod public void openOfficialApp(PluginCall call) {
  getBridge().executeOnMainThread(() -> {
   if (getActivity() instanceof MainActivity activity && !activity.isDestroyed() && activity.hasWindowFocus()
     && GraceOfficialApps.open(activity, call.getString("app", ""))) call.resolve();
   else call.reject("The app did not open", "app_unavailable");
  });
 }

 @SuppressWarnings("deprecation")
 @PluginMethod public void getWifiSignIn(PluginCall call) {
  ConnectivityManager connectivity = getContext().getSystemService(ConnectivityManager.class);
  MainActivity activity = getActivity() instanceof MainActivity host ? host : null;
  boolean hasIdentity = activity != null
   && getContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
   && getContext().getSystemService(LocationManager.class).isLocationEnabled();
  boolean required = false;
  boolean validated = false;
  JSArray access = new JSArray();
  for (Network network : connectivity.getAllNetworks()) {
   NetworkCapabilities capabilities = connectivity.getNetworkCapabilities(network);
   if (capabilities == null || !capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
     || capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
   if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL)) {
    required = true;
    continue;
   }
   if (!capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) continue;
   validated = true;
   if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || activity == null || !hasIdentity) continue;
   WifiInfo info = activity.validatedWifi(network);
   if (info == null) continue;
   String ssid = WiFiStateReader.Companion.disclosedSsid(info.getSSID());
   String bssid = info.getBSSID();
   int security = info.getCurrentSecurityType();
   if (ssid == null || bssid == null || security == WifiInfo.SECURITY_TYPE_UNKNOWN) continue;
   boolean secured = security != WifiInfo.SECURITY_TYPE_OPEN && security != WifiInfo.SECURITY_TYPE_OWE;
   access.put(new JSObject().put("ssid", ssid).put("bssid", bssid).put("secured", secured));
  }
  JSObject status = new JSObject().put("required", required).put("validated", validated);
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) status.put("access", access);
  call.resolve(status);
 }

 @PluginMethod public void turnOnWifi(PluginCall call) {
  if (!GraceDeviceOwner.manages(getContext())) call.reject("Grace does not manage this tablet", "NOT_MANAGED");
  else getBridge().executeOnMainThread(() -> new GraceWifiJoin(getContext()).turnOn(call));
 }

 @PluginMethod public void joinWifi(PluginCall call) {
  String ssid = call.getString("ssid");
  GraceWifiJoin.Security security = GraceWifiJoin.security(call.getString("security"));
  String password = Boolean.TRUE.equals(call.getBoolean("spoken", false)) ? voice.heldSpelled() : call.getString("password");
  call.getData().remove("password");
  if (!GraceDeviceOwner.manages(getContext())) {
   call.reject("Grace does not manage this tablet", "NOT_MANAGED");
  } else if (ssid == null || ssid.isEmpty() || security == null || !GraceWifiJoin.acceptsPassword(security, password)) {
   call.reject("The network or its password is not one Android can join", "INVALID_ARGUMENT");
  } else {
   getBridge().executeOnMainThread(() -> new GraceWifiJoin(getContext()).join(ssid, security, password, call));
  }
 }

 @PluginMethod public void forgetWifi(PluginCall call) {
  String ssid = call.getString("ssid");
  if (!GraceDeviceOwner.manages(getContext())) {
   call.reject("Grace does not manage this tablet", "NOT_MANAGED");
  } else if (ssid == null || ssid.isEmpty()) {
   call.reject("No network to forget", "INVALID_ARGUMENT");
  } else {
   getBridge().executeOnMainThread(() -> {
    new GraceWifiJoin(getContext()).forget(ssid);
    call.resolve();
   });
  }
 }

 @PluginMethod public void setVolume(PluginCall call) {
  Integer step = call.getInt("step");
  if (step == null || step < audio.getStreamMinVolume(MEDIA) || step > audio.getStreamMaxVolume(MEDIA)) {
   call.reject("The volume step is outside the device's steps", "invalid-step");
   return;
  }
  audio.setStreamVolume(MEDIA, step, 0);
  Boolean muted = call.getBoolean("muted");
  if (muted != null && audio.isStreamMute(MEDIA) != muted) {
   audio.adjustStreamVolume(MEDIA, muted ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
  }
  call.resolve(volume());
 }

 @PluginMethod public void setBrightness(PluginCall call) {
  Integer percent = call.getInt("percent");
  Integer night = call.getInt("night", percent);
  if (percent == null || percent < 0 || percent > 100 || night < 0 || night > 100) {
   call.reject("The brightness is outside 0 to 100 percent", "invalid-percent");
   return;
  }
  getBridge().executeOnMainThread(() -> {
   if (!(getActivity() instanceof MainActivity activity)) {
    call.reject("Device unavailable", "device_unavailable");
    return;
   }
   activity.chooseBrightness(percent / 100f, night / 100f);
   call.resolve(brightness(activity));
  });
 }

 private JSObject volume() {
  return new JSObject().put("step", audio.getStreamVolume(MEDIA)).put("min", audio.getStreamMinVolume(MEDIA)).put("max", audio.getStreamMaxVolume(MEDIA)).put("muted", audio.isStreamMute(MEDIA));
 }

 private JSObject brightness(MainActivity activity) {
  float level = activity.chosenBrightness();
  return level < 0 ? new JSObject() : new JSObject().put("percent", Math.round(level * 100));
 }

 private JSObject battery() {
  BatteryManager battery = getContext().getSystemService(BatteryManager.class);
  GracePower power = GracePower.get(getContext());
  int percent = power.percent();
  JSObject facts = new JSObject().put("charging", battery.isCharging()).put("saving", power.saving());
  return percent < 0 ? facts : facts.put("percent", percent);
 }
}
