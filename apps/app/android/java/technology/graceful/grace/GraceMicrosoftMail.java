package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

// spec/app/accounts.md, "Nothing she types to sign in enters the tablet’s state"; spec/app/accounts.md, "Only the current sign-in attempt can add or renew an account"; spec/app/accounts.md, "Removing an email also ends Grace’s access to it at its company"
final class GraceMicrosoftMail {
 private static final ExecutorService SIGN_IN = Executors.newSingleThreadExecutor();
 private static final ExecutorService REQUESTS = Executors.newFixedThreadPool(3);
 private static final Object CUSTODY = new Object();
 private static final Map<String, Access> ACCESS = new ConcurrentHashMap<>();
 private static final Map<String, Object> RENEWING = new ConcurrentHashMap<>();
 private static final String INDEX = "addresses";
 private static final int MAX_ANSWER = 12 * 1024 * 1024;
 private static final int UPLOAD_PART = 10 * 320 * 1024;
 private static final long EARLY_MS = 60_000;
 private static Attempt attempt;
 private static boolean wiped;

 record Access(String token, long until) {}
 private record Attempt(GraceMicrosoft.Challenge challenge, String client, PluginCall call) {}
 private record Answer(int status, String body, long retryAfter) {
  JSONObject json() throws Exception { return body.isBlank() ? new JSONObject() : new JSONObject(body); }
  boolean ok() { return status >= 200 && status < 300; }
 }

 private GraceMicrosoftMail() {}

 static boolean targets(Intent intent) {
  var uri = intent == null ? null : intent.getData();
  return uri != null && GraceMicrosoft.RETURN_PATH.equals(uri.getPath());
 }

 static Uri returned(Intent intent) {
  if (!targets(intent) || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
  return GraceMicrosoft.returned(intent.getData()) ? intent.getData() : null;
 }

 static void beginSignIn(PluginCall call, Activity activity) {
  SIGN_IN.execute(() -> {
   var client = GraceMicrosoft.clientId();
   var hint = call.getString("address", "");
   if (client == null || activity == null || activity.isFinishing() || hint == null || hint.length() > 320) {
    call.reject("This email company is not ready yet");
    return;
   }
   try {
    var opened = new Attempt(GraceMicrosoft.Challenge.fresh(), client, call);
    var page = GraceMicrosoft.signInPage(client, opened.challenge(), hint);
    replace(opened);
    activity.runOnUiThread(() -> {
     try { activity.startActivity(new Intent(Intent.ACTION_VIEW, page)); }
     catch (RuntimeException unavailable) { finish(opened, ended("refused")); }
    });
   } catch (Exception unavailable) { call.reject("Couldn't open the email company's page"); }
  });
 }

 static void cancelSignIn(PluginCall call) {
  replace(null);
  call.resolve();
 }

 static void accept(Uri address, Context context) {
  SIGN_IN.execute(() -> {
   Attempt opened;
   synchronized (CUSTODY) { opened = attempt; }
   if (opened == null || !GraceMicrosoft.returned(address) || !opened.challenge().state().equals(only(address, "state"))) return;
   var code = only(address, "code");
   if (code == null) {
    finish(opened, ended(words(GraceMicrosoft.ending(only(address, "error"), only(address, "error_subcode"), only(address, "error_description")))));
    return;
   }
   try {
    var answer = token(new Uri.Builder().appendQueryParameter("client_id", opened.client()).appendQueryParameter("grant_type", "authorization_code")
     .appendQueryParameter("code", code).appendQueryParameter("redirect_uri", GraceMicrosoft.returnAddress().toString())
     .appendQueryParameter("code_verifier", opened.challenge().verifier()).appendQueryParameter("scope", GraceMicrosoft.SCOPES));
    var said = answer.json();
    if (!answer.ok()) {
     finish(opened, ended(words(GraceMicrosoft.ending(said.optString("error"), said.optString("suberror"), said.optString("error_description")))));
     return;
    }
    var access = access(said);
    var refresh = said.getString("refresh_token");
    var person = send("GET", GraceMicrosoft.GRAPH + "me?$select=mail,userPrincipalName", access.token(), null, null, null);
    var owner = person.ok() ? GraceMicrosoft.address(person.json()) : "";
    if (owner.isEmpty()) { finish(opened, ended("refused")); return; }
    var allowed = new JSObject().put("kind", "allowed").put("address", owner).put("granted", GraceMicrosoft.granted(said.optString("scope")));
    if (keep(context, opened, owner, refresh, access)) opened.call().resolve(allowed);
   } catch (Exception unavailable) { finish(opened, ended("refused")); }
  });
 }

 static void request(PluginCall call, Context context) {
  REQUESTS.execute(() -> {
   try {
    var owner = owner(call.getString("address"));
    var asked = GraceMicrosoft.Call.of(call.getData());
    var token = tokenOf(context, owner, null);
    var answer = token == null ? null : sent(asked, token);
    if (answer != null && answer.status() == 401) {
     token = tokenOf(context, owner, token);
     answer = token == null ? null : sent(asked, token);
    }
    var said = answer == null ? new Answer(401, "", 0) : answer;
    call.resolve(new JSObject().put("status", said.status()).put("body", said.ok() ? said.body() : "").put("retryAfter", said.retryAfter()));
   } catch (IllegalArgumentException invalid) { call.reject("This email request is not allowed"); }
   catch (Exception unavailable) { call.reject("The email company could not be reached"); }
  });
 }

 static void forget(PluginCall call, Context context) {
  REQUESTS.execute(() -> {
   try { forget(context, owner(call.getString("address"))); call.resolve(); }
   catch (Exception unavailable) { call.reject("The email could not be forgotten"); }
  });
 }

 static void keepOnly(PluginCall call, Context context) {
  SIGN_IN.execute(() -> {
   try {
    var kept = new HashSet<String>();
    var listed = call.getData().getJSONArray("addresses");
    for (int index = 0; index < listed.length(); index++) kept.add(owner(listed.getString(index)));
    for (var held : held(context)) if (!kept.contains(held)) forget(context, held);
    call.resolve();
   } catch (Exception unavailable) { call.reject("The emails could not be checked"); }
  });
 }

 // spec/platform/deviceHardening.md, "Story: Enforce two-tier tablet auto-lock and Keystore-first remote crypto-wipe"
 static void dropAccess() {
  synchronized (CUSTODY) {
   wiped = true;
   ACCESS.clear();
  }
  replace(null);
 }

 private static void replace(Attempt next) {
  Attempt previous;
  synchronized (CUSTODY) { previous = attempt; attempt = next; }
  if (previous != null) previous.call().resolve(ended("cancelled"));
 }

 private static boolean finish(Attempt opened, JSObject result) {
  synchronized (CUSTODY) {
   if (attempt != opened) return false;
   attempt = null;
  }
  opened.call().resolve(result);
  return true;
 }

 private static JSObject ended(String kind) { return new JSObject().put("kind", kind); }

 private static String words(GraceMicrosoft.Ending ending) {
  return switch (ending) { case CANCELLED -> "cancelled"; case NEEDS_APPROVAL -> "needsApproval"; case REFUSED -> "refused"; };
 }

 private static String only(Uri address, String name) {
  var values = address.getQueryParameters(name);
  return values.size() == 1 && values.get(0).length() <= 8192 ? values.get(0) : null;
 }

 private static String owner(String address) {
  if (address == null || !address.matches("[^@\\s]{1,128}@[^@\\s]{1,190}")) throw new IllegalArgumentException("Invalid email address");
  return address.toLowerCase(Locale.ROOT);
 }

 private static JsonCredentialSlots store(Context context) {
  return new JsonCredentialSlots(new File(context.getNoBackupFilesDir(), "microsoft-mail"), "technology.graceful.grace.microsoft-mail.v1", slot -> 32_768);
 }

 private static List<String> held(Context context) throws Exception {
  synchronized (CUSTODY) {
   var index = wiped ? null : store(context).read(INDEX);
   var held = new ArrayList<String>();
   if (index != null) for (var rows = new JSONArray(index); held.size() < rows.length();) held.add(rows.getString(held.size()));
   return held;
  }
 }

 private static void list(Context context, Set<String> addresses) throws Exception { store(context).write(INDEX, new JSONArray(addresses).toString()); }

 private static boolean keep(Context context, Attempt opened, String owner, String refresh, Access access) throws Exception {
  synchronized (RENEWING.computeIfAbsent(owner, key -> new Object())) {
   synchronized (CUSTODY) {
    if (attempt != opened) return false;
    if (wiped) throw new IOException("Email access was erased");
    var addresses = new HashSet<>(held(context));
    addresses.add(owner);
    list(context, addresses);
    store(context).write(owner, new JSONObject().put("refresh", refresh).toString());
    ACCESS.put(owner, access);
    attempt = null;
    return true;
   }
  }
 }

 private static void forget(Context context, String owner) throws Exception {
  synchronized (RENEWING.computeIfAbsent(owner, key -> new Object())) {
   synchronized (CUSTODY) {
    if (wiped) return;
    ACCESS.remove(owner);
    store(context).remove(owner);
    var addresses = new HashSet<>(held(context));
    if (addresses.remove(owner)) list(context, addresses);
   }
  }
 }

 private static String tokenOf(Context context, String owner, String refused) throws Exception {
  synchronized (RENEWING.computeIfAbsent(owner, key -> new Object())) {
   var current = ACCESS.get(owner);
   if (current != null && !current.token().equals(refused) && current.until() > System.currentTimeMillis()) return current.token();
   var client = GraceMicrosoft.clientId();
   String saved;
   synchronized (CUSTODY) { saved = wiped ? null : store(context).read(owner); }
   if (client == null || saved == null) return null;
   var answer = token(new Uri.Builder().appendQueryParameter("client_id", client).appendQueryParameter("grant_type", "refresh_token")
    .appendQueryParameter("refresh_token", new JSONObject(saved).getString("refresh")).appendQueryParameter("scope", GraceMicrosoft.SCOPES));
   var said = answer.json();
   if (GraceMicrosoft.signInAgain(answer.status(), said.optString("error"))) { ACCESS.remove(owner); return null; }
   if (!answer.ok()) throw new IOException("Email access could not be renewed");
   var access = access(said);
   return renewed(context, owner, said.optString("refresh_token"), access) ? access.token() : null;
  }
 }

 static boolean renewed(Context context, String owner, String refresh, Access access) throws Exception {
  synchronized (CUSTODY) {
   if (wiped) return false;
   if (!refresh.isEmpty()) store(context).write(owner, new JSONObject().put("refresh", refresh).toString());
   ACCESS.put(owner, access);
   return true;
  }
 }

 private static Access access(JSONObject said) throws Exception {
  var token = said.getString("access_token");
  if (token.isBlank() || !token.matches("[\\x21-\\x7e]{1,16384}")) throw new IOException("Invalid email access");
  return new Access(token, System.currentTimeMillis() + Math.max(0, Math.min(86_400, said.optLong("expires_in"))) * 1000 - EARLY_MS);
 }

 private static Answer sent(GraceMicrosoft.Call asked, String token) throws Exception {
  var upload = asked.uploadTo();
  if (upload != null) return uploaded(asked, upload, token);
  return send(asked.method(), asked.url(), token, asked.body(), asked.prefer(), asked.version());
 }

 private static Answer uploaded(GraceMicrosoft.Call asked, String path, String token) throws Exception {
  var bytes = Base64.decode(asked.body().getString("contentBytes"), Base64.DEFAULT);
  var item = new JSONObject().put("attachmentType", "file").put("name", asked.body().getString("name")).put("size", bytes.length)
   .put("contentType", asked.body().optString("contentType", "application/octet-stream"));
  var session = send("POST", GraceMicrosoft.GRAPH + path, token, new JSONObject().put("AttachmentItem", item), asked.prefer(), null);
  if (!session.ok()) return session;
  var target = URI.create(session.json().getString("uploadUrl"));
  if (!"https".equals(target.getScheme())) throw new IOException("Invalid upload address");
  Answer last = session;
  for (int from = 0; from < bytes.length; from += UPLOAD_PART) {
   int count = Math.min(UPLOAD_PART, bytes.length - from);
   var connection = open(target, "PUT");
   connection.setRequestProperty("Content-Type", "application/octet-stream");
   connection.setRequestProperty("Content-Range", "bytes " + from + "-" + (from + count - 1) + "/" + bytes.length);
   last = exchange(connection, bytes, from, count);
   if (!last.ok()) return last;
  }
  return new Answer(201, "{}", 0);
 }

 private static Answer token(Uri.Builder form) throws Exception {
  var connection = open(URI.create(GraceMicrosoft.AUTHORITY + "token"), "POST");
  connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
  var body = form.build().getEncodedQuery().getBytes(StandardCharsets.UTF_8);
  return exchange(connection, body, 0, body.length);
 }

 private static Answer send(String method, String url, String token, JSONObject body, String prefer, String version) throws Exception {
  var connection = open(URI.create(url), method);
  connection.setRequestProperty("Authorization", "Bearer " + token);
  if (prefer != null) connection.setRequestProperty("Prefer", prefer);
  if (version != null) connection.setRequestProperty("If-Match", version);
  if ("GET".equals(method) || "DELETE".equals(method)) return exchange(connection, null, 0, 0);
  connection.setRequestProperty("Content-Type", "application/json");
  var bytes = body == null ? new byte[0] : body.toString().getBytes(StandardCharsets.UTF_8);
  return exchange(connection, bytes, 0, bytes.length);
 }

 private static HttpURLConnection open(URI target, String method) throws Exception {
  var connection = (HttpURLConnection) target.toURL().openConnection();
  connection.setInstanceFollowRedirects(false);
  connection.setUseCaches(false);
  connection.setConnectTimeout(12_000);
  connection.setReadTimeout(30_000);
  connection.setRequestMethod(method);
  connection.setRequestProperty("Accept", "application/json");
  return connection;
 }

 private static Answer exchange(HttpURLConnection connection, byte[] body, int from, int count) throws Exception {
  try {
   if (body != null) {
    connection.setDoOutput(true);
    connection.setFixedLengthStreamingMode(count);
    try (var output = connection.getOutputStream()) { output.write(body, from, count); }
   }
   int status = connection.getResponseCode();
   var after = connection.getHeaderField("Retry-After");
   long wait = after != null && after.matches("[0-9]{1,6}") ? Long.parseLong(after) : 0;
   try (InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) { return new Answer(status, text(input), wait); }
  } finally { connection.disconnect(); }
 }

 private static String text(InputStream input) throws IOException {
  if (input == null) return "";
  var output = new ByteArrayOutputStream();
  var buffer = new byte[32_768];
  int count;
  while ((count = input.read(buffer)) != -1) {
   if (output.size() + count > MAX_ANSWER) throw new IOException("Email answer is too large");
   output.write(buffer, 0, count);
  }
  return new String(output.toByteArray(), StandardCharsets.UTF_8);
 }
}
