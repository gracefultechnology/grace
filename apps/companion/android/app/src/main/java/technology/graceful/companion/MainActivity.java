package technology.graceful.companion;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GraceVoipPlugin.class);
        registerPlugin(GraceRtcPlugin.class);
        registerPlugin(GraceVaultPlugin.class);
        registerPlugin(GraceAlertsPlugin.class);
        registerPlugin(GraceScannerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
