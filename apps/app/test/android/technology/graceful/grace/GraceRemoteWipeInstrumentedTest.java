package technology.graceful.grace;

import android.content.Context;
import android.content.ContextWrapper;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

// spec/platform/deviceHardening.md, "Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe"
public final class GraceRemoteWipeInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 @Rule public final TemporaryFolder tablet = new TemporaryFolder(target.getCacheDir());

 private Context hers() {
  return new ContextWrapper(target) {
   @Override public File getFilesDir() { return place("files"); }
   @Override public File getNoBackupFilesDir() { return place("no_backup"); }
   @Override public File getCacheDir() { return place("cache"); }
   @Override public Context getApplicationContext() { return this; }
  };
 }

 private File place(String name) {
  File folder = new File(tablet.getRoot(), name);
  assertTrue(folder.isDirectory() || folder.mkdirs());
  return folder;
 }

 private void keep(String path) throws IOException {
  File file = new File(tablet.getRoot(), path);
  assertTrue(file.getParentFile().isDirectory() || file.getParentFile().mkdirs());
  Files.write(file.toPath(), new byte[]{1, 2, 3});
 }

 @Test public void aRemoteWipeLeavesNoneOfHerFilesOnTheTablet() throws Exception {
  for (String path : List.of("files/records/memory.json", "files/reminders/due", "files/calendar-reminder-bindings/day", "files/files/letter",
    "no_backup/grace-files/owner/letter/content", "no_backup/payment-cards/card", "no_backup/tablet-alarm-times/alarms", "no_backup/microsoft-mail/addresses",
    "no_backup/standalone-password-account/owner", "no_backup/password-account/owner", "no_backup/eliza-cloud-device-account/credential",
    "no_backup/shared-cloud-account-" + BuildConfig.CLOUD_PROFILE + "/credential",
    "cache/grace-file-cache/owner/preview", "cache/grace-capture/photo")) keep(path);
  assertTrue(GraceDeviceOwner.eraseAllLocalGraceFiles(hers()));
  for (String name : List.of("files", "no_backup", "cache")) assertEquals(name, 0, place(name).list().length);
 }

 @Test public void aRenewalThatFinishesAfterTheWipeKeepsNoEmailAccess() throws Exception {
  var renewed = new GraceMicrosoftMail.Access("token", Long.MAX_VALUE);
  File held = new File(place("no_backup"), "microsoft-mail");
  assertTrue(GraceMicrosoftMail.renewed(hers(), "margaret@outlook.com", "refresh", renewed));
  assertTrue(held.list().length > 0);
  GraceMicrosoftMail.dropAccess();
  assertTrue(GraceDeviceOwner.eraseAllLocalGraceFiles(hers()));
  assertFalse(GraceMicrosoftMail.renewed(hers(), "margaret@outlook.com", "refresh", renewed));
  assertFalse(held.exists());
 }

 @Test public void aFileThatCannotBeErasedIsNotReportedErased() throws Exception {
  keep("no_backup/grace-files/owner/letter");
  File owner = new File(tablet.getRoot(), "no_backup/grace-files/owner");
  assertTrue(owner.setWritable(false));
  try {
   assertFalse(GraceDeviceOwner.eraseAllLocalGraceFiles(hers()));
  } finally {
   assertTrue(owner.setWritable(true));
  }
  assertTrue(GraceDeviceOwner.eraseAllLocalGraceFiles(hers()));
 }
}
