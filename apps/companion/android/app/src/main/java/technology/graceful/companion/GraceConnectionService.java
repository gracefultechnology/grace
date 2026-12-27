package technology.graceful.companion;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.telecom.CallAudioState;
import android.telecom.Connection;
import android.telecom.ConnectionRequest;
import android.telecom.ConnectionService;
import android.telecom.DisconnectCause;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telecom.VideoProfile;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class GraceConnectionService extends ConnectionService {
    public static final String PHONE_ACCOUNT_ID = "grace_companion_voip";
    public static final String EXTRA_CALL_ID = "grace_call_id";
    public static final String EXTRA_IS_VIDEO = "grace_is_video";
    public static final String EXTRA_CALLER_NAME = "grace_caller_name";

    private static final Map<String, GraceConnection> CONNECTIONS = new ConcurrentHashMap<>();

    public static PhoneAccountHandle getPhoneAccountHandle(Context context) {
        ComponentName componentName = new ComponentName(context.getApplicationContext(), GraceConnectionService.class);
        return new PhoneAccountHandle(componentName, PHONE_ACCOUNT_ID);
    }

    public static boolean registerPhoneAccountIfPossible(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return false;
        }
        TelecomManager telecom = (TelecomManager) context.getSystemService(Context.TELECOM_SERVICE);
        if (telecom == null) {
            return false;
        }
        try {
            PhoneAccountHandle handle = getPhoneAccountHandle(context);
            PhoneAccount account = PhoneAccount.builder(handle, "Grace Companion")
                    .setCapabilities(
                            PhoneAccount.CAPABILITY_SELF_MANAGED
                                    | PhoneAccount.CAPABILITY_SUPPORTS_VIDEO_CALLING
                    )
                    .addSupportedUriScheme("grace")
                    .build();
            telecom.registerPhoneAccount(account);
            return true;
        } catch (SecurityException | IllegalArgumentException ex) {
            return false;
        }
    }

    public static GraceConnection findConnection(String callId) {
        return callId == null ? null : CONNECTIONS.get(callId);
    }

    public static void endConnection(String callId) {
        if (callId == null) {
            return;
        }
        GraceConnection connection = CONNECTIONS.remove(callId);
        if (connection != null) {
            connection.endLocally();
        }
    }

    @Override
    public Connection onCreateOutgoingConnection(
            PhoneAccountHandle connectionManagerPhoneAccount,
            ConnectionRequest request
    ) {
        GraceConnection connection = buildConnection(request, false);
        connection.setDialing();
        connection.setActive();
        GraceVoipPlugin.onTelecomCallStarted(connection.getCallId(), connection.isVideoCall());
        return connection;
    }

    @Override
    public void onCreateOutgoingConnectionFailed(
            PhoneAccountHandle connectionManagerPhoneAccount,
            ConnectionRequest request
    ) {
        String callId = extractCallId(request);
        if (callId != null) {
            CONNECTIONS.remove(callId);
        }
    }

    @Override
    public Connection onCreateIncomingConnection(
            PhoneAccountHandle connectionManagerPhoneAccount,
            ConnectionRequest request
    ) {
        GraceConnection connection = buildConnection(request, true);
        connection.setRinging();
        return connection;
    }

    @Override
    public void onCreateIncomingConnectionFailed(
            PhoneAccountHandle connectionManagerPhoneAccount,
            ConnectionRequest request
    ) {
        String callId = extractCallId(request);
        if (callId != null) {
            CONNECTIONS.remove(callId);
        }
    }

    private static String extractCallId(ConnectionRequest request) {
        if (request == null) {
            return null;
        }
        Bundle extras = request.getExtras();
        if (extras != null) {
            String fromExtra = extras.getString(EXTRA_CALL_ID);
            if (fromExtra != null && !fromExtra.trim().isEmpty()) {
                return fromExtra;
            }
        }
        Uri address = request.getAddress();
        return address != null ? address.getSchemeSpecificPart() : null;
    }

    private GraceConnection buildConnection(ConnectionRequest request, boolean incoming) {
        Bundle extras = request != null ? request.getExtras() : null;
        String callId = extractCallId(request);
        if (callId == null || callId.trim().isEmpty()) {
            callId = "call-" + System.currentTimeMillis();
        }
        boolean isVideo = extras == null || extras.getBoolean(EXTRA_IS_VIDEO, true);
        String callerName = extras != null ? extras.getString(EXTRA_CALLER_NAME, "Grace Family Call") : "Grace Family Call";

        GraceConnection connection = new GraceConnection(callId, isVideo);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            connection.setConnectionProperties(Connection.PROPERTY_SELF_MANAGED);
        }
        connection.setConnectionCapabilities(
                Connection.CAPABILITY_MUTE | Connection.CAPABILITY_SUPPORT_HOLD | Connection.CAPABILITY_HOLD
        );
        connection.setAudioModeIsVoip(true);
        connection.setAddress(Uri.fromParts("grace", callId, null), TelecomManager.PRESENTATION_ALLOWED);
        connection.setCallerDisplayName(callerName, TelecomManager.PRESENTATION_ALLOWED);
        connection.setVideoState(isVideo ? VideoProfile.STATE_BIDIRECTIONAL : VideoProfile.STATE_AUDIO_ONLY);
        if (incoming) {
            connection.setInitializing();
        }
        CONNECTIONS.put(callId, connection);
        return connection;
    }

    public static final class GraceConnection extends Connection {
        private final String callId;
        private final boolean videoCall;

        GraceConnection(String callId, boolean videoCall) {
            this.callId = callId;
            this.videoCall = videoCall;
        }

        public String getCallId() {
            return callId;
        }

        public boolean isVideoCall() {
            return videoCall;
        }

        public void markActive() {
            setActive();
        }

        public void endLocally() {
            setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
            destroy();
        }

        @Override
        public void onAnswer() {
            setActive();
            GraceVoipPlugin.onTelecomCallAnswered(callId);
        }

        @Override
        public void onAnswer(int videoState) {
            setVideoState(videoState);
            setActive();
            GraceVoipPlugin.onTelecomCallAnswered(callId);
        }

        @Override
        public void onReject() {
            CONNECTIONS.remove(callId);
            setDisconnected(new DisconnectCause(DisconnectCause.REJECTED));
            destroy();
            GraceVoipPlugin.onTelecomCallEnded(callId);
        }

        @Override
        public void onDisconnect() {
            CONNECTIONS.remove(callId);
            setDisconnected(new DisconnectCause(DisconnectCause.LOCAL));
            destroy();
            GraceVoipPlugin.onTelecomCallEnded(callId);
        }

        @Override
        public void onAbort() {
            CONNECTIONS.remove(callId);
            setDisconnected(new DisconnectCause(DisconnectCause.CANCELED));
            destroy();
            GraceVoipPlugin.onTelecomCallEnded(callId);
        }

        @Override
        public void onHold() {
            setOnHold();
        }

        @Override
        public void onUnhold() {
            setActive();
        }

        @Override
        public void onCallAudioStateChanged(CallAudioState state) {
            if (state != null) {
                GraceVoipPlugin.onTelecomMicChanged(callId, !state.isMuted());
            }
        }
    }
}
