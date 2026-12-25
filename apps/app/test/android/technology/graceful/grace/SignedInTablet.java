package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.JsonCredentialSlots;
import android.content.Context;
import android.content.ContextWrapper;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.File;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import org.json.JSONObject;

final class SignedInTablet {
 final Context context;
 final GraceFiles files;
 private final JsonCredentialSlots sessions;

 SignedInTablet(Context target, File storage) {
  context = new ContextWrapper(target) {
   @Override public File getNoBackupFilesDir() { return storage; }
   @Override public Context getApplicationContext() { return this; }
  };
  sessions = new JsonCredentialSlots(new File(storage, "eliza-cloud-device-account"), "eliza-cloud-device-account.v1", slot -> slot != null ? 1024 : 0);
  files = new GraceFiles() {
   @Override public Context getContext() { return context; }
  };
 }

 void signIn(String account) throws Exception {
  sessions.write("credential", new JSONObject().put("accountId", account).put("organizationId", account)
    .put("expiresAt", System.currentTimeMillis() + TimeUnit.HOURS.toMillis(1)).put("token", UUID.randomUUID().toString() + UUID.randomUUID()).toString());
 }

 void signOut() throws Exception { sessions.remove("credential"); }

 String open() { return done(files::open, new JSObject()).getString("lease"); }

 static JSObject done(Consumer<PluginCall> method, JSObject input) {
  JSObject answer = answer(method, input);
  if (answer.has("refused")) throw new AssertionError(answer.getString("refused"));
  return answer;
 }

 static JSObject answer(Consumer<PluginCall> method, JSObject input) {
  var result = new CompletableFuture<JSObject>();
  method.accept(new PluginCall(null, "GraceFiles", "fixture", "files", input) {
   @Override public void resolve() { result.complete(new JSObject()); }
   @Override public void resolve(JSObject value) { result.complete(value); }
   @Override public void reject(String message, String code) { result.complete(new JSObject().put("refused", code)); }
  });
  try { return result.get(30, TimeUnit.SECONDS); }
  catch (Exception unanswered) { throw new AssertionError(unanswered); }
 }
}
