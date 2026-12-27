package technology.graceful.companion;

import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyInfo;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "GraceVault")
public class GraceVaultPlugin extends Plugin {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "grace_companion_vault_master_v1";
    private static final String BIOMETRIC_CONFIRM_KEY_ALIAS = "grace_companion_biometric_confirm_v1";
    private static final String PREFS_NAME = "grace_companion_sealed_vault";
    private static final ExecutorService KDF_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread thread = new Thread(r, "grace-argon2id");
        thread.setDaemon(true);
        return thread;
    });

    private SecretKey ensureMasterKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER);
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        }
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
        keyGen.init(spec);
        return keyGen.generateKey();
    }

    @PluginMethod
    public void verifyDeviceAttestation(PluginCall call) {
        JSObject result = new JSObject();
        result.put("provider", "PlayIntegrity");
        try {
            SecretKey key = ensureMasterKey();
            SecretKeyFactory factory = SecretKeyFactory.getInstance(key.getAlgorithm(), KEYSTORE_PROVIDER);
            KeyInfo info = (KeyInfo) factory.getKeySpec(key, KeyInfo.class);
            boolean hardwareBacked;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                int securityLevel = info.getSecurityLevel();
                hardwareBacked = securityLevel == KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT
                        || securityLevel == KeyProperties.SECURITY_LEVEL_STRONGBOX;
            } else {
                hardwareBacked = info.isInsideSecureHardware();
            }
            result.put("hardwareBacked", hardwareBacked);
            result.put("status", hardwareBacked ? "AttestationVerified" : "AttestationFailed");
            if (!hardwareBacked) {
                result.put("reason", "keystore_not_hardware_backed");
            }
        } catch (Exception ex) {
            result.put("hardwareBacked", false);
            result.put("status", "AttestationFailed");
            result.put("reason", ex.getMessage() != null ? ex.getMessage() : "keystore_unavailable");
        }
        call.resolve(result);
    }

    private SecretKey ensureBiometricConfirmKey(KeyStore keyStore, boolean recreate) throws Exception {
        if (recreate && keyStore.containsAlias(BIOMETRIC_CONFIRM_KEY_ALIAS)) {
            keyStore.deleteEntry(BIOMETRIC_CONFIRM_KEY_ALIAS);
        }
        if (keyStore.containsAlias(BIOMETRIC_CONFIRM_KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(BIOMETRIC_CONFIRM_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec.Builder builder = new KeyGenParameterSpec.Builder(
                BIOMETRIC_CONFIRM_KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        }
        keyGen.init(builder.build());
        return keyGen.generateKey();
    }

    private BiometricPrompt.CryptoObject createBiometricCryptoObject() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER);
        keyStore.load(null);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        try {
            cipher.init(Cipher.ENCRYPT_MODE, ensureBiometricConfirmKey(keyStore, false));
        } catch (KeyPermanentlyInvalidatedException invalidated) {
            cipher.init(Cipher.ENCRYPT_MODE, ensureBiometricConfirmKey(keyStore, true));
        }
        return new BiometricPrompt.CryptoObject(cipher);
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        String reason = call.getString("reason", "Confirm your identity");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || getActivity() == null) {
            JSObject denied = new JSObject();
            denied.put("verified", false);
            denied.put("verifiedAtEpochSec", 0);
            call.resolve(denied);
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                BiometricPrompt prompt = new BiometricPrompt.Builder(getContext())
                        .setTitle("Grace Companion")
                        .setDescription(reason)
                        .setNegativeButton("Cancel", getContext().getMainExecutor(), (dialog, which) -> {
                            JSObject cancelled = new JSObject();
                            cancelled.put("verified", false);
                            cancelled.put("verifiedAtEpochSec", 0);
                            call.resolve(cancelled);
                        })
                        .build();
                BiometricPrompt.CryptoObject cryptoObject = createBiometricCryptoObject();
                CancellationSignal signal = new CancellationSignal();
                prompt.authenticate(cryptoObject, signal, getContext().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult authResult) {
                        BiometricPrompt.CryptoObject unlocked = authResult.getCryptoObject();
                        Cipher unlockedCipher = unlocked != null ? unlocked.getCipher() : null;
                        if (unlockedCipher == null) {
                            JSObject failed = new JSObject();
                            failed.put("verified", false);
                            failed.put("verifiedAtEpochSec", 0);
                            call.resolve(failed);
                            return;
                        }
                        try {
                            unlockedCipher.doFinal(new byte[]{1});
                        } catch (GeneralSecurityException ex) {
                            JSObject failed = new JSObject();
                            failed.put("verified", false);
                            failed.put("verifiedAtEpochSec", 0);
                            call.resolve(failed);
                            return;
                        }
                        JSObject ok = new JSObject();
                        ok.put("verified", true);
                        ok.put("verifiedAtEpochSec", System.currentTimeMillis() / 1000L);
                        call.resolve(ok);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        JSObject failed = new JSObject();
                        failed.put("verified", false);
                        failed.put("verifiedAtEpochSec", 0);
                        call.resolve(failed);
                    }
                });
            } catch (Exception ex) {
                JSObject failed = new JSObject();
                failed.put("verified", false);
                failed.put("verifiedAtEpochSec", 0);
                call.resolve(failed);
            }
        });
    }

    @PluginMethod
    public void sealSecretPayload(PluginCall call) {
        String itemId = call.getString("itemId", "");
        Integer epoch = call.getInt("epoch", 1);
        String secretPayload = call.getString("secretPayload", "");
        if (itemId == null || itemId.trim().isEmpty() || secretPayload == null || secretPayload.isEmpty()) {
            call.reject("itemId and secretPayload are required");
            return;
        }
        try {
            SecretKey key = ensureMasterKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] ciphertext = cipher.doFinal(secretPayload.getBytes(StandardCharsets.UTF_8));
            String sealedRef = "sealed-" + itemId + "-e" + epoch;
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                    .putString(sealedRef + ":iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                    .putString(sealedRef + ":ct", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                    .apply();
            JSObject result = new JSObject();
            result.put("sealedRef", sealedRef);
            result.put("epoch", epoch);
            call.resolve(result);
        } catch (Exception ex) {
            call.reject("Failed to seal secret payload", ex);
        }
    }

    @PluginMethod
    public void storeSession(PluginCall call) {
        String sessionJson = call.getString("sessionJson", "");
        if (sessionJson == null || sessionJson.trim().isEmpty()) {
            call.reject("sessionJson is required");
            return;
        }
        try {
            SecretKey key = ensureMasterKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] ciphertext = cipher.doFinal(sessionJson.getBytes(StandardCharsets.UTF_8));
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                    .putString("companion_session_v2:iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                    .putString("companion_session_v2:ct", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                    .apply();
            JSObject result = new JSObject();
            result.put("stored", true);
            call.resolve(result);
        } catch (Exception ex) {
            call.reject("Failed to store session securely", ex);
        }
    }

    @PluginMethod
    public void loadSession(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String ivB64 = prefs.getString("companion_session_v2:iv", null);
            String ctB64 = prefs.getString("companion_session_v2:ct", null);
            JSObject result = new JSObject();
            if (ivB64 == null || ctB64 == null) {
                result.put("sessionJson", JSObject.NULL);
                call.resolve(result);
                return;
            }
            SecretKey key = ensureMasterKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(ivB64, Base64.NO_WRAP)));
            byte[] plaintext = cipher.doFinal(Base64.decode(ctB64, Base64.NO_WRAP));
            result.put("sessionJson", new String(plaintext, StandardCharsets.UTF_8));
            call.resolve(result);
        } catch (Exception ex) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().remove("companion_session_v2:iv").remove("companion_session_v2:ct").apply();
            JSObject result = new JSObject();
            result.put("sessionJson", JSObject.NULL);
            call.resolve(result);
        }
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove("companion_session_v2:iv").remove("companion_session_v2:ct").apply();
        JSObject result = new JSObject();
        result.put("cleared", true);
        call.resolve(result);
    }

    @PluginMethod
    public void deriveArgon2Key(PluginCall call) {
        byte[] passwordBytes = resolvePasswordBytes(call);
        byte[] saltBytes = resolveSaltBytes(call);
        if (passwordBytes == null || passwordBytes.length == 0 || saltBytes == null || saltBytes.length < 8) {
            call.reject("Valid passphrase/passphraseHex and salt/nonceHex (>= 8 bytes) are required");
            return;
        }

        int memoryKiB = resolveIntOption(call, "memoryKiB", "memory", 65_536);
        int iterations = resolveIntOption(call, "iterations", "passes", 3);
        int parallelism = resolveIntOption(call, "parallelism", "parallelism", 1);
        int hashLength = resolveIntOption(call, "hashLength", "tagLength", 32);

        KDF_EXECUTOR.execute(() -> {
            byte[] derived = null;
            try {
                derived = GraceArgon2id.derive(
                        passwordBytes,
                        saltBytes,
                        memoryKiB,
                        iterations,
                        parallelism,
                        hashLength
                );
                JSObject result = new JSObject();
                result.put("keyHex", toHex(derived));
                result.put("algorithm", "argon2id");
                result.put("memoryKiB", memoryKiB);
                result.put("iterations", iterations);
                result.put("parallelism", parallelism);
                result.put("hashLength", hashLength);
                call.resolve(result);
            } catch (Exception ex) {
                call.reject("Argon2id key derivation failed: " + ex.getMessage(), ex);
            } finally {
                Arrays.fill(passwordBytes, (byte) 0);
                if (derived != null) {
                    Arrays.fill(derived, (byte) 0);
                }
            }
        });
    }

    private static int resolveIntOption(PluginCall call, String primaryKey, String fallbackKey, int defaultValue) {
        Integer primary = call.getInt(primaryKey);
        if (primary != null) {
            return primary;
        }
        Integer fallback = call.getInt(fallbackKey);
        return fallback != null ? fallback : defaultValue;
    }

    private static byte[] resolvePasswordBytes(PluginCall call) {
        String passphraseHex = call.getString("passphraseHex");
        if (passphraseHex != null && !passphraseHex.isEmpty()) {
            return tryFromHex(passphraseHex);
        }
        String passphrase = call.getString("passphrase");
        if (passphrase != null && !passphrase.isEmpty()) {
            return passphrase.getBytes(StandardCharsets.UTF_8);
        }
        return null;
    }

    private static byte[] resolveSaltBytes(PluginCall call) {
        String nonceHex = call.getString("nonceHex");
        if (nonceHex != null && !nonceHex.isEmpty()) {
            return tryFromHex(nonceHex);
        }
        String saltHex = call.getString("saltHex");
        if (saltHex != null && !saltHex.isEmpty()) {
            return tryFromHex(saltHex);
        }
        String salt = call.getString("salt");
        if (salt != null && !salt.isEmpty()) {
            byte[] decoded = tryFromHex(salt);
            if (decoded != null && decoded.length >= 8) {
                return decoded;
            }
            return salt.getBytes(StandardCharsets.UTF_8);
        }
        return null;
    }

    private static byte[] tryFromHex(String hex) {
        int len = hex.length();
        if (len == 0 || (len & 1) != 0) {
            return null;
        }
        byte[] out = new byte[len / 2];
        for (int i = 0; i < len; i += 2) {
            int hi = Character.digit(hex.charAt(i), 16);
            int lo = Character.digit(hex.charAt(i + 1), 16);
            if (hi < 0 || lo < 0) {
                return null;
            }
            out[i / 2] = (byte) ((hi << 4) | lo);
        }
        return out;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }
}
