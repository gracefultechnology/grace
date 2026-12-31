package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import android.content.Context;
import android.content.ContextWrapper;
import android.net.Uri;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

public final class GraceTabletSignInInstrumentedTest {
 private static final String WEB = "https://app.example.test";
 private static final String CLOUD = "https://api.example.test";
 private static final String RETURN = "/android/auth/callback";
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 @Rule public final TemporaryFolder files = new TemporaryFolder(target.getCacheDir());

 private CloudDeviceAccount account() {
  Context context = new ContextWrapper(target) {
   @Override public File getNoBackupFilesDir() { return files.getRoot(); }
   @Override public Context getApplicationContext() { return this; }
  };
  return new CloudDeviceAccount(context, WEB, CLOUD, RETURN);
 }

 @Test public void theSheetOpensTheCloudsGoogleSignInWithOnlyTheTabletsOwnRequest() throws Exception {
  Uri request = account().begin();
  Uri start = GraceSignInStart.onCloud(request, CLOUD);
  assertEquals(CLOUD + "/api/auth/google/start", start.getScheme() + "://" + start.getAuthority() + start.getPath());
  assertEquals(java.util.Set.of("device_challenge", "device_state"), start.getQueryParameterNames());
  assertEquals(request.getQueryParameter("device_challenge"), start.getQueryParameter("device_challenge"));
  assertEquals(request.getQueryParameter("device_state"), start.getQueryParameter("device_state"));
 }

 @Test public void theTabletRefusesAReturnThatIsNotItsOwn() throws Exception {
  CloudDeviceAccount account = account();
  String state = account.begin().getQueryParameter("device_state");
  String code = "c".repeat(43), foreign = "f".repeat(43);
  assertFalse(account.exchange(Uri.parse(WEB + RETURN + "?code=" + code + "&state=" + foreign)));
  assertFalse(account.exchange(Uri.parse("https://elsewhere.example.test" + RETURN + "?code=" + code + "&state=" + state)));
  assertFalse(account.exchange(Uri.parse(WEB + RETURN + "?code=" + code + "&code=" + code + "&state=" + state)));
  assertFalse(account.exchange(Uri.parse(WEB + RETURN + "?error=google_failed&state=" + state)));
  assertEquals(null, account.credential());
 }
}
