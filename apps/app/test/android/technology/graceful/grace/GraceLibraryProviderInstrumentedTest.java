package technology.graceful.grace;

import android.Manifest;
import android.content.Context;
import android.content.pm.ProviderInfo;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

// spec/app/websiteRequests.md, "A website gets only the file she chose, once"
public final class GraceLibraryProviderInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 private final String authority = target.getPackageName() + ".grace.library";

 @Test public void onlyTheTabletsPickerMayBrowseHerLibrary() {
  ProviderInfo provider = target.getPackageManager().resolveContentProvider(authority, 0);
  assertNotNull(provider);
  assertTrue(provider.exported && provider.grantUriPermissions);
  assertEquals(Manifest.permission.MANAGE_DOCUMENTS, provider.readPermission);
  assertEquals(Manifest.permission.MANAGE_DOCUMENTS, provider.writePermission);
 }

 @Test public void nothingInHerLibraryCanBeChangedOrGuessed() {
  Uri unknown = DocumentsContract.buildDocumentUri(authority, "55555555-5555-4555-8555-555555555555");
  assertThrows(Exception.class, () -> target.getContentResolver().openFileDescriptor(unknown, "rw"));
  assertThrows(Exception.class, () -> target.getContentResolver().openFileDescriptor(unknown, "r"));
 }
}
