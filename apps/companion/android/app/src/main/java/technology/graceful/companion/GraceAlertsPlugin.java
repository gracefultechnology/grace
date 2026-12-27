package technology.graceful.companion;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.tasks.Tasks;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(
        name = "GraceAlerts",
        permissions = {
                @Permission(strings = {Manifest.permission.POST_NOTIFICATIONS}, alias = "notifications")
        }
)
public class GraceAlertsPlugin extends Plugin {
    private static final String PREFS_NAME = "grace_companion_alerts";
    private static final String KEY_QUIET = "quiet_hours_active";
    private static final String KEY_DEVICE = "installation_id";
    private static volatile String latestPushToken;

    static void onNewPushToken(String token) {
        latestPushToken = token;
    }

    @PluginMethod
    public void setQuietHours(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_QUIET, active).apply();
        JSObject result = new JSObject();
        result.put("active", active);
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("prompt", true))
                && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
            return;
        }
        resolvePermissionStatus(call);
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        resolvePermissionStatus(call);
    }

    private static synchronized String installationId(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String value = prefs.getString(KEY_DEVICE, null);
        if (value == null || value.isEmpty()) {
            value = UUID.randomUUID().toString();
            prefs.edit().putString(KEY_DEVICE, value).apply();
        }
        return value;
    }

    private void resolvePermissionStatus(PluginCall call) {
        Context context = getContext().getApplicationContext();
        boolean granted = NotificationManagerCompat.from(context).areNotificationsEnabled();
        JSObject result = new JSObject();
        result.put("granted", granted);
        result.put("platform", "android");
        result.put("deviceId", installationId(context));
        if (granted) {
            try {
                if (FirebaseApp.initializeApp(context) != null) {
                    Tasks.withTimeout(FirebaseMessaging.getInstance().getToken(), 5, TimeUnit.SECONDS)
                            .addOnCompleteListener(task -> {
                                String token = task.isSuccessful() ? task.getResult() : null;
                                if (token != null && !token.trim().isEmpty()) result.put("pushToken", token);
                                call.resolve(result);
                            });
                    return;
                }
            } catch (RuntimeException unavailable) {
                call.resolve(result);
                return;
            }
        }
        call.resolve(result);
    }
}
