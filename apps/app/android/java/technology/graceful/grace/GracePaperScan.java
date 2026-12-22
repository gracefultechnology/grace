package technology.graceful.grace;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

// spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
final class GracePaperScan {
 private static final int GRID = 128;
 private static final int LONGEST = 2200;
 private static final int PAGE_BYTES = 900_000;
 private static final float LONG_POINTS = 792f;
 private static final float LEAST_CONTRAST = 18f;
 private static final float LEAST_SPAN = 0.38f;
 private static final float MARGIN = 0.02f;
 private static final int MOST_SLANT = 2;
 private static final float[] CLEARER = {
  1.28f, 0f, 0f, 0f, -18f,
  0f, 1.28f, 0f, 0f, -18f,
  0f, 0f, 1.28f, 0f, -18f,
  0f, 0f, 0f, 1f, 0f,
 };

 record Edges(float left, float top, float right, float bottom) {}
 record Page(byte[] jpeg, int width, int height) {}

 private GracePaperScan() {}

 private static float average(byte[] luma, int width, int fromX, int toX, int fromY, int toY) {
  long sum = 0, count = 0;
  for (int y = fromY; y < toY; y++) for (int x = fromX; x < toX; x++) {
   sum += luma[y * width + x] & 0xff;
   count++;
  }
  return count == 0 ? 0f : (float) sum / count;
 }

 static Edges edges(byte[] luma, int width, int height) {
  if (width < 16 || height < 16 || luma.length < width * height) return null;
  float border = (average(luma, width, 0, width, 0, 1) + average(luma, width, 0, width, height - 1, height)
    + average(luma, width, 0, 1, 0, height) + average(luma, width, width - 1, width, 0, height)) / 4;
  float paper = average(luma, width, width / 4, width * 3 / 4, height / 4, height * 3 / 4) - border;
  if (Math.abs(paper) < LEAST_CONTRAST) return null;
  int left = -1, right = -1, top = -1, bottom = -1;
  for (int y = 0; y < height; y++) if (onPaper(average(luma, width, width / 8, width * 7 / 8, y, y + 1), border, paper)) {
   if (top < 0) top = y;
   bottom = y;
  }
  for (int x = 0; x < width; x++) if (onPaper(average(luma, width, x, x + 1, height / 8, height * 7 / 8), border, paper)) {
   if (left < 0) left = x;
   right = x;
  }
  if (left < 0 || top < 0 || slanted(luma, width, height, border, paper, new int[]{ left, top, right, bottom })) return null;
  Edges found = new Edges(Math.max(0f, (float) left / width - MARGIN), Math.max(0f, (float) top / height - MARGIN),
    Math.min(1f, (right + 1f) / width + MARGIN), Math.min(1f, (bottom + 1f) / height + MARGIN));
  return found.right() - found.left() < LEAST_SPAN || found.bottom() - found.top() < LEAST_SPAN ? null : found;
 }

 private static boolean slanted(byte[] luma, int width, int height, float border, float paper, int[] box) {
  int tall = Math.max(1, (box[3] - box[1]) / 4), wide = Math.max(1, (box[2] - box[0]) / 4);
  int[] upper = ends(luma, width, height, border, paper, true, box[1] + tall / 2, tall);
  int[] lower = ends(luma, width, height, border, paper, true, box[3] - tall / 2 - tall, tall);
  int[] before = ends(luma, width, height, border, paper, false, box[0] + wide / 2, wide);
  int[] after = ends(luma, width, height, border, paper, false, box[2] - wide / 2 - wide, wide);
  return Math.abs(upper[0] - lower[0]) > MOST_SLANT || Math.abs(upper[1] - lower[1]) > MOST_SLANT
    || Math.abs(before[0] - after[0]) > MOST_SLANT || Math.abs(before[1] - after[1]) > MOST_SLANT;
 }

 private static int[] ends(byte[] luma, int width, int height, float border, float paper, boolean across, int from, int count) {
  int first = -1, last = -1;
  for (int at = 0; at < (across ? width : height); at++) {
   float seen = across ? average(luma, width, at, at + 1, from, from + count) : average(luma, width, from, from + count, at, at + 1);
   if (!onPaper(seen, border, paper)) continue;
   if (first < 0) first = at;
   last = at;
  }
  return new int[]{ first, last };
 }

 private static boolean onPaper(float seen, float border, float paper) {
  float threshold = border + paper * 0.42f;
  return paper > 0 ? seen >= threshold : seen <= threshold;
 }

 private static Edges edgesOf(Bitmap photo) {
  Bitmap small = Bitmap.createScaledBitmap(photo, GRID, GRID, true);
  try {
   int[] pixels = new int[GRID * GRID];
   small.getPixels(pixels, 0, GRID, 0, 0, GRID, GRID);
   byte[] luma = new byte[pixels.length];
   for (int i = 0; i < pixels.length; i++) {
    int pixel = pixels[i];
    luma[i] = (byte) ((77 * (pixel >> 16 & 0xff) + 150 * (pixel >> 8 & 0xff) + 29 * (pixel & 0xff)) >> 8);
   }
   return edges(luma, GRID, GRID);
  } finally { if (small != photo) small.recycle(); }
 }

 private static Bitmap decoded(File photo) throws IOException {
  return ImageDecoder.decodeBitmap(ImageDecoder.createSource(photo), (decoder, info, source) -> {
   int width = info.getSize().getWidth(), height = info.getSize().getHeight();
   float scale = Math.min(1f, (float) LONGEST / Math.max(width, height));
   decoder.setTargetSize(Math.max(1, Math.round(scale * width)), Math.max(1, Math.round(scale * height)));
   decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
  });
 }

 static boolean page(File photo, File kept) throws IOException {
  Bitmap whole = decoded(photo);
  try {
   Edges edges = edgesOf(whole);
   int x = edges == null ? 0 : Math.round(edges.left() * whole.getWidth()), y = edges == null ? 0 : Math.round(edges.top() * whole.getHeight());
   int width = edges == null ? whole.getWidth() : Math.max(1, Math.round(edges.right() * whole.getWidth()) - x);
   int height = edges == null ? whole.getHeight() : Math.max(1, Math.round(edges.bottom() * whole.getHeight()) - y);
   Bitmap page = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
   try {
    Paint paint = new Paint();
    paint.setColorFilter(new ColorMatrixColorFilter(new ColorMatrix(CLEARER)));
    new Canvas(page).drawBitmap(whole, -x, -y, paint);
    write(page, kept);
   } finally { page.recycle(); }
   return edges != null;
  } finally { whole.recycle(); }
 }

 private static void write(Bitmap page, File kept) throws IOException {
  for (int quality = 88; ; quality -= 12) {
   ByteArrayOutputStream bytes = new ByteArrayOutputStream();
   if (!page.compress(Bitmap.CompressFormat.JPEG, quality, bytes)) throw new IOException("Page unavailable");
   if (bytes.size() > PAGE_BYTES && quality > 40) continue;
   if (bytes.size() > PAGE_BYTES) throw new IOException("Page unavailable");
   try (FileOutputStream output = new FileOutputStream(kept)) {
    bytes.writeTo(output);
    output.getFD().sync();
   }
   return;
  }
 }

 static void paper(List<File> kept, File paper) throws IOException {
  List<Page> pages = new ArrayList<>();
  for (File file : kept) {
   BitmapFactory.Options shape = new BitmapFactory.Options();
   shape.inJustDecodeBounds = true;
   BitmapFactory.decodeFile(file.getPath(), shape);
   if (shape.outWidth < 1 || shape.outHeight < 1) throw new IOException("Page unavailable");
   pages.add(new Page(Files.readAllBytes(file.toPath()), shape.outWidth, shape.outHeight));
  }
  try (FileOutputStream file = new FileOutputStream(paper)) {
   BufferedOutputStream output = new BufferedOutputStream(file);
   pdf(pages, output);
   output.flush();
   file.getFD().sync();
  }
 }

 private static final class Counted {
  private final OutputStream output;
  private final List<Long> objects = new ArrayList<>();
  private long written;

  Counted(OutputStream output) { this.output = output; }

  void bytes(byte[] value) throws IOException {
   output.write(value);
   written += value.length;
  }

  void text(String value) throws IOException { bytes(value.getBytes(StandardCharsets.ISO_8859_1)); }

  void object(String head, byte[] stream) throws IOException {
   objects.add(written);
   text(objects.size() + " 0 obj\n" + head + "\n");
   if (stream != null) {
    text("stream\n");
    bytes(stream);
    text("\nendstream\n");
   }
   text("endobj\n");
  }
 }

 static void pdf(List<Page> pages, OutputStream destination) throws IOException {
  Counted output = new Counted(destination);
  output.text("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  output.object("<< /Type /Catalog /Pages 2 0 R >>", null);
  StringBuilder kids = new StringBuilder();
  for (int i = 0; i < pages.size(); i++) kids.append(3 + i * 3).append(" 0 R ");
  output.object("<< /Type /Pages /Count " + pages.size() + " /Kids [ " + kids + "] >>", null);
  for (int i = 0; i < pages.size(); i++) {
   Page page = pages.get(i);
   float scale = LONG_POINTS / Math.max(page.width(), page.height());
   String size = String.format(Locale.ROOT, "%.2f %.2f", page.width() * scale, page.height() * scale);
   int at = 3 + i * 3;
   output.object("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + size + "] /Resources << /XObject << /Page " + (at + 2) + " 0 R >> >> /Contents " + (at + 1) + " 0 R >>", null);
   byte[] drawing = ("q " + size.replace(" ", " 0 0 ") + " 0 0 cm /Page Do Q").getBytes(StandardCharsets.ISO_8859_1);
   output.object("<< /Length " + drawing.length + " >>", drawing);
   output.object("<< /Type /XObject /Subtype /Image /Width " + page.width() + " /Height " + page.height()
     + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + page.jpeg().length + " >>", page.jpeg());
  }
  long table = output.written;
  output.text("xref\n0 " + (output.objects.size() + 1) + "\n0000000000 65535 f \n");
  for (long at : output.objects) output.text(String.format(Locale.ROOT, "%010d 00000 n \n", at));
  output.text("trailer\n<< /Size " + (output.objects.size() + 1) + " /Root 1 0 R >>\nstartxref\n" + table + "\n%%EOF\n");
 }
}
