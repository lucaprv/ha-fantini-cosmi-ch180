package io.github.lucaprv.ch180;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Dati dell'app cifrati con AES-GCM; la chiave resta nell'Android Keystore. */
final class Vault {
    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "ch180";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private final SharedPreferences prefs;

    Vault(Context context) {
        prefs = context.getSharedPreferences("vault", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        SecretKey existing = (SecretKey) store.getKey(ALIAS, null);
        if (existing != null) return existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return generator.generateKey();
    }

    synchronized boolean save(String text) {
        try {
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, key());
            String iv = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP);
            String data = Base64.encodeToString(cipher.doFinal(text.getBytes("UTF-8")), Base64.NO_WRAP);
            return prefs.edit().putString("data", iv + ":" + data).commit();
        } catch (Exception e) {
            return false; // Mai salvare in chiaro.
        }
    }

    synchronized String load() {
        String saved = prefs.getString("data", null);
        if (saved == null) return "";
        try {
            String[] parts = saved.split(":");
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
            return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), "UTF-8");
        } catch (GeneralSecurityException e) {
            return ""; // Chiave persa, per esempio dopo il passaggio a un altro telefono: si accede di nuovo.
        } catch (Exception e) {
            return "";
        }
    }

    synchronized void clear() {
        prefs.edit().clear().commit();
        try {
            KeyStore store = KeyStore.getInstance(STORE);
            store.load(null);
            store.deleteEntry(ALIAS);
        } catch (Exception ignored) {
            // I dati cifrati sono già stati eliminati.
        }
    }
}
