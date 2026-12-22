package technology.graceful.grace;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

// spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
public final class GracePaperScanInstrumentedTest {
 private File folder;

 @Before public void folder() {
  folder = new File(InstrumentationRegistry.getInstrumentation().getTargetContext().getCacheDir(), "paper-scan-test");
  assertTrue(folder.isDirectory() || folder.mkdir());
 }

 @After public void removeFolder() {
  File[] files = folder.listFiles();
  if (files != null) for (File file : files) file.delete();
  folder.delete();
 }

 private File photo(String name, int desk, int ink) throws IOException { return photo(name, desk, ink, 0f); }

 private File photo(String name, int desk, int ink, float tilt) throws IOException {
  Bitmap photo = Bitmap.createBitmap(1200, 1600, Bitmap.Config.ARGB_8888);
  Canvas canvas = new Canvas(photo);
  canvas.drawColor(desk);
  canvas.rotate(tilt, 600, 800);
  Paint paint = new Paint();
  paint.setColor(Color.WHITE);
  canvas.drawRect(200, 200, 1000, 1400, paint);
  paint.setColor(ink);
  canvas.drawRect(400, 600, 800, 1000, paint);
  File file = new File(folder, name);
  try (FileOutputStream output = new FileOutputStream(file)) { assertTrue(photo.compress(Bitmap.CompressFormat.JPEG, 95, output)); }
  photo.recycle();
  return file;
 }

 @Test public void twoPhotographedPagesBecomeOnePaperInOrder() throws Exception {
  File first = new File(folder, "first.jpg"), second = new File(folder, "second.jpg"), paper = new File(folder, "paper.pdf");
  assertTrue(GracePaperScan.page(photo("one.jpg", Color.DKGRAY, Color.RED), first));
  assertTrue(GracePaperScan.page(photo("two.jpg", Color.DKGRAY, Color.BLUE), second));
  Bitmap cut = BitmapFactory.decodeFile(first.getPath());
  assertTrue(cut.getWidth() < 900 && cut.getWidth() >= 800 && cut.getHeight() < 1300 && cut.getHeight() >= 1200);
  GracePaperScan.paper(List.of(first, second), paper);
  try (var file = ParcelFileDescriptor.open(paper, ParcelFileDescriptor.MODE_READ_ONLY); var pdf = new PdfRenderer(file)) {
   assertEquals(2, pdf.getPageCount());
   for (int i = 0; i < 2; i++) try (var page = pdf.openPage(i)) {
    Bitmap shown = Bitmap.createBitmap(page.getWidth(), page.getHeight(), Bitmap.Config.ARGB_8888);
    page.render(shown, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
    int middle = shown.getPixel(shown.getWidth() / 2, shown.getHeight() / 2);
    assertEquals(i == 0, Color.red(middle) > 180 && Color.blue(middle) < 80);
    assertEquals(i == 1, Color.blue(middle) > 180 && Color.red(middle) < 80);
   }
  }
 }

 @Test public void aTiltedPaperKeepsAllFourCorners() throws Exception {
  for (float tilt : new float[]{ -12f, -4f, -1f, 1f, 4f, 12f }) {
   File kept = new File(folder, "tilted.jpg");
   boolean cut = GracePaperScan.page(photo("tilted-photo.jpg", Color.DKGRAY, Color.RED, tilt), kept);
   assertEquals(Math.abs(tilt) < 2f, cut);
   Bitmap page = BitmapFactory.decodeFile(kept.getPath());
   int left = page.getWidth(), top = page.getHeight(), right = -1, bottom = -1;
   for (int y = 0; y < page.getHeight(); y += 2) for (int x = 0; x < page.getWidth(); x += 2) if (Color.green(page.getPixel(x, y)) > 200) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
   }
   double turned = Math.toRadians(Math.abs(tilt));
   assertEquals(800 * Math.cos(turned) + 1200 * Math.sin(turned), right - left, 12);
   assertEquals(1200 * Math.cos(turned) + 800 * Math.sin(turned), bottom - top, 12);
   assertTrue(left > 0 && top > 0 && right < page.getWidth() - 2 && bottom < page.getHeight() - 2);
   page.recycle();
  }
 }

 @Test public void aPhotoWithNoPlainEdgesIsKeptWhole() throws Exception {
  File kept = new File(folder, "kept.jpg");
  assertFalse(GracePaperScan.page(photo("white-desk.jpg", Color.WHITE, Color.WHITE), kept));
  Bitmap whole = BitmapFactory.decodeFile(kept.getPath());
  assertEquals(1200, whole.getWidth());
  assertEquals(1600, whole.getHeight());
 }

 @Test public void aPageThatIsNotAPhotoMakesNoPaper() throws Exception {
  File broken = new File(folder, "broken.jpg");
  try (FileOutputStream output = new FileOutputStream(broken)) { output.write(1); }
  assertThrows(IOException.class, () -> GracePaperScan.paper(List.of(broken), new File(folder, "none.pdf")));
 }
}
