package technology.graceful.grace;

import ai.eliza.plugins.securestore.nativeonly.PasswordBackupApproval;
import ai.eliza.plugins.passwords.PasswordSurfaces;
import ai.eliza.plugins.passwords.PasswordUnlock;
import ai.eliza.plugins.passwords.PasswordVaultAccess;
import ai.eliza.plugins.securestore.nativeonly.PasswordVaultStore;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Application;
import android.app.KeyguardManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.TextView;
import androidx.activity.ComponentActivity;
import androidx.annotation.RequiresApi;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleOwner;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.Base64;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

final class GracePasswordRecovery implements Application.ActivityLifecycleCallbacks {
 private static final String CONFIRM_KEY_ALIAS = "technology.graceful.grace.password.recovery-confirm.v1";
 private static final String CARDS_STAY = "Payment cards are not in the backup. They stay only on this tablet.";
 private final ComponentActivity activity;
 private final BiConsumer<GracePasswordRecovery, Operation> authorize;
 private final Runnable cancelAuthorization;
 private final Executor work;
 private final Runnable passwordsLinked;
 private AlertDialog active;
 private volatile Operation operation;
 private volatile boolean destroyed;
 private volatile long foregroundVisit;
 private volatile boolean linkOffer;

 interface SnapshotTransfer {
  PasswordBackupApproval.Response run(String revision, byte[] ciphertext) throws Exception;
 }

 record Approval(String scope, String ownerId, String revision, boolean present,
                 java.util.function.BooleanSupplier active, SnapshotTransfer transfer) {
  boolean current() { return active.getAsBoolean(); }
  PasswordBackupApproval.Response run(String expectedRevision, byte[] ciphertext) throws Exception {
   if (!current()) throw new IllegalStateException("Account verification changed");
   return transfer.run(expectedRevision, ciphertext);
  }
 }

 static final class Operation {
  final PasswordBackupApproval.Purpose purpose;
  volatile CompletableFuture<?> pending;
  volatile boolean awaitingApproval = true;
  final AtomicReference<byte[]> recoveryKey = new AtomicReference<>();
  Operation(PasswordBackupApproval.Purpose purpose) { this.purpose = purpose; }
  void forgetKey() { forget(recoveryKey.getAndSet(null)); }
 }

 GracePasswordRecovery(ComponentActivity activity, BiConsumer<GracePasswordRecovery, Operation> authorize, Runnable cancelAuthorization,
                       Executor work, Runnable passwordsLinked) {
  this.activity = activity;
  this.authorize = authorize;
  this.cancelAuthorization = cancelAuthorization;
  this.work = work;
  this.passwordsLinked = passwordsLinked;
  activity.getApplication().registerActivityLifecycleCallbacks(this);
 }

 boolean open() {
  if (destroyed || active != null || !deviceReady() || activity.isFinishing() || activity.isDestroyed()) return false;
  if (operation != null) {
   if (!operation.awaitingApproval) return false;
   accountChanged();
  }
  try {
   show(new AlertDialog.Builder(activity)
    .setTitle("Backup and recovery")
    .setItems(new String[]{"Back up passwords", "Restore passwords", "Remove cloud backup", "Verify this tablet"},
     (dialog, choice) -> begin(switch (choice) {
      case 0 -> PasswordBackupApproval.Purpose.SAVE;
      case 1 -> PasswordBackupApproval.Purpose.READ;
      case 2 -> PasswordBackupApproval.Purpose.DELETE;
      default -> PasswordBackupApproval.Purpose.VERIFY;
     }))
    .setNegativeButton("Close", null), null);
   return true;
  } catch (RuntimeException unavailable) {
   return false;
  }
 }

 // spec/app/setup.md, "Linking local passwords requires account verification and the person's approval"
 void offerLink() {
  if (!GracePasswordsOwner.unlinked(activity) || !GracePasswordsOwner.freshlySignedIn(activity)) return;
  linkOffer = true;
  activity.runOnUiThread(this::showLinkOffer);
 }

 private void showLinkOffer() {
  if (linkOffer && activity.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED) && linkAfterSignIn()) linkOffer = false;
 }

 boolean linkAfterSignIn() {
  if (!mayStart()) return false;
  Operation started = new Operation(PasswordBackupApproval.Purpose.VERIFY);
  started.awaitingApproval = false;
  operation = started;
  work.execute(() -> link(started));
  return true;
 }

 boolean linkWithApproval() {
  if (!mayStart()) return false;
  begin(PasswordBackupApproval.Purpose.VERIFY);
  return true;
 }

 private boolean mayStart() {
  return !destroyed && active == null && operation == null && deviceReady() && !activity.isFinishing() && !activity.isDestroyed();
 }

 private void link(Operation expected) {
  boolean linked = false;
  try {
   if (GracePasswordsOwner.unlinked(activity) && GracePasswordsOwner.freshlySignedIn(activity)
     && confirmLinkExisting(expected) && confirmDevice(expected) != null && isCurrent(expected)) {
    GracePasswordsOwner.linkFreshSignIn(activity);
    linked = true;
   }
   failed(expected, linked ? "Your saved passwords are linked to your Grace account." : null);
  } catch (Exception unavailable) {
   failed(expected, "Grace could not link your saved passwords. They are still on this tablet.");
  } finally {
   if (linked) passwordsLinked.run();
  }
 }

 // spec/app/setup.md, "A grant can be used once for the current request"
 void begin(PasswordBackupApproval.Purpose purpose) {
  Operation started = new Operation(purpose);
  operation = started;
  Consumer<byte[]> withKey = key -> {
   if (key == null || !isCurrent(started)) { forget(key); failed(started, null); return; }
   started.recoveryKey.set(key);
   if (isCurrent(started)) authorize.accept(this, started);
   else started.forgetKey();
  };
  try {
   switch (purpose) {
    case SAVE -> showNewRecoveryKey(withKey);
    case READ -> askForRecoveryKey(withKey);
    default -> authorize.accept(this, started);
   }
  } catch (Exception unavailable) {
   failed(started, "Grace could not show the recovery key. Try again.");
  }
 }

 private static void forget(byte[] key) { if (key != null) Arrays.fill(key, (byte) 0); }

 Operation pending() { return operation; }

 boolean isCurrent(Operation expected) { return !destroyed && operation == expected; }

 void run(Operation expected, Approval approval) {
  expected.awaitingApproval = false;
  Runnable account = () -> {
   if (!isCurrent(expected) || !approval.current()) throw new IllegalStateException("Password backup approval expired");
  };
  PasswordBackupApproval.Purpose purpose = expected.purpose;
  byte[] key = expected.recoveryKey.getAndSet(null);
  boolean linked = false;
  try {
   account.run();
   if ((purpose == PasswordBackupApproval.Purpose.READ || purpose == PasswordBackupApproval.Purpose.DELETE) && !approval.present()) {
    failed(expected, "There is no cloud backup for this account.");
    return;
   }
   if (purpose == PasswordBackupApproval.Purpose.DELETE) {
    PasswordBackupApproval.Response removed = approval.run(approval.revision(), null);
    account.run();
    failed(expected, removed.status() == 204 ? "Cloud backup removed. Your passwords are still on this tablet." : cloudMessage(removed.status()));
    return;
   }
   if (key == null && purpose != PasswordBackupApproval.Purpose.VERIFY) { failed(expected, null); return; }
   Long visit = confirmDevice(expected);
   if (visit == null) { failed(expected, null); return; }
   account.run();
   PasswordVaultAccess vault = PasswordVaultAccess.get(activity);
   boolean linkExisting = !GracePasswordsOwner.admitted(activity) && vault.exists();
   if (linkExisting && !confirmLinkExisting(expected)) { failed(expected, null); return; }
   if (visit != foregroundVisit || !deviceReady()) { failed(expected, null); return; }
   account.run();
   GracePasswordsOwner.bindVerified(activity, approval, linkExisting);
   linked = linkExisting;
   if (!GracePasswordsOwner.admitted(activity)) {
    failed(expected, "These saved passwords belong to another Grace account.");
    return;
   }
   Long ticket = unlock(expected);
   if (ticket == null) { failed(expected, null); return; }
   try {
    account.run();
    if (purpose == PasswordBackupApproval.Purpose.VERIFY) {
     failed(expected, "This tablet’s passwords are ready to use.");
     return;
    }
    if (purpose == PasswordBackupApproval.Purpose.SAVE) {
     byte[] encrypted = vault.use(ticket, store -> {
      account.run();
      return store.encryptBackup(approval.scope(), key);
     });
     try {
      account.run();
      PasswordBackupApproval.Response saved = approval.run(approval.revision(), encrypted);
      account.run();
      failed(expected, saved.status() == 204 ? "Backup saved. Keep your recovery key somewhere safe. " + CARDS_STAY : cloudMessage(saved.status()));
     } finally {
      Arrays.fill(encrypted, (byte) 0);
     }
    } else {
     PasswordBackupApproval.Response backup = approval.run(null, null);
     if (backup.status() != 200) { failed(expected, cloudMessage(backup.status())); return; }
     byte[] encrypted = backup.ciphertext();
     try {
      if (!approval.revision().equals(backup.revision())) { failed(expected, cloudMessage(412)); return; }
      boolean restored = vault.use(ticket, store -> {
       account.run();
       if (store.entries().length() != 0) return false;
       store.restoreBackup(approval.scope(), key, encrypted);
       return true;
      });
      failed(expected, restored ? "Passwords restored." : "Restore needs an empty password vault. Your saved passwords are still here.");
     } finally {
      Arrays.fill(encrypted, (byte) 0);
     }
    }
   } finally {
    vault.lock(ticket);
   }
  } catch (AEADBadTagException wrongKey) {
   failed(expected, "This recovery key could not open the backup. Check the key and try again.");
  } catch (Exception unavailable) {
   failed(expected, "Grace could not finish. Check your account and connection, then try again.");
  } finally {
   forget(key);
   if (linked) passwordsLinked.run();
  }
 }

 private static String cloudMessage(int status) {
  if (status == 401) return "Your approval ended. Open Backup and recovery to try again.";
  if (status == 412) return "The cloud backup changed. Open Backup and recovery to try again.";
  if (status == 404) return "There is no cloud backup for this account.";
  if (status == 413) return "This password vault is too large to back up.";
  return "Grace could not finish. Check your connection and try again.";
 }

 private void showNewRecoveryKey(Consumer<byte[]> answer) throws Exception {
  byte[] key = PasswordVaultStore.newBackupRecoveryKey();
  AtomicReference<byte[]> written = new AtomicReference<>(key);
  TextView recovery = new TextView(activity);
  recovery.setSaveEnabled(false);
  recovery.setKeepScreenOn(true);
  recovery.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
  recovery.setTextSize(24);
  recovery.setTypeface(android.graphics.Typeface.MONOSPACE);
  int margin = (int) (24 * activity.getResources().getDisplayMetrics().density);
  recovery.setPadding(margin, margin, margin, margin);
  recovery.setText(Base64.getUrlEncoder().withoutPadding().encodeToString(key).replaceAll("(.{5})(?!$)", "$1 "));
  AlertDialog shown = show(new AlertDialog.Builder(activity).setTitle("Your recovery key")
    .setMessage("Write down this key. You will need it to restore your passwords on another tablet. If you already have a cloud backup, this replaces it. " + CARDS_STAY)
    .setView(recovery)
    .setPositiveButton("I wrote it down", null)
    .setNegativeButton("Cancel", null),
   () -> {
    recovery.setText("");
    byte[] unused = written.getAndSet(null);
    if (unused != null) { forget(unused); answer.accept(null); }
   });
  shown.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
   byte[] kept = written.getAndSet(null);
   if (kept == null) return;
   view.setEnabled(false);
   shown.dismiss();
   answer.accept(kept);
  });
 }

 private void askForRecoveryKey(Consumer<byte[]> answer) {
  EditText recovery = new EditText(activity);
  recovery.setSaveEnabled(false);
  recovery.setKeepScreenOn(true);
  recovery.setLongClickable(false);
  recovery.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
  recovery.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  recovery.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
  recovery.setTextSize(22);
  recovery.setFilters(new InputFilter[]{new InputFilter.LengthFilter(100)});
  recovery.setHint("Recovery key");
  boolean[] entered = {false};
  AlertDialog prompt = show(new AlertDialog.Builder(activity).setTitle("Enter your recovery key").setView(recovery)
    .setPositiveButton("Continue", null).setNegativeButton("Cancel", null),
   () -> { recovery.setText(""); if (!entered[0]) answer.accept(null); });
  prompt.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
   if (entered[0]) return;
   byte[] key = parseRecoveryKey(recovery.getText().toString());
   if (key == null) { recovery.setError("Enter the full key as written down."); return; }
   entered[0] = true;
   view.setEnabled(false);
   prompt.dismiss();
   answer.accept(key);
  });
 }

 private static byte[] parseRecoveryKey(String input) {
  String compact = input.replaceAll("[ \\r\\n]", "");
  if (!compact.matches("[A-Za-z0-9_-]{43}")) return null;
  try {
   byte[] key = Base64.getUrlDecoder().decode(compact);
   if (Base64.getUrlEncoder().withoutPadding().encodeToString(key).equals(compact)) return key;
   Arrays.fill(key, (byte) 0);
  } catch (IllegalArgumentException invalid) {
   return null;
  }
  return null;
 }

 boolean confirmNativeApproval(Operation expected) {
  CompletableFuture<Boolean> answer = new CompletableFuture<>();
  activity.runOnUiThread(() -> {
   if (!isCurrent(expected) || !deviceReady() || answer.isDone() || activity.isFinishing() || activity.isDestroyed()) {
    answer.complete(false);
    return;
   }
   String message = switch (expected.purpose) {
    case VERIFY -> "Confirm this is the account you use for this tablet’s saved passwords.";
    case READ -> "Allow Grace to retrieve your encrypted password backup?";
    case SAVE -> "Allow Grace to save an encrypted copy of your passwords?";
    case DELETE -> "Remove your cloud backup? Saved passwords on this tablet will stay.";
   };
   try {
    show(new AlertDialog.Builder(activity).setTitle("Confirm password backup")
     .setMessage(message)
     .setPositiveButton("Authorize", (dialog, which) -> answer.complete(isCurrent(expected) && deviceReady()))
     .setNegativeButton("Cancel", null), () -> answer.complete(false));
   } catch (RuntimeException unavailable) { answer.complete(false); }
  });
  try { return await(expected, answer); }
  catch (Exception unavailable) { return false; }
 }

 private boolean confirmLinkExisting(Operation expected) throws Exception {
  CompletableFuture<Boolean> answer = new CompletableFuture<>();
  activity.runOnUiThread(() -> {
   if (!isCurrent(expected) || activity.isFinishing() || activity.isDestroyed()) { answer.complete(false); return; }
   try {
    show(new AlertDialog.Builder(activity).setTitle("Link saved passwords to your account?")
     .setMessage("This tablet already has saved passwords. Link them to the Grace account you just confirmed.")
     .setPositiveButton("Link saved passwords", (dialog, which) -> answer.complete(true))
     .setNegativeButton("Cancel", null), () -> answer.complete(false));
   } catch (RuntimeException unavailable) {
    answer.complete(false);
   }
  });
  return await(expected, answer);
 }

 boolean deviceReady() {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false;
  KeyguardManager lock = activity.getSystemService(KeyguardManager.class);
  return lock != null && !lock.isDeviceLocked();
 }

 private boolean hasScreenLock() {
  KeyguardManager lock = activity.getSystemService(KeyguardManager.class);
  return lock == null || lock.isDeviceSecure();
 }

 @RequiresApi(30)
 private static SecretKey confirmKey(KeyStore store, boolean recreate) throws Exception {
  if (recreate && store.containsAlias(CONFIRM_KEY_ALIAS)) store.deleteEntry(CONFIRM_KEY_ALIAS);
  KeyStore.Entry entry = store.containsAlias(CONFIRM_KEY_ALIAS) ? store.getEntry(CONFIRM_KEY_ALIAS, null) : null;
  if (entry instanceof KeyStore.SecretKeyEntry existing) return existing.getSecretKey();
  KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
  generator.init(new KeyGenParameterSpec.Builder(CONFIRM_KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
   .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setUserAuthenticationRequired(true)
   .setUserAuthenticationParameters(0, KeyProperties.AUTH_DEVICE_CREDENTIAL)
   .build());
  return generator.generateKey();
 }

 @RequiresApi(30)
 private static BiometricPrompt.CryptoObject confirmCryptoObject() throws Exception {
  KeyStore store = KeyStore.getInstance("AndroidKeyStore");
  store.load(null);
  Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
  try {
   cipher.init(Cipher.ENCRYPT_MODE, confirmKey(store, false));
  } catch (KeyPermanentlyInvalidatedException invalidated) {
   cipher.init(Cipher.ENCRYPT_MODE, confirmKey(store, true));
  }
  return new BiometricPrompt.CryptoObject(cipher);
 }

 // spec/app/setup.md, "Restore fills an empty vault after a fresh unlock"
 private Long confirmDevice(Operation expected) throws Exception {
  if (!hasScreenLock()) return isCurrent(expected) && deviceReady() ? foregroundVisit : null;
  CompletableFuture<Long> answer = new CompletableFuture<>();
  CancellationSignal cancellation = new CancellationSignal();
  class Confirmation extends BiometricPrompt.AuthenticationCallback implements DefaultLifecycleObserver {
   boolean approved;
   @Override public void onResume(LifecycleOwner owner) {
    if (approved) answer.complete(isCurrent(expected) && deviceReady() ? foregroundVisit : null);
   }
   @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
    BiometricPrompt.CryptoObject unlocked = result.getCryptoObject();
    Cipher cipher = unlocked != null ? unlocked.getCipher() : null;
    if (cipher == null) { answer.complete(null); return; }
    try { cipher.doFinal(new byte[]{1}); }
    catch (GeneralSecurityException refused) { answer.complete(null); return; }
    approved = true;
    if (activity.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)) onResume(activity);
   }
   @Override public void onAuthenticationError(int code, CharSequence message) { answer.complete(null); }
  }
  Confirmation confirmation = new Confirmation();
  activity.runOnUiThread(() -> {
   if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || !isCurrent(expected) || answer.isDone() || !deviceReady()) {
    answer.complete(null);
    return;
   }
   try {
    activity.getLifecycle().addObserver(confirmation);
    BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(activity)
     .setTitle("Confirm backup and recovery")
     .setAllowedAuthenticators(BiometricManager.Authenticators.DEVICE_CREDENTIAL);
    prompt.build().authenticate(confirmCryptoObject(), cancellation, activity.getMainExecutor(), confirmation);
   } catch (Exception unavailable) { answer.complete(null); }
  });
  try { return await(expected, answer); }
  finally {
   activity.runOnUiThread(() -> {
    activity.getLifecycle().removeObserver(confirmation);
    cancellation.cancel();
   });
  }
 }

 private Long unlock(Operation expected) throws Exception {
  CompletableFuture<Long> ticket = new CompletableFuture<>();
  activity.runOnUiThread(() -> {
   if (!isCurrent(expected)) { ticket.complete(null); return; }
   PasswordUnlock.prompt(activity, new PasswordUnlock.Result() {
    @Override public void unlocked(long value) {
     if (isCurrent(expected) && ticket.complete(value)) return;
     try { PasswordVaultAccess.get(activity).lock(value); }
     catch (Exception unavailable) { ticket.complete(null); }
    }
    @Override public void failed(String reason) { ticket.complete(null); }
   });
  });
  return await(expected, ticket);
 }

 private <T> T await(Operation expected, CompletableFuture<T> result) throws Exception {
  expected.pending = result;
  if (!isCurrent(expected)) result.cancel(false);
  try { return result.get(2, TimeUnit.MINUTES); }
  finally {
   expected.pending = null;
   if (!result.isDone()) {
    result.cancel(false);
    activity.runOnUiThread(() -> { if (isCurrent(expected)) dismiss(); });
   }
  }
 }

 void failed(Operation expected, String message) {
  activity.runOnUiThread(() -> {
   if (!isCurrent(expected)) return;
   operation = null;
   expected.forgetKey();
   if (activity.isFinishing() || activity.isDestroyed() || message == null) return;
   dismiss();
   try {
    show(new AlertDialog.Builder(activity).setTitle("Backup and recovery")
     .setMessage(message).setPositiveButton("Done", null), null);
   } catch (RuntimeException unavailable) { }
  });
 }

 void accountChanged() {
  Operation pending = operation;
  operation = null;
  linkOffer = false;
  if (pending != null) pending.forgetKey();
  CompletableFuture<?> answer = pending == null ? null : pending.pending;
  if (answer != null) answer.cancel(false);
  cancelAuthorization.run();
  activity.runOnUiThread(this::dismiss);
 }

 private AlertDialog show(AlertDialog.Builder builder, Runnable cleanup) {
  AlertDialog dialog = builder.create();
  android.view.Window window = dialog.getWindow();
  if (window == null) throw new IllegalStateException("Protected password screen unavailable");
  window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  Runnable resumeSurface = PasswordSurfaces.protect();
  active = dialog;
  dialog.setOnDismissListener(ignored -> {
   if (active == dialog) active = null;
   try { if (cleanup != null) cleanup.run(); }
   finally { resumeSurface.run(); }
  });
  dialog.setCanceledOnTouchOutside(false);
  try {
   dialog.show();
   if (dialog.getListView() != null) dialog.getListView().setFilterTouchesWhenObscured(true);
   for (int id : new int[]{AlertDialog.BUTTON_POSITIVE, AlertDialog.BUTTON_NEGATIVE}) {
    if (dialog.getButton(id) != null) dialog.getButton(id).setFilterTouchesWhenObscured(true);
   }
   return dialog;
  } catch (RuntimeException unavailable) {
   active = null;
   try { if (cleanup != null) cleanup.run(); }
   finally { resumeSurface.run(); }
   throw unavailable;
  }
 }

 private void dismiss() { if (active != null) active.dismiss(); }
 @Override public void onActivityPaused(Activity owner) {
  if (owner == activity) {
   foregroundVisit++;
   dismiss();
  }
 }
 @Override public void onActivityDestroyed(Activity owner) {
  if (owner != activity) return;
  destroyed = true;
  accountChanged();
  activity.getApplication().unregisterActivityLifecycleCallbacks(this);
 }
 @Override public void onActivityCreated(Activity owner, Bundle state) {}
 @Override public void onActivityStarted(Activity owner) {}
 @Override public void onActivityResumed(Activity owner) {
  if (owner == activity && linkOffer) activity.getWindow().getDecorView().post(this::showLinkOffer);
 }
 @Override public void onActivityStopped(Activity owner) {}
 @Override public void onActivitySaveInstanceState(Activity owner, Bundle state) {}
}
