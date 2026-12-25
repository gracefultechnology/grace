package technology.graceful.companion;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telecom.TelecomManager;
import android.telecom.VideoProfile;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "GraceVoip")
public class GraceVoipPlugin extends Plugin {
    private static final String CHANNEL_INCOMING_CALLS = "grace_incoming_calls";
    private static final int INCOMING_CALL_NOTIFICATION_ID = 2001;

    private static volatile WeakReference<GraceVoipPlugin> activePluginRef = new WeakReference<>(null);
    private static final Map<String, String> ACTIVE_CALLS = new ConcurrentHashMap<>();
    private static final Set<String> MUTED_CALLS = ConcurrentHashMap.newKeySet();
    private static final Set<String> CAMERA_DISABLED_CALLS = ConcurrentHashMap.newKeySet();
    private final AtomicInteger rttSeq = new AtomicInteger(0);

    @Override
    public void load() {
        activePluginRef = new WeakReference<>(this);
        GraceConnectionService.registerPhoneAccountIfPossible(getContext());
    }

    static void onTelecomCallStarted(String callId, boolean isVideo) {
        ACTIVE_CALLS.put(callId, isVideo ? "VideoCall" : "VoiceOnly");
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        payload.put("media", isVideo ? "VideoCall" : "VoiceOnly");
        emitStaticEvent("voipCallStarted", payload);
    }

    static void onTelecomCallAnswered(String callId) {
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        emitStaticEvent("voipCallAnswered", payload);
    }

    static void onTelecomCallEnded(String callId) {
        ACTIVE_CALLS.remove(callId);
        MUTED_CALLS.remove(callId);
        CAMERA_DISABLED_CALLS.remove(callId);
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        emitStaticEvent("voipCallEnded", payload);
    }

    static void onTelecomMicChanged(String callId, boolean on) {
        if (on) {
            MUTED_CALLS.remove(callId);
        } else {
            MUTED_CALLS.add(callId);
        }
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        payload.put("on", on);
        emitStaticEvent("voipMicChanged", payload);
    }

    public static void reportIncomingCallFromPush(Context context, String callId, String media) {
        reportIncomingCallInternal(context, callId, "Grace Family Call", media);
    }

    private static void emitStaticEvent(String eventName, JSObject payload) {
        GraceVoipPlugin instance = activePluginRef.get();
        if (instance != null) {
            instance.notifyListeners(eventName, payload);
        }
    }

    private static boolean reportIncomingCallInternal(Context context, String callId, String callerName, String media) {
        boolean isVideo = !"VoiceOnly".equals(media);
        ACTIVE_CALLS.put(callId, isVideo ? "VideoCall" : "VoiceOnly");

        boolean registeredTelecom = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            GraceConnectionService.registerPhoneAccountIfPossible(context);
            TelecomManager telecom = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
            if (telecom != null) {
                try {
                    Bundle extras = new Bundle();
                    extras.putString(GraceConnectionService.EXTRA_CALL_ID, callId);
                    extras.putBoolean(GraceConnectionService.EXTRA_IS_VIDEO, isVideo);
                    extras.putString(GraceConnectionService.EXTRA_CALLER_NAME, callerName);
                    extras.putInt(
                            TelecomManager.EXTRA_INCOMING_VIDEO_STATE,
                            isVideo ? VideoProfile.STATE_BIDIRECTIONAL : VideoProfile.STATE_AUDIO_ONLY
                    );
                    telecom.addNewIncomingCall(GraceConnectionService.getPhoneAccountHandle(context), extras);
                    registeredTelecom = true;
                } catch (SecurityException | IllegalArgumentException ignored) {
                    registeredTelecom = false;
                }
            }
        }

        postIncomingCallNotification(context, callId, callerName, isVideo);

        JSObject payload = new JSObject();
        payload.put("callId", callId);
        payload.put("media", isVideo ? "VideoCall" : "VoiceOnly");
        payload.put("telecom", registeredTelecom);
        emitStaticEvent("voipIncomingCall", payload);
        return true;
    }

    private static void postIncomingCallNotification(Context context, String callId, String callerName, boolean isVideo) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_INCOMING_CALLS,
                    "Incoming Family Calls",
                    NotificationManager.IMPORTANCE_HIGH
            );
            manager.createNotificationChannel(channel);
        }

        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(GraceConnectionService.EXTRA_CALL_ID, callId);
        intent.putExtra(GraceConnectionService.EXTRA_IS_VIDEO, isVideo);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent fullScreenIntent = PendingIntent.getActivity(context, 1001, intent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_INCOMING_CALLS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(callerName)
                .setContentText(isVideo ? "Incoming family video call" : "Incoming family voice call")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOngoing(true)
                .setFullScreenIntent(fullScreenIntent, true)
                .setContentIntent(fullScreenIntent);

        manager.notify(INCOMING_CALL_NOTIFICATION_ID, builder.build());
    }

    private void clearIncomingCallNotification() {
        NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(INCOMING_CALL_NOTIFICATION_ID);
        }
    }

    private void configureAudioForCall(boolean speakerOn) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            audio.setSpeakerphoneOn(speakerOn);
        }
    }

    private void restoreAudioIfIdle() {
        if (!ACTIVE_CALLS.isEmpty()) {
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            audio.setMicrophoneMute(false);
            audio.setSpeakerphoneOn(false);
            audio.setMode(AudioManager.MODE_NORMAL);
        }
    }

    @PluginMethod
    public void startTrustedCall(PluginCall call) {
        String callId = call.getString("callId", "");
        String media = call.getString("media", "VideoCall");
        if (callId == null || callId.trim().isEmpty()) {
            call.reject("callId is required");
            return;
        }
        boolean isVideo = "VideoCall".equals(media);
        configureAudioForCall(isVideo);
        ACTIVE_CALLS.put(callId, media);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.MANAGE_OWN_CALLS)
                    == PackageManager.PERMISSION_GRANTED) {
            GraceConnectionService.registerPhoneAccountIfPossible(getContext());
            TelecomManager telecom = (TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
            if (telecom != null) {
                try {
                    Bundle extras = new Bundle();
                    extras.putParcelable(
                            TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE,
                            GraceConnectionService.getPhoneAccountHandle(getContext())
                    );
                    Bundle callExtras = new Bundle();
                    callExtras.putString(GraceConnectionService.EXTRA_CALL_ID, callId);
                    callExtras.putBoolean(GraceConnectionService.EXTRA_IS_VIDEO, isVideo);
                    callExtras.putString(GraceConnectionService.EXTRA_CALLER_NAME, "Grace Family Call");
                    extras.putBundle(TelecomManager.EXTRA_OUTGOING_CALL_EXTRAS, callExtras);
                    extras.putInt(
                            TelecomManager.EXTRA_START_CALL_WITH_VIDEO_STATE,
                            isVideo ? VideoProfile.STATE_BIDIRECTIONAL : VideoProfile.STATE_AUDIO_ONLY
                    );
                    telecom.placeCall(Uri.fromParts("grace", callId, null), extras);
                } catch (SecurityException | IllegalArgumentException ignored) {
                    // Fall back to direct audio-mode call management when Telecom is restricted.
                }
            }
        }

        JSObject result = new JSObject();
        result.put("accepted", true);
        result.put("callId", callId);
        result.put("channel", "LiveKitBaaSfu");
        call.resolve(result);
    }

    @PluginMethod
    public void reportIncomingCall(PluginCall call) {
        String callId = call.getString("callId", "");
        if (callId == null || callId.trim().isEmpty()) {
            call.reject("callId is required");
            return;
        }
        String media = call.getString("media", "VideoCall");
        String callerName = call.getString("callerName", "Grace Family Call");
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "Grace Family Call";
        }
        boolean reported = reportIncomingCallInternal(getContext().getApplicationContext(), callId, callerName, media);
        JSObject result = new JSObject();
        result.put("reported", reported);
        result.put("callId", callId);
        call.resolve(result);
    }

    @PluginMethod
    public void answerCall(PluginCall call) {
        String callId = call.getString("callId", "");
        if (callId == null || callId.trim().isEmpty()) {
            call.reject("callId is required");
            return;
        }
        String media = ACTIVE_CALLS.getOrDefault(callId, "VideoCall");
        ACTIVE_CALLS.put(callId, media);
        GraceConnectionService.GraceConnection connection = GraceConnectionService.findConnection(callId);
        if (connection != null) {
            connection.markActive();
        }
        clearIncomingCallNotification();
        configureAudioForCall("VideoCall".equals(media));

        JSObject result = new JSObject();
        result.put("accepted", true);
        result.put("callId", callId);
        call.resolve(result);
    }

    @PluginMethod
    public void setMic(PluginCall call) {
        String callId = call.getString("callId", "");
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        if (on) {
            MUTED_CALLS.remove(callId);
        } else {
            MUTED_CALLS.add(callId);
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            audio.setMicrophoneMute(!on);
        }
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        payload.put("on", on);
        notifyListeners("voipMicChanged", payload);

        JSObject result = new JSObject();
        result.put("on", on);
        result.put("callId", callId);
        call.resolve(result);
    }

    @PluginMethod
    public void setCamera(PluginCall call) {
        String callId = call.getString("callId", "");
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        if (on) {
            CAMERA_DISABLED_CALLS.remove(callId);
        } else {
            CAMERA_DISABLED_CALLS.add(callId);
        }
        if (ACTIVE_CALLS.containsKey(callId)) {
            configureAudioForCall(on);
        }
        JSObject payload = new JSObject();
        payload.put("callId", callId);
        payload.put("on", on);
        notifyListeners("voipCameraChanged", payload);

        JSObject result = new JSObject();
        result.put("on", on);
        result.put("callId", callId);
        call.resolve(result);
    }

    @PluginMethod
    public void sendRttMessage(PluginCall call) {
        String callId = call.getString("callId", "");
        String text = call.getString("text", "");
        if (callId == null || callId.trim().isEmpty() || text == null || text.trim().isEmpty()) {
            call.reject("callId and text are required");
            return;
        }
        int seq = rttSeq.incrementAndGet();
        JSObject result = new JSObject();
        result.put("delivered", ACTIVE_CALLS.containsKey(callId));
        result.put("seq", seq);
        call.resolve(result);
    }

    @PluginMethod
    public void endCall(PluginCall call) {
        String callId = call.getString("callId", "");
        if (callId != null && !callId.isEmpty()) {
            ACTIVE_CALLS.remove(callId);
            MUTED_CALLS.remove(callId);
            CAMERA_DISABLED_CALLS.remove(callId);
            GraceConnectionService.endConnection(callId);
        }
        clearIncomingCallNotification();
        restoreAudioIfIdle();

        JSObject result = new JSObject();
        result.put("ended", true);
        call.resolve(result);
    }
}
