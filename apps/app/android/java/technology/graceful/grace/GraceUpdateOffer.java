// spec/app/updates.md, "Only a newer candidate signed by the pinned certificate is admitted"; spec/app/updates.md, "Grace says up to date only after a check that finished"
package technology.graceful.grace;

import ai.eliza.os.launcherupdate.LauncherUpdatePolicy;
import ai.eliza.os.launcherupdate.LauncherUpdateUtil;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

record GraceUpdateOffer(
 long versionCode,
 String versionName,
 String signerSha256,
 String apkUrl,
 String sha256,
 long sizeBytes,
 String manifestSha256
) {
 static final String RELEASE_SCHEMA = "grace-update/v1";
 static final String INDEX_SCHEMA = "grace-update/index-v1";
 static final String VARIANT = "launcher";
 private static final long LARGEST_VERSION_CODE = 2_100_000_000L;

 static GraceUpdateOffer newerThan(
  long installedCode,
  String manifestText,
  String manifestSha256,
  String pinnedSigner,
  Set<String> allowedHosts,
  boolean allowCleartextLoopback
 ) throws IOException {
  if (manifestText == null || manifestText.isBlank()) throw missing();
  JSONObject release = release(document(manifestText), pinnedSigner);
  long versionCode = wholeNumber(release, "versionCode", LARGEST_VERSION_CODE);
  long sizeBytes = wholeNumber(release, "sizeBytes", LauncherUpdatePolicy.UPDATE_MAX_BYTES);
  String sha256 = digest(release, "sha256");
  String apkUrl = release.optString("apkUrl", "").trim();
  try { LauncherUpdatePolicy.requireUpdateUri(apkUrl, allowedHosts, allowCleartextLoopback); }
  catch (IOException refused) { throw unreadable(refused); }
  if (versionCode <= installedCode) return null;
  return new GraceUpdateOffer(versionCode, release.optString("versionName", "").trim(), pinnedSigner, apkUrl, sha256, sizeBytes, manifestSha256);
 }

 private static JSONObject document(String manifestText) throws IOException {
  try {
   JSONTokener tokener = new JSONTokener(manifestText);
   if (tokener.nextValue() instanceof JSONObject document && tokener.nextClean() == 0) return document;
  } catch (JSONException invalid) {
   throw unreadable(invalid);
  }
  throw unreadable(null);
 }

 private static JSONObject release(JSONObject document, String pinnedSigner) throws IOException {
  Object schema = document.opt("schema");
  if (INDEX_SCHEMA.equals(schema)) return listed(document, pinnedSigner);
  if (!RELEASE_SCHEMA.equals(schema)) throw unreadable(null);
  if (!signedBy(document, pinnedSigner)) throw missing();
  return document;
 }

 private static JSONObject listed(JSONObject index, String pinnedSigner) throws IOException {
  JSONArray releases = index.optJSONArray("releases");
  if (releases == null) {
   JSONObject variants = index.optJSONObject("variants");
   JSONObject launcher = variants == null ? null : variants.optJSONObject(VARIANT);
   if (launcher == null) throw missing();
   releases = new JSONArray().put(launcher);
  }
  JSONObject found = null;
  for (int i = 0; i < releases.length(); i++) {
   JSONObject row = releases.optJSONObject(i);
   if (row == null || !RELEASE_SCHEMA.equals(row.opt("schema"))) throw unreadable(null);
   if (!signedBy(row, pinnedSigner)) continue;
   if (found != null) throw unreadable(null);
   found = row;
  }
  if (found == null) throw missing();
  return found;
 }

 private static boolean signedBy(JSONObject release, String pinnedSigner) throws IOException {
  if (!(release.opt("variant") instanceof String variant)) throw unreadable(null);
  String signer = digest(release, "signerSha256");
  return VARIANT.equals(variant) && signer.equals(pinnedSigner);
 }

 private static String digest(JSONObject release, String name) throws IOException {
  String value = release.optString(name, "").trim().toLowerCase(Locale.ROOT);
  if (!LauncherUpdateUtil.isSha256Hex(value)) throw unreadable(null);
  return value;
 }

 private static long wholeNumber(JSONObject release, String name, long largest) throws IOException {
  Object value = release.opt(name);
  if (!(value instanceof Integer || value instanceof Long)) throw unreadable(null);
  long number = ((Number) value).longValue();
  if (number < 1 || number > largest) throw unreadable(null);
  return number;
 }

 private static IOException missing() { return new IOException("Grace's updates could not be found"); }

 private static IOException unreadable(Exception cause) { return new IOException("Grace's updates could not be read", cause); }
}
