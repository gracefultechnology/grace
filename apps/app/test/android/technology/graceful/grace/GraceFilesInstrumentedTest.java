package technology.graceful.grace;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Arrays;
import java.util.UUID;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

// spec/app/files.md, "Story: Save, share and remove the chosen file"
public final class GraceFilesInstrumentedTest {
 private final Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
 @Rule public final TemporaryFolder storage = new TemporaryFolder(target.getCacheDir());
 private SignedInTablet tablet;

 @Before public void signIn() throws Exception {
  tablet = new SignedInTablet(target, storage.getRoot());
  tablet.signIn(UUID.randomUUID().toString());
 }

 private JSObject taken(String lease) throws Exception { return taken(lease, 600, 800); }

 private JSObject taken(String lease, int width, int height) throws Exception {
  File folder = new File(target.getCacheDir(), "grace-capture");
  assertTrue(folder.isDirectory() || folder.mkdir());
  File photo = File.createTempFile("capture-", ".jpg", folder);
  Bitmap picture = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
  Canvas canvas = new Canvas(picture);
  canvas.drawColor(Color.DKGRAY);
  Paint paint = new Paint();
  paint.setColor(Color.WHITE);
  canvas.drawRect(100, 100, 500, 700, paint);
  try (FileOutputStream output = new FileOutputStream(photo)) { assertTrue(picture.compress(Bitmap.CompressFormat.JPEG, 90, output)); }
  picture.recycle();
  return new JSObject().put("lease", lease).put("capture", photo.getName());
 }

 private JSObject captured(String lease) throws Exception {
  return SignedInTablet.done(call -> tablet.files.captured(call, new ActivityResult(Activity.RESULT_OK, null)), taken(lease));
 }

 private String scanned(String lease) throws Exception {
  return SignedInTablet.done(call -> tablet.files.scanned(call, new ActivityResult(Activity.RESULT_OK, null)), taken(lease)).getString("id");
 }

 private Uri downloaded(String name) throws Exception {
  var values = new ContentValues();
  values.put(MediaStore.MediaColumns.DISPLAY_NAME, UUID.randomUUID().toString().substring(0, 8) + "-" + name);
  values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
  values.put(MediaStore.MediaColumns.IS_PENDING, 1);
  Uri copy = target.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
  assertNotNull(copy);
  try (var output = target.getContentResolver().openOutputStream(copy)) { output.write(GraceLibraryProviderInstrumentedTest.PAPER); }
  values.clear();
  values.put(MediaStore.MediaColumns.IS_PENDING, 0);
  assertEquals(1, target.getContentResolver().update(copy, values, null, null));
  return copy;
 }

 private int copies(Uri copy) {
  try (Cursor rows = target.getContentResolver().query(copy, new String[]{ MediaStore.MediaColumns._ID }, null, null, null)) { return rows == null ? 0 : rows.getCount(); }
 }

 private JSObject imported(String lease, String name) {
  return SignedInTablet.done(tablet.files::importDownload, new JSObject().put("lease", lease).put("name", name).put("type", "application/pdf")
    .put("website", "https://clinic.example").put("since", System.currentTimeMillis() - 60_000));
 }

 private JSObject on(String lease, String id) { return new JSObject().put("lease", lease).put("id", id); }

 private JSONObject onlyEntry(String lease) throws Exception {
  var entries = SignedInTablet.done(tablet.files::list, new JSObject().put("lease", lease)).getJSONArray("entries");
  assertEquals(1, entries.length());
  return entries.getJSONObject(0);
 }

 private int kept(String lease) throws Exception {
  return SignedInTablet.done(tablet.files::list, new JSObject().put("lease", lease)).getJSONArray("entries").length();
 }

 // spec/app/files.md, "A file a website gave keeps that website as its source"
 @Test public void aWebsitesPaperMovesFromDownloadsIntoHerLibrary() throws Exception {
  String name = "Statement " + UUID.randomUUID() + ".pdf";
  Uri copy = downloaded(name);
  try {
   String lease = tablet.open(), id = imported(lease, name).getString("id");
   assertEquals(0, kept(lease));
   assertEquals(1, copies(copy));
   assertEquals(id, SignedInTablet.done(tablet.files::commit, on(lease, id)).getString("id"));
   assertEquals(0, copies(copy));
   SignedInTablet.done(tablet.files::close, new JSObject().put("lease", lease));
   String reopened = tablet.open();
   JSONObject entry = onlyEntry(reopened);
   assertEquals(id, entry.getString("id"));
   assertEquals(name, entry.getString("name"));
   assertEquals("pdf", entry.getString("kind"));
   assertEquals("https://clinic.example", entry.getString("website"));
   assertArrayEquals(GraceLibraryProviderInstrumentedTest.PAPER,
     Base64.decode(SignedInTablet.done(tablet.files::content, on(reopened, id)).getString("data"), Base64.DEFAULT));
  } finally { target.getContentResolver().delete(copy, null, null); }
 }

 @Test public void aPhotoAndADownloadWaitingTogetherAreBothSaved() throws Exception {
  String name = "Form " + UUID.randomUUID() + ".pdf";
  Uri copy = downloaded(name);
  try {
   String photos = tablet.open(), website = tablet.open();
   String photo = captured(photos).getString("id"), paper = imported(website, name).getString("id");
   assertNotEquals(photo, paper);
   SignedInTablet.done(tablet.files::commit, on(photos, photo));
   assertEquals(1, copies(copy));
   SignedInTablet.done(tablet.files::commit, on(website, paper));
   assertEquals(0, copies(copy));
   assertEquals(2, kept(photos));
   assertEquals("account_changed", SignedInTablet.answer(tablet.files::commit, on(photos, photo)).getString("refused"));
  } finally { target.getContentResolver().delete(copy, null, null); }
 }

 // spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
 @Test public void twoScannedPagesBecomeOnePaperInHerLibrary() throws Exception {
  String lease = tablet.open(), first = scanned(lease), second = scanned(lease);
  JSObject paper = SignedInTablet.done(tablet.files::finishScan, new JSObject().put("lease", lease).put("pages", new JSArray(Arrays.asList(second, first))));
  assertEquals("scan", paper.getString("kind"));
  assertEquals(0, kept(lease));
  SignedInTablet.done(tablet.files::commit, on(lease, paper.getString("id")));
  SignedInTablet.done(tablet.files::close, new JSObject().put("lease", lease));
  String reopened = tablet.open();
  JSONObject entry = onlyEntry(reopened);
  assertEquals(paper.getString("id"), entry.getString("id"));
  assertEquals("scan", entry.getString("kind"));
  assertEquals(2, entry.getInt("pages"));
  assertTrue(SignedInTablet.done(tablet.files::preview, on(reopened, entry.getString("id")).put("page", 2)).getString("image").startsWith("data:image/jpeg;base64,"));
 }

 @Test public void cancellingAScanDropsItsPagesAndTheUnsavedPaper() throws Exception {
  String lease = tablet.open(), page = scanned(lease);
  var pages = new JSObject().put("lease", lease).put("pages", new JSArray(Arrays.asList(page)));
  String paper = SignedInTablet.done(tablet.files::finishScan, pages).getString("id");
  SignedInTablet.done(tablet.files::cancelScan, new JSObject().put("lease", lease));
  assertEquals("account_changed", SignedInTablet.answer(tablet.files::commit, on(lease, paper)).getString("refused"));
  assertEquals("files_unavailable", SignedInTablet.answer(tablet.files::finishScan, pages).getString("refused"));
  File[] libraries = new File(storage.getRoot(), "grace-files").listFiles();
  assertNotNull(libraries);
  for (File library : libraries) assertEquals(0, library.list().length);
 }

 private byte[] bytes(String lease, String id) {
  return Base64.decode(SignedInTablet.done(tablet.files::content, on(lease, id)).getString("data"), Base64.DEFAULT);
 }

 // spec/app/files.md, "A picture leaves the tablet only as a smaller copy without its location"
 @Test public void aPhotosSendingCopyIsSmallerAndLeavesItsLocationBehind() throws Exception {
  String lease = tablet.open();
  JSObject taking = taken(lease, 3000, 4000);
  var place = new ExifInterface(new File(target.getCacheDir(), "grace-capture/" + taking.getString("capture")));
  place.setAttribute(ExifInterface.TAG_GPS_LATITUDE, "40/1,26/1,46/1");
  place.setAttribute(ExifInterface.TAG_GPS_LATITUDE_REF, "N");
  place.saveAttributes();
  String id = SignedInTablet.done(call -> tablet.files.captured(call, new ActivityResult(Activity.RESULT_OK, null)), taking).getString("id");
  SignedInTablet.done(tablet.files::commit, on(lease, id));
  byte[] kept = bytes(lease, id);
  byte[] copy = Base64.decode(SignedInTablet.done(tablet.files::sendingCopy, on(lease, id).put("page", 0)).getString("data"), Base64.DEFAULT);
  assertTrue(copy.length <= 1_400_000);
  var size = new BitmapFactory.Options();
  size.inJustDecodeBounds = true;
  BitmapFactory.decodeByteArray(copy, 0, copy.length, size);
  assertEquals("image/jpeg", size.outMimeType);
  assertEquals(2048, Math.max(size.outWidth, size.outHeight));
  assertNull(new ExifInterface(new ByteArrayInputStream(copy)).getAttribute(ExifInterface.TAG_GPS_LATITUDE));
  assertArrayEquals(kept, bytes(lease, id));
 }

 // spec/app/files.md, "The words of a page come only from that page, and a page without words says so"
 @Test public void aPageGivesOnlyItsOwnWordsAndAScanGivesNone() throws Exception {
  var paper = new PdfDocument();
  for (int page = 1; page <= 2; page++) {
   var sheet = paper.startPage(new PdfDocument.PageInfo.Builder(400, 200, page).create());
   sheet.getCanvas().drawText(page == 1 ? "Riverside Electric" : "Amount due $68.40", 20, 60, new Paint());
   paper.finishPage(sheet);
  }
  var written = new ByteArrayOutputStream();
  paper.writeTo(written);
  paper.close();
  String lease = tablet.open();
  String bill = SignedInTablet.done(tablet.files::save, new JSObject().put("lease", lease).put("name", "Bill.pdf")
    .put("data", Base64.encodeToString(written.toByteArray(), Base64.NO_WRAP))).getString("id");
  assertEquals(Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM ? "" : "Amount due $68.40",
    SignedInTablet.done(tablet.files::pageText, on(lease, bill).put("page", 2)).getString("text"));
  assertEquals("files_unavailable", SignedInTablet.answer(tablet.files::pageText, on(lease, bill).put("page", 3)).getString("refused"));
  assertEquals(Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM, SignedInTablet.done(tablet.files::pageText, on(lease, bill).put("page", 2)).getBoolean("looked"));
  String page = scanned(lease);
  String scan = SignedInTablet.done(tablet.files::finishScan, new JSObject().put("lease", lease).put("pages", new JSArray(Arrays.asList(page)))).getString("id");
  SignedInTablet.done(tablet.files::commit, on(lease, scan));
  assertEquals("", SignedInTablet.done(tablet.files::pageText, on(lease, scan).put("page", 1)).getString("text"));
 }
}
