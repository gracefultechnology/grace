package technology.graceful.grace;

import android.net.Uri;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONObject;

// spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"
final class GraceMicrosoft {
 static final String RETURN_PATH = "/android/mail/signed-in";
 static final String AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0/";
 static final String GRAPH = "https://graph.microsoft.com/v1.0/";
 static final String SCOPES = "openid email profile offline_access User.Read Mail.ReadWrite Mail.Send Calendars.ReadWrite Contacts.Read";
 static final int UPLOAD_ABOVE = 3 * 1024 * 1024 - 64 * 1024;
 private static final SecureRandom RANDOM = new SecureRandom();
 private static final String ID = "[A-Za-z0-9_=-]{1,512}";
 private static final String FOLDER = "(?:inbox|sentitems|drafts|deleteditems)";
 private static final Pattern CLIENT = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
 private static final Pattern QUERY = Pattern.compile("\\$?[A-Za-z][A-Za-z0-9]{0,40}");
 private static final Pattern ZONE = Pattern.compile("[A-Za-z0-9_+/-]{1,64}");
 private static final Pattern VERSION = Pattern.compile("[\\x21-\\x7e]{1,512}");
 private static final Set<String> SIGN_IN_AGAIN = Set.of("invalid_grant", "interaction_required", "consent_required", "login_required");
 private static final List<String> APPROVAL_CODES = List.of("AADSTS90093", "AADSTS90094", "AADSTS900941", "AADSTS90095");
 private static final List<Route> ROUTES = List.of(
  new Route("GET", "me/mailFolders/" + FOLDER + "(?:/messages)?"),
  new Route("GET", "me/messages(?:/" + ID + "(?:/attachments(?:/" + ID + ")?)?)?"),
  new Route("GET", "me/contacts"),
  new Route("GET", "me/calendarView"),
  new Route("GET", "me/events(?:/" + ID + ")?"),
  new Route("POST", "me/messages(?:/" + ID + "/(?:createReply|send|move|permanentDelete|attachments))?"),
  new Route("POST", "me/events"),
  new Route("PATCH", "me/(?:messages|events)/" + ID),
  new Route("DELETE", "me/messages/" + ID + "(?:/attachments/" + ID + ")?"),
  new Route("DELETE", "me/events/" + ID));

 enum Ending { CANCELLED, NEEDS_APPROVAL, REFUSED }

 record Route(String method, Pattern path) {
  Route(String method, String path) { this(method, Pattern.compile(path)); }
  boolean allows(String asked, String target) { return method.equals(asked) && path.matcher(target).matches(); }
 }

 record Challenge(String state, String verifier) {
  static Challenge fresh() { return new Challenge(random(24), random(48)); }

  String digest() throws Exception {
   return encoded(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
  }
 }

 record Call(String method, String path, JSONObject query, JSONObject body, String version, String zone, boolean text) {
  static Call of(JSONObject input) {
   if (!(input.opt("method") instanceof String method) || !(input.opt("path") instanceof String path)
       || ROUTES.stream().noneMatch(route -> route.allows(method, path))) throw new IllegalArgumentException("Unknown email request");
   var query = input.optJSONObject("query");
   var body = input.optJSONObject("body");
   if (query != null) for (Iterator<String> keys = query.keys(); keys.hasNext();) {
    var key = keys.next();
    if (!QUERY.matcher(key).matches() || !(query.opt(key) instanceof String)) throw new IllegalArgumentException("Invalid email request");
   }
   if (body != null && ("GET".equals(method) || "DELETE".equals(method))) throw new IllegalArgumentException("Invalid email request");
   return new Call(method, path, query == null ? new JSONObject() : query, body,
    optional(input, "version", VERSION), optional(input, "zone", ZONE), input.optBoolean("text"));
  }

  private static String optional(JSONObject input, String key, Pattern allowed) {
   if (!input.has(key)) return null;
   if (!(input.opt(key) instanceof String value) || !allowed.matcher(value).matches()) throw new IllegalArgumentException("Invalid email request");
   return value;
  }

  String url() {
   var target = Uri.parse(GRAPH + path).buildUpon();
   for (Iterator<String> keys = query.keys(); keys.hasNext();) {
    var key = keys.next();
    target.appendQueryParameter(key, query.optString(key));
   }
   return target.build().toString();
  }

  String prefer() {
   return "IdType=\"ImmutableId\"" + (text ? ", outlook.body-content-type=\"text\"" : "")
    + (zone == null ? "" : ", outlook.timezone=\"" + zone + "\"");
  }

  String uploadTo() {
   return "POST".equals(method) && path.endsWith("/attachments") && body != null
    && body.optString("contentBytes").length() / 4L * 3 > UPLOAD_ABOVE ? path + "/createUploadSession" : null;
  }
 }

 private GraceMicrosoft() {}

 static String clientId() {
  var configured = BuildConfig.MICROSOFT_CLIENT_ID;
  return CLIENT.matcher(configured).matches() ? configured : null;
 }

 static Uri returnAddress() { return Uri.parse(BuildConfig.CLOUD_WEB_ORIGIN + RETURN_PATH); }

 static boolean returned(Uri address) {
  var expected = returnAddress();
  return address != null && address.getFragment() == null && expected.getScheme().equals(address.getScheme())
   && expected.getEncodedAuthority().equals(address.getEncodedAuthority()) && RETURN_PATH.equals(address.getEncodedPath());
 }

 static Uri signInPage(String client, Challenge challenge, String hint) throws Exception {
  var page = Uri.parse(AUTHORITY + "authorize").buildUpon()
   .appendQueryParameter("client_id", client)
   .appendQueryParameter("response_type", "code")
   .appendQueryParameter("response_mode", "query")
   .appendQueryParameter("redirect_uri", returnAddress().toString())
   .appendQueryParameter("scope", SCOPES)
   .appendQueryParameter("state", challenge.state())
   .appendQueryParameter("code_challenge", challenge.digest())
   .appendQueryParameter("code_challenge_method", "S256");
  if (hint.isEmpty()) page.appendQueryParameter("prompt", "select_account");
  else page.appendQueryParameter("login_hint", hint);
  return page.build();
 }

 static Ending ending(String error, String subcode, String description) {
  var said = description == null ? "" : description;
  if (APPROVAL_CODES.stream().anyMatch(said::contains) || "consent_required".equals(error)) return Ending.NEEDS_APPROVAL;
  if ("cancel".equals(subcode) || "access_denied".equals(error)) return Ending.CANCELLED;
  return Ending.REFUSED;
 }

 static boolean signInAgain(int status, String error) { return (status == 400 || status == 401) && SIGN_IN_AGAIN.contains(error); }

 static String address(JSONObject person) {
  var mail = person.isNull("mail") ? "" : person.optString("mail").trim();
  var chosen = mail.isEmpty() ? person.optString("userPrincipalName").trim() : mail;
  return chosen.matches("[^@\\s]{1,128}@[^@\\s]{1,190}") ? chosen.toLowerCase(Locale.ROOT) : "";
 }

 static JSONObject granted(String scope) throws Exception {
  var held = List.of(scope.toLowerCase(Locale.ROOT).replace("https://graph.microsoft.com/", "").trim().split("\\s+"));
  return new JSONObject().put("mail", held.contains("mail.readwrite") && held.contains("mail.send"))
   .put("calendar", held.contains("calendars.readwrite")).put("contacts", held.contains("contacts.read"));
 }

 private static String random(int bytes) {
  var value = new byte[bytes];
  RANDOM.nextBytes(value);
  return encoded(value);
 }

 private static String encoded(byte[] value) { return Base64.encodeToString(value, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }
}
