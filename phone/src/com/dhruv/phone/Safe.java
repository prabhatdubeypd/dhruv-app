package com.dhruv.phone;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Secrets, locked with a key that never leaves the phone's own secure chip. */
final class Safe {
  private static final String NAME = "dhruv";
  static SharedPreferences store(Context c) { return c.getSharedPreferences("dhruv", Context.MODE_PRIVATE); }
  private static synchronized SecretKey key() throws Exception {
    KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null);
    if (k.containsAlias(NAME)) return (SecretKey) k.getKey(NAME, null);
    KeyGenerator g = KeyGenerator.getInstance("AES", "AndroidKeyStore");
    g.init(new KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
    return g.generateKey();
  }
  static boolean has(Context c, String n) { return store(c).contains("s-" + n); }
  static void save(Context c, String n, String v) throws Exception {
    if (v == null || v.isEmpty()) { store(c).edit().remove("s-" + n).apply(); return; }
    Cipher x = Cipher.getInstance("AES/GCM/NoPadding"); x.init(Cipher.ENCRYPT_MODE, key());
    store(c).edit().putString("s-" + n, Base64.encodeToString(x.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(x.doFinal(v.getBytes("UTF-8")), Base64.NO_WRAP)).apply();
  }
  static String read(Context c, String n) {
    String s = store(c).getString("s-" + n, null); if (s == null) return null;
    try { String[] p = s.split(":"); Cipher x = Cipher.getInstance("AES/GCM/NoPadding"); x.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(p[0], 0))); return new String(x.doFinal(Base64.decode(p[1], 0)), "UTF-8"); } catch (Exception e) { return null; }
  }
}
