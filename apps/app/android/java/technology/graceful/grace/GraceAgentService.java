package technology.graceful.grace;

import ai.eliza.plugins.agent.embedded.EmbeddedAgentService;
import ai.eliza.plugins.agent.runtime.NativeRuntimeSession;
import android.app.Notification;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import org.json.JSONException;

public class GraceAgentService extends EmbeddedAgentService {
 private static final String LOCAL_PII_ASSETS_DIR = "grace-pii";
 private static final String LOCAL_PII_SOCKET = "eliza-grace-local-pii";

 @Override protected CloudAccount cloudAccount() throws Exception {
  var session = GracePasswordsOwner.stableSession(this);
  return session == null ? null : new CloudAccount(session.token(), session.accountId(), session.organizationId());
 }

 private static volatile boolean alive, restartOwed;
 private volatile Object inferenceHost;

 @Override public void onCreate() { super.onCreate(); alive = true; }
 // spec/app/shell.md, "Low battery pauses background work and lets Android sleep"
 @Override public synchronized int onStartCommand(Intent intent, int flags, int startId) {
  if (!GracePower.get(this).allowsAgent()) {
   if (stopSelfResult(startId)) alive = false;
   return START_NOT_STICKY;
  }
  alive = true;
  return super.onStartCommand(intent, flags, startId);
 }

 @Override public void onDestroy() {
  try {
   super.onDestroy();
  } finally {
   alive = false;
  }
 }

 @Override protected void launch(NativeRuntimeSession.Scope scope) throws Exception {
  scope.check();
  startLocalPiiHostIfAvailable();
  scope.onClose(this::stopLocalPiiHost);
  scope.check();
  super.launch(scope);
 }

 private void startLocalPiiHostIfAvailable() {
  if (inferenceHost != null) return;
  try {
   File modelStorage = unpackLocalPiiModels();
   if (modelStorage == null) return;
   Class<?> hostFactory = Class.forName("ai.eliza.voice.LocalInferenceHost");
   Method startPii = null;
   for (Method candidate : hostFactory.getMethods()) {
    if ("startForPii".equals(candidate.getName()) && candidate.getParameterCount() == 3) {
     startPii = candidate;
     break;
    }
   }
   if (startPii != null) {
    inferenceHost = startPii.invoke(null, this, LOCAL_PII_SOCKET, modelStorage);
   }
  } catch (Throwable unavailable) {
   Log.i("GraceAgent", "Optional native local PII inference host is not staged in this build");
  }
 }

 private void stopLocalPiiHost() {
  Object active = inferenceHost;
  inferenceHost = null;
  if (active == null) return;
  try {
   active.getClass().getMethod("stop").invoke(active);
  } catch (Throwable ignored) { }
 }

 private File unpackLocalPiiModels() throws IOException {
  String[] files = getAssets().list(LOCAL_PII_ASSETS_DIR);
  if (files == null || files.length == 0) return null;
  File targetDir = new File(getNoBackupFilesDir(), "grace-pii-models");
  if (!targetDir.isDirectory() && !targetDir.mkdirs()) return null;
  boolean unpackedAny = false;
  for (String name : files) {
   if (!name.endsWith(".gguf")) continue;
   File destination = new File(targetDir, name);
   if (!destination.isFile() || destination.length() == 0) {
    File temp = new File(targetDir, name + ".tmp");
    try (InputStream in = getAssets().open(LOCAL_PII_ASSETS_DIR + "/" + name);
         FileOutputStream out = new FileOutputStream(temp)) {
     byte[] buffer = new byte[65536];
     int read;
     while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
     out.getFD().sync();
    }
    if (!temp.renameTo(destination)) {
     temp.delete();
     throw new IOException("Could not stage local PII model " + name);
    }
   }
   unpackedAny = true;
  }
  return unpackedAny ? targetDir : null;
 }

 @Override protected Notification runtimeNotification() {
  return Notification.Builder.recoverBuilder(this, super.runtimeNotification()).setSmallIcon(R.drawable.notification_icon).build();
 }

 static void suspend(Context context) {
  alive = false;
  context.stopService(new Intent(context, GraceAgentService.class));
 }

 static void resume(Context context) {
  if (GracePasswordsOwner.accountChanging() || !GracePower.get(context).allowsAgent()) return;
  if (restartOwed) restart(context);
  else if (!alive) start(context, null);
  else recover(context);
 }

 // spec/app/shell.md, "A failed agent starts again when Grace is next opened or shown"
 static void recover(Context context) {
  if (GracePasswordsOwner.accountChanging() || !GracePower.get(context).allowsAgent() || !alive || restartOwed) return;
  try {
   if ("failed".equals(statusFor(GraceAgentService.class, true, "").getString("state"))) start(context, null);
  } catch (JSONException unreadable) { }
 }

 static void deviceCredentialChanged(Context context) {
  if (GracePasswordsOwner.accountChanging()) return;
  retire();
  if (alive) finishAccountChange(context);
 }

 static void retire() {
  restartOwed = true;
  prepareRestartFor(GraceAgentService.class);
 }

 static void finishAccountChange(Context context) {
  try {
   if (GracePasswordsOwner.stableSession(context) != null) {
    restart(context);
    return;
   }
  } catch (Exception unconfirmed) { }
  restartOwed = false;
  suspend(context);
 }

 static void restart(Context context) {
  restartOwed = true;
  if (!GracePower.get(context).allowsAgent()) {
   suspend(context);
   return;
  }
  if (start(context, "restart")) restartOwed = false;
  else prepareRestartFor(GraceAgentService.class);
 }

 private static boolean start(Context context, String action) {
  try {
   context.startForegroundService(new Intent(context, GraceAgentService.class).setAction(action));
   return true;
  } catch (IllegalStateException refused) {
   Log.w("GraceAgent", "Android refused to start the agent while Grace is in the background; it starts when Grace is next opened", refused);
   return false;
  }
 }
}
