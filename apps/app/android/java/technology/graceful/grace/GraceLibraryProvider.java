package technology.graceful.grace;

import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.Point;
import android.content.res.AssetFileDescriptor;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.DocumentsContract.Root;
import android.provider.DocumentsProvider;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.util.List;

// spec/app/websiteRequests.md, "A website gets only the file she chose, once"
public final class GraceLibraryProvider extends DocumentsProvider {
 private static final String LIBRARY = "library";
 private static final String[] ROOT = {
  Root.COLUMN_ROOT_ID, Root.COLUMN_DOCUMENT_ID, Root.COLUMN_TITLE, Root.COLUMN_SUMMARY, Root.COLUMN_FLAGS, Root.COLUMN_ICON, Root.COLUMN_MIME_TYPES,
 };
 private static final String[] DOCUMENT = {
  Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED, Document.COLUMN_FLAGS,
 };

 @Override public boolean onCreate() { return true; }

 static void changed(Context context) {
  String authority = context.getPackageName() + ".grace.library";
  context.getContentResolver().notifyChange(DocumentsContract.buildRootsUri(authority), null);
  context.getContentResolver().notifyChange(DocumentsContract.buildChildDocumentsUri(authority, LIBRARY), null);
 }

 private List<File> saved() {
  try { return GraceFiles.saved(getContext()); }
  catch (Exception signedOut) { return List.of(); }
 }

 @Override public Cursor queryRoots(String[] projection) {
  MatrixCursor roots = new MatrixCursor(projection == null ? ROOT : projection);
  if (!saved().isEmpty()) roots.newRow().add(Root.COLUMN_ROOT_ID, LIBRARY).add(Root.COLUMN_DOCUMENT_ID, LIBRARY)
   .add(Root.COLUMN_TITLE, "My photos and papers").add(Root.COLUMN_SUMMARY, "Grace").add(Root.COLUMN_FLAGS, Root.FLAG_LOCAL_ONLY)
   .add(Root.COLUMN_ICON, R.drawable.notification_icon).add(Root.COLUMN_MIME_TYPES, "image/*\napplication/pdf");
  return roots;
 }

 private static void add(MatrixCursor documents, File file) {
  String type = GraceFiles.mimeType(file.getName());
  documents.newRow().add(Document.COLUMN_DOCUMENT_ID, file.getParentFile().getName()).add(Document.COLUMN_DISPLAY_NAME, file.getName())
   .add(Document.COLUMN_MIME_TYPE, type).add(Document.COLUMN_SIZE, file.length()).add(Document.COLUMN_LAST_MODIFIED, file.lastModified())
   .add(Document.COLUMN_FLAGS, type.startsWith("image/") ? Document.FLAG_SUPPORTS_THUMBNAIL : 0);
 }

 private File file(String id) throws FileNotFoundException {
  for (File file : saved()) if (file.getParentFile().getName().equals(id)) return file;
  throw new FileNotFoundException("File unavailable");
 }

 @Override public Cursor queryDocument(String id, String[] projection) throws FileNotFoundException {
  MatrixCursor documents = new MatrixCursor(projection == null ? DOCUMENT : projection);
  if (LIBRARY.equals(id)) documents.newRow().add(Document.COLUMN_DOCUMENT_ID, LIBRARY).add(Document.COLUMN_DISPLAY_NAME, "My photos and papers")
   .add(Document.COLUMN_MIME_TYPE, Document.MIME_TYPE_DIR).add(Document.COLUMN_FLAGS, Document.FLAG_DIR_PREFERS_GRID | Document.FLAG_DIR_PREFERS_LAST_MODIFIED);
  else add(documents, file(id));
  return documents;
 }

 @Override public Cursor queryChildDocuments(String parent, String[] projection, String order) throws FileNotFoundException {
  if (!LIBRARY.equals(parent)) throw new FileNotFoundException("Folder unavailable");
  MatrixCursor documents = new MatrixCursor(projection == null ? DOCUMENT : projection);
  documents.setNotificationUri(getContext().getContentResolver(), DocumentsContract.buildChildDocumentsUri(getContext().getPackageName() + ".grace.library", LIBRARY));
  for (File file : saved()) add(documents, file);
  return documents;
 }

 @Override public ParcelFileDescriptor openDocument(String id, String mode, CancellationSignal signal) throws FileNotFoundException {
  if (!"r".equals(mode)) throw new SecurityException("Files here can only be read");
  return ParcelFileDescriptor.open(file(id), ParcelFileDescriptor.MODE_READ_ONLY);
 }

 @Override public AssetFileDescriptor openDocumentThumbnail(String id, Point size, CancellationSignal signal) throws FileNotFoundException {
  File photo = file(id);
  File small = null;
  try {
   small = File.createTempFile("picker-", ".jpg", getContext().getCacheDir());
   Bitmap picture = ImageDecoder.decodeBitmap(ImageDecoder.createSource(photo), (decoder, info, source) -> {
    float scale = Math.min(1f, (float) Math.max(size.x, size.y) / Math.max(info.getSize().getWidth(), info.getSize().getHeight()));
    decoder.setTargetSize(Math.max(1, Math.round(scale * info.getSize().getWidth())), Math.max(1, Math.round(scale * info.getSize().getHeight())));
    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
   });
   try (FileOutputStream output = new FileOutputStream(small)) { picture.compress(Bitmap.CompressFormat.JPEG, 80, output); }
   finally { picture.recycle(); }
   return new AssetFileDescriptor(ParcelFileDescriptor.open(small, ParcelFileDescriptor.MODE_READ_ONLY), 0, AssetFileDescriptor.UNKNOWN_LENGTH);
  } catch (java.io.IOException damaged) { throw new FileNotFoundException("Picture unavailable"); }
  finally { if (small != null) small.delete(); }
 }
}
