// spec/companion/index.md, "Story: Be in a call with Margaret from my phone"; spec/shared/calling.md, "Story: Answer a call"
package technology.graceful.companion;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    private ActivityResultLauncher<String[]> mediaPermissionLauncher;
    private PermissionRequest pendingMediaRequest;
    private String[] pendingMediaResources;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GraceVoipPlugin.class);
        registerPlugin(GraceRtcPlugin.class);
        registerPlugin(GraceVaultPlugin.class);
        registerPlugin(GraceAlertsPlugin.class);
        registerPlugin(GraceScannerPlugin.class);
        mediaPermissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            this::handleMediaPermissionResult
        );
        super.onCreate(savedInstanceState);
        installMediaClient(getBridge());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null) {
            setIntent(intent);
        }
    }

    @Override
    public void onDestroy() {
        clearPendingMediaRequest();
        super.onDestroy();
    }

    private void clearPendingMediaRequest() {
        if (pendingMediaRequest != null) {
            pendingMediaRequest.deny();
            pendingMediaRequest = null;
            pendingMediaResources = null;
        }
    }

    private void handleMediaPermissionResult(Map<String, Boolean> ignored) {
        PermissionRequest request = pendingMediaRequest;
        String[] resources = pendingMediaResources;
        pendingMediaRequest = null;
        pendingMediaResources = null;
        if (request == null || resources == null) {
            return;
        }
        if (hasRuntimePermissionsFor(resources)) {
            request.grant(resources);
        } else {
            request.deny();
        }
    }

    private boolean hasRuntimePermissionsFor(String[] resources) {
        for (String resource : resources) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }

    private static boolean isTrustedAppOrigin(Uri origin, Bridge bridge) {
        if (origin == null || !origin.isHierarchical() || origin.getUserInfo() != null) {
            return false;
        }
        String localUrl = bridge.getLocalUrl();
        if (localUrl == null || localUrl.isEmpty()) {
            return false;
        }
        Uri trusted = Uri.parse(localUrl);
        String originScheme = origin.getScheme();
        String trustedScheme = trusted.getScheme();
        String originHost = origin.getHost();
        String trustedHost = trusted.getHost();
        if (originScheme == null || trustedScheme == null || originHost == null || trustedHost == null) {
            return false;
        }
        return originScheme.equalsIgnoreCase(trustedScheme)
            && originHost.equalsIgnoreCase(trustedHost)
            && effectivePort(origin) == effectivePort(trusted);
    }

    private static int effectivePort(Uri uri) {
        int port = uri.getPort();
        if (port != -1) {
            return port;
        }
        String scheme = uri.getScheme();
        if ("https".equalsIgnoreCase(scheme)) {
            return 443;
        }
        if ("http".equalsIgnoreCase(scheme)) {
            return 80;
        }
        return -1;
    }

    private void installMediaClient(Bridge appBridge) {
        if (appBridge == null || appBridge.getWebView() == null) {
            return;
        }
        appBridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(appBridge) {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                handleMediaRequest(request, appBridge);
            }
        });
    }

    private void handleMediaRequest(PermissionRequest request, Bridge appBridge) {
        if (request == null || !isTrustedAppOrigin(request.getOrigin(), appBridge)) {
            if (request != null) {
                request.deny();
            }
            return;
        }
        String[] requested = request.getResources();
        if (requested == null) {
            request.deny();
            return;
        }
        List<String> allowed = new ArrayList<>();
        List<String> missingPermissions = new ArrayList<>();
        for (String resource : requested) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                    missingPermissions.add(Manifest.permission.CAMERA);
                }
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                    missingPermissions.add(Manifest.permission.RECORD_AUDIO);
                }
            }
        }
        if (allowed.isEmpty()) {
            request.deny();
            return;
        }
        String[] grantedResources = allowed.toArray(new String[0]);
        if (missingPermissions.isEmpty()) {
            request.grant(grantedResources);
            return;
        }
        clearPendingMediaRequest();
        pendingMediaRequest = request;
        pendingMediaResources = grantedResources;
        mediaPermissionLauncher.launch(missingPermissions.toArray(new String[0]));
    }
}
