package technology.graceful.grace;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

@SuppressWarnings("deprecation")
final class GraceWifiJoin {
 private static final long TIMEOUT_MS = 25_000L;
 private static final long POLL_MS = 1_000L;
 private static final long RADIO_MS = 10_000L;
 private static final long RADIO_POLL_MS = 250L;

 enum Security { OPEN, OWE, WPA2, WPA3 }

 private final Context context;
 private final WifiManager wifi;
 private final ConnectivityManager connectivity;
 private final Handler main = new Handler(Looper.getMainLooper());

 GraceWifiJoin(Context context) {
  this.context = context.getApplicationContext();
  this.wifi = this.context.getSystemService(WifiManager.class);
  this.connectivity = this.context.getSystemService(ConnectivityManager.class);
 }

 static Security security(String name) {
  if (name == null) return null;
  return switch (name) {
   case "open" -> Security.OPEN;
   case "owe" -> Security.OWE;
   case "wpa2" -> Security.WPA2;
   case "wpa3" -> Security.WPA3;
   default -> null;
  };
 }

 static boolean acceptsPassword(Security security, String password) {
  boolean shared = security == Security.WPA2 || security == Security.WPA3;
  if (!shared) return password == null;
  return password != null && password.length() >= 8 && password.length() <= 63;
 }

 // spec/app/network.md, "Only the current OS result can complete or challenge the join"
 static String unvalidatedStatus(boolean associated) {
  return associated ? "connected" : "notConnected";
 }

 void turnOn(PluginCall call) {
  if (!wifi.setWifiEnabled(true)) {
   call.reject("Android did not turn Wi-Fi on", "WIFI_REQUEST_FAILED");
   return;
  }
  long deadline = SystemClock.elapsedRealtime() + RADIO_MS;
  Runnable[] check = { null };
  check[0] = () -> {
   if (wifi.isWifiEnabled()) call.resolve();
   else if (SystemClock.elapsedRealtime() >= deadline) call.reject("Wi-Fi did not come on", "WIFI_REQUEST_FAILED");
   else main.postDelayed(check[0], RADIO_POLL_MS);
  };
  main.post(check[0]);
 }

 void join(String ssid, Security security, String password, PluginCall call) {
  forget(ssid);
  int id = wifi.addNetwork(configuration(ssid, security, password));
  if (id == -1) {
   call.reject("Android did not take the network", "WIFI_REQUEST_FAILED");
   return;
  }
  if (!wifi.enableNetwork(id, true)) {
   wifi.removeNetwork(id);
   call.reject("Android did not start the join", "WIFI_REQUEST_FAILED");
   return;
  }
  wifi.reconnect();
  await(ssid, id, password != null, status -> {
   if (!"connected".equals(status) && !"captivePortal".equals(status)) wifi.removeNetwork(id);
   call.resolve(new JSObject().put("status", status));
  });
 }

 void forget(String ssid) {
  String quoted = "\"" + ssid + "\"";
  List<WifiConfiguration> configured = wifi.getConfiguredNetworks();
  if (configured == null) return;
  for (WifiConfiguration saved : configured) {
   if (quoted.equals(saved.SSID)) wifi.removeNetwork(saved.networkId);
  }
 }

 private static WifiConfiguration configuration(String ssid, Security security, String password) {
  WifiConfiguration config = new WifiConfiguration();
  config.SSID = "\"" + ssid + "\"";
  if (password != null) config.preSharedKey = "\"" + password + "\"";
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
   config.setSecurityParams(switch (security) {
    case OPEN -> WifiConfiguration.SECURITY_TYPE_OPEN;
    case OWE -> WifiConfiguration.SECURITY_TYPE_OWE;
    case WPA2 -> WifiConfiguration.SECURITY_TYPE_PSK;
    case WPA3 -> WifiConfiguration.SECURITY_TYPE_SAE;
   });
  } else {
   config.allowedKeyManagement.set(switch (security) {
    case OPEN -> WifiConfiguration.KeyMgmt.NONE;
    case OWE -> WifiConfiguration.KeyMgmt.OWE;
    case WPA2 -> WifiConfiguration.KeyMgmt.WPA_PSK;
    case WPA3 -> WifiConfiguration.KeyMgmt.SAE;
   });
  }
  return config;
 }

 private void await(String ssid, int id, boolean shared, Consumer<String> settle) {
  String quoted = "\"" + ssid + "\"";
  boolean[] done = { false };
  ConnectivityManager.NetworkCallback[] watch = { null };
  Runnable[] poll = { null };
  BroadcastReceiver[] supplicant = { null };
  AtomicReference<Network> associated = new AtomicReference<>();
  Consumer<String> finish = status -> main.post(() -> {
   if (done[0]) return;
   done[0] = true;
   try { connectivity.unregisterNetworkCallback(watch[0]); } catch (IllegalArgumentException ignored) { }
   try { context.unregisterReceiver(supplicant[0]); } catch (IllegalArgumentException ignored) { }
   main.removeCallbacks(poll[0]);
   settle.accept(status);
  });
  watch[0] = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
   ? new ConnectivityManager.NetworkCallback(ConnectivityManager.NetworkCallback.FLAG_INCLUDE_LOCATION_INFO) {
     @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) { observe(network, capabilities, quoted, associated, finish); }
     @Override public void onLost(Network network) { associated.compareAndSet(network, null); }
    }
   : new ConnectivityManager.NetworkCallback() {
     @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) { observe(network, capabilities, quoted, associated, finish); }
     @Override public void onLost(Network network) { associated.compareAndSet(network, null); }
    };
  connectivity.registerNetworkCallback(new NetworkRequest.Builder()
   .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
   .build(), watch[0]);
  supplicant[0] = new BroadcastReceiver() {
   @Override public void onReceive(Context ignored, Intent intent) {
    if (shared && intent.getIntExtra(WifiManager.EXTRA_SUPPLICANT_ERROR, -1) == WifiManager.ERROR_AUTHENTICATING) finish.accept("wrongPassword");
   }
  };
  ContextCompat.registerReceiver(context, supplicant[0], new IntentFilter(WifiManager.SUPPLICANT_STATE_CHANGED_ACTION), null, main, ContextCompat.RECEIVER_NOT_EXPORTED);
  long deadline = SystemClock.elapsedRealtime() + TIMEOUT_MS;
  poll[0] = () -> {
   if (shared && rejectedPassword(id)) finish.accept("wrongPassword");
   else if (SystemClock.elapsedRealtime() >= deadline) finish.accept(unvalidatedStatus(associated.get() != null));
   else main.postDelayed(poll[0], POLL_MS);
  };
  main.postDelayed(poll[0], POLL_MS);
 }

 private void observe(Network network, NetworkCapabilities capabilities, String quoted, AtomicReference<Network> associated, Consumer<String> finish) {
  WifiInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && capabilities.getTransportInfo() instanceof WifiInfo shown
   ? shown : wifi.getConnectionInfo();
  if (info == null || !quoted.equals(info.getSSID())) return;
  associated.set(network);
  if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL)) finish.accept("captivePortal");
  else if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) finish.accept("connected");
 }

 private boolean rejectedPassword(int id) {
  List<WifiConfiguration> configured = wifi.getConfiguredNetworks();
  if (configured == null) return false;
  for (WifiConfiguration saved : configured) {
   if (saved.networkId == id) return saved.status == WifiConfiguration.Status.DISABLED;
  }
  return false;
 }
}
