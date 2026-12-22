package technology.graceful.companion;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class GraceFirebaseMessagingService extends FirebaseMessagingService {
    private static final String PREFS_ALERTS = "grace_companion_alerts";
    private static final String KEY_QUIET = "quiet_hours_active";
    private static final String KEY_FCM_TOKEN = "fcm_push_token";
    private static final String CHANNEL_ALERTS = "grace_companion_alerts";

    @Override
    public void onNewToken(String token) {
        super.onNewToken(token);
        if (token == null || token.trim().isEmpty()) {
            return;
        }
        SharedPreferences prefs = getApplicationContext().getSharedPreferences(PREFS_ALERTS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_FCM_TOKEN, token).apply();
        GraceAlertsPlugin.onNewPushToken(token);
    }

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        if (remoteMessage == null) {
            return;
        }
        Map<String, String> data = remoteMessage.getData();
        String category = data != null ? data.get("category") : null;

        if ("incoming_call".equals(category) || "voip_call".equals(category)) {
            String callId = data.get("callId");
            if (callId == null || callId.trim().isEmpty()) {
                callId = "fcm-" + System.currentTimeMillis();
            }
            String media = data.get("media");
            if (media == null || media.trim().isEmpty()) {
                media = "VideoCall";
            }
            GraceVoipPlugin.reportIncomingCallFromPush(getApplicationContext(), callId, media);
            return;
        }

        boolean bypassesQuietHours = "problem_at_home".equals(category)
                || "her_ask".equals(category)
                || "missed_call".equals(category);

        SharedPreferences prefs = getApplicationContext().getSharedPreferences(PREFS_ALERTS, Context.MODE_PRIVATE);
        boolean quietHours = prefs.getBoolean(KEY_QUIET, false);
        if (quietHours && !bypassesQuietHours) {
            return;
        }

        postOpaqueAlertNotification(category);
    }

    private void postOpaqueAlertNotification(String category) {
        Context context = getApplicationContext();
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ALERTS,
                    "Grace Companion Alerts",
                    NotificationManager.IMPORTANCE_HIGH
            );
            manager.createNotificationChannel(channel);
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (category != null) {
            launchIntent.putExtra("grace_alert_category", category);
        }
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pendingIntent = PendingIntent.getActivity(context, 1002, launchIntent, pendingFlags);

        // Zero-PHI lock-screen copy: never echo raw message payloads on lock screen.
        String body;
        if ("problem_at_home".equals(category)) {
            body = "There is an urgent home check-in waiting in Grace Companion.";
        } else if ("her_ask".equals(category)) {
            body = "You have a family request waiting in Grace Companion.";
        } else if ("missed_call".equals(category)) {
            body = "You have a missed family call in Grace Companion.";
        } else {
            body = "Open Grace Companion to view a family update.";
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ALERTS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Grace Companion")
                .setContentText(body)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setContentIntent(pendingIntent);

        manager.notify(2002, builder.build());
    }
}
