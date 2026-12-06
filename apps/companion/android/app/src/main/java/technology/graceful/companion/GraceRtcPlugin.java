package technology.graceful.companion;

import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "GraceRtc")
public class GraceRtcPlugin extends Plugin {
    private final AtomicReference<String> activeSessionId = new AtomicReference<>(null);

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject result = new JSObject();
        result.put("viewerOnly", true);
        result.put("dataChannelClient", true);
        call.resolve(result);
    }

    @PluginMethod
    public void openViewerSession(PluginCall call) {
        String mode = call.getString("mode", "ViewOnly");
        if (!"ViewOnly".equals(mode) && !"CoPilotPointer".equals(mode) && !"ActiveTakeover".equals(mode)) {
            call.reject("Unsupported viewer mode");
            return;
        }
        String sessionId = "rtc-" + UUID.randomUUID();
        activeSessionId.set(sessionId);
        JSObject result = new JSObject();
        result.put("sessionId", sessionId);
        result.put("viewerOnly", true);
        call.resolve(result);
    }

    @PluginMethod
    public void stopViewerSession(PluginCall call) {
        long startMs = SystemClock.elapsedRealtime();
        activeSessionId.set(null);
        long teardownMs = Math.max(1L, SystemClock.elapsedRealtime() - startMs);
        JSObject result = new JSObject();
        result.put("stopped", true);
        result.put("teardownMs", teardownMs);
        call.resolve(result);
    }
}
