// spec/platform/deviceHardening.md, "Story: Verify platform attestation before issuing mTLS leases and block cleartext traffic"
package technology.graceful.grace;

import ai.eliza.plugins.passwords.PasswordVaultAccess;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.File;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.spec.ECGenParameterSpec;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

final class GraceAttestation {
 static final String ATTESTATION_KEY_ALIAS = "technology.graceful.grace.device.attestation.v1";
 private static final String PREFS = "grace_device_attestation";
 private static final String KEY_STATUS = "attestation_status";
 private static final String KEY_AVB_OK = "avb_ok";
 private static final String KEY_MTLS_ACTIVE = "mtls_lease_active";
 private static final String KEY_VAULT_SUSPENDED = "vault_suspended";
 private static final String KEY_REMOTE_SUSPENDED = "remote_control_suspended";

 private static volatile boolean initialized;
 private static volatile String attestationStatus = "AttestNone";
 private static volatile boolean avbVerified;
 private static volatile boolean mtlsLeaseActive;
 private static volatile boolean vaultSuspended;
 private static volatile boolean remoteControlSuspended;

 record VerifiedBootState(
  String verifiedBootState,
  String flashLocked,
  String vbmetaDeviceState,
  String buildType,
  String buildTags,
  String verityMode,
  boolean selinuxEnforcing,
  boolean avbOk
 ) {}

 record HardwareKeyAttestation(
  boolean available,
  boolean hardwareBacked,
  boolean strongBoxBacked,
  JSArray certificateChainDerBase64,
  String error
 ) {}

 private GraceAttestation() {}

 private static void ensureLoaded(Context context) {
  if (initialized || context == null) return;
  synchronized (GraceAttestation.class) {
   if (initialized) return;
   SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
   attestationStatus = prefs.getString(KEY_STATUS, "AttestNone");
   avbVerified = prefs.getBoolean(KEY_AVB_OK, false);
   mtlsLeaseActive = prefs.getBoolean(KEY_MTLS_ACTIVE, false);
   vaultSuspended = prefs.getBoolean(KEY_VAULT_SUSPENDED, false);
   remoteControlSuspended = prefs.getBoolean(KEY_REMOTE_SUSPENDED, false);
   initialized = true;
  }
 }

 static String devicePlatform(Context context) {
  return GraceImageCapability.isActive(context) ? "AospGraceTablet" : "StockAndroidTablet";
 }

 static VerifiedBootState readVerifiedBootState() {
  String verifiedBoot = systemProperty("ro.boot.verifiedbootstate");
  String flashLocked = systemProperty("ro.boot.flash.locked");
  String vbmetaState = systemProperty("ro.boot.vbmeta.device_state");
  String buildType = systemProperty("ro.build.type");
  if (buildType.isEmpty() && Build.TYPE != null) buildType = Build.TYPE;
  String buildTags = systemProperty("ro.build.tags");
  if (buildTags.isEmpty() && Build.TAGS != null) buildTags = Build.TAGS;
  String verityMode = systemProperty("ro.boot.veritymode");
  boolean selinux = isSeLinuxEnforcing();
  boolean locked = "1".equals(flashLocked) || "locked".equalsIgnoreCase(vbmetaState);
  boolean avbOk = "green".equalsIgnoreCase(verifiedBoot)
   && locked
   && selinux
   && "user".equals(buildType);
  return new VerifiedBootState(verifiedBoot, flashLocked, vbmetaState, buildType, buildTags, verityMode, selinux, avbOk);
 }

 static HardwareKeyAttestation collectHardwareKeyAttestation(byte[] challenge) {
  byte[] effectiveChallenge = challenge != null && challenge.length > 0
   ? challenge
   : ("grace-attest-" + System.currentTimeMillis()).getBytes(StandardCharsets.UTF_8);
  boolean strongBox = false;
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   if (store.containsAlias(ATTESTATION_KEY_ALIAS)) {
    store.deleteEntry(ATTESTATION_KEY_ALIAS);
   }
   try {
    generateAttestationKey(effectiveChallenge, true);
    strongBox = true;
   } catch (Exception noStrongBox) {
    generateAttestationKey(effectiveChallenge, false);
   }
   Certificate[] chain = store.getCertificateChain(ATTESTATION_KEY_ALIAS);
   JSArray encoded = new JSArray();
   if (chain != null) {
    for (Certificate cert : chain) {
     encoded.put(Base64.encodeToString(cert.getEncoded(), Base64.NO_WRAP));
    }
   }
   return new HardwareKeyAttestation(encoded.length() > 0, encoded.length() >= 2, strongBox, encoded, null);
  } catch (Exception failed) {
   return new HardwareKeyAttestation(false, false, false, new JSArray(), failed.getMessage());
  }
 }

 private static void generateAttestationKey(byte[] challenge, boolean strongBox) throws Exception {
  KeyPairGenerator generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
  KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(
   ATTESTATION_KEY_ALIAS,
   KeyProperties.PURPOSE_SIGN | KeyProperties.PURPOSE_VERIFY
  )
   .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
   .setDigests(KeyProperties.DIGEST_SHA256)
   .setAttestationChallenge(challenge);
  if (strongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
   spec.setIsStrongBoxBacked(true);
  }
  generator.initialize(spec.build());
  generator.generateKeyPair();
 }

 static boolean hasPlayServices(Context context) {
  if (context == null) return false;
  try {
   return context.getPackageManager().getApplicationInfo("com.google.android.gms", 0).enabled;
  } catch (PackageManager.NameNotFoundException | RuntimeException missing) {
   return false;
  }
 }

 static String requestPlayIntegrityToken(Context context, String nonceBase64Url, Long cloudProjectNumber) {
  if (context == null || nonceBase64Url == null || nonceBase64Url.isBlank() || !hasPlayServices(context)) return null;
  try {
   Class<?> factoryClass = Class.forName("com.google.android.play.core.integrity.IntegrityManagerFactory");
   Object manager = factoryClass.getMethod("create", Context.class).invoke(null, context.getApplicationContext());
   Class<?> requestClass = Class.forName("com.google.android.play.core.integrity.IntegrityTokenRequest");
   Object builder = requestClass.getMethod("builder").invoke(null);
   builder.getClass().getMethod("setNonce", String.class).invoke(builder, nonceBase64Url);
   if (cloudProjectNumber != null && cloudProjectNumber > 0L) {
    builder.getClass().getMethod("setCloudProjectNumber", long.class).invoke(builder, cloudProjectNumber.longValue());
   }
   Object request = builder.getClass().getMethod("build").invoke(builder);
   Object task = manager.getClass().getMethod("requestIntegrityToken", requestClass).invoke(manager, request);
   CountDownLatch latch = new CountDownLatch(1);
   AtomicReference<String> token = new AtomicReference<>();
   Class<?> onSuccess = Class.forName("com.google.android.gms.tasks.OnSuccessListener");
   Class<?> onFailure = Class.forName("com.google.android.gms.tasks.OnFailureListener");
   Object successProxy = java.lang.reflect.Proxy.newProxyInstance(
    context.getClassLoader(),
    new Class<?>[]{onSuccess},
    (proxy, method, args) -> {
     if ("onSuccess".equals(method.getName()) && args != null && args.length == 1 && args[0] != null) {
      Object value = args[0].getClass().getMethod("token").invoke(args[0]);
      if (value instanceof String str) token.set(str);
     }
     latch.countDown();
     return null;
    }
   );
   Object failureProxy = java.lang.reflect.Proxy.newProxyInstance(
    context.getClassLoader(),
    new Class<?>[]{onFailure},
    (proxy, method, args) -> {
     latch.countDown();
     return null;
    }
   );
   task.getClass().getMethod("addOnSuccessListener", onSuccess).invoke(task, successProxy);
   task.getClass().getMethod("addOnFailureListener", onFailure).invoke(task, failureProxy);
   latch.await(8, TimeUnit.SECONDS);
   return token.get();
  } catch (Exception unavailable) {
   return null;
  }
 }

 static JSObject buildReport(Context context, String nonce, Long cloudProjectNumber) {
  ensureLoaded(context);
  String platform = devicePlatform(context);
  VerifiedBootState boot = readVerifiedBootState();
  byte[] challengeBytes = nonce != null && !nonce.isBlank() ? nonce.getBytes(StandardCharsets.UTF_8) : null;
  HardwareKeyAttestation hardware = collectHardwareKeyAttestation(challengeBytes);
  String playToken = "StockAndroidTablet".equals(platform)
   ? requestPlayIntegrityToken(context, nonce, cloudProjectNumber)
   : null;
  JSObject report = new JSObject()
   .put("platform", platform)
   .put("attestationStatus", attestationStatus)
   .put("avbOk", boot.avbOk())
   .put("verifiedBootState", boot.verifiedBootState())
   .put("lockedBootloader", "1".equals(boot.flashLocked()) || "locked".equalsIgnoreCase(boot.vbmetaDeviceState()))
   .put("selinuxEnforcing", boot.selinuxEnforcing())
   .put("userBuild", "user".equals(boot.buildType()))
   .put("buildType", boot.buildType())
   .put("buildTags", boot.buildTags())
   .put("verityMode", boot.verityMode())
   .put("hardwareAttestationAvailable", hardware.available())
   .put("hardwareBacked", hardware.hardwareBacked())
   .put("strongBoxBacked", hardware.strongBoxBacked())
   .put("certificateChainDerBase64", hardware.certificateChainDerBase64())
   .put("playServicesAvailable", hasPlayServices(context))
   .put("mtlsProvisioned", GraceEnclaveRequest.hasMtlsClientCertificate())
   .put("mtlsLeaseActive", mtlsLeaseActive)
   .put("vaultSuspended", vaultSuspended)
   .put("remoteControlSuspended", remoteControlSuspended)
   .put("cleartextPermitted", false)
   .put("idleSeconds", GraceDeviceOwner.idleSeconds())
   .put("vaultAutoLocked", GraceDeviceOwner.isVaultAutoLocked())
   .put("ambientPrivacyBlanked", GraceDeviceOwner.isAmbientPrivacyBlanked())
   .put("reportedStolen", GraceDeviceOwner.isReportedStolen(context))
   .put("offlineDays", GraceDeviceOwner.offlineDays(context))
   .put("wipePhase", GraceDeviceOwner.wipePhase(context));
  if (playToken != null) report.put("playIntegrityToken", playToken);
  if (hardware.error() != null) report.put("hardwareAttestationError", hardware.error());
  return report;
 }

 static void applyAttestationResult(Context context, boolean verified, String kind, boolean avbOk) {
  ensureLoaded(context);
  String platform = devicePlatform(context);
  boolean platformMatches = verified && ("AospGraceTablet".equals(platform)
   ? ("AospKeyAttestAvbVerified".equals(kind) && avbOk)
   : "PlayIntegrityVerified".equals(kind));
  if (platformMatches && !GraceDeviceOwner.isWipedOrStolenLocked(context)) {
   attestationStatus = kind;
   avbVerified = avbOk;
   mtlsLeaseActive = true;
   vaultSuspended = false;
   remoteControlSuspended = false;
   persist(context);
   GraceDeviceOwner.recordVerifiedEnclaveContact(context);
   return;
  }
  suspendAll(context, "AttestFailed");
 }

 static void suspendAll(Context context, String status) {
  ensureLoaded(context);
  attestationStatus = status == null || status.isEmpty() ? "AttestFailed" : status;
  avbVerified = false;
  mtlsLeaseActive = false;
  vaultSuspended = true;
  remoteControlSuspended = true;
  persist(context);
  if (context != null) {
   try { PasswordVaultAccess.get(context).lockAndClose(); } catch (Exception ignored) { }
   GraceScreenCapturePlugin.sendEmergencyTermination(context, "AttestationSuspended");
  }
 }

 static boolean isVaultAllowed(Context context) {
  ensureLoaded(context);
  return !vaultSuspended && !GraceDeviceOwner.isWipedOrStolenLocked(context);
 }

 static boolean isRemoteControlAllowed(Context context) {
  ensureLoaded(context);
  return !remoteControlSuspended && !GraceDeviceOwner.isWipedOrStolenLocked(context);
 }

 static void destroyAttestationKeys() {
  try {
   KeyStore store = KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   if (store.containsAlias(ATTESTATION_KEY_ALIAS)) {
    store.deleteEntry(ATTESTATION_KEY_ALIAS);
   }
  } catch (Exception ignored) { }
 }

 private static void persist(Context context) {
  if (context == null) return;
  context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
   .putString(KEY_STATUS, attestationStatus)
   .putBoolean(KEY_AVB_OK, avbVerified)
   .putBoolean(KEY_MTLS_ACTIVE, mtlsLeaseActive)
   .putBoolean(KEY_VAULT_SUSPENDED, vaultSuspended)
   .putBoolean(KEY_REMOTE_SUSPENDED, remoteControlSuspended)
   .apply();
 }

 private static String systemProperty(String key) {
  try {
   Class<?> props = Class.forName("android.os.SystemProperties");
   Method get = props.getMethod("get", String.class, String.class);
   Object value = get.invoke(null, key, "");
   return value instanceof String str ? str.trim() : "";
  } catch (Exception unavailable) {
   return "";
  }
 }

 private static boolean isSeLinuxEnforcing() {
  try {
   Class<?> selinux = Class.forName("android.os.SELinux");
   Object enforced = selinux.getMethod("isSELinuxEnforced").invoke(null);
   if (enforced instanceof Boolean flag) return flag;
  } catch (Exception ignored) { }
  try {
   File enforce = new File("/sys/fs/selinux/enforce");
   if (enforce.isFile()) {
    return "1".equals(new String(Files.readAllBytes(enforce.toPath()), StandardCharsets.UTF_8).trim());
   }
  } catch (Exception ignored) { }
  return false;
 }
}
