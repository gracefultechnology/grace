// spec/app/shortcuts.md, "The Spotify tile asks only where Spotify's own app can open"; spec/app/shortcuts.md, "Only her own tap on that question opens the app, and Grace does nothing inside it"
package technology.graceful.grace;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import java.util.Map;
import java.util.Set;

final class GraceOfficialApps {
 record Published(String name, Set<String> signatures) {}

 private static final Map<String, Published> APPS = Map.of("spotify", new Published("com.spotify.music", Set.of(
  "6505b181933344f93893d586e399b94616183f04349cb572a9e81a3335e28ffd",
  "644d12f22fe5ad82a2bf0bec66e99e699eb0a41608919507c784f648009b9290",
  "3f6a8113086f25779b7316caec8b09c89a7efa56446ec1b8877d3c1cc98ff518"
 )));

 private GraceOfficialApps() {}

 static JSObject facts(Context context, String shortcut) {
  Published app = APPS.get(shortcut);
  boolean installed = app != null && context.getPackageManager().getLaunchIntentForPackage(app.name()) != null;
  return new JSObject()
   .put("installed", installed)
   .put("genuine", installed && genuine(context, app))
   .put("lockTaskActive", GraceDeviceOwner.pinned(context));
 }

 static boolean open(Activity activity, String shortcut) {
  Published app = APPS.get(shortcut);
  if (app == null || GraceDeviceOwner.pinned(activity) || !genuine(activity, app)) return false;
  Intent launch = activity.getPackageManager().getLaunchIntentForPackage(app.name());
  if (launch == null) return false;
  try {
   activity.startActivity(launch);
   return true;
  } catch (ActivityNotFoundException | SecurityException refused) {
   return false;
  }
 }

 private static boolean genuine(Context context, Published app) {
  for (String signature : app.signatures()) {
   if (context.getPackageManager().hasSigningCertificate(app.name(), bytes(signature), PackageManager.CERT_INPUT_SHA256)) return true;
  }
  return false;
 }

 private static byte[] bytes(String signature) {
  byte[] sha256 = new byte[signature.length() / 2];
  for (int at = 0; at < sha256.length; at++) sha256[at] = (byte) (Character.digit(signature.charAt(at * 2), 16) << 4 | Character.digit(signature.charAt(at * 2 + 1), 16));
  return sha256;
 }
}
