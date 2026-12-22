package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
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
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "GraceFiles", permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) })
public final class GraceFiles extends Plugin {
 private static final long MAX_BYTES = 20L * 1024 * 1024;
 private static final int MAX_FILES = 250;
 private static final Pattern ID = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
 private static final ExecutorService disk = Executors.newSingleThreadExecutor();
 private static final ExecutorService previews = Executors.newFixedThreadPool(3);
 private final Map<String, Lease> leases = new HashMap<>();
 private CloudDeviceAccount.Session leaseSession;
 private final ConcurrentHashMap<String, File> folderIndex = new ConcurrentHashMap<>();
 private static final String SOURCE_FILE = ".attachment-source";
 private static final long IMPORT_TTL = 5 * 60_000L;
 private static final String HELD = ".held-";
 private static final String LEGACY_REMOVED = ".removed-";
 private Stage staged;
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
 private record Stage(Lease lease, String id, File temporary, JSObject entry, AttachmentSource source) {}
 private interface Work { void run() throws Exception; }

 private void perform(PluginCall call, Work work) {
  performOn(disk, call, work);
 }

 private void performOn(ExecutorService executor, PluginCall call, Work work) {
  executor.execute(() -> {
   try { work.run(); }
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

 private static String owner(CloudDeviceAccount.Session account) throws Exception {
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
  List<File> files = new ArrayList<>(rows(library(lease)));
  File groups = batches(lease);
  if (groups.exists()) for (File batch : rows(groups)) files.addAll(rows(batch));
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

 private int reserved() {
  return held == null ? 0 : 1;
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
  try (PdfRenderer pdf = new PdfRenderer(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY))) {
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
  JSObject entry = new JSObject().put("id", id).put("name", file.getName()).put("kind", kind(file.getName()))
    .put("savedAt", file.lastModified()).put("pages", pages(lease, id, file, cachePages));
  try {
   JSONObject metadata = metadata(file.getParentFile());
   if (metadata != null) entry.put("source", metadata.getJSONObject("source")).put("version", metadata.getString("version"));
   if (metadata != null && !metadata.optString("from").isEmpty()) entry.put("from", metadata.getString("from"));
   if (metadata != null && !metadata.optString("subject").isEmpty()) entry.put("subject", metadata.getString("subject"));
  } catch (JSONException invalid) { throw new IOException("Invalid attachment metadata", invalid); }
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

 private void discard() {
  if (staged == null) return;
  discard(staged);
  staged = null;
 }

 private static void discard(Stage stage) {
  if (stage.temporary() == null) return;
  File folder = stage.temporary().getParentFile();
  new File(folder, SOURCE_FILE).delete();
  stage.temporary().delete();
  folder.delete();
 }

 @PluginMethod public void open(PluginCall call) {
  perform(call, () -> {
   var session = session();
   String expected = call.getString("owner");
   if (expected != null && !expected.equals(expectedOwner(session)) && !expected.equals(owner(session))) throw new SecurityException();
   if (staged != null && !staged.lease().session().equals(session)) discard();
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
   if (lease != null && staged != null && staged.lease().equals(lease)) discard();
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
   JSArray catalog = new JSArray();
   files.sort(Comparator.comparingLong(File::lastModified).reversed());
   for (File folder : files) {
    if (catalog.length() >= MAX_FILES) break;
    catalog.put(entry(lease, folder.getName(), item(folder), true));
   }
   current(call);
   call.resolve(new JSObject().put("entries", catalog));
  });
 }

 @PluginMethod public void preview(PluginCall call) {
  performOn(previews, call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
   File folder = folder(lease, id);
   if (folder == null) throw new IOException("File unavailable");
   File file = item(folder);
   int page = call.getInt("page", 0);
   boolean small = Boolean.TRUE.equals(call.getBoolean("small"));
   int size = small ? 136 : 1300;
   boolean isPdf = "pdf".equals(kind(file.getName()));
   if (small && !isPdf && page == 0) {
    File cachedThumb = thumbCacheFile(lease, id, file);
    if (cachedThumb.isFile()) {
     byte[] cachedBytes = Files.readAllBytes(cachedThumb.toPath());
     if (cachedBytes.length > 0 && cachedBytes.length <= 750_000) {
      current(call);
      call.resolve(new JSObject().put("id", id).put("page", page).put("image", "data:image/jpeg;base64," + Base64.encodeToString(cachedBytes, Base64.NO_WRAP)));
      return;
     }
    }
   }
   Bitmap bitmap;
   if (isPdf) {
    try (PdfRenderer pdf = new PdfRenderer(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY))) {
     if (page < 1 || page > pdf.getPageCount()) throw new IllegalArgumentException();
     try (PdfRenderer.Page selected = pdf.openPage(page - 1)) {
      float scale = (float) size / Math.max(selected.getWidth(), selected.getHeight());
      bitmap = Bitmap.createBitmap(Math.max(1, Math.round(scale * selected.getWidth())), Math.max(1, Math.round(scale * selected.getHeight())), Bitmap.Config.ARGB_8888);
      bitmap.eraseColor(Color.WHITE);
      selected.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
     }
    }
   } else {
    if (page != 0) throw new IllegalArgumentException();
    bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), (decoder, info, source) -> {
     int width = info.getSize().getWidth(), height = info.getSize().getHeight();
     float scale = Math.min(1f, (float) size / Math.max(width, height));
     decoder.setTargetSize(Math.max(1, Math.round(scale * width)), Math.max(1, Math.round(scale * height)));
     decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
    });
   }
   try {
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 80, bytes) || bytes.size() > 750_000) throw new IOException("Preview unavailable");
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

 @PluginMethod public void content(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   String id = call.getString("id", "");
   if (!ID.matcher(id).matches()) throw new IllegalArgumentException();
   File folder = folder(lease, id);
   if (folder == null) throw new IOException("File unavailable");
   File file = item(folder);
   String data = Base64.encodeToString(Files.readAllBytes(file.toPath()), Base64.NO_WRAP);
   current(call);
   call.resolve(new JSObject().put("id", id).put("mimeType", mimeType(file.getName())).put("data", data));
  });
 }

 private static String mimeType(String name) {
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
   Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("photo".equals(kind) ? "image/*" : "application/pdf");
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
   String name;
   try (Cursor rows = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
    name = displayName(rows != null && rows.moveToFirst() ? rows.getString(0) : null, call.getString("kind", ""));
   }
   try (InputStream content = getContext().getContentResolver().openInputStream(uri)) { offer(call, stage(call, name, content)); }
  });
 }

 @PluginMethod public void capture(PluginCall call) {
  perform(call, () -> {
   current(call);
   Activity activity = getActivity();
   if (activity == null) { call.reject("Camera unavailable", "files_unavailable"); return; }
   if (getPermissionState("camera") != PermissionState.GRANTED) {
    activity.runOnUiThread(() -> requestPermissionForAlias("camera", call, "cameraAllowed"));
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
    try { startActivityForResult(call, intent, "captured"); }
    catch (RuntimeException failed) { destination.delete(); call.reject("Camera unavailable", "files_unavailable"); }
   });
  });
 }

 @PermissionCallback private void cameraAllowed(PluginCall call) {
  if (call == null) return;
  if (getPermissionState("camera") == PermissionState.GRANTED) capture(call);
  else call.reject("Camera permission was declined", "denied");
 }

 @ActivityCallback private void captured(PluginCall call, ActivityResult result) {
  if (call == null) return;
  String name = call.getString("capture", "");
  if (!name.matches("capture-[0-9]+\\.jpg")) { call.reject("Capture unavailable", "files_unavailable"); return; }
  File file = new File(getContext().getCacheDir(), "grace-capture/" + name);
  perform(call, () -> {
   try {
    if (result.getResultCode() != Activity.RESULT_OK) { call.reject("No photo was taken", "cancelled"); return; }
    try (InputStream content = Files.newInputStream(file.toPath())) { offer(call, stage(call, "Photo " + System.currentTimeMillis() + ".jpg", content)); }
   } finally { file.delete(); }
  });
 }

 private void offer(PluginCall call, Stage candidate) {
  discard();
  staged = candidate;
  call.resolve(candidate.entry());
 }

 private Stage stage(PluginCall call, String name, InputStream content) throws Exception {
  return stage(call, name, content, UUID.randomUUID().toString(), null);
 }

 private Stage stage(PluginCall call, String name, InputStream content, String id, AttachmentSource source) throws Exception {
  Lease lease = current(call);
  if (content == null) throw new IOException("File unavailable");
  File owned = library(lease);
  if (catalog(lease).size() + reserved() >= MAX_FILES) throw new IOException("Library is full");
  return stage(call, lease, new File(owned, ".stage-" + UUID.randomUUID()), id, name, content, source);
 }

 private Stage stage(PluginCall call, Lease lease, File folder, String id, String name, InputStream content, AttachmentSource source) throws Exception {
  if (!folder.mkdir()) throw new IOException("Cannot stage");
  File file = new File(folder, name);
  try {
   try (FileOutputStream output = new FileOutputStream(file)) {
    byte[] buffer = new byte[32_768];
    long copied = 0;
    int count;
    while ((count = content.read(buffer)) != -1) {
     copied += count;
     if (copied > MAX_BYTES) throw new IOException("File too large");
     output.write(buffer, 0, count);
    }
    if (copied == 0) throw new IOException("No content");
    output.getFD().sync();
   }
   if ("photo".equals(kind(name))) {
    Bitmap check = ImageDecoder.decodeBitmap(ImageDecoder.createSource(file), (decoder, info, imageSource) -> decoder.setTargetSize(1, 1));
    check.recycle();
   }
   if (source != null) {
    try (var output = new FileOutputStream(new File(folder, SOURCE_FILE))) {
     output.write((source.identity() + "\n" + source.sha()).getBytes(StandardCharsets.UTF_8));
     output.getFD().sync();
    }
   }
   JSObject ready = entry(lease, id, file, false);
   current(call);
   return new Stage(lease, id, file, ready, source);
  } catch (Exception failed) {
   discard(new Stage(lease, id, file, null, source));
   throw failed;
  }
 }

 @PluginMethod public void save(PluginCall call) {
  perform(call, () -> {
   current(call);
   String name = call.getString("name", "");
   String type = kind(name);
   String data = call.getString("data", "");
   if (type.isEmpty() || data.length() > 4 * ((MAX_BYTES + 2) / 3)) throw new IllegalArgumentException();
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
    ? new Stage(lease, id, null, existingImport(lease, destination, id, source), source)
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
   JSONObject metadata = metadata(kept.folder());
   if (metadata != null) {
    Source source = Source.from(metadata.getJSONObject("source"));
    for (File saved : catalog(lease)) {
     JSONObject other = metadata(saved);
     if (other != null && source.equals(Source.from(other.getJSONObject("source")))) throw new IOException("Already saved");
    }
   }
   JSObject entry = entry(lease, id, item(kept.folder()), false);
   File folder = new File(kept.folder().getParentFile(), id);
   synchronized (GracePasswordsOwner.class) {
    if (!lease.session().equals(session())) throw new SecurityException();
    Files.move(kept.folder().toPath(), folder.toPath(), StandardCopyOption.ATOMIC_MOVE);
   }
   held = null;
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
   Stage candidate = staged;
   if (candidate == null || !candidate.id().equals(id)) throw new SecurityException();
   publish(call, candidate);
   staged = null;
   call.resolve(new JSObject().put("id", id));
  });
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
 }
 private void moveCurrent(PluginCall call, Lease lease, File from, File to) throws Exception {
  synchronized (GracePasswordsOwner.class) {
   if (!lease.equals(current(call))) throw new SecurityException();
   Files.move(from.toPath(), to.toPath(), StandardCopyOption.ATOMIC_MOVE);
  }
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
  if (encoded.length() > 4 * ((MAX_BYTES + 2) / 3)) throw new IOException("File too large");
  return new Attachment(source, Source.from(source), text(input, "version"), input.optString("from"), input.optString("subject"), name, Base64.decode(encoded, Base64.DEFAULT));
 }

 @PluginMethod public void saveAttachments(PluginCall call) {
  perform(call, () -> {
   Lease lease = current(call);
   JSONArray attachments = call.getArray("attachments");
   if (attachments == null || attachments.length() == 0 || attachments.length() > MAX_FILES) throw new IllegalArgumentException();
   List<File> files = catalog(lease);
   Map<Source, File> stored = new HashMap<>();
   for (File folder : files) {
    JSONObject metadata = metadata(folder);
    if (metadata == null) continue;
    Source key = Source.from(metadata.getJSONObject("source"));
    if (stored.put(key, item(folder)) != null) throw new IOException("Duplicate attachment source");
   }
   File groups = batches(lease);
   if (!groups.isDirectory() && !groups.mkdir()) throw new IOException("Library unavailable");
   String batchId = UUID.randomUUID().toString();
   File pending = new File(groups, ".pending-" + batchId);
   if (!pending.mkdir()) throw new IOException("Cannot stage attachments");
   JSArray entries = new JSArray();
   Set<Source> returned = new HashSet<>();
   int count = files.size();
   try {
    for (int index = 0; index < attachments.length(); index++) {
     Attachment a = attachment(attachments.getJSONObject(index));
     File file = stored.get(a.key());
     if (file != null) {
      if (!Arrays.equals(a.bytes(), Files.readAllBytes(file.toPath()))) throw new IOException("Attachment content changed");
     } else {
      if (++count + reserved() > MAX_FILES) throw new IOException("Library is full");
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
    if (count != files.size()) {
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
