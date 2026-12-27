package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.pdf.PdfRenderer;
import android.graphics.pdf.content.PdfPageTextContent;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "GraceFiles", permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) })
public class GraceFiles extends Plugin {
 private static final long MAX_BYTES = 20L * 1024 * 1024;
 private static final long LIBRARY_BYTES = 4L * 1024 * 1024 * 1024;
 private static final long FREE_BYTES = 500L * 1024 * 1024;
 private static final int MAX_BATCH = 250;
 private static final int MAX_SIDE = 4096;
 private static final int THUMB_SIDE = 136;
 private static final int WHOLE_WIDTH = 1300;
 private static final int LARGEST_WIDTH = 2600;
 private static final int MAX_THUMB_BYTES = 750_000;
 private static final int MAX_PREVIEW_BYTES = 6_000_000;
 private static final int COPY_SIDE = 2048;
 private static final int MAX_COPY_BYTES = 1_400_000;
 private static final int MAX_PAGE_CHARS = 20_000;
 private static final DateTimeFormatter TAKEN = DateTimeFormatter.ofPattern("MMMM d, yyyy 'at' h.mm a", Locale.US);
 private static final Pattern ID = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
 private static final ExecutorService disk = Executors.newSingleThreadExecutor();
 private static final ExecutorService previews = Executors.newFixedThreadPool(3);
 private final Map<String, Lease> leases = new HashMap<>();
 private CloudDeviceAccount.Session leaseSession;
 private final ConcurrentHashMap<String, File> folderIndex = new ConcurrentHashMap<>();
 private static final String SOURCE_FILE = ".attachment-source";
 private static final long IMPORT_TTL = 5 * 60_000L;
 private static final String HELD = ".held-";
 private static final String STAGED = ".stage-";
 private static final String LEGACY_REMOVED = ".removed-";
 private static final String SCAN_FILE = ".scan";
 private static final int MAX_SCAN_PAGES = 20;
 private static final String WEBSITE_FILE = ".website";
 private static final Pattern WEBSITE = Pattern.compile("https?://[A-Za-z0-9.\\[\\]:-]{1,260}");
 private final Map<String, Stage> staged = new HashMap<>();
 private Scan scan;
 private Held held;
 private record Lease(String token, String owner, CloudDeviceAccount.Session session) {}
 private record Source(String origin, String account, String container, String reference, String content) {
  static Source from(JSONObject value) throws JSONException {
   return new Source(text(value, "origin"), text(value, "account"), text(value, "container"), text(value, "sourceRef"), text(value, "contentRef"));
  }
 }
 private record Attachment(JSONObject source, Source key, String version, String from, String subject, String name, byte[] bytes) {}
 private static final String SOURCE = ".mail-source.json";
 private PendingImport pendingImport;
 private record PendingImport(String id, String ticket, CloudDeviceAccount.Session owner, long deadline) {}
 private record AttachmentSource(String identity, String sha, PendingImport request) {}
 private record Held(Lease lease, File folder) {
  boolean is(String id) { return folder.getName().equals(HELD + id); }
 }
 private record Stage(Lease lease, String id, File temporary, JSObject entry, AttachmentSource source, Uri copy) {
  Stage of(Uri download) { return new Stage(lease, id, temporary, entry, source, download); }
  boolean in(File folder) { return temporary != null && temporary.getParentFile().equals(folder); }
 }
 private record Scan(Lease lease, File folder) {
  File page(String id) { return new File(folder, id + ".jpg"); }
 }
 private record Chosen(String name, String type, String website) {
  Chosen(String name, String type) { this(name, type, null); }
 }
 // spec/app/files.md, "A file that cannot be added says why in one plain line"
 private static final class Refusal extends IOException {
  private final String code;
  Refusal(String message, String code) {
   super(message);
   this.code = code;
  }
 }
 private interface Work { void run() throws Exception; }

 private void perform(PluginCall call, Work work) {
  performOn(disk, call, work);
 }

 private void performOn(ExecutorService executor, PluginCall call, Work work) {
  executor.execute(() -> {
   try { work.run(); }
   catch (Refusal refused) { call.reject(refused.getMessage(), refused.code); }
   catch (SecurityException denied) { call.reject("Files need the current device account", "account_changed"); }
   catch (Exception failed) { call.reject("Grace couldn't finish that file request", "files_unavailable"); }
  });
 }

 private CloudDeviceAccount.Session session() throws Exception {
  try {
   var session = GracePasswordsOwner.stableSession(getContext());
   if (session == null) throw new SecurityException();
   return session;
  } catch (IllegalStateException changing) { throw new SecurityException(changing); }
 }

 private static String sha256Hex(String value) throws Exception {
  byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
  StringBuilder name = new StringBuilder(64);
  for (byte b : digest) name.append(String.format(Locale.ROOT, "%02x", b & 0xff));
  return name.toString();
 }

 private static String jsonString(String value) {
  StringBuilder out = new StringBuilder(value.length() + 2).append('"');
  for (int i = 0; i < value.length(); i++) {
   char c = value.charAt(i);
   if (c == '"' || c == '\\') out.append('\\').append(c);
   else if (c < 0x20) out.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
   else out.append(c);
  }
  return out.append('"').toString();
 }

 static String owner(CloudDeviceAccount.Session account) throws Exception {
  return sha256Hex("grace-files\u0000" + GracePasswordsOwner.storageOwner(account));
 }

 private static String expectedOwner(CloudDeviceAccount.Session account) throws Exception {
  return sha256Hex("[\"grace/files/owner\"," + jsonString(account.accountId()) + "," + jsonString(account.organizationId()) + "]");
 }

 private Lease current(PluginCall call) throws Exception {
  String token = call.getString("lease");
  CloudDeviceAccount.Session currentSession = session();
  synchronized (GracePasswordsOwner.class) {
   if (leaseSession != null && !leaseSession.equals(currentSession)) {
    leases.clear();
    folderIndex.clear();
    leaseSession = null;
   }
   Lease lease = token == null ? null : leases.get(token);
   if (lease == null || !lease.session().equals(currentSession)) throw new SecurityException();
   return lease;
  }
 }

 private boolean isLeaseActive(Lease lease) {
  synchronized (GracePasswordsOwner.class) {
   return lease.equals(leases.get(lease.token()));
  }
 }

 private static String folderKey(Lease lease, String id) {
  return lease.owner() + "/" + id;
 }

 private File library(Lease lease) throws IOException {
  File folder = new File(getContext().getNoBackupFilesDir(), "grace-files/" + lease.owner());
  if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Library unavailable");
  return folder;
 }

 private File batches(Lease lease) throws IOException {
  return new File(library(lease), "mail-" + lease.session().organizationId());
 }

 private static List<File> rows(File parent) throws IOException {
  File[] rows = parent.listFiles(f -> f.isDirectory() && ID.matcher(f.getName()).matches());
  if (rows == null) throw new IOException("Catalog unavailable");
  return Arrays.asList(rows);
 }

 private List<File> catalog(Lease lease) throws IOException {
  return catalog(library(lease), batches(lease));
 }

 private static List<File> catalog(File library, File groups) throws IOException {
  List<File> files = new ArrayList<>(rows(library));
  if (groups.exists()) for (File batch : rows(groups)) files.addAll(rows(batch));
  return files;
 }

 static List<File> saved(Context context) throws Exception {
  CloudDeviceAccount.Session session = GracePasswordsOwner.stableSession(context);
  if (session == null) throw new SecurityException();
  File library = new File(context.getNoBackupFilesDir(), "grace-files/" + owner(session));
  if (!library.isDirectory()) return List.of();
  List<File> files = new ArrayList<>();
  for (File folder : catalog(library, new File(library, "mail-" + session.organizationId()))) {
   try { files.add(item(folder)); }
   catch (IOException damaged) { }
  }
  files.sort(Comparator.comparingLong(File::lastModified).reversed());
  return files;
 }

 private File cacheDir(String owner) {
  File dir = new File(getContext().getCacheDir(), "grace-file-cache/" + owner);
  if (!dir.isDirectory()) dir.mkdirs();
  return dir;
 }

 private File thumbCacheFile(Lease lease, String id, File file) {
  return new File(cacheDir(lease.owner()), id + "-" + file.lastModified() + "-" + file.length() + ".thumb");
 }

 private File pagesCacheFile(Lease lease, String id, File file) {
  return new File(cacheDir(lease.owner()), id + "-" + file.lastModified() + "-" + file.length() + ".pages");
 }

 private void discardCacheFiles(String owner, String id) {
  File dir = new File(getContext().getCacheDir(), "grace-file-cache/" + owner);
  File[] matches = dir.listFiles((d, name) -> name.startsWith(id + "-") && (name.endsWith(".thumb") || name.endsWith(".pages")));
  if (matches != null) for (File match : matches) match.delete();
 }

 private File folder(Lease lease, String id) throws IOException {
  if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
  File root = library(lease);
  File cached = folderIndex.get(folderKey(lease, id));
  if (cached != null && cached.isDirectory() && cached.toPath().normalize().startsWith(root.toPath().normalize())) return cached;
  for (File candidate : catalog(lease)) {
   if (isLeaseActive(lease)) folderIndex.put(folderKey(lease, candidate.getName()), candidate);
   if (candidate.getName().equals(id)) return candidate;
  }
  return null;
 }

 private static void discardDirectory(File folder) {
  File[] children = folder.listFiles();
  if (children != null) for (File child : children) {
   if (child.isDirectory()) discardDirectory(child); else child.delete();
  }
  folder.delete();
 }

 private static File[] folders(File parent) {
  File[] found = parent.listFiles(File::isDirectory);
  return found == null ? new File[0] : found;
 }

 private void sweepFolder(String owner, File parent) {
  for (File folder : folders(parent)) {
   String name = folder.getName();
   if (name.startsWith(STAGED) && staged.values().stream().noneMatch(stage -> stage.in(folder))
     && (scan == null || !folder.equals(scan.folder()))) discardDirectory(folder);
   if (!name.startsWith(HELD) && !name.startsWith(LEGACY_REMOVED)) continue;
   if (held != null && held.folder().equals(folder)) continue;
   discardCacheFiles(owner, name.substring(name.indexOf('-') + 1));
   discardDirectory(folder);
  }
  if (ID.matcher(parent.getName()).matches()) parent.delete();
 }

 // spec/app/files.md, "Delete takes the photo or paper away at once, with Undo, and does not delete its source email"
 private void sweepDeleted() {
  for (File owner : folders(new File(getContext().getNoBackupFilesDir(), "grace-files"))) {
   sweepFolder(owner.getName(), owner);
   for (File groups : folders(owner)) {
    if (groups.getName().startsWith("mail-")) for (File batch : folders(groups)) sweepFolder(owner.getName(), batch);
   }
  }
 }

 private void forgetHeld() {
  held = null;
  sweepDeleted();
 }

 private static long bytesIn(File file) {
  File[] children = file.listFiles();
  if (children == null) return file.length();
  long total = 0;
  for (File child : children) total += bytesIn(child);
  return total;
 }

 private void requireRoom(Lease lease) throws IOException {
  File library = library(lease);
  if (bytesIn(library) > LIBRARY_BYTES) throw new Refusal("The library is full", "library_full");
  if (library.getUsableSpace() < FREE_BYTES) throw new Refusal("The tablet is almost full", "storage_full");
 }

 @Override public void load() {
  disk.execute(this::sweepDeleted);
 }

 private static String kind(String name) {
  String lower = name.toLowerCase(Locale.ROOT);
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.matches(".*\\.(jpg|jpeg|png|webp|heic|heif)$")) return "photo";
  return "";
 }

 private static String displayName(String value, String expected) {
  String name = value == null ? "" : value.replaceAll("[\\p{Cntrl}/\\\\]", "").trim();
  if (name.startsWith(".") || name.length() > 180 || !expected.equals(kind(name))) throw new IllegalArgumentException();
  return name;
 }

 private static String keptName(String wanted, String ending) {
  String name = wanted == null ? "" : wanted.replaceAll("[\\p{Cc}\\p{Zl}\\p{Zp}/\\\\]", "").replaceAll("^[.\\s]+", "").trim();
  String lower = name.toLowerCase(Locale.ROOT);
  boolean right = lower.endsWith("." + ending) || "jpg".equals(ending) && lower.endsWith(".jpeg");
  String tail = right ? name.substring(name.lastIndexOf('.')) : "." + ending;
  String stem = right || lower.matches(".*\\.(pdf|jpe?g|png|webp|heic|heif|avif|gif|bmp)") ? name.substring(0, name.lastIndexOf('.')).trim() : name;
  if (stem.isEmpty()) stem = "pdf".equals(ending) ? "Paper" : "Photo";
  while (stem.length() + tail.length() > 180 || (stem + tail).getBytes(StandardCharsets.UTF_8).length > 255) {
   stem = stem.substring(0, stem.offsetByCodePoints(stem.length(), -1));
  }
  return stem + tail;
 }

 private static String form(String head, String type) {
  if (head.startsWith("\u00ff\u00d8\u00ff")) return "jpg";
  if (head.startsWith("\u0089PNG")) return "png";
  if (head.startsWith("RIFF") && head.startsWith("WEBP", 8)) return "webp";
  if (head.contains("%PDF-")) return "pdf";
  boolean picture = head.startsWith("GIF8") || head.startsWith("BM")
    || head.startsWith("ftyp", 4) && Pattern.compile("hei[cxms]|hev[cx]|mif1|msf1|avi[fs]").matcher(head.substring(0, Math.min(head.length(), 64))).find()
    || type != null && type.startsWith("image/");
  return picture ? "picture" : "";
 }

 record Fit(int side) implements ImageDecoder.OnHeaderDecodedListener {
  @Override public void onHeaderDecoded(ImageDecoder decoder, ImageDecoder.ImageInfo info, ImageDecoder.Source source) {
   int width = info.getSize().getWidth(), height = info.getSize().getHeight();
   float scale = Math.min(1f, (float) side / Math.max(width, height));
   decoder.setTargetSize(Math.max(1, Math.round(scale * width)), Math.max(1, Math.round(scale * height)));
   decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
  }
 }

 private static File converted(File original, String wanted) throws IOException {
  Bitmap bitmap;
  try { bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(original), new Fit(MAX_SIDE)); }
  catch (IOException unknown) { throw new Refusal("This kind of file is not kept", "not_supported"); }
  try {
   boolean seeThrough = bitmap.hasAlpha();
   File file = new File(original.getParentFile(), keptName(wanted, seeThrough ? "png" : "jpg"));
   try (FileOutputStream output = new FileOutputStream(file)) {
    if (!bitmap.compress(seeThrough ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 92, output)) throw new IOException("Photo unavailable");
    output.getFD().sync();
   }
   if (file.length() > MAX_BYTES) throw new Refusal("The file is too large", "too_large");
   return file;
  } finally { bitmap.recycle(); }
 }

 // spec/app/files.md, "A photo taken or a file chosen on the device has its own local source identity"
 private static File recognized(File original, String wanted, String type) throws IOException {
  byte[] head = new byte[1024];
  int length = 0;
  try (InputStream content = Files.newInputStream(original.toPath())) {
   int count;
   while (length < head.length && (count = content.read(head, length, head.length - length)) > 0) length += count;
  }
  String form = form(new String(head, 0, length, StandardCharsets.ISO_8859_1), type);
  if (form.isEmpty()) throw new Refusal("This kind of file is not kept", "not_supported");
  File file;
  if ("picture".equals(form)) {
   file = converted(original, wanted);
   original.delete();
  } else {
   file = new File(original.getParentFile(), keptName(wanted, form));
   Files.move(original.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE);
  }
  return file;
 }

 private static PdfRenderer openPdf(File file) throws IOException {
  ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
  try { return new PdfRenderer(descriptor); }
  catch (SecurityException locked) {
   descriptor.close();
   throw new Refusal("The paper is locked with a password", "locked_paper");
  } catch (IOException damaged) {
   descriptor.close();
   throw new Refusal("The paper is damaged", "damaged_file");
  }
 }

 private interface PageWork<T> { T with(PdfRenderer.Page page) throws IOException; }

 private static <T> T onPage(File file, int page, PageWork<T> work) throws IOException {
  try (PdfRenderer pdf = openPdf(file)) {
   if (page < 1 || page > pdf.getPageCount()) throw new IllegalArgumentException();
   try (PdfRenderer.Page selected = pdf.openPage(page - 1)) { return work.with(selected); }
  }
 }

 private static Bitmap drawnPage(File file, int page, int width, int side) throws IOException {
  return onPage(file, page, selected -> {
   int longest = Math.max(selected.getWidth(), selected.getHeight());
   float scale = Math.min((float) width / selected.getWidth(), (float) side / longest);
   Bitmap bitmap = Bitmap.createBitmap(Math.max(1, Math.round(scale * selected.getWidth())), Math.max(1, Math.round(scale * selected.getHeight())), Bitmap.Config.ARGB_8888);
   bitmap.eraseColor(Color.WHITE);
   selected.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
   return bitmap;
  });
 }

 private File chosen(Lease lease, String id) throws IOException {
  if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
  File folder = folder(lease, id);
  if (folder == null) throw new IOException("File unavailable");
  return item(folder);
 }

 private static byte[] smallerCopy(Bitmap picture) throws IOException {
  Bitmap flat = picture;
  if (picture.hasAlpha()) {
   flat = Bitmap.createBitmap(picture.getWidth(), picture.getHeight(), Bitmap.Config.ARGB_8888);
   flat.eraseColor(Color.WHITE);
   new Canvas(flat).drawBitmap(picture, 0, 0, null);
  }
  try {
   for (int quality = 85; quality >= 40; quality -= 15) {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    if (!flat.compress(Bitmap.CompressFormat.JPEG, quality, bytes)) throw new IOException("Copy unavailable");
    if (bytes.size() <= MAX_COPY_BYTES) return bytes.toByteArray();
   }
   throw new Refusal("The picture is too large to send", "too_large");
  } finally { if (flat != picture) flat.recycle(); }
 }

 private static File item(File directory) throws IOException {
  File[] children = directory.listFiles(file -> file.isFile() && !kind(file.getName()).isEmpty());
  if (children == null || children.length != 1) throw new IOException("File unavailable");
  return children[0];
 }

 private int pages(Lease lease, String id, File file, boolean cache) throws IOException {
  if (!"pdf".equals(kind(file.getName()))) return 0;
  File cached = cache ? pagesCacheFile(lease, id, file) : null;
  if (cached != null && cached.isFile()) {
   try {
    int count = Integer.parseInt(new String(Files.readAllBytes(cached.toPath()), StandardCharsets.UTF_8).trim());
    if (count >= 1 && count <= 1000) return count;
   } catch (Exception ignored) { }
  }
  try (PdfRenderer pdf = openPdf(file)) {
   int count = pdf.getPageCount();
   if (count < 1 || count > 1000) throw new IOException("Unsupported document");
   if (cached != null) {
    File temp = new File(cacheDir(lease.owner()), ".tmp-" + UUID.randomUUID() + ".pages");
    try {
     Files.write(temp.toPath(), Integer.toString(count).getBytes(StandardCharsets.UTF_8));
     Files.move(temp.toPath(), cached.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    } catch (IOException ignored) {
     temp.delete();
    }
   }
   return count;
  }
 }

 private JSObject entry(Lease lease, String id, File file, boolean cachePages) throws IOException {
  JSObject entry = new JSObject().put("id", id).put("name", file.getName())
    .put("kind", new File(file.getParentFile(), SCAN_FILE).isFile() ? "scan" : kind(file.getName()))
    .put("savedAt", file.lastModified()).put("pages", pages(lease, id, file, cachePages));
  try {
   JSONObject metadata = metadata(file.getParentFile());
   if (metadata != null) entry.put("source", metadata.getJSONObject("source")).put("version", metadata.getString("version"));
   if (metadata != null && !metadata.optString("from").isEmpty()) entry.put("from", metadata.getString("from"));
   if (metadata != null && !metadata.optString("subject").isEmpty()) entry.put("subject", metadata.getString("subject"));
  } catch (JSONException invalid) { throw new IOException("Invalid attachment metadata", invalid); }
  File website = new File(file.getParentFile(), WEBSITE_FILE);
  if (website.isFile()) {
   String address = new String(Files.readAllBytes(website.toPath()), StandardCharsets.UTF_8);
   if (!WEBSITE.matcher(address).matches()) throw new IOException("Website unavailable");
   entry.put("website", address).put("from", Uri.parse(address).getHost());
  }
  File binding = new File(file.getParentFile(), SOURCE_FILE);
  if (binding.isFile()) {
   String[] parts = new String(Files.readAllBytes(binding.toPath()), StandardCharsets.UTF_8).split("\n", -1);
   if (parts.length != 2 || !parts[0].matches("[0-9a-f]{64}") || !parts[1].matches("[0-9a-f]{64}")) throw new IOException("Attachment identity unavailable");
   entry.put("attachmentSource", parts[0]).put("attachmentSha256", parts[1]);
  }
  return entry;
 }

 private static JSONObject metadata(File folder) throws IOException, JSONException {
  File file = new File(folder, SOURCE);
  return file.isFile() ? new JSONObject(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8)) : null;
 }

 private static Source savedSource(File folder) {
  try {
   JSONObject metadata = metadata(folder);
   return metadata == null ? null : Source.from(metadata.getJSONObject("source"));
  } catch (IOException | JSONException | IllegalArgumentException damaged) { return null; }
 }

 private void discardStaged(Predicate<Stage> unwanted) {
  staged.values().removeIf(stage -> {
   if (!unwanted.test(stage)) return false;
   discard(stage);
   return true;
  });
 }

 private static void discard(Stage stage) {
  if (stage.temporary() == null) return;
  discardDirectory(stage.temporary().getParentFile());
 }

 private void discardScan() {
  if (scan != null) discardDirectory(scan.folder());
  scan = null;
 }

 @PluginMethod public void open(PluginCall call) {
  perform(call, () -> {
   var session = session();
   String expected = call.getString("owner");
   if (expected != null && !expected.equals(expectedOwner(session)) && !expected.equals(owner(session))) throw new SecurityException();
   discardStaged(stage -> !stage.lease().session().equals(session));
   if (scan != null && !scan.lease().session().equals(session)) discardScan();
   Lease lease = new Lease(UUID.randomUUID().toString(), owner(session), session);
   library(lease);
   File[] abandoned = batches(lease).listFiles(f -> f.isDirectory() && f.getName().startsWith(".pending-"));
   if (abandoned != null) for (File f : abandoned) discardDirectory(f);
   synchronized (GracePasswordsOwner.class) {
    if (!session.equals(session())) throw new SecurityException();
    if (!session.equals(leaseSession)) {
     leases.clear();
     folderIndex.clear();
     leaseSession = session;
    }
    leases.put(lease.token(), lease);
   }
   if (held != null && !held.lease().session().equals(session)) held = null;
   sweepDeleted();
   call.resolve(new JSObject().put("lease", lease.token()));
  });
 }

 @PluginMethod public void close(PluginCall call) {
  Lease lease;
  String token = call.getString("lease");
  synchronized (GracePasswordsOwner.class) {
   lease = token == null ? null : leases.remove(token);
   if (leases.isEmpty()) {
    folderIndex.clear();
    leaseSession = null;
   }
  }
  perform(call, () -> {
   discardStaged(stage -> stage.lease().equals(lease));
   if (lease != null && scan != null && scan.lease().equals(lease)) discardScan();
   if (held != null && held.lease().token().equals(token)) forgetHeld();
   call.resolve();
  });
 }

 @PluginMethod public void list(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   List<File> files = catalog(lease);
   String prefix = lease.owner() + "/";
   folderIndex.keySet().removeIf(k -> k.startsWith(prefix));
   if (isLeaseActive(lease)) for (File candidate : files) folderIndex.put(folderKey(lease, candidate.getName()), candidate);
   List<JSObject> entries = new ArrayList<>();
   for (File folder : files) {
    try { entries.add(entry(lease, folder.getName(), item(folder), true)); }
    catch (IOException | RuntimeException damaged) { }
   }
   entries.sort(Comparator.comparingLong((JSObject entry) -> entry.optLong("savedAt")).reversed());
   JSArray catalog = new JSArray();
   for (JSObject entry : entries) catalog.put(entry);
   current(call);
   call.resolve(new JSObject().put("entries", catalog).put("damaged", files.size() - entries.size()));
  });
 }

 @PluginMethod public void preview(PluginCall call) {
  performOn(previews, call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   File file = chosen(lease, id);
   int page = call.getInt("page", 0);
   boolean small = Boolean.TRUE.equals(call.getBoolean("small"));
   int size = small ? THUMB_SIDE : Math.max(WHOLE_WIDTH, Math.min(call.getInt("width", WHOLE_WIDTH), LARGEST_WIDTH));
   boolean isPdf = "pdf".equals(kind(file.getName()));
   if (small && !isPdf && page == 0) {
    File cachedThumb = thumbCacheFile(lease, id, file);
    if (cachedThumb.isFile()) {
     byte[] cachedBytes = Files.readAllBytes(cachedThumb.toPath());
     if (cachedBytes.length > 0 && cachedBytes.length <= MAX_THUMB_BYTES) {
      current(call);
      call.resolve(new JSObject().put("id", id).put("page", page).put("image", "data:image/jpeg;base64," + Base64.encodeToString(cachedBytes, Base64.NO_WRAP)));
      return;
     }
    }
   }
   Bitmap bitmap;
   if (isPdf) {
    bitmap = small ? drawnPage(file, page, size, size) : drawnPage(file, page, size, MAX_SIDE);
   } else {
    if (page != 0) throw new IllegalArgumentException();
    bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), new Fit(size));
   }
   try {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 80, bytes) || bytes.size() > (small ? MAX_THUMB_BYTES : MAX_PREVIEW_BYTES)) throw new IOException("Preview unavailable");
    byte[] jpeg = bytes.toByteArray();
    if (small && !isPdf && page == 0) {
     File target = thumbCacheFile(lease, id, file);
     File temp = new File(cacheDir(lease.owner()), id + "-" + UUID.randomUUID() + ".tmp.thumb");
     try {
      Files.write(temp.toPath(), jpeg);
      Files.move(temp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
      if (!file.isFile()) target.delete();
     } catch (IOException ignored) {
      temp.delete();
     }
    }
    current(call);
    call.resolve(new JSObject().put("id", id).put("page", page).put("image", "data:image/jpeg;base64," + Base64.encodeToString(jpeg, Base64.NO_WRAP)));
   } finally { bitmap.recycle(); }
  });
 }

 // spec/app/files.md, "A picture leaves the tablet only as a smaller copy without its location"
 @PluginMethod public void sendingCopy(PluginCall call) {
  performOn(previews, call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   File file = chosen(lease, id);
   int page = call.getInt("page", 0);
   boolean isPdf = "pdf".equals(kind(file.getName()));
   if (!isPdf && page != 0) throw new IllegalArgumentException();
   Bitmap picture = isPdf ? drawnPage(file, page, COPY_SIDE, COPY_SIDE) : ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), new Fit(COPY_SIDE));
   try {
    byte[] copy = smallerCopy(picture);
    current(call);
    call.resolve(new JSObject().put("id", id).put("page", page).put("longest", Math.max(picture.getWidth(), picture.getHeight()))
      .put("data", Base64.encodeToString(copy, Base64.NO_WRAP)));
   } finally { picture.recycle(); }
  });
 }

 // spec/app/files.md, "The words of a page come only from that page, and a page without words says so"
 @PluginMethod public void pageText(PluginCall call) {
  performOn(previews, call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   File file = chosen(lease, id);
   int page = call.getInt("page", 0);
   boolean looked = Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM;
   String words = onPage(file, page, selected -> {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return "";
    StringBuilder read = new StringBuilder();
    for (PdfPageTextContent part : selected.getTextContents()) read.append(part.getText()).append('\n');
    return read.substring(0, Math.min(read.length(), MAX_PAGE_CHARS)).trim();
   });
   current(call);
   call.resolve(new JSObject().put("id", id).put("page", page).put("text", words).put("looked", looked));
  });
 }

 @PluginMethod public void content(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   File file = chosen(lease, id);
   String data = Base64.encodeToString(Files.readAllBytes(file.toPath()), Base64.NO_WRAP);
   current(call);
   call.resolve(new JSObject().put("id", id).put("mimeType", mimeType(file.getName())).put("data", data));
  });
 }

 static String mimeType(String name) {
  String lower = name.toLowerCase(Locale.ROOT);
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.matches(".*\\.(heic|heif)$")) return "image/heic";
  return "image/jpeg";
 }

 @PluginMethod public void pick(PluginCall call) {
  perform(call, () -> {
   current(call);
   String kind = call.getString("kind", "");
   if (!"pdf".equals(kind) && !"photo".equals(kind)) throw new IllegalArgumentException();
   Activity activity = getActivity();
   if (activity == null) { call.reject("Files unavailable", "files_unavailable"); return; }
   Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("photo".equals(kind) ? "image/*" : "application/pdf")
     .putExtra(DocumentsContract.EXTRA_EXCLUDE_SELF, true);
   activity.runOnUiThread(() -> {
    try { startActivityForResult(call, intent, "picked"); }
    catch (RuntimeException failed) { call.reject("Document picker unavailable", "files_unavailable"); }
   });
  });
 }

 @ActivityCallback private void picked(PluginCall call, ActivityResult result) {
  if (call == null) return;
  Uri uri = result.getData() == null ? null : result.getData().getData();
  if (result.getResultCode() != Activity.RESULT_OK || uri == null) { call.reject("Nothing was chosen", "cancelled"); return; }
  perform(call, () -> {
   current(call);
   Chosen chosen = chosen(uri);
   try (InputStream content = contents(uri)) { offer(call, intake(call, chosen, content, 0)); }
  });
 }

 private Chosen chosen(Uri uri) throws IOException {
  var provider = getContext().getContentResolver();
  try (Cursor rows = provider.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
   return new Chosen(rows != null && rows.moveToFirst() ? rows.getString(0) : null, provider.getType(uri));
  } catch (RuntimeException refused) { throw new IOException("The file's provider refused it", refused); }
 }

 private InputStream contents(Uri uri) throws IOException {
  try { return getContext().getContentResolver().openInputStream(uri); }
  catch (RuntimeException refused) { throw new IOException("The file's provider refused it", refused); }
 }

 @PluginMethod public void capture(PluginCall call) { photograph(call, "captured"); }

 // spec/app/files.md, "A scan is one paper made of the pages she photographed, in order"
 @PluginMethod public void scanPage(PluginCall call) { photograph(call, "scanned"); }

 private void photograph(PluginCall call, String then) {
  perform(call, () -> {
   current(call);
   Activity activity = getActivity();
   if (activity == null) { call.reject("Camera unavailable", "files_unavailable"); return; }
   if (!getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) throw new Refusal("This tablet has no camera", "no_camera");
   if (getPermissionState("camera") != PermissionState.GRANTED) {
    activity.runOnUiThread(() -> requestPermissionForAlias("camera", call, "captured".equals(then) ? "cameraAllowed" : "scanAllowed"));
    return;
   }
   File folder = new File(getContext().getCacheDir(), "grace-capture");
   if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Capture unavailable");
   File destination = File.createTempFile("capture-", ".jpg", folder);
   call.getData().put("capture", destination.getName());
   Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".grace.capture", destination);
   Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
     .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
   intent.setClipData(ClipData.newRawUri("Photo", uri));
   activity.runOnUiThread(() -> {
    try { startActivityForResult(call, intent, then); }
    catch (ActivityNotFoundException missing) { destination.delete(); call.reject("This tablet has no camera app", "no_camera"); }
    catch (RuntimeException failed) { destination.delete(); call.reject("Camera unavailable", "files_unavailable"); }
   });
  });
 }

 @PermissionCallback private void cameraAllowed(PluginCall call) { allowed(call, "captured"); }

 @PermissionCallback private void scanAllowed(PluginCall call) { allowed(call, "scanned"); }

 private void allowed(PluginCall call, String then) {
  if (call == null) return;
  if (getPermissionState("camera") == PermissionState.GRANTED) photograph(call, then);
  else call.reject("Camera permission was declined", "camera_refused");
 }

 private interface Photographed { void with(File photo) throws Exception; }

 private void photographed(PluginCall call, ActivityResult result, Photographed work) {
  if (call == null) return;
  String name = call.getString("capture", "");
  if (!name.matches("capture-[0-9]+\\.jpg")) { call.reject("Capture unavailable", "files_unavailable"); return; }
  File file = new File(getContext().getCacheDir(), "grace-capture/" + name);
  perform(call, () -> {
   try {
    if (result.getResultCode() != Activity.RESULT_OK) { call.reject("No photo was taken", "cancelled"); return; }
    work.with(file);
   } finally { file.delete(); }
  });
 }

 private static String takenName(String what, long takenAt) {
  return what + " " + TAKEN.format(Instant.ofEpochMilli(takenAt).atZone(ZoneId.systemDefault()));
 }

 @ActivityCallback void captured(PluginCall call, ActivityResult result) {
  photographed(call, result, file -> {
   long takenAt = file.lastModified() > 0 ? file.lastModified() : System.currentTimeMillis();
   Chosen photo = new Chosen(takenName("Photo", takenAt), "image/jpeg");
   try (InputStream content = Files.newInputStream(file.toPath())) { offer(call, intake(call, photo, content, takenAt)); }
  });
 }

 @ActivityCallback void scanned(PluginCall call, ActivityResult result) {
  photographed(call, result, photo -> {
   Lease lease = current(call);
   requireRoom(lease);
   if (scan == null || !scan.lease().equals(lease)) {
    discardScan();
    File folder = new File(library(lease), STAGED + UUID.randomUUID());
    if (!folder.mkdir()) throw new IOException("Cannot stage");
    scan = new Scan(lease, folder);
   }
   String id = UUID.randomUUID().toString();
   File page = scan.page(id);
   boolean cut;
   try { cut = GracePaperScan.page(photo, page); }
   catch (ImageDecoder.DecodeException damaged) { throw new Refusal("The photo is damaged", "damaged_file"); }
   current(call);
   call.resolve(new JSObject().put("id", id).put("cut", cut)
     .put("image", "data:image/jpeg;base64," + Base64.encodeToString(Files.readAllBytes(page.toPath()), Base64.NO_WRAP)));
  });
 }

 @PluginMethod public void finishScan(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   if (scan == null || !scan.lease().equals(lease)) throw new IOException("Nothing was scanned");
   JSArray order = call.getArray("pages");
   if (order == null || order.length() < 1 || order.length() > MAX_SCAN_PAGES) throw new IllegalArgumentException();
   List<File> pages = new ArrayList<>();
   for (int i = 0; i < order.length(); i++) {
    String id = order.getString(i);
    if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
    pages.add(scan.page(id));
   }
   requireRoom(lease);
   File folder = new File(library(lease), STAGED + UUID.randomUUID());
   if (!folder.mkdir()) throw new IOException("Cannot stage");
   try {
    File paper = new File(folder, keptName(takenName("Scan", System.currentTimeMillis()), "pdf"));
    GracePaperScan.paper(pages, paper);
    if (paper.length() > MAX_BYTES) throw new Refusal("The file is too large", "too_large");
    if (!new File(folder, SCAN_FILE).createNewFile()) throw new IOException("Cannot stage");
    offer(call, ready(call, lease, UUID.randomUUID().toString(), paper, null));
   } catch (Exception failed) {
    discardDirectory(folder);
    throw failed;
   }
  });
 }

 @PluginMethod public void cancelScan(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   discardStaged(stage -> stage.lease().equals(lease) && "scan".equals(stage.entry().getString("kind")));
   discardScan();
   call.resolve();
  });
 }

 // spec/app/files.md, "A file a website gave keeps that website as its source"
 @PluginMethod public void importDownload(PluginCall call) {
  perform(call, () -> {
   current(call);
   String name = call.getString("name", "");
   String website = call.getString("website", "");
   if (name.isEmpty() || !WEBSITE.matcher(website).matches()) throw new IllegalArgumentException();
   Uri copy = download(name, call.getLong("since", 0L));
   try (InputStream content = contents(copy)) {
    offer(call, intake(call, new Chosen(name, call.getString("type"), website), content, 0).of(copy));
   }
  });
 }

 private Uri download(String name, long since) throws IOException {
  String[] columns = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME };
  String mine = MediaStore.MediaColumns.OWNER_PACKAGE_NAME + "=? AND " + MediaStore.MediaColumns.IS_PENDING + "=0 AND " + MediaStore.MediaColumns.DATE_ADDED + ">=?";
  Uri found = null;
  try (Cursor rows = getContext().getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, columns, mine,
    new String[]{ getContext().getPackageName(), Long.toString(since / 1000) }, null)) {
   while (rows != null && rows.moveToNext()) {
    String saved = rows.getString(1);
    if (saved == null || !saved.matches("(?s)[0-9a-f]{8}-.+") || !sameDownload(saved.substring(9), name)) continue;
    if (found != null) throw new IOException("More than one download matches");
    found = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, rows.getLong(0));
   }
  } catch (RuntimeException refused) { throw new IOException("Downloads unavailable", refused); }
  if (found == null) throw new IOException("The download was not found");
  return found;
 }

 private static boolean sameDownload(String saved, String name) {
  return saved.equals(name) || saved.startsWith(name + ".");
 }

 private void offer(PluginCall call, Stage candidate) {
  discardStaged(stage -> stage.lease().equals(candidate.lease()) || stage.id().equals(candidate.id()));
  staged.put(candidate.id(), candidate);
  call.resolve(candidate.entry());
 }

 private Stage intake(PluginCall call, Chosen chosen, InputStream content, long takenAt) throws Exception {
  Lease lease = current(call);
  if (content == null) throw new IOException("File unavailable");
  requireRoom(lease);
  File folder = new File(library(lease), STAGED + UUID.randomUUID());
  if (!folder.mkdir()) throw new IOException("Cannot stage");
  try {
   File original = new File(folder, ".original");
   copy(content, original);
   File file = recognized(original, chosen.name(), chosen.type());
   if (takenAt > 0 && !file.setLastModified(takenAt)) throw new IOException("Photo date unavailable");
   if (chosen.website() != null) Files.write(new File(folder, WEBSITE_FILE).toPath(), chosen.website().getBytes(StandardCharsets.UTF_8));
   return ready(call, lease, UUID.randomUUID().toString(), file, null);
  } catch (Exception failed) {
   discardDirectory(folder);
   throw failed;
  }
 }

 private Stage stage(PluginCall call, String name, InputStream content) throws Exception {
  return stage(call, name, content, UUID.randomUUID().toString(), null);
 }

 private Stage stage(PluginCall call, String name, InputStream content, String id, AttachmentSource source) throws Exception {
  Lease lease = current(call);
  if (content == null) throw new IOException("File unavailable");
  requireRoom(lease);
  return stage(call, lease, new File(library(lease), STAGED + UUID.randomUUID()), id, name, content, source);
 }

 private Stage stage(PluginCall call, Lease lease, File folder, String id, String name, InputStream content, AttachmentSource source) throws Exception {
  if (!folder.mkdir()) throw new IOException("Cannot stage");
  try {
   File file = new File(folder, name);
   copy(content, file);
   return ready(call, lease, id, file, source);
  } catch (Exception failed) {
   discardDirectory(folder);
   throw failed;
  }
 }

 private static void copy(InputStream content, File file) throws IOException {
  try (FileOutputStream output = new FileOutputStream(file)) {
   byte[] buffer = new byte[32_768];
   long copied = 0;
   int count;
   while ((count = content.read(buffer)) != -1) {
    copied += count;
    if (copied > MAX_BYTES) throw new Refusal("The file is too large", "too_large");
    output.write(buffer, 0, count);
   }
   if (copied == 0) throw new Refusal("The file is empty", "damaged_file");
   output.getFD().sync();
  }
 }

 private Stage ready(PluginCall call, Lease lease, String id, File file, AttachmentSource source) throws Exception {
  if ("photo".equals(kind(file.getName()))) {
   try { ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), new Fit(1)).recycle(); }
   catch (IOException damaged) { throw new Refusal("The photo is damaged", "damaged_file"); }
  }
  if (source != null) {
   try (var output = new FileOutputStream(new File(file.getParentFile(), SOURCE_FILE))) {
    output.write((source.identity() + "\n" + source.sha()).getBytes(StandardCharsets.UTF_8));
    output.getFD().sync();
   }
  }
  JSObject entry = entry(lease, id, file, false);
  requireRoom(lease);
  current(call);
  return new Stage(lease, id, file, entry, source, null);
 }

 @PluginMethod public void save(PluginCall call) {
  perform(call, () -> {
   current(call);
   String name = call.getString("name", "");
   String type = kind(name);
   String data = call.getString("data", "");
   if (type.isEmpty()) throw new Refusal("This kind of file is not kept", "not_supported");
   if (data.length() > 4 * ((MAX_BYTES + 2) / 3)) throw new Refusal("The file is too large", "too_large");
   try (InputStream content = new ByteArrayInputStream(Base64.decode(data, Base64.DEFAULT))) {
    Stage attachment = stage(call, displayName(name, type), content);
    try { publish(call, attachment); }
    finally { discard(attachment); }
    call.resolve(attachment.entry());
   }
  });
 }

 void offerManagedImport(String ticket) {
  disk.execute(() -> {
   pendingImport = null;
   try {
    var owner = GracePasswordsOwner.stableSession(getContext());
    if (owner != null) pendingImport = new PendingImport(UUID.randomUUID().toString(), ticket, owner, SystemClock.elapsedRealtime() + IMPORT_TTL);
   } catch (Exception unavailable) { }
   notifyListeners("attachmentImportChanged", new JSObject(), true);
  });
 }

 private void requireImportOwner(CloudDeviceAccount.Session owner) throws Exception {
  if (!owner.equals(GracePasswordsOwner.stableSession(getContext()))) throw new SecurityException();
 }

 private PendingImport currentImport() {
  var request = pendingImport;
  if (request != null) {
   try {
    requireImportOwner(request.owner());
    if (SystemClock.elapsedRealtime() < request.deadline()) return request;
   } catch (Exception unavailable) { }
   pendingImport = null;
  }
  return null;
 }

 @PluginMethod public void attachmentImport(PluginCall call) {
  perform(call, () -> {
   var request = currentImport();
   call.resolve(request == null ? new JSObject() : new JSObject().put("id", request.id()));
  });
 }

 @PluginMethod public void cancelAttachmentImport(PluginCall call) {
  perform(call, () -> {
   var request = currentImport();
   if (request != null && request.id().equals(call.getString("request"))) pendingImport = null;
   call.resolve();
  });
 }

 @PluginMethod public void stageAttachmentImport(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   var request = currentImport();
   if (request == null || !request.id().equals(call.getString("request"))) throw new SecurityException();
   var receipt = ManagedAttachmentImport.fetch(request.ticket(), request.owner());
   if (currentImport() != request || !lease.equals(current(call))) throw new SecurityException();
   var source = new AttachmentSource(receipt.source(), receipt.sha(), request);
   String raw = receipt.source();
   String id = raw.substring(0, 8) + "-" + raw.substring(8, 12) + "-" + raw.substring(12, 16) + "-" + raw.substring(16, 20) + "-" + raw.substring(20, 32);
   File destination = new File(library(lease), id);
   var candidate = destination.exists()
    ? new Stage(lease, id, null, existingImport(lease, destination, id, source), source, null)
    : stage(call, displayName(receipt.name(), kind(receipt.name())), new ByteArrayInputStream(receipt.bytes()), id, source);
   offer(call, candidate);
  });
 }

 private JSObject existingImport(Lease lease, File destination, String id, AttachmentSource source) throws Exception {
  File saved = item(destination);
  JSObject entry = entry(lease, id, saved, true);
  if (!source.identity().equals(entry.getString("attachmentSource")) || !source.sha().equals(entry.getString("attachmentSha256")) ||
      saved.length() > MAX_BYTES || !source.sha().equals(ManagedAttachmentImport.hash(Files.readAllBytes(saved.toPath())))) throw new IOException("Attachment collision");
  return entry;
 }

 @PluginMethod public void remove(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
   File folder = folder(lease, id);
   forgetHeld();
   if (folder != null) {
    File kept = new File(folder.getParentFile(), HELD + id);
    moveCurrent(call, lease, folder, kept);
    held = new Held(lease, kept);
    folderIndex.remove(folderKey(lease, id));
    discardCacheFiles(lease.owner(), id);
   }
   call.resolve();
  });
 }

 private Held held(Lease lease, String id) {
  if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
  return held != null && held.lease().equals(lease) && held.is(id) ? held : null;
 }

 @PluginMethod public void restore(PluginCall call) {
  Lease lease;
  synchronized (GracePasswordsOwner.class) { lease = leases.get(call.getString("lease")); }
  perform(call, () -> {
   if (lease == null) throw new SecurityException();
   String id = call.getString("id", "");
   Held kept = held(lease, id);
   if (kept == null) throw new IOException("File no longer held");
   if (folder(lease, id) != null) throw new IOException("Already saved");
   Source source = savedSource(kept.folder());
   if (source != null) for (File saved : catalog(lease)) if (source.equals(savedSource(saved))) throw new IOException("Already saved");
   JSObject entry = entry(lease, id, item(kept.folder()), false);
   File folder = new File(kept.folder().getParentFile(), id);
   synchronized (GracePasswordsOwner.class) {
    if (!lease.session().equals(session())) throw new SecurityException();
    Files.move(kept.folder().toPath(), folder.toPath(), StandardCopyOption.ATOMIC_MOVE);
   }
   held = null;
   GraceLibraryProvider.changed(getContext());
   if (isLeaseActive(lease)) folderIndex.put(folderKey(lease, id), folder);
   call.resolve(entry);
  });
 }

 @PluginMethod public void forget(PluginCall call) {
  perform(call, () -> {
   if (held(current(call), call.getString("id", "")) != null) forgetHeld();
   call.resolve();
  });
 }

 @PluginMethod public void commit(PluginCall call) {
  perform(call, () -> {
   String id = call.getString("id", "");
   Stage candidate = staged.get(id);
   if (candidate == null) throw new SecurityException();
   publish(call, candidate);
   staged.remove(id);
   if (candidate.copy() != null) removeCopy(candidate.copy());
   call.resolve(new JSObject().put("id", id));
  });
 }

 private void removeCopy(Uri copy) {
  try { getContext().getContentResolver().delete(copy, null, null); }
  catch (RuntimeException kept) { }
 }

 private void publish(PluginCall call, Stage candidate) throws Exception {
  Lease lease = current(call);
  if (!candidate.lease().equals(lease)) throw new SecurityException();
  File destination = new File(library(lease), candidate.id());
  synchronized (GracePasswordsOwner.class) {
   if (!lease.equals(current(call))) throw new SecurityException();
   if (candidate.source() != null && currentImport() != candidate.source().request()) throw new SecurityException();
   if (destination.exists()) {
    if (candidate.source() == null) throw new IOException("Already saved");
    existingImport(lease, destination, candidate.id(), candidate.source());
   } else {
    if (candidate.temporary() == null) throw new IOException("Attachment no longer saved");
    Files.move(candidate.temporary().getParentFile().toPath(), destination.toPath(), StandardCopyOption.ATOMIC_MOVE);
    folderIndex.put(folderKey(lease, candidate.id()), destination);
   }
  }
  if (candidate.source() != null) pendingImport = null;
  discard(candidate);
  GraceLibraryProvider.changed(getContext());
 }

 private void moveCurrent(PluginCall call, Lease lease, File from, File to) throws Exception {
  synchronized (GracePasswordsOwner.class) {
   if (!lease.equals(current(call))) throw new SecurityException();
   Files.move(from.toPath(), to.toPath(), StandardCopyOption.ATOMIC_MOVE);
  }
  GraceLibraryProvider.changed(getContext());
 }

 private static String text(JSONObject object, String field) throws JSONException {
  Object value = object.get(field);
  if (!(value instanceof String result) || result.isEmpty()) throw new IllegalArgumentException();
  return result;
 }

 private static Attachment attachment(JSONObject input) throws Exception {
  JSONObject raw = input.getJSONObject("file");
  String name = text(raw, "name");
  String kind = kind(name);
  String declared = text(raw, "kind");
  if (!(kind.equals("photo") && declared.equals("Photo") || kind.equals("pdf") && declared.equals("Pdf"))
      || !name.equals(displayName(name, kind))) throw new IllegalArgumentException();
  JSONObject source = new JSONObject();
  for (String field : new String[]{"id","kind","name","origin","account","container","sourceRef","contentRef"}) source.put(field, text(raw, field));
  Object group = raw.get("group"), savedAt = raw.get("savedAt"), pages = raw.get("pages");
  if (!(group instanceof String) || !(savedAt instanceof Integer || savedAt instanceof Long) || ((Number) savedAt).longValue() < 0
      || !(pages instanceof Integer) || (int) pages < 0) throw new IllegalArgumentException();
  source.put("group", group).put("savedAt", savedAt).put("pages", pages);
  String encoded = text(input, "data");
  if (encoded.length() > 4 * ((MAX_BYTES + 2) / 3)) throw new Refusal("The file is too large", "too_large");
  return new Attachment(source, Source.from(source), text(input, "version"), input.optString("from"), input.optString("subject"), name, Base64.decode(encoded, Base64.DEFAULT));
 }

 @PluginMethod public void saveAttachments(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   JSONArray attachments = call.getArray("attachments");
   if (attachments == null || attachments.length() == 0 || attachments.length() > MAX_BATCH) throw new IllegalArgumentException();
   Map<Source, File> stored = new HashMap<>();
   for (File folder : catalog(lease)) {
    Source key = savedSource(folder);
    if (key == null) continue;
    File saved;
    try { saved = item(folder); }
    catch (IOException damaged) { continue; }
    if (stored.put(key, saved) != null) throw new IOException("Duplicate attachment source");
   }
   File groups = batches(lease);
   if (!groups.isDirectory() && !groups.mkdir()) throw new IOException("Library unavailable");
   String batchId = UUID.randomUUID().toString();
   File pending = new File(groups, ".pending-" + batchId);
   if (!pending.mkdir()) throw new IOException("Cannot stage attachments");
   JSArray entries = new JSArray();
   Set<Source> returned = new HashSet<>();
   boolean added = false;
   try {
    for (int index = 0; index < attachments.length(); index++) {
     Attachment a = attachment(attachments.getJSONObject(index));
     File file = stored.get(a.key());
     if (file != null) {
      if (!Arrays.equals(a.bytes(), Files.readAllBytes(file.toPath()))) throw new IOException("Attachment content changed");
     } else {
      added = true;
      String id = UUID.randomUUID().toString();
      Stage staged = stage(call, lease, new File(pending, id), id, a.name(), new ByteArrayInputStream(a.bytes()), null);
      if (staged.entry().getInt("pages") != a.source().getInt("pages")) throw new IOException("Document page count changed");
      file = staged.temporary();
      JSONObject metadata = new JSONObject().put("source", a.source()).put("version", a.version());
      if (!a.from().isEmpty()) metadata.put("from", a.from());
      if (!a.subject().isEmpty()) metadata.put("subject", a.subject());
      try (FileOutputStream out = new FileOutputStream(new File(file.getParentFile(), SOURCE))) {
       out.write(metadata.toString().getBytes(StandardCharsets.UTF_8));
       out.getFD().sync();
      }
      stored.put(a.key(), file);
     }
     if (returned.add(a.key())) entries.put(entry(lease, file.getParentFile().getName(), file, false));
    }
    if (added) {
     moveCurrent(call, lease, pending, new File(groups, batchId));
     String prefix = lease.owner() + "/";
     folderIndex.keySet().removeIf(k -> k.startsWith(prefix));
    } else current(call);
    call.resolve(new JSObject().put("entries", entries));
   } finally {
    if (pending.exists()) discardDirectory(pending);
   }
  });
 }

}
