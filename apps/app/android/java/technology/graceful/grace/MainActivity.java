package technology.graceful.grace;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.Display;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.annotation.RequiresApi;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import ai.eliza.plugins.agent.embedded.EmbeddedAgentPlugin;
import ai.eliza.plugins.browsersurface.ElizaBridgeActivity;
import ai.eliza.plugins.browsersurface.ElizaSurfaceManagerPlugin;
import ai.eliza.plugins.wifi.WiFiPlugin;
import ai.eliza.plugins.passwords.PasswordsPlugin;

public class MainActivity extends ElizaBridgeActivity {
 private static final String HARDWARE_BACK = "window.dispatchEvent(new Event('hardware-back',{cancelable:true}))";
 private static final String LAUNCHER_HOME = "window.dispatchEvent(new Event('launcher-home'))";
 private static final long KILL_CHORD_HOLD_MS = 1000L;
 private static final int MEDIA_PERMISSION_REQUEST_CODE = 4201;

 private enum VolumeGesture { NONE, TAP, HOLD, CHORD, KILLED }

 private final NetworkChange defaultNetwork = new NetworkChange();
 private final Handler mainHandler = new Handler(Looper.getMainLooper());
 private final Runnable sleepDisplay = this::sleepIfIdle;
 private boolean agentRequested;
 private boolean idle;
 private boolean resumed;
 private boolean touching;
 private boolean dueWake;
 private boolean dimmed;
 private float chosenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
 private float nightBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
 private volatile WifiNetworkChange wifiNetwork;
 private boolean hostTransparent;
 private int imeOver = -1;
 private PermissionRequest pendingMediaRequest;
 private boolean volumeUpPressed;
 private boolean volumeDownPressed;
 private VolumeGesture volumeGesture = VolumeGesture.NONE;
 private int volumeBeforeGesture;
 private Integer filePickerRequest;
 private final Runnable fireHardwareKillChord = () -> {
  if (!volumeUpPressed || !volumeDownPressed || volumeGesture != VolumeGesture.CHORD) return;
  volumeGesture = VolumeGesture.KILLED;
  PrivateViewPlugin privacy = privateView();
  if (privacy != null) privacy.emitHardwareKillSwitch();
 };

 private void clearVolumeChord() {
  volumeUpPressed = false;
  volumeDownPressed = false;
  volumeGesture = VolumeGesture.NONE;
  mainHandler.removeCallbacks(fireHardwareKillChord);
 }

 private class NetworkChange extends ConnectivityManager.NetworkCallback {
  private final ConcurrentHashMap<Network, String> states = new ConcurrentHashMap<>();

  NetworkChange() {}
  @RequiresApi(Build.VERSION_CODES.S)
  NetworkChange(int flags) { super(flags); }

  void clear() { states.clear(); }

  String stateOf(NetworkCapabilities capabilities) {
   boolean validated = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
   boolean captive = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL);
   boolean internet = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
   return validated + "|" + captive + "|" + internet;
  }

  @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
   String next = stateOf(capabilities);
   if (next.equals(states.put(network, next))) return;
   var bridge = getBridge();
   if (bridge != null) bridge.triggerWindowJSEvent("android-network-changed");
  }

  @Override public void onLost(Network network) {
   states.remove(network);
   var bridge = getBridge();
   if (bridge != null) bridge.triggerWindowJSEvent("android-network-changed");
  }
 }

 private final class WifiNetworkChange extends NetworkChange {
  private final ConcurrentHashMap<Network, WifiInfo> validated = new ConcurrentHashMap<>();

  WifiNetworkChange() {}
  @RequiresApi(Build.VERSION_CODES.S)
  WifiNetworkChange(int flags) { super(flags); }

  @Override void clear() {
   super.clear();
   validated.clear();
  }

  @Override String stateOf(NetworkCapabilities capabilities) {
   String base = super.stateOf(capabilities);
   if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
     && capabilities.getTransportInfo() instanceof WifiInfo info) {
    return base + "|" + info.getSSID() + "|" + info.getBSSID();
   }
   return base;
  }

  @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
   if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
     && capabilities.getTransportInfo() instanceof WifiInfo info) validated.put(network, info);
   else validated.remove(network);
   super.onCapabilitiesChanged(network, capabilities);
  }

  @Override public void onLost(Network network) {
   validated.remove(network);
   super.onLost(network);
  }
 }

 void setHostTransparent(boolean transparent) {
  if (hostTransparent == transparent) return;
  hostTransparent = transparent;
  getBridge().getWebView().setBackgroundColor(transparent ? Color.TRANSPARENT : ContextCompat.getColor(this, R.color.paper));
 }

 WifiInfo validatedWifi(Network network) {
  WifiNetworkChange watcher = wifiNetwork;
  return watcher == null ? null : watcher.validated.get(network);
 }

 @Override public void onCreate(Bundle state) {
  Intent launch = getIntent();
  Uri accountCallback = accountCallback(launch);
  String attachmentTicket = ManagedAttachmentImport.ticket(launch);
  Uri mailReturn = GraceMicrosoftMail.returned(launch);
  if (ManagedAttachmentImport.targets(launch) || GraceMicrosoftMail.targets(launch)) setIntent(new Intent(Intent.ACTION_MAIN));
  else if (accountCallback != null) setIntent(new Intent(launch).setData(null));
  GraceDeviceOwner.apply(this);
  registerPlugin(EmbeddedAgentPlugin.class);
  registerPlugin(GraceAccount.class);
  registerPlugin(GraceFiles.class);
  registerPlugin(ElizaSurfaceManagerPlugin.class);
  registerPlugin(PasswordsPlugin.class);
  registerPlugin(PrivateViewPlugin.class);
  registerPlugin(GraceDevicePlugin.class);
  registerPlugin(GraceWakePlugin.class);
  registerPlugin(WiFiPlugin.class);
  registerPlugin(GraceRecordStorePlugin.class);
  registerPlugin(GraceRemindersPlugin.class);
  registerPlugin(GraceUpdaterPlugin.class);
  registerPlugin(GraceScreenCapturePlugin.class);
  super.onCreate(state);
  if (state == null) beginDueWake(launch);
  GraceUpdaterPlugin.configureAndSchedule(this);
  preferSixtyHertz();
  findViewById(android.R.id.content).setBackgroundResource(R.color.paper);
  var bridge = getBridge();
  var webView = bridge.getWebView();
  webView.setBackgroundColor(ContextCompat.getColor(this, R.color.paper));
  webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
  webView.setWebChromeClient(new BridgeWebChromeClient(bridge) {
   @Override public void onPermissionRequest(PermissionRequest request) {
    if (!isTrustedAppOrigin(bridge, request.getOrigin())) {
     super.onPermissionRequest(request);
     return;
    }
    List<String> captureResources = filterMediaCaptureResources(request.getResources());
    if (captureResources.isEmpty()) {
     super.onPermissionRequest(request);
     return;
    }
    runOnUiThread(() -> handleMediaPermissionRequest(request, captureResources));
   }
  });
  ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, insets) -> {
   int edges = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
   Insets bars = insets.getInsets(edges);
   view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
   int over = Math.max(0, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom - bars.bottom);
   if (over != imeOver) {
    imeOver = over;
    float css = over / getResources().getDisplayMetrics().density;
    getBridge().getWebView().evaluateJavascript("document.documentElement.dataset.ime='" + css + "';dispatchEvent(new Event('graceime'))", null);
   }
   return new WindowInsetsCompat.Builder(insets).setInsets(edges | WindowInsetsCompat.Type.ime(), Insets.NONE).build();
  });
  getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
   @Override public void handleOnBackPressed() {
    if (isRendererGone()) return;
    getBridge().getWebView().evaluateJavascript(HARDWARE_BACK, answer -> {
     if (isRendererGone() || isFinishing() || "false".equals(answer)) return;
     getBridge().getWebView().evaluateJavascript(LAUNCHER_HOME, null);
    });
   }
  });
  acceptAccountCallback(accountCallback);
  acceptAttachmentImport(attachmentTicket);
  if (mailReturn != null) GraceMicrosoftMail.accept(mailReturn, getApplicationContext());
 }

 private static boolean isTrustedAppOrigin(Bridge bridge, Uri origin) {
  if (bridge == null || origin == null) return false;
  String serverUrl = bridge.getServerUrl();
  if (serverUrl == null || serverUrl.isEmpty()) return false;
  Uri trusted = Uri.parse(serverUrl);
  return Objects.equals(trusted.getScheme(), origin.getScheme())
    && Objects.equals(trusted.getHost(), origin.getHost())
    && trusted.getPort() == origin.getPort();
 }

 private static List<String> filterMediaCaptureResources(String[] resources) {
  List<String> filtered = new ArrayList<>();
  if (resources == null) return filtered;
  for (String resource : resources) {
   if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
     || PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
    filtered.add(resource);
   }
  }
  return filtered;
 }

 private void handleMediaPermissionRequest(PermissionRequest request, List<String> captureResources) {
  List<String> missingAndroidPermissions = new ArrayList<>();
  for (String resource : captureResources) {
   String androidPermission = PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
     ? Manifest.permission.CAMERA
     : Manifest.permission.RECORD_AUDIO;
   if (ContextCompat.checkSelfPermission(this, androidPermission) != PackageManager.PERMISSION_GRANTED) {
    missingAndroidPermissions.add(androidPermission);
   }
  }
  if (missingAndroidPermissions.isEmpty()) {
   request.grant(captureResources.toArray(new String[0]));
   return;
  }
  if (pendingMediaRequest != null) pendingMediaRequest.deny();
  pendingMediaRequest = request;
  ActivityCompat.requestPermissions(this, missingAndroidPermissions.toArray(new String[0]), MEDIA_PERMISSION_REQUEST_CODE);
 }

 @Override public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
  super.onRequestPermissionsResult(requestCode, permissions, grantResults);
  if (requestCode != MEDIA_PERMISSION_REQUEST_CODE || pendingMediaRequest == null) return;
  PermissionRequest request = pendingMediaRequest;
  pendingMediaRequest = null;
  List<String> granted = new ArrayList<>();
  for (String resource : filterMediaCaptureResources(request.getResources())) {
   String androidPermission = PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
     ? Manifest.permission.CAMERA
     : Manifest.permission.RECORD_AUDIO;
   if (ContextCompat.checkSelfPermission(this, androidPermission) == PackageManager.PERMISSION_GRANTED) {
    granted.add(resource);
   }
  }
  if (granted.isEmpty()) request.deny();
  else request.grant(granted.toArray(new String[0]));
 }

 @Override public void onStart() {
  super.onStart();
  ConnectivityManager connectivity = getSystemService(ConnectivityManager.class);
  connectivity.registerDefaultNetworkCallback(defaultNetwork);
  wifiNetwork = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
   ? new WifiNetworkChange(ConnectivityManager.NetworkCallback.FLAG_INCLUDE_LOCATION_INFO) : new WifiNetworkChange();
  connectivity.registerNetworkCallback(new NetworkRequest.Builder()
   .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
   .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
   .build(), wifiNetwork);
  GracePower.get(this).start(this);
  ManagedCalendarReminders.reconcile(this);
 }

 private PrivateViewPlugin privateView() {
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GracePrivateView");
  return handle != null && handle.getInstance() instanceof PrivateViewPlugin privacy ? privacy : null;
 }

 private void filePickerShown(Integer request) {
  filePickerRequest = request;
  PrivateViewPlugin privacy = privateView();
  if (privacy != null) privacy.filePickerShown(request != null);
 }

 // spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
 private void graceInFront(boolean inFront) {
  PrivateViewPlugin privacy = privateView();
  if (privacy != null) privacy.graceInFront(inFront);
 }

 // spec/shared/calling.md, "A protected screen hides itself from viewers and refuses every remote tap and point"
 @Override public void startActivityForResult(@NonNull Intent intent, int requestCode, Bundle options) {
  boolean picker = Intent.ACTION_OPEN_DOCUMENT.equals(intent.getAction());
  if (picker) filePickerShown(requestCode);
  try { super.startActivityForResult(intent, requestCode, options); }
  catch (RuntimeException failed) {
   if (picker) filePickerShown(null);
   throw failed;
  }
 }

 @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
  if (filePickerRequest != null && filePickerRequest == requestCode) filePickerShown(null);
  super.onActivityResult(requestCode, resultCode, data);
 }

 @Override public void onResume() {
  super.onResume();
  graceInFront(true);
  GraceDeviceOwner.pin(this);
  GraceDeviceOwner.checkDeadManLock(this);
  GraceDeviceOwner.recordUserActivity(this);
  resumed = true;
  scheduleSleep();
 }

 @Override public void onPause() {
  graceInFront(false);
  resumed = false;
  touching = false;
  mainHandler.removeCallbacks(sleepDisplay);
  super.onPause();
 }

 // spec/app/notices.md, "A due reminder is a sheet of its own, one at a time, that wakes the screen"; spec/app/wake.md, "A due reminder, a ringing call or the car at the door wakes the sleeping screen, dimmed at night for a reminder"
 private void beginDueWake(Intent launch) {
  if (launch == null || !launch.getBooleanExtra(GraceDueWake.DUE, false)) return;
  dueWake = true;
  setTurnScreenOn(true);
  dimmed = GraceDueWake.atNight(LocalTime.now());
  showBrightness();
 }

 private void endDueWake() {
  if (!dueWake) return;
  dueWake = false;
  setTurnScreenOn(false);
  dimmed = false;
  showBrightness();
 }

 void chooseBrightness(float chosen, float night) {
  chosenBrightness = chosen;
  nightBrightness = night;
  showBrightness();
 }

 float chosenBrightness() { return chosenBrightness; }

 private void showBrightness() {
  WindowManager.LayoutParams attributes = getWindow().getAttributes();
  attributes.screenBrightness = GraceDueWake.shownBrightness(chosenBrightness, nightBrightness, dimmed);
  getWindow().setAttributes(attributes);
 }

 @Override public void onStop() {
  endDueWake();
  GracePower.get(this).stop(this);
  clearVolumeChord();
  ConnectivityManager connectivity = getSystemService(ConnectivityManager.class);
  WifiNetworkChange wifi = wifiNetwork;
  wifiNetwork = null;
  if (wifi != null) {
   try { connectivity.unregisterNetworkCallback(wifi); } catch (IllegalArgumentException ignored) { }
   wifi.clear();
  }
  try { connectivity.unregisterNetworkCallback(defaultNetwork); } catch (IllegalArgumentException ignored) { }
  defaultNetwork.clear();
  super.onStop();
 }

 // spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
 boolean agentRequested() { return agentRequested; }

 void setPowerDemand(boolean agent, boolean allowSleep) {
  boolean opened = agent && !agentRequested;
  agentRequested = agent;
  idle = allowSleep;
  GracePower.get(this).demand(this, opened);
  scheduleSleep();
 }

 void batteryChanged() {
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GraceWake");
  if (handle != null && handle.getInstance() instanceof GraceWakePlugin wake) wake.batteryChanged();
  scheduleSleep();
 }

 private boolean maySleep() {
  return idle && !agentRequested && resumed && !touching && hasWindowFocus() && !isFinishing()
   && GracePower.get(this).saving() && getSystemService(PowerManager.class).isInteractive();
 }

 private void scheduleSleep() {
  mainHandler.removeCallbacks(sleepDisplay);
  if (!maySleep()) return;
  mainHandler.postDelayed(sleepDisplay, BuildConfig.LOW_BATTERY_IDLE_MS);
 }

 private void sleepIfIdle() {
  if (!maySleep()) return;
  AudioManager audio = getSystemService(AudioManager.class);
  if (audio.isMusicActive() || audio.getMode() != AudioManager.MODE_NORMAL) scheduleSleep();
  else GraceDeviceOwner.sleepDisplay(this);
 }

 // spec/platform/deviceHardening.md, "Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe"
 @Override public void onUserInteraction() {
  super.onUserInteraction();
  GraceDeviceOwner.recordUserActivity(this);
  endDueWake();
  scheduleSleep();
 }

 @Override public boolean dispatchTouchEvent(MotionEvent event) {
  switch (event.getActionMasked()) {
   case MotionEvent.ACTION_DOWN -> { touching = true; mainHandler.removeCallbacks(sleepDisplay); }
   case MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { touching = false; scheduleSleep(); }
  }
  return super.dispatchTouchEvent(event);
 }

 private void preferSixtyHertz() {
  Display display = ContextCompat.getDisplayOrDefault(this);
  Display.Mode current = display.getMode();
  int chosen = 0;
  for (Display.Mode mode : display.getSupportedModes()) {
   if (mode.getPhysicalWidth() == current.getPhysicalWidth() && mode.getPhysicalHeight() == current.getPhysicalHeight() && Math.abs(mode.getRefreshRate() - 60f) <= 1f) { chosen = mode.getModeId(); break; }
  }
  WindowManager.LayoutParams attributes = getWindow().getAttributes();
  if (attributes.preferredDisplayModeId == chosen) return;
  attributes.preferredDisplayModeId = chosen;
  getWindow().setAttributes(attributes);
 }

 @Override public void onWindowFocusChanged(boolean hasFocus) {
  super.onWindowFocusChanged(hasFocus);
  scheduleSleep();
  if (!hasFocus) {
   clearVolumeChord();
   return;
  }
  ManagedCalendarReminders.open(this);
  WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
  bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
  bars.hide(WindowInsetsCompat.Type.systemBars());
 }

 private void stepVolume(int key) {
  var bridge = getBridge();
  var handle = bridge == null ? null : bridge.getPlugin("GraceDevice");
  if (handle != null && handle.getInstance() instanceof GraceDevicePlugin device) device.stepVolume(key == KeyEvent.KEYCODE_VOLUME_UP);
 }

 @Override public boolean dispatchKeyEvent(KeyEvent event) {
  int key = event.getKeyCode();
  if (key != KeyEvent.KEYCODE_VOLUME_UP && key != KeyEvent.KEYCODE_VOLUME_DOWN) return super.dispatchKeyEvent(event);
  onUserInteraction();
  int action = event.getAction();
  if (action == KeyEvent.ACTION_DOWN) {
   if (key == KeyEvent.KEYCODE_VOLUME_UP) volumeUpPressed = true;
   else volumeDownPressed = true;
   boolean first = event.getRepeatCount() == 0;
   AudioManager audio = getSystemService(AudioManager.class);
   if (volumeUpPressed && volumeDownPressed) {
    if (first && volumeGesture != VolumeGesture.KILLED) {
     if (volumeGesture == VolumeGesture.HOLD) audio.setStreamVolume(AudioManager.STREAM_MUSIC, volumeBeforeGesture, 0);
     volumeGesture = VolumeGesture.CHORD;
     mainHandler.removeCallbacks(fireHardwareKillChord);
     mainHandler.postDelayed(fireHardwareKillChord, KILL_CHORD_HOLD_MS);
    }
   } else if (first && volumeGesture == VolumeGesture.NONE) {
    volumeGesture = VolumeGesture.TAP;
    volumeBeforeGesture = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
   } else if (!first && (volumeGesture == VolumeGesture.TAP || volumeGesture == VolumeGesture.HOLD)) {
    volumeGesture = VolumeGesture.HOLD;
    stepVolume(key);
   }
  } else if (action == KeyEvent.ACTION_UP) {
   if (key == KeyEvent.KEYCODE_VOLUME_UP) volumeUpPressed = false;
   else volumeDownPressed = false;
   mainHandler.removeCallbacks(fireHardwareKillChord);
   if (volumeGesture == VolumeGesture.TAP && !event.isCanceled()) stepVolume(key);
   if (!volumeUpPressed && !volumeDownPressed) volumeGesture = VolumeGesture.NONE;
  }
  return true;
 }

 @Override public void onConfigurationChanged(Configuration config) { super.onConfigurationChanged(config); preferSixtyHertz(); }

 private Uri accountCallback(Intent intent) {
  if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
  Uri data = intent.getData();
  return GraceAccount.handles(this, data) ? data : null;
 }

 private void acceptAccountCallback(Uri data) {
  if (data == null || getBridge() == null) return;
  var handle = getBridge().getPlugin("GraceAccount");
  if (handle != null && handle.getInstance() instanceof GraceAccount account) account.acceptCallback(data);
 }

 private void acceptAttachmentImport(String ticket) {
  if (ticket == null || getBridge() == null) return;
  var handle = getBridge().getPlugin("GraceFiles");
  if (handle != null && handle.getInstance() instanceof GraceFiles files) files.offerManagedImport(ticket);
 }

 @Override public void onNewIntent(Intent intent) {
  if (ManagedAttachmentImport.targets(intent)) {
   super.onNewIntent(new Intent(Intent.ACTION_MAIN));
   acceptAttachmentImport(ManagedAttachmentImport.ticket(intent));
   return;
  }
  if (GraceMicrosoftMail.targets(intent)) {
   super.onNewIntent(new Intent(Intent.ACTION_MAIN));
   Uri mailReturn = GraceMicrosoftMail.returned(intent);
   if (mailReturn != null) GraceMicrosoftMail.accept(mailReturn, getApplicationContext());
   return;
  }
  Uri accountCallback = accountCallback(intent);
  super.onNewIntent(accountCallback == null ? intent : new Intent(intent).setData(null));
  beginDueWake(intent);
  acceptAccountCallback(accountCallback);
  if (!isRendererGone() && intent.hasCategory(Intent.CATEGORY_HOME)) getBridge().getWebView().evaluateJavascript(LAUNCHER_HOME, null);
 }
}
