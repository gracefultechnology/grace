package technology.graceful.companion;

import android.content.Context;
import android.media.AudioManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "GraceVoip")
public class GraceVoipPlugin extends Plugin {
    private final Map<String, String> activeCalls = new ConcurrentHashMap<>();
    private final AtomicInteger rttSeq = new AtomicInteger(0);

    @PluginMethod
    public void startTrustedCall(PluginCall call) {
        String callId = call.getString("callId", "");
        String media = call.getString("media", "VideoCall");
        if (callId == null || callId.trim().isEmpty()) {
            call.reject("callId is required");
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            audio.setSpeakerphoneOn("VideoCall".equals(media));
        }
        activeCalls.put(callId, media);
        JSObject result = new JSObject();
        result.put("accepted", true);
        result.put("callId", callId);
        result.put("channel", "LiveKitBaaSfu");
        call.resolve(result);
    }

    @PluginMethod
    public void answerCall(PluginCall call) {
        String callId = call.getString("callId", "");
        if (callId == null || callId.trim().isEmpty()) {
            call.reject("callId is required");
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            audio.setSpeakerphoneOn(true);
        }
        activeCalls.put(callId, "VideoCall");
        JSObject result = new JSObject();
        result.put("accepted", true);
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
        result.put("delivered", activeCalls.containsKey(callId));
        result.put("seq", seq);
        call.resolve(result);
    }

    @PluginMethod
    public void endCall(PluginCall call) {
        String callId = call.getString("callId", "");
        if (callId != null) {
            activeCalls.remove(callId);
        }
        if (activeCalls.isEmpty()) {
            AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (audio != null) {
                audio.setMode(AudioManager.MODE_NORMAL);
                audio.setSpeakerphoneOn(false);
            }
        }
        JSObject result = new JSObject();
        result.put("ended", true);
        call.resolve(result);
    }
}
