package com.dhruv.phone;

import android.content.*;
import android.database.Cursor;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.media.MediaScannerConnection;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Environment;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.util.Base64;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** What his brain may ask the phone to do. Nothing else is reachable from here. */
final class Bridge {
  private static final Set<String> KEYS = new HashSet<>(Arrays.asList("onlineKey", "emailPassword"));
  private final Dhruv d; private final ExecutorService pool = Executors.newCachedThreadPool(); volatile boolean awake;
  Bridge(Dhruv d) { this.d = d; }

  /** Quick answers, at once. */
  @JavascriptInterface public String now(String what, String args) {
    try {
      JSONObject a = new JSONObject(args);
      switch (what) {
        case "sql": return d.db.run(a.getString("q"), a.getJSONArray("a"));
        case "has": return String.valueOf(KEYS.contains(a.getString("name")) && Safe.has(d, a.getString("name")));
        case "locked": return String.valueOf(Dhruv.locked(d));
        case "awake": awake = a.getBoolean("on"); return "true";
        case "mic": return String.valueOf(d.mic());
        case "talking": { Ears e = d.ears; return String.valueOf(e != null && e.talking); }
        case "hands": return String.valueOf(Hands.me != null);
        default: return "null";
      }
    } catch (Exception e) { return "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
  }
  /** Everything that takes time. The answer comes back through __done. */
  @JavascriptInterface public void call(int id, String what, String args) {
    pool.execute(() -> { try { JSONObject a = new JSONObject(args); if (!later(id, what, a)) done(id, null, run(what, a)); } catch (Throwable e) { done(id, e.getMessage() == null ? e.toString() : e.getMessage(), null); } });
  }
  private void done(int id, String err, Object v) { String s = v == null ? "null" : v instanceof String ? JSONObject.quote((String) v) : v.toString(); d.emit("window.__done(" + id + "," + (err == null ? "null" : JSONObject.quote(err)) + "," + s.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ")"); }

  private boolean later(int id, String what, JSONObject a) throws Exception {
    switch (what) {
      case "say": d.voice.say(a.getString("text"), () -> done(id, null, true)); return true;
      case "listen": d.hearWithPhone(a.optString("lang", "en-IN"), t -> done(id, null, t)); return true;
      default: return false;
    }
  }
  private Hands hands() throws Exception { Hands h = Hands.me; if (h == null) throw new Exception("Turn on Dhruv in Accessibility first, then I can do that"); return h; }
  private static File safe(String p) throws Exception { File f = new File(p).getCanonicalFile(), r = Environment.getExternalStorageDirectory().getCanonicalFile(); if (!f.getPath().startsWith(r.getPath() + "/") || f.getPath().startsWith(r.getPath() + "/Android/")) throw new Exception("I stay out of that file"); return f; }
  private static void files() throws Exception { if (!Environment.isExternalStorageManager()) throw new Exception("Allow files for Dhruv in his phone setup first"); }

  private Object run(String what, JSONObject a) throws Exception {
    AudioManager m = d.getSystemService(AudioManager.class); int music = AudioManager.STREAM_MUSIC;
    switch (what) {
      case "http": return http(a);
      case "secretSave": if (!KEYS.contains(a.getString("name"))) throw new Exception("No"); Safe.save(d, a.getString("name"), a.optString("value")); return true;
      case "secretRead": return KEYS.contains(a.getString("name")) ? Safe.read(d, a.getString("name")) : null;
      case "hush": d.voice.hush(); return true;
      case "mic": d.h.post(() -> d.listen(a.optBoolean("on"))); return true;
      case "active": d.active(a.getBoolean("on")); return true;
      case "place": d.h.post(d::place); return true;
      case "touch": d.h.post(() -> { if (Hands.me != null) Hands.me.touch(a.optBoolean("on")); }); return true;
      case "close": d.h.post(() -> { if (d.screen != null) d.screen.moveTaskToBack(true); }); return true;
      case "setup": d.go(new Intent(d, Setup.class).setPackage("com.dhruv.phone")); return true;
      case "sleep": Thread.sleep(Math.min(20000, a.getLong("ms"))); return true;
      case "alarm": d.alarm(a.optLong("at")); return true;
      case "ui": return hands().act(a);

      case "apps": return d.apps();
      case "launch": { Intent i = d.getPackageManager().getLaunchIntentForPackage(a.getString("pkg")); if (i == null) return false; d.go(i); return true; }
      case "url": { Uri u = Uri.parse(a.getString("url")); if (!Arrays.asList("http", "https", "spotify", "geo", "google.navigation", "market", "smsto", "mailto", "tel", "whatsapp").contains(String.valueOf(u.getScheme()))) throw new Exception("I only open normal addresses"); Intent i = new Intent("smsto".equals(u.getScheme()) || "mailto".equals(u.getScheme()) ? Intent.ACTION_SENDTO : "tel".equals(u.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u); if (a.has("body")) i.putExtra("sms_body", a.getString("body")); if (a.has("pkg")) i.setPackage(a.getString("pkg")); try { d.go(i); return true; } catch (ActivityNotFoundException e) { return false; } }
      case "call": d.go(new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + Uri.encode(a.getString("number"))))); return true;
      case "settings": { String p = a.optString("page"); String s = p.equals("wifi") ? Settings.Panel.ACTION_WIFI : p.equals("internet") ? Settings.Panel.ACTION_INTERNET_CONNECTIVITY : p.equals("bluetooth") ? Settings.ACTION_BLUETOOTH_SETTINGS : p.equals("display") ? Settings.ACTION_DISPLAY_SETTINGS : p.equals("sound") ? Settings.ACTION_SOUND_SETTINGS : p.equals("apps") ? Settings.ACTION_APPLICATION_SETTINGS : p.equals("battery") ? Intent.ACTION_POWER_USAGE_SUMMARY : Settings.ACTION_SETTINGS; d.go(new Intent(s)); return true; }
      case "uninstall": d.go(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + a.getString("pkg")))); return true;
      case "camera": d.go(new Intent(a.optBoolean("video") ? "android.media.action.VIDEO_CAMERA" : "android.media.action.STILL_IMAGE_CAMERA")); return true;

      case "volume": { int max = m.getStreamMaxVolume(music); if (a.has("to")) m.setStreamVolume(music, Math.round(max * a.getInt("to") / 100f), 0); return Math.round(m.getStreamVolume(music) * 100f / max); }
      case "mute": m.adjustStreamVolume(music, a.getBoolean("on") ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0); return true;
      case "media": { int k = new JSONObject("{play:126,pause:127,next:87,previous:88,stop:86}").optInt(a.getString("action"), 85); m.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k)); m.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k)); return m.isMusicActive(); }
      case "brightness": if (!Settings.System.canWrite(d)) throw new Exception("Allow brightness for Dhruv in his phone setup first"); { ContentResolver r = d.getContentResolver(); if (a.has("to")) { Settings.System.putInt(r, Settings.System.SCREEN_BRIGHTNESS_MODE, 0); Settings.System.putInt(r, Settings.System.SCREEN_BRIGHTNESS, Math.max(3, Math.round(a.getInt("to") * 2.55f))); } return Math.round(Settings.System.getInt(r, Settings.System.SCREEN_BRIGHTNESS, 128) / 2.55f); }
      case "battery": { BatteryManager b = d.getSystemService(BatteryManager.class); return new JSONObject().put("level", b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)).put("charging", b.isCharging()); }
      case "torch": { CameraManager c = d.getSystemService(CameraManager.class); for (String i : c.getCameraIdList()) if (Boolean.TRUE.equals(c.getCameraCharacteristics(i).get(CameraCharacteristics.FLASH_INFO_AVAILABLE))) { c.setTorchMode(i, a.getBoolean("on")); return true; } return false; }
      case "ring": m.setStreamVolume(AudioManager.STREAM_ALARM, m.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0); { android.media.Ringtone r = RingtoneManager.getRingtone(d, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)); if (r == null) return false; r.setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).build()); Hands.wake(d); r.play(); Thread.sleep(a.optInt("ms", 8000)); r.stop(); return true; }

      case "contacts": { if (!Dhruv.may(d, android.Manifest.permission.READ_CONTACTS)) return new JSONArray(); JSONArray o = new JSONArray(); try (Cursor c = d.getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, new String[] { "display_name", "data1", "is_super_primary" }, null, null, "is_super_primary DESC")) { Set<String> s = new HashSet<>(); while (c != null && c.moveToNext()) { String n = c.getString(0), p = c.getString(1); if (n != null && p != null && s.add(n + p.replaceAll("\\D", ""))) o.put(new JSONObject().put("name", n).put("phone", p)); } } return o; }
      case "whatsapp": { // People as WhatsApp itself lists them in the phone's contacts, with its own call buttons.
        if (!Dhruv.may(d, android.Manifest.permission.READ_CONTACTS)) return new JSONArray(); JSONArray o = new JSONArray(); try (Cursor c = d.getContentResolver().query(ContactsContract.Data.CONTENT_URI, new String[] { "_id", "display_name", "mimetype", "data1" }, "mimetype LIKE 'vnd.android.cursor.item/vnd.com.whatsapp.%'", null, null)) { while (c != null && c.moveToNext()) { String t = c.getString(2); o.put(new JSONObject().put("id", c.getLong(0)).put("name", c.getString(1)).put("kind", t.endsWith("video.call") ? "video" : t.endsWith("voip.call") ? "voice" : t.endsWith("profile") ? "chat" : "other").put("phone", String.valueOf(c.getString(3)).replaceAll("@.*|\\D", ""))); } } return o; }
      case "whatsappCall": { long id = a.getLong("id"); String t = a.optBoolean("video") ? "vnd.android.cursor.item/vnd.com.whatsapp.video.call" : "vnd.android.cursor.item/vnd.com.whatsapp.voip.call"; d.go(new Intent(Intent.ACTION_VIEW).setDataAndType(ContentUris.withAppendedId(ContactsContract.Data.CONTENT_URI, id), t).setPackage("com.whatsapp")); return true; }

      case "files": files(); { JSONArray o = new JSONArray(); walk(Environment.getExternalStorageDirectory(), a.optBoolean("folders"), o, 0, System.currentTimeMillis() + 5000); return o; }
      case "fileRead": files(); { File f = safe(a.getString("path")); if (f.getName().toLowerCase().endsWith(".docx")) try (java.util.zip.ZipFile z = new java.util.zip.ZipFile(f); InputStream i = z.getInputStream(z.getEntry("word/document.xml"))) { return cut(new String(all(i, 4000000), "UTF-8").replaceAll("</w:p>", "\n").replaceAll("<[^>]+>", "")); } try (InputStream i = new FileInputStream(f)) { return cut(new String(all(i, 60000), "UTF-8")); } }
      case "fileWrite": files(); { File f = safe(a.getString("path")); if (f.exists()) return false; f.getParentFile().mkdirs(); Files.write(f.toPath(), a.getString("text").getBytes("UTF-8")); MediaScannerConnection.scanFile(d, new String[] { f.getPath() }, null, null); return true; }
      case "fileMove": files(); { File f = safe(a.getString("path")), t = safe(a.getString("to")); if (t.exists()) return false; t.getParentFile().mkdirs(); Files.move(f.toPath(), t.toPath()); MediaScannerConnection.scanFile(d, new String[] { f.getPath(), t.getPath() }, null, null); return true; }
      case "fileOpen": files(); { File f = safe(a.getString("path")); if (f.getName().toLowerCase().endsWith(".apk")) throw new Exception("That file is a program, so I won't start it"); Uri[] u = new Uri[1]; java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1); MediaScannerConnection.scanFile(d, new String[] { f.getPath() }, null, (p, x) -> { u[0] = x; l.countDown(); }); l.await(6, java.util.concurrent.TimeUnit.SECONDS); if (u[0] == null) return false; try { d.go(new Intent(Intent.ACTION_VIEW).setDataAndType(u[0], d.getContentResolver().getType(u[0])).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); return true; } catch (ActivityNotFoundException e) { return false; } }
      case "folderOpen": { Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse("content://com.android.externalstorage.documents/document/primary%3A" + Uri.encode(a.optString("path"))), "vnd.android.document/directory"); try { d.go(i); return true; } catch (ActivityNotFoundException e) { return false; } }
      default: throw new Exception("I can't do that on the phone yet");
    }
  }
  private static String cut(String s) { return s.length() > 8000 ? s.substring(0, 8000) : s; }
  private static byte[] all(InputStream i, int max) throws IOException { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; o.size() < max && (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); }
  private static void walk(File dir, boolean folders, JSONArray o, int depth, long end) throws Exception {
    File[] l = dir.listFiles(); if (l == null || depth > 7 || System.currentTimeMillis() > end || o.length() > 12000) return;
    for (File f : l) { if (f.getName().startsWith(".") || depth == 0 && f.getName().equals("Android")) continue; if (f.isDirectory() == folders) o.put(new JSONObject().put("name", f.getName()).put("path", f.getPath()).put("at", f.lastModified())); if (f.isDirectory()) walk(f, folders, o, depth + 1, end); }
  }
  /** The internet, only over https, and never into the home network. */
  private static JSONObject http(JSONObject a) throws Exception {
    String at = a.getString("url"); byte[] body = a.has("b64") ? Base64.decode(a.getString("b64"), 0) : null;
    for (int hop = 0; ; hop++) {
      URL u = new URL(at); if (!u.getProtocol().equals("https")) throw new IOException("Only safe web addresses work");
      for (InetAddress i : InetAddress.getAllByName(u.getHost())) if (i.isLoopbackAddress() || i.isSiteLocalAddress() || i.isLinkLocalAddress() || i.isAnyLocalAddress()) throw new IOException("I don't read addresses inside your network");
      HttpURLConnection c = (HttpURLConnection) u.openConnection(); c.setInstanceFollowRedirects(false); c.setConnectTimeout(10000); c.setReadTimeout(a.optInt("ms", 30000)); c.setRequestMethod(a.optString("method", "GET"));
      JSONObject h = a.optJSONObject("headers"); boolean ua = false; if (h != null) for (Iterator<String> k = h.keys(); k.hasNext(); ) { String n = k.next(); if (hop > 0 && n.equalsIgnoreCase("authorization")) continue; ua |= n.equalsIgnoreCase("user-agent"); c.setRequestProperty(n, h.getString(n)); } if (!ua) c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36");
      try {
        if (body != null) { c.setDoOutput(true); c.setFixedLengthStreamingMode(body.length); try (OutputStream o = c.getOutputStream()) { o.write(body); } }
        int s = c.getResponseCode(); if (s / 100 == 3 && c.getHeaderField("Location") != null && hop < 6 && body == null) { at = new URL(u, c.getHeaderField("Location")).toString(); continue; }
        InputStream i = s < 400 ? c.getInputStream() : c.getErrorStream(); byte[] b = i == null ? new byte[0] : all(i, 6000000); JSONObject r = new JSONObject(); for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet()) if (e.getKey() != null && !e.getKey().toLowerCase().startsWith("set-cookie") && !e.getKey().equalsIgnoreCase("content-encoding") && !e.getKey().equalsIgnoreCase("content-length")) r.put(e.getKey(), e.getValue().get(0));
        return new JSONObject().put("status", s).put("headers", r).put("b64", Base64.encodeToString(b, Base64.NO_WRAP));
      } finally { c.disconnect(); }
    }
  }
}
