// spec/platform/deviceHardening.md, "Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic"
package technology.graceful.grace;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.Principal;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.KeyManager;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.X509ExtendedKeyManager;
import org.json.JSONObject;

final class GraceEnclaveRequest {
 static final String MTLS_KEY_ALIAS = "technology.graceful.grace.enclave.mtls.v1";
 private static final ExecutorService REQUESTS = Executors.newFixedThreadPool(2);
 private static final int MAX_BODY_BYTES = 524_288;

 static boolean hasMtlsClientCertificate() {
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   return store.containsAlias(MTLS_KEY_ALIAS)
    && store.getEntry(MTLS_KEY_ALIAS, null) instanceof KeyStore.PrivateKeyEntry;
  } catch (Exception unavailable) {
   return false;
  }
 }

 static void destroyMtlsKey() {
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   if (store.containsAlias(MTLS_KEY_ALIAS)) {
    store.deleteEntry(MTLS_KEY_ALIAS);
   }
  } catch (Exception ignored) { }
 }

 static SSLContext createMtlsSslContext() {
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   if (!store.containsAlias(MTLS_KEY_ALIAS)) return null;
   KeyStore.Entry entry = store.getEntry(MTLS_KEY_ALIAS, null);
   if (!(entry instanceof KeyStore.PrivateKeyEntry privateEntry)) return null;
   PrivateKey privateKey = privateEntry.getPrivateKey();
   Certificate[] rawChain = privateEntry.getCertificateChain();
   if (privateKey == null || rawChain == null || rawChain.length == 0) return null;
   X509Certificate[] chain = new X509Certificate[rawChain.length];
   for (int i = 0; i < rawChain.length; i++) {
    if (!(rawChain[i] instanceof X509Certificate cert)) return null;
    chain[i] = cert;
   }
   X509ExtendedKeyManager keyManager = new X509ExtendedKeyManager() {
    @Override public String[] getClientAliases(String keyType, Principal[] issuers) {
     return new String[]{MTLS_KEY_ALIAS};
    }
    @Override public String chooseClientAlias(String[] keyType, Principal[] issuers, Socket socket) {
     return MTLS_KEY_ALIAS;
    }
    @Override public String chooseEngineClientAlias(String[] keyType, Principal[] issuers, SSLEngine engine) {
     return MTLS_KEY_ALIAS;
    }
    @Override public String[] getServerAliases(String keyType, Principal[] issuers) { return null; }
    @Override public String chooseServerAlias(String keyType, Principal[] issuers, Socket socket) { return null; }
    @Override public X509Certificate[] getCertificateChain(String alias) {
     return MTLS_KEY_ALIAS.equals(alias) ? chain : null;
    }
    @Override public PrivateKey getPrivateKey(String alias) {
     return MTLS_KEY_ALIAS.equals(alias) ? privateKey : null;
    }
   };
   SSLContext sslContext;
   try {
    sslContext = SSLContext.getInstance("TLSv1.3");
   } catch (Exception fallback) {
    sslContext = SSLContext.getInstance("TLS");
   }
   sslContext.init(new KeyManager[]{keyManager}, null, null);
   return sslContext;
  } catch (Exception unavailable) {
   return null;
  }
 }

 static void run(Context context, PluginCall call) {
  REQUESTS.execute(() -> {
   try {
    var input = call.getData();
    if (!(input.opt("accountId") instanceof String accountId) || accountId.isEmpty()
        || !(input.opt("method") instanceof String method)
        || !("GET".equals(method) || "POST".equals(method) || "DELETE".equals(method))
        || !(input.opt("path") instanceof String path)
        || !allowed(method, path)) {
     throw new IllegalArgumentException("Invalid household request");
    }
    JSObject body = null;
    if (input.has("body") && !input.isNull("body")) {
     if ("GET".equals(method)) throw new IllegalArgumentException("GET request cannot include a body");
     body = call.getObject("body");
     if (body == null) throw new IllegalArgumentException("Invalid household request body");
    }
    var reply = send(context, accountId, method, path, body);
    call.resolve(new JSObject().put("status", reply.status()).put("body", reply.body()));
   } catch (Exception unavailable) {
    call.reject("Household request is unavailable");
   }
  });
 }

 // spec/app/files.md, "Story: Save, share and remove the chosen file"
 static boolean allowed(String method, String path) {
  if ("DELETE".equals(method) && path.matches("/api/product/enclave/documents\\?documentId=[A-Za-z0-9%._~!'()*-]{1,300}")) return true;
  return path.matches("/api/product/enclave/[a-z0-9/_-]+") && !path.contains("//");
 }

 static GraceOwnerRead.Reply send(Context context, String accountId, String method, String path, JSONObject body) throws Exception {
  String origin = validatedOrigin();
  long generation = GracePasswordsOwner.generation();
  var owner = GracePasswordsOwner.stableSession(context);
  if (owner == null || GracePasswordsOwner.accountChanging() || generation != GracePasswordsOwner.generation()
      || !owner.accountId().equals(accountId)) {
   throw new IllegalStateException("The device account changed");
  }
  var connection = (HttpURLConnection) URI.create(origin + path).toURL().openConnection();
  try {
   boolean mtlsApplied = false;
   if (connection instanceof HttpsURLConnection https) {
    SSLContext mtls = createMtlsSslContext();
    if (mtls != null) {
     https.setSSLSocketFactory(mtls.getSocketFactory());
     mtlsApplied = true;
    }
   }
   connection.setInstanceFollowRedirects(false);
   connection.setUseCaches(false);
   connection.setConnectTimeout(5000);
   connection.setReadTimeout(10000);
   connection.setRequestMethod(method);
   connection.setRequestProperty("Accept", "application/json");
   connection.setRequestProperty("X-Grace-Mtls-Provisioned", mtlsApplied ? "1" : "0");
   if (path.equals("/api/product/enclave/reminders"))
    connection.setRequestProperty("X-Grace-Tablet-Zone", java.util.TimeZone.getDefault().getID());
   connection.setRequestProperty("Authorization", "Bearer " + owner.token());
   if (body != null) {
    connection.setRequestProperty("Content-Type", "application/json");
    connection.setDoOutput(true);
    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
    connection.setFixedLengthStreamingMode(bytes.length);
    try (var stream = connection.getOutputStream()) { stream.write(bytes); }
   }
   int status = connection.getResponseCode();
   if (status >= 200 && status < 300) GraceDeviceOwner.recordVerifiedEnclaveContact(context);
   String replyBody;
   try (var stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
    replyBody = readBody(stream);
   }
   if (GracePasswordsOwner.accountChanging() || generation != GracePasswordsOwner.generation()
       || !owner.equals(GracePasswordsOwner.stableSession(context))) {
    throw new IllegalStateException("The device account changed");
   }
   return new GraceOwnerRead.Reply(status, replyBody);
  } finally {
   connection.disconnect();
  }
 }

 private static String validatedOrigin() {
  String configured = BuildConfig.ENCLAVE_API_ORIGIN == null ? "" : BuildConfig.ENCLAVE_API_ORIGIN.trim().replaceAll("/+$", "");
  if (configured.isEmpty()) throw new IllegalStateException("Household enclave origin is not configured");
  URI uri = URI.create(configured);
  String host = uri.getHost();
  boolean loopback = "localhost".equals(host) || "127.0.0.1".equals(host) || "10.0.2.2".equals(host) || "::1".equals(host);
  boolean allowedScheme = "https".equals(uri.getScheme()) || (BuildConfig.DEBUG && "http".equals(uri.getScheme()) && loopback);
  if (!allowedScheme || host == null || uri.getRawUserInfo() != null
      || (uri.getRawPath() != null && !uri.getRawPath().isEmpty())
      || uri.getRawQuery() != null || uri.getRawFragment() != null) {
   throw new IllegalStateException("Invalid household enclave origin");
  }
  return configured;
 }

 private static String readBody(InputStream stream) throws Exception {
  if (stream == null) return "";
  byte[] bytes = new byte[MAX_BODY_BYTES];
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
