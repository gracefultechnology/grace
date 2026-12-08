package technology.graceful.grace;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class GraceEnclaveRequest {
 private static final ExecutorService REQUESTS = Executors.newFixedThreadPool(2);
 private static final int MAX_BODY_BYTES = 524_288;
 private static final int MAX_GROCERY_MENU_BYTES = 3 * 1024 * 1024;
 private static final String GROCERY_PILOT_PATH = "/api/product/enclave/concierge/grocery/pilot";

 static void run(Context context, PluginCall call) {
  REQUESTS.execute(() -> {
   try {
    var input = call.getData();
    if (!(input.opt("accountId") instanceof String accountId) || accountId.isEmpty()
        || !(input.opt("method") instanceof String method)
        || !("GET".equals(method) || "POST".equals(method) || "DELETE".equals(method))
        || !(input.opt("path") instanceof String path)
        || !path.matches("/api/product/enclave/[a-z0-9/_-]+")
        || path.contains("..") || path.contains("//")) {
     throw new IllegalArgumentException("Invalid household request");
    }
    JSObject body = null;
    if (input.has("body") && !input.isNull("body")) {
     if ("GET".equals(method)) throw new IllegalArgumentException("GET request cannot include a body");
     body = call.getObject("body");
     if (body == null) throw new IllegalArgumentException("Invalid household request body");
    }
    boolean groceryPilot = GROCERY_PILOT_PATH.equals(path) && "POST".equals(method);
    int maxReplyBytes = groceryPilot && body != null && "menu".equals(body.opt("action"))
        ? MAX_GROCERY_MENU_BYTES : MAX_BODY_BYTES;
    String origin = validatedOrigin();
    long generation = GracePasswordsOwner.generation();
    var owner = GracePasswordsOwner.stableSession(context);
    if (owner == null || GracePasswordsOwner.accountChanging() || generation != GracePasswordsOwner.generation()
        || !owner.accountId().equals(accountId)) {
     throw new IllegalStateException("The device account changed");
    }
    var connection = (HttpURLConnection) URI.create(origin + path).toURL().openConnection();
    try {
     connection.setInstanceFollowRedirects(false);
     connection.setUseCaches(false);
     connection.setConnectTimeout(5000);
     connection.setReadTimeout(groceryPilot ? 36_000 : 10_000);
     connection.setRequestMethod(method);
     connection.setRequestProperty("Accept", "application/json");
     connection.setRequestProperty("Authorization", "Bearer " + owner.token());
     if (body != null) {
      connection.setRequestProperty("Content-Type", "application/json");
      connection.setDoOutput(true);
      byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
      connection.setFixedLengthStreamingMode(bytes.length);
      try (var stream = connection.getOutputStream()) { stream.write(bytes); }
     }
     int status = connection.getResponseCode();
     String replyBody;
     try (var stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
      replyBody = readBody(stream, maxReplyBytes);
     }
     if (GracePasswordsOwner.accountChanging() || generation != GracePasswordsOwner.generation()
         || !owner.equals(GracePasswordsOwner.stableSession(context))) {
      throw new IllegalStateException("The device account changed");
     }
     call.resolve(new JSObject().put("status", status).put("body", replyBody));
    } finally {
     connection.disconnect();
    }
   } catch (Exception unavailable) {
    call.reject("Household request is unavailable");
   }
  });
 }

 private static String validatedOrigin() {
  String configured = BuildConfig.ENCLAVE_API_ORIGIN == null ? "" : BuildConfig.ENCLAVE_API_ORIGIN.trim().replaceAll("/+$", "");
  if (configured.isEmpty()) throw new IllegalStateException("Household enclave origin is not configured");
  URI uri = URI.create(configured);
  String host = uri.getHost();
  boolean loopback = "localhost".equals(host) || "127.0.0.1".equals(host) || "::1".equals(host);
  boolean allowedScheme = "https".equals(uri.getScheme()) || (BuildConfig.DEBUG && "http".equals(uri.getScheme()) && loopback);
  if (!allowedScheme || host == null || uri.getRawUserInfo() != null
      || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())
      || uri.getRawQuery() != null || uri.getRawFragment() != null) {
   throw new IllegalStateException("Invalid household enclave origin");
  }
  return configured;
 }

 private static String readBody(InputStream stream, int maxBytes) throws Exception {
  if (stream == null) return "";
  byte[] bytes = new byte[maxBytes];
  int size = 0;
  while (size < bytes.length) {
   int read = stream.read(bytes, size, bytes.length - size);
   if (read < 0) break;
   size += read;
  }
  if (size == bytes.length && stream.read() != -1) throw new IllegalStateException("Household response too large");
  return new String(bytes, 0, size, StandardCharsets.UTF_8);
 }
}
