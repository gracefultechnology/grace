package technology.graceful.grace;

import android.net.Uri;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

// spec/app/accounts.md, "Outlook’s access is asked for, used and erased by the tablet’s own code outside the page"
public final class GraceMicrosoftInstrumentedTest {
 private static final String CLIENT = "00000000-0000-0000-0000-000000000000";

 private static JSONObject asked(String method, String path) throws Exception { return new JSONObject().put("method", method).put("path", path); }

 // spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"
 @Test public void theSignInPageCarriesAFreshProofAndNoSecret() throws Exception {
  var challenge = GraceMicrosoft.Challenge.fresh();
  var page = GraceMicrosoft.signInPage(CLIENT, challenge, "");
  assertEquals("login.microsoftonline.com", page.getHost());
  assertEquals("S256", page.getQueryParameter("code_challenge_method"));
  assertEquals(challenge.digest(), page.getQueryParameter("code_challenge"));
  assertEquals(challenge.state(), page.getQueryParameter("state"));
  assertEquals("select_account", page.getQueryParameter("prompt"));
  assertNull(page.getQueryParameter("client_secret"));
  assertFalse(page.toString().contains(challenge.verifier()));
  assertNotEquals(challenge.state(), GraceMicrosoft.Challenge.fresh().state());
  assertEquals("margaret@outlook.com", GraceMicrosoft.signInPage(CLIENT, challenge, "margaret@outlook.com").getQueryParameter("login_hint"));
 }

 // spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"
 @Test public void onlyTheReturnAddressComesBackFromSignIn() {
  var expected = GraceMicrosoft.returnAddress();
  assertTrue(GraceMicrosoft.returned(expected.buildUpon().appendQueryParameter("code", "one").build()));
  assertFalse(GraceMicrosoft.returned(expected.buildUpon().scheme("http").build()));
  assertFalse(GraceMicrosoft.returned(expected.buildUpon().authority("grace.invalid").build()));
  assertFalse(GraceMicrosoft.returned(expected.buildUpon().path("/android/mail/other").build()));
  assertFalse(GraceMicrosoft.returned(expected.buildUpon().fragment("code=one").build()));
  assertFalse(GraceMicrosoft.returned(null));
 }

 // spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"
 @Test public void aWorkplaceThatMustApproveIsNotAnUnfinishedSignIn() {
  assertEquals(GraceMicrosoft.Ending.NEEDS_APPROVAL, GraceMicrosoft.ending("access_denied", null, "AADSTS90094: approval needed"));
  assertEquals(GraceMicrosoft.Ending.CANCELLED, GraceMicrosoft.ending("access_denied", "cancel", null));
  assertEquals(GraceMicrosoft.Ending.REFUSED, GraceMicrosoft.ending("server_error", null, null));
  assertTrue(GraceMicrosoft.signInAgain(400, "invalid_grant"));
  assertFalse(GraceMicrosoft.signInAgain(503, "invalid_grant"));
  assertFalse(GraceMicrosoft.signInAgain(400, "temporarily_unavailable"));
 }

 @Test public void onlyKnownRequestsReachMicrosoft() throws Exception {
  var listed = GraceMicrosoft.Call.of(asked("GET", "me/mailFolders/inbox/messages").put("query", new JSONObject().put("$top", "50")));
  assertEquals("graph.microsoft.com", Uri.parse(listed.url()).getHost());
  assertEquals("50", Uri.parse(listed.url()).getQueryParameter("$top"));
  assertEquals("me/messages/abc/send", GraceMicrosoft.Call.of(asked("POST", "me/messages/abc/send")).path());
  var message = "me/messages/AAMkAGI1AAAt9AHjAAA=";
  for (var allowed : new JSONObject[] {
    asked("GET", message), asked("PATCH", message), asked("DELETE", message), asked("GET", message + "/attachments"),
    asked("GET", message + "/attachments/AAMkAGI1AAAtBBg=="), asked("DELETE", message + "/attachments/AAMkAGI1AAAtBBg=="),
    asked("POST", message + "/send"), asked("POST", message + "/move"), asked("POST", message + "/createReply"), asked("POST", message + "/attachments"),
    asked("GET", "me/events/AAMkAGI1AAAt9AHkAAA="), asked("PATCH", "me/events/AAMkAGI1AAAt9AHkAAA="), asked("DELETE", "me/events/AAMkAGI1AAAt9AHkAAA=") })
   assertEquals("https://graph.microsoft.com/v1.0/" + allowed.getString("path"), GraceMicrosoft.Call.of(allowed).url());
  for (var refused : new JSONObject[] {
    asked("GET", "me/messages/AAMkAGI1AAAt9AHjAAA%3D"), asked("GET", "me/messages/AAMk%2F..%2Fusers"), asked("POST", "me/sendMail"), asked("GET", "users"), asked("GET", "me/messages/../../users"), asked("DELETE", "me/mailFolders/inbox"),
    asked("GET", "https://grace.invalid/me/messages"), asked("GET", "me/messages").put("query", new JSONObject().put("a&b", "c")),
    asked("GET", "me/messages").put("body", new JSONObject()), asked("PATCH", "me/events/abc").put("version", "one\r\ntwo") })
   assertThrows(IllegalArgumentException.class, () -> GraceMicrosoft.Call.of(refused));
 }

 @Test public void theAnswerNamesTheAddressAndOnlyWhatSheAllowed() throws Exception {
  assertEquals("margaret@outlook.com", GraceMicrosoft.address(new JSONObject().put("mail", "Margaret@Outlook.com")));
  assertEquals("margaret@hotmail.com", GraceMicrosoft.address(new JSONObject().put("mail", JSONObject.NULL).put("userPrincipalName", "margaret@hotmail.com")));
  assertEquals("", GraceMicrosoft.address(new JSONObject()));
  var allowed = GraceMicrosoft.granted("openid Mail.ReadWrite https://graph.microsoft.com/Calendars.ReadWrite");
  assertFalse(allowed.getBoolean("mail"));
  assertTrue(allowed.getBoolean("calendar"));
  assertFalse(allowed.getBoolean("contacts"));
 }
}
