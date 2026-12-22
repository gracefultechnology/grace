package technology.graceful.grace;

import android.Manifest;
import android.content.Context;
import android.content.pm.ProviderInfo;
import android.database.ContentObserver;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.util.Base64;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

// spec/app/websiteRequests.md, "A website gets only the file she chose, once"
public final class GraceLibraryProviderInstrumentedTest {
 static final byte[] PAPER = ("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
   + "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n"
   + "0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n186\n%%EOF\n").getBytes(StandardCharsets.ISO_8859_1);
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 private final String authority = target.getPackageName() + ".grace.library";
 @Rule public final TemporaryFolder storage = new TemporaryFolder(target.getCacheDir());

 private GraceLibraryProvider libraryOf(SignedInTablet tablet) {
  var provider = new GraceLibraryProvider();
  provider.attachInfo(tablet.context, target.getPackageManager().resolveContentProvider(authority, 0));
  return provider;
 }

 private static byte[] read(GraceLibraryProvider library, String id) throws Exception {
  try (var opened = new ParcelFileDescriptor.AutoCloseInputStream(library.openDocument(id, "r", null))) { return opened.readAllBytes(); }
 }

 private static int listed(GraceLibraryProvider library) throws Exception {
  try (Cursor documents = library.queryChildDocuments("library", null, (String) null)) { return documents.getCount(); }
 }

 private static int offered(GraceLibraryProvider library) {
  try (Cursor roots = library.queryRoots(null)) { return roots.getCount(); }
 }

 private static void hidden(GraceLibraryProvider library, String id) throws Exception {
  assertEquals(0, listed(library));
  assertEquals(0, offered(library));
  assertThrows(Exception.class, () -> library.openDocument(id, "r", null));
  assertThrows(Exception.class, () -> library.queryDocument(id, null));
 }

 @Test public void onlyTheTabletsPickerMayBrowseHerLibrary() {
  ProviderInfo provider = target.getPackageManager().resolveContentProvider(authority, 0);
  assertNotNull(provider);
  assertTrue(provider.exported && provider.grantUriPermissions);
  assertEquals(Manifest.permission.MANAGE_DOCUMENTS, provider.readPermission);
  assertEquals(Manifest.permission.MANAGE_DOCUMENTS, provider.writePermission);
 }

 @Test public void nothingInHerLibraryCanBeChangedOrGuessed() throws Exception {
  var tablet = new SignedInTablet(target, storage.getRoot());
  var library = libraryOf(tablet);
  String margaret = UUID.randomUUID().toString();
  tablet.signIn(margaret);
  assertEquals(0, offered(library));
  String lease = tablet.open();
  String id = SignedInTablet.done(tablet.files::save, new JSObject().put("lease", lease).put("name", "Statement.pdf")
    .put("data", Base64.encodeToString(PAPER, Base64.NO_WRAP))).getString("id");
  assertEquals(1, offered(library));
  try (Cursor documents = library.queryChildDocuments("library", null, (String) null)) {
   assertTrue(documents.moveToFirst());
   assertEquals(id, documents.getString(documents.getColumnIndexOrThrow(Document.COLUMN_DOCUMENT_ID)));
   assertEquals("Statement.pdf", documents.getString(documents.getColumnIndexOrThrow(Document.COLUMN_DISPLAY_NAME)));
   assertEquals(PAPER.length, documents.getLong(documents.getColumnIndexOrThrow(Document.COLUMN_SIZE)));
   assertEquals(1, documents.getCount());
  }
  assertArrayEquals(PAPER, read(library, id));
  for (String mode : new String[]{ "w", "rw", "wt", "rwt" }) assertThrows(SecurityException.class, () -> library.openDocument(id, mode, null));
  assertArrayEquals(PAPER, read(library, id));
  assertThrows(Exception.class, () -> library.openDocument("55555555-5555-4555-8555-555555555555", "r", null));
  assertThrows(Exception.class, () -> library.openDocument("../" + id, "r", null));

  tablet.signOut();
  hidden(library, id);
  tablet.signIn(UUID.randomUUID().toString());
  hidden(library, id);
  tablet.signIn(margaret);
  assertArrayEquals(PAPER, read(library, id));

  SignedInTablet.done(tablet.files::remove, new JSObject().put("lease", tablet.open()).put("id", id));
  hidden(library, id);
 }

 @Test public void thePickerIsToldWhenHerLibraryOrAccountChanges() throws Exception {
  var tablet = new SignedInTablet(target, storage.getRoot());
  tablet.signIn(UUID.randomUUID().toString());
  Uri roots = DocumentsContract.buildRootsUri(authority), children = DocumentsContract.buildChildDocumentsUri(authority, "library");
  var rootsTold = new Semaphore(0);
  var childrenTold = new Semaphore(0);
  var rootObserver = told(rootsTold);
  var childObserver = told(childrenTold);
  target.getContentResolver().registerContentObserver(roots, false, rootObserver);
  target.getContentResolver().registerContentObserver(children, false, childObserver);
  try (Cursor documents = libraryOf(tablet).queryChildDocuments("library", null, (String) null)) {
   assertEquals(children, documents.getNotificationUri());
   String lease = tablet.open();
   var file = new JSObject().put("lease", lease).put("id", SignedInTablet.done(tablet.files::save, new JSObject().put("lease", lease)
     .put("name", "Statement.pdf").put("data", Base64.encodeToString(PAPER, Base64.NO_WRAP))).getString("id"));
   assertTold(rootsTold, childrenTold);
   SignedInTablet.done(tablet.files::remove, file);
   assertTold(rootsTold, childrenTold);
   SignedInTablet.done(tablet.files::restore, file);
   assertTold(rootsTold, childrenTold);
   GracePasswordsOwner.leavingAccountChange(tablet.context);
   assertTold(rootsTold, childrenTold);
   assertFalse(GracePasswordsOwner.accountChanging());
  } finally {
   target.getContentResolver().unregisterContentObserver(rootObserver);
   target.getContentResolver().unregisterContentObserver(childObserver);
  }
 }

 private static void assertTold(Semaphore roots, Semaphore children) throws InterruptedException {
  for (Semaphore told : new Semaphore[]{ roots, children }) {
   assertTrue(told.tryAcquire(10, TimeUnit.SECONDS));
   told.drainPermits();
  }
 }

 private static ContentObserver told(Semaphore told) {
  return new ContentObserver(null) {
   @Override public void onChange(boolean self) { told.release(); }
  };
 }
}
