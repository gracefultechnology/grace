package technology.graceful.grace;

import java.io.IOException;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;

// spec/app/updates.md, "Only a newer candidate signed by the pinned certificate is admitted"; spec/app/updates.md, "Grace says up to date only after a check that finished"
public final class GraceUpdateOfferInstrumentedTest {
 private static final long INSTALLED = 1005;
 private static final String PINNED = "b8".repeat(32);
 private static final String TEST_BUILD = "41".repeat(32);

 private static JSONObject release(Object versionCode, String signer) throws JSONException {
  return new JSONObject().put("schema", "grace-update/v1").put("variant", "launcher").put("versionCode", versionCode)
   .put("versionName", "0.1.6").put("signerSha256", signer).put("sha256", "0c".repeat(32)).put("sizeBytes", 4096)
   .put("apkUrl", "https://updates.example.com/grace.apk");
 }

 private static JSONObject index(JSONObject... releases) throws JSONException {
  JSONArray listed = new JSONArray();
  for (JSONObject release : releases) listed.put(release);
  return new JSONObject().put("schema", "grace-update/index-v1").put("releases", listed);
 }

 private static GraceUpdateOffer read(Object reply) throws IOException {
  return GraceUpdateOffer.newerThan(INSTALLED, reply.toString(), "9a".repeat(32), PINNED, Set.of("updates.example.com"), false);
 }

 private static void fails(String reason, Object reply) {
  assertEquals(reply.toString(), "Grace's updates could not be " + reason,
   assertThrows(reply.toString(), IOException.class, () -> read(reply)).getMessage());
 }

 @Test public void aNewerReleaseSignedByThePinnedCertificateIsOffered() throws Exception {
  for (JSONObject reply : new JSONObject[] {
   release(1006, PINNED),
   index(release(1009, TEST_BUILD), release(1006, PINNED)),
   new JSONObject().put("schema", "grace-update/index-v1").put("variants", new JSONObject().put("launcher", release(1006, PINNED)))
  }) {
   GraceUpdateOffer offer = read(reply);
   assertEquals(1006, offer.versionCode());
   assertEquals(PINNED, offer.signerSha256());
   assertEquals("0.1.6", offer.versionName());
  }
 }

 @Test public void theSameOrAnOlderReleaseMeansUpToDate() throws Exception {
  assertNull(read(release(INSTALLED, PINNED)));
  assertNull(read(index(release(INSTALLED - 1, PINNED))));
  assertNull(read(index(release(1009, TEST_BUILD), release(INSTALLED, PINNED))));
 }

 @Test public void aReplyThatNamesNoReleaseForThisTabletIsAFailedCheck() throws Exception {
  fails("found", "");
  fails("found", index());
  fails("found", new JSONObject().put("schema", "grace-update/index-v1"));
  fails("found", new JSONObject().put("schema", "grace-update/index-v1").put("variants", new JSONObject()));
  fails("found", index(release(1006, TEST_BUILD)));
  fails("found", release(1006, TEST_BUILD));
  fails("found", release(1006, PINNED).put("variant", "standalone"));
 }

 @Test public void aReplyGraceCannotReadIsAFailedCheck() throws Exception {
  fails("read", "<html>");
  fails("read", release(1006, PINNED) + " {}");
  fails("read", release(1006, PINNED).put("schema", "grace-update/v2"));
  fails("read", index(release(1006, PINNED), release(1005, PINNED)));
  for (Object versionCode : new Object[] { "1006", 0, -1, 1006.5, 2_100_000_001L, JSONObject.NULL }) fails("read", release(versionCode, PINNED));
  for (String field : new String[] { "versionCode", "variant", "signerSha256", "sha256", "sizeBytes", "apkUrl" }) {
   JSONObject incomplete = release(INSTALLED, PINNED);
   incomplete.remove(field);
   fails("read", incomplete);
  }
  fails("read", release(1006, "not a certificate"));
  fails("read", release(1006, PINNED).put("apkUrl", "https://elsewhere.example.com/grace.apk"));
 }
}
