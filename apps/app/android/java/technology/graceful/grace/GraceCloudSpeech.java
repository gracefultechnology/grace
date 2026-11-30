package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.CloudDeviceAccount;
import ai.eliza.plugins.passwords.PasswordSurfaces;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class GraceCloudSpeech {
 private static final String ROUTE = "/api/v1/voice/speech";
 private static final Pattern SPEECH_ID = Pattern.compile("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}");
 private static final class AdmissionWarming extends IOException {}
 private static final ExecutorService AUDIO = Executors.newSingleThreadExecutor();
 private static final long READY_HANDOFF_SECONDS = 25;
 private static final long READY_REFRESH_SECONDS = 35;
 private record Prepared(CloudDeviceAccount.Session owner, long generation, JSObject lease, Instant expires) {}
 private final AtomicReference<Prepared> prepared = new AtomicReference<>();
 interface CloudPost {
  JSONObject send(CloudDeviceAccount.Session owner, String path, JSONObject body) throws Exception;
 }
 private final Context context;
 private final CloudPost cloud;

 GraceCloudSpeech(Context context) { this(context, GraceCloudSpeech::post); }

 GraceCloudSpeech(Context context, CloudPost cloud) {
  this.context = context.getApplicationContext();
  this.cloud = cloud;
 }

 private static JSONObject post(CloudDeviceAccount.Session owner, String path, JSONObject body) throws Exception {
  var connection = (HttpsURLConnection) URI.create(BuildConfig.CLOUD_API_ORIGIN + ROUTE + path).toURL().openConnection();
  connection.setInstanceFollowRedirects(false);
  connection.setUseCaches(false);
  connection.setConnectTimeout(6000);
  connection.setReadTimeout(8000);
  connection.setRequestMethod("POST");
  connection.setRequestProperty("Authorization", "Bearer " + owner.token());
  connection.setRequestProperty("Accept", "application/json");
  try {
   if (body != null) {
    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
    connection.setRequestProperty("Content-Type", "application/json");
    connection.setDoOutput(true);
    connection.setFixedLengthStreamingMode(bytes.length);
    try (var output = connection.getOutputStream()) { output.write(bytes); }
   }
   int status = connection.getResponseCode();
   if (status == 503 && "warming".equals(connection.getHeaderField("x-eliza-admission")) && "1".equals(connection.getHeaderField("Retry-After")))
    throw new AdmissionWarming();
   if (status != 200) throw new IOException("Cloud speech is unavailable");
   try (var input = connection.getInputStream(); var output = new ByteArrayOutputStream()) {
    byte[] bytes = new byte[2048];
    int count;
    while ((count = input.read(bytes)) != -1) {
     if (output.size() + count > 8192) throw new IOException("Speech response too large");
     output.write(bytes, 0, count);
    }
    return new JSONObject(output.toString(StandardCharsets.UTF_8.name()));
   }
  } finally { connection.disconnect(); }
 }

 private boolean current(CloudDeviceAccount.Session owner, long generation, long deadline) throws Exception {
  return System.nanoTime() - deadline < 0 && !PasswordSurfaces.visible() && owner != null && owner.equals(GracePasswordsOwner.stableSession(context)) && generation == GracePasswordsOwner.generation();
 }

 private JSONObject bootstrap(CloudDeviceAccount.Session owner, long generation, long deadline, String path, JSONObject body) throws Exception {
  while (current(owner, generation, deadline)) {
   try { return cloud.send(owner, path, body); }
   catch (AdmissionWarming waiting) {
    if (deadline - System.nanoTime() <= TimeUnit.SECONDS.toNanos(1)) throw waiting;
    Thread.sleep(1000);
   }
  }
  throw new IOException("Speech request expired");
 }

 void disclosure(PluginCall call, Callable<CloudDeviceAccount.Session> session) {
  AUDIO.execute(() -> {
   try { call.resolve(GracePasswordsOwner.accountStatus(session.call())); }
   catch (Exception unavailable) { call.reject("Device speech owner is unavailable"); }
  });
 }

 private JSObject mint(CloudDeviceAccount.Session owner, long generation, long deadline) throws Exception {
  String minted = null;
  try {
   String nonce = bootstrap(owner, generation, deadline, "/consent", new JSONObject()).getString("consentNonce");
   if (!validSpeechId(nonce)) throw new IOException("Invalid speech consent");
   var session = bootstrap(owner, generation, deadline, "/session", new JSONObject().put("consentNonce", nonce));
   String id = session.getString("sessionId");
   if (!validSpeechId(id)) throw new IOException("Invalid speech session");
   minted = id;
   String token = session.getString("token"), expires = session.getString("expiresAt");
   String socket = "wss://" + URI.create(BuildConfig.CLOUD_API_ORIGIN).getRawAuthority() + ROUTE + "/ws?sessionId=" + id;
   if (session.getInt("version") != 1 || !socket.equals(session.getString("wsUrl")) ||
       !validSpeechToken(token) || !Instant.parse(expires).isAfter(Instant.now()) || !current(owner, generation, deadline))
    throw new IOException("Invalid speech session");
   return new JSObject().put("version", 1).put("sessionId", id).put("token", token).put("expiresAt", expires).put("wsUrl", socket);
  } catch (Exception unavailable) {
   if (minted != null) {
    try { revoke(owner, minted); } catch (Exception ignored) { }
   }
   throw unavailable;
  }
 }

 private Prepared usable(CloudDeviceAccount.Session owner, long generation, long secondsLeft) {
  var ready = prepared.get();
  if (ready == null) return null;
  Instant now = Instant.now();
  if (ready.owner().equals(owner) && ready.generation() == generation && ready.expires().isAfter(now))
   return ready.expires().isAfter(now.plusSeconds(secondsLeft)) ? ready : null;
  prepared.compareAndSet(ready, null);
  return null;
 }

 void prepare(PluginCall call) {
  String disclosedScope = call.getString("voiceDisclosureScope");
  long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
  long generation = GracePasswordsOwner.generation();
  AUDIO.execute(() -> {
   try {
    var owner = GracePasswordsOwner.speechPreparationOwner(context, disclosedScope, generation);
    if (owner == null || PasswordSurfaces.visible() || System.nanoTime() - deadline >= 0) {
     call.resolve(new JSObject().put("ready", false));
     return;
    }
    if (usable(owner, generation, READY_REFRESH_SECONDS) == null) {
     var lease = mint(owner, generation, deadline);
     prepared.set(new Prepared(owner, generation, lease, Instant.parse(lease.getString("expiresAt"))));
    }
    call.resolve(new JSObject().put("ready", true));
   } catch (Exception unavailable) { call.reject("Speech is unavailable"); }
  });
 }

 void start(PluginCall call) {
  long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
  long generation = GracePasswordsOwner.generation();
  AUDIO.execute(() -> {
   try {
    var owner = GracePasswordsOwner.stableSession(context);
    var ready = current(owner, generation, deadline) ? usable(owner, generation, READY_HANDOFF_SECONDS) : null;
    if (ready != null && prepared.compareAndSet(ready, null)) { call.resolve(ready.lease()); return; }
    call.resolve(mint(owner, generation, deadline));
   } catch (Exception unavailable) { call.reject("Speech is unavailable"); }
  });
 }

 private static boolean validSpeechToken(String token) {
  return token.matches("[A-Za-z0-9_-]{43}") || BuildConfig.CLOUD_PROFILE.startsWith("standalone-") && token.matches("[a-f0-9]{64}");
 }

 private static boolean validSpeechId(String value) { return value != null && SPEECH_ID.matcher(value).matches(); }

 private void revoke(CloudDeviceAccount.Session owner, String id) throws Exception {
  if (owner == null || !validSpeechId(id)) throw new IOException("Invalid speech session");
  if (!cloud.send(owner, "/session/" + id + "/revoke", null).getBoolean("revoked")) throw new IOException("Speech session is active");
 }

 void stop(PluginCall call) {
  AUDIO.execute(() -> {
   try {
    revoke(GracePasswordsOwner.stableSession(context), call.getString("sessionId"));
    call.resolve();
   } catch (Exception unavailable) { call.reject("Speech session couldn't be closed"); }
  });
 }
}
