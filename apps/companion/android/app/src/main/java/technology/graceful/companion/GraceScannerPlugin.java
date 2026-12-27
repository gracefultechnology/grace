package technology.graceful.companion;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.security.MessageDigest;

@CapacitorPlugin(name = "GraceScanner")
public class GraceScannerPlugin extends Plugin {
    @PluginMethod
    public void capturePhoto(PluginCall call) {
        String source = call.getString("source", "library");
        Intent intent = "camera".equals(source)
                ? new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                : new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
        startActivityForResult(call, intent, "handleCaptureResult");
    }

    @ActivityCallback
    private void handleCaptureResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Photo capture cancelled");
            return;
        }
        try {
            byte[] bytes = extractImageBytes(result.getData());
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(bytes);
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            JSObject out = new JSObject();
            out.put("photoHash", "sha256:" + hex);
            out.put("mimeType", "image/jpeg");
            out.put("label", "Captured photo");
            call.resolve(out);
        } catch (Exception ex) {
            call.reject("Failed to read captured photo", ex);
        }
    }

    private byte[] extractImageBytes(Intent data) throws Exception {
        Uri uri = data.getData();
        if (uri != null) {
            try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
                if (input != null) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int read;
                    while ((read = input.read(buf)) != -1) {
                        out.write(buf, 0, read);
                    }
                    return out.toByteArray();
                }
            }
        }
        Object extra = data.getExtras() != null ? data.getExtras().get("data") : null;
        if (extra instanceof Bitmap bitmap) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out);
            return out.toByteArray();
        }
        return new byte[0];
    }
}
