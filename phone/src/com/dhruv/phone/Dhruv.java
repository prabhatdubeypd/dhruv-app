package com.dhruv.phone;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.os.*;
import android.speech.*;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Dhruv himself, running quietly behind the notification: ears, voice, memory, and the brain he shares with the laptop. */
public class Dhruv extends Service {
  static volatile Dhruv me; static final String HOME = "https://dhruv.local/";
  final Handler h = new Handler(Looper.getMainLooper()); WebView web; Ears ears; Voice voice; Db db; Main screen;
  private Bridge bridge; private boolean mic, showing; 


  static void oops(String where, Throwable e) { Log.e("dhruv", where, e); Dhruv d = me; if (d != null) Safe.store(d).edit().putString("oops", where + ": " + e).apply(); }
  static boolean locked(Context c) { return c.getSystemService(KeyguardManager.class).isDeviceLocked(); }
  static void loose(View v) { if (v.getParent() instanceof ViewGroup) ((ViewGroup) v.getParent()).removeView(v); }
  static boolean may(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
  static void level(double x) { Dhruv d = me; if (d != null && d.showing) d.emit("window.__level&&__level(" + String.format(Locale.US, "%.2f", x) + ")"); }

  private static Notification.Builder base(Context c, String id, String name, int weight) {
    NotificationManager n = c.getSystemService(NotificationManager.class); n.createNotificationChannel(new NotificationChannel(id, name, weight));
    return new Notification.Builder(c, id).setSmallIcon(R.drawable.star).setColor(0xFFFFA62B).setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, Main.class), PendingIntent.FLAG_IMMUTABLE));
  }
  static void note(Context c, int id, String title, String text) { c.getSystemService(NotificationManager.class).notify(id, base(c, "tell", "Messages from Dhruv", NotificationManager.IMPORTANCE_HIGH).setContentTitle(title).setContentText(text).setAutoCancel(true).build()); }
  private Notification card() {
    Notification.Builder b = base(this, "on", "Dhruv is on", NotificationManager.IMPORTANCE_LOW).setOngoing(true).setContentTitle(mic ? "Dhruv is listening for his name" : "Dhruv's microphone is off").setContentText(mic ? "What he hears stays on this phone until he hears his name." : "Tap Listen to turn it on.");
    b.addAction(new Notification.Action.Builder(null, mic ? "Mute" : "Listen", PendingIntent.getService(this, 1, new Intent(this, Dhruv.class).setAction(mic ? "mute" : "listen"), PendingIntent.FLAG_IMMUTABLE)).build());
    b.addAction(new Notification.Action.Builder(null, "Turn off", PendingIntent.getService(this, 2, new Intent(this, Dhruv.class).setAction("off"), PendingIntent.FLAG_IMMUTABLE)).build()); return b.build();
  }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onCreate() {
    super.onCreate(); me = this; db = new Db(this); mic = Safe.store(this).getBoolean("mic", true) && may(this, Manifest.permission.RECORD_AUDIO);
    try { startForeground(1, card()); } catch (RuntimeException e) { me = null; note(this, 2, "Tap to wake Dhruv", "Android needs one tap before he can listen again."); stopSelf(); return; } Safe.store(this).edit().putBoolean("on", true).apply();
    voice = new Voice(this); makeWeb(); if (mic) listen(true);
  }
  @Override public int onStartCommand(Intent i, int f, int id) { String a = i == null ? null : i.getAction(); if ("off".equals(a)) { Safe.store(this).edit().putBoolean("on", false).apply(); if (screen != null) screen.finish(); stopSelf(); } else if ("mute".equals(a)) listen(false); else if ("listen".equals(a)) listen(true); return START_STICKY; }
  @Override public void onDestroy() { if (voice == null) { super.onDestroy(); return; } me = null; hold(false); if (ears != null) ears.end(); voice.end(); if (Hands.me != null) Hands.me.hide(); loose(web); web.destroy(); super.onDestroy(); }

  void listen(boolean on) {
    if (on && !may(this, Manifest.permission.RECORD_AUDIO)) on = false; mic = on; Safe.store(this).edit().putBoolean("mic", on).apply();
    if (on && ears == null) { ears = new Ears(this, this::heard); ears.start(); } else if (!on && ears != null) { ears.end(); ears = null; } hold(on);
    getSystemService(NotificationManager.class).notify(1, card()); emit("window.__mic&&__mic(" + on + ")");
  }
  boolean mic() { return mic; }
  private PowerManager.WakeLock lock;
  /** Keeps the phone awake enough to hear his name with the screen off. */
  @SuppressLint("WakelockTimeout") private void hold(boolean on) { if (lock == null) { lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "dhruv:ears"); lock.setReferenceCounted(false); } if (on) lock.acquire(); else lock.release(); }

  /** Something was said. The phrase and the voice are checked here, before anything reaches the brain. */
  private void heard(float[] x, Set<String> w) {

    if (voice.speaking) { if (w.contains("STOP")) emit("window.__heard({stop:true})"); return; }
    if (SystemClock.elapsedRealtime() - (x.length - 5600) / 16 - 450 < voice.ended + 150) return; // His own voice, coming back through the microphone.
    boolean lock = locked(this), talk = bridge.awake || w.contains("DHRUV");

    if (!talk) return; // Not for him: the sound is dropped here.
    float s = -1; byte[] b = new byte[x.length * 2]; for (int i = 0; i < x.length; i++) { int v = (int) (Math.max(-1, Math.min(1, x[i])) * 32767); b[i * 2] = (byte) v; b[i * 2 + 1] = (byte) (v >> 8); }
    emit("window.__heard({name:" + w.contains("DHRUV") + ",owner:" + (s >= 0.55f) + ",locked:" + lock + ",pcm:'" + Base64.encodeToString(b, Base64.NO_WRAP) + "'})");
  }


  /* ---- his brain and face: the same code as on the laptop, shown in a private page that can't open any website ---- */
  @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"}) private void makeWeb() {
    web = new WebView(new MutableContextWrapper(this)); WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMediaPlaybackRequiresUserGesture(false); web.setBackgroundColor(0); web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    bridge = new Bridge(this); web.addJavascriptInterface(bridge, "DhruvNative");
    web.setWebChromeClient(new WebChromeClient() { @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i("dhruv", "page: " + m.message() + " @" + m.lineNumber()); return true; } @Override public boolean onJsConfirm(WebView v, String u, String t, JsResult r) { if (screen == null) { r.cancel(); return true; } new AlertDialog.Builder(screen).setMessage(t).setPositiveButton("Yes", (d, i) -> r.confirm()).setNegativeButton("No", (d, i) -> r.cancel()).setOnCancelListener(d -> r.cancel()).show(); return true; } });
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        String u = r.getUrl().toString(), p = r.getUrl().getPath(); if (!u.startsWith(HOME) || p == null || p.contains("..")) return none(); if (p.equals("/")) p = "/index.html";
        try { return new WebResourceResponse(p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream", "utf-8", getAssets().open("web" + p)); } catch (IOException e) { return none(); }
      }
      private WebResourceResponse none() { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { h.post(() -> { loose(web); web.destroy(); makeWeb(); place(); }); return true; }
    });
    web.loadUrl(HOME);
  }
  void emit(String js) { h.post(() -> { if (me == this) web.evaluateJavascript(js, null); }); }
  /** In his own window when it is open, over other apps while he is needed, and nowhere the rest of the time. */
  void active(boolean on) { h.post(() -> { showing = on || screen != null; if (on && locked(this)) Hands.wake(this); want = on; place(); }); }
  private boolean want;
  void place() {
    Hands hands = Hands.me;
    if (screen != null) { if (hands != null) hands.hide(); if (web.getParent() != screen.box) { loose(web); ((MutableContextWrapper) web.getContext()).setBaseContext(screen); screen.box.addView(web, -1, -1); } showing = true; emit("window.__full&&__full(true)"); }
    else { ((MutableContextWrapper) web.getContext()).setBaseContext(this); emit("window.__full&&__full(false)"); if (want && hands != null) hands.show(web); else { if (hands != null) hands.hide(); loose(web); } showing = want; }
  }

  /* ---- Google's ears, for people without an online key ---- */
  void hearWithPhone(String lang, java.util.function.Consumer<String> done) {
    h.post(() -> {
      if (!SpeechRecognizer.isRecognitionAvailable(this)) { done.accept(null); return; }
      Ears e = ears; new Thread(() -> { if (e != null) e.pause(true); h.post(() -> {
        SpeechRecognizer r = SpeechRecognizer.createSpeechRecognizer(this); boolean[] over = { false };
        java.util.function.Consumer<String> end = t -> { if (over[0]) return; over[0] = true; r.destroy(); if (e != null) e.pause(false); done.accept(t); };
        r.setRecognitionListener(new RecognitionListener() {
          @Override public void onResults(Bundle b) { ArrayList<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); end.accept(l == null || l.isEmpty() ? "" : l.get(0)); }
          @Override public void onError(int c) { Log.i("dhruv", "phone ears: " + c); end.accept(c == SpeechRecognizer.ERROR_NO_MATCH || c == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "" : null); }
          @Override public void onReadyForSpeech(Bundle b) { } @Override public void onBeginningOfSpeech() { } @Override public void onRmsChanged(float v) { } @Override public void onBufferReceived(byte[] b) { } @Override public void onEndOfSpeech() { } @Override public void onPartialResults(Bundle b) { } @Override public void onEvent(int t, Bundle b) { }
        });
        r.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang).putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)); h.postDelayed(() -> end.accept(""), 16000);
      }); }).start();
    });
  }

  /* ---- small things his skills ask for ---- */
  private JSONArray apps; private final Map<String, String> names = new HashMap<>();
  synchronized JSONArray apps() throws Exception { PackageManager p = getPackageManager(); JSONArray a = new JSONArray(); for (ResolveInfo r : p.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { String n = r.loadLabel(p).toString(); names.put(r.activityInfo.packageName, n); a.put(new JSONObject().put("name", n).put("pkg", r.activityInfo.packageName)); } return apps = a; }
  String appName(String pkg) { String n = names.get(pkg); if (n == null) try { n = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { n = pkg; } return n; }
  /** Opens a screen from the background, which Android allows because his accessibility service is on. */
  void go(Intent i) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); h.post(() -> { if (screen != null && !"com.dhruv.phone".equals(i.getPackage())) screen.moveTaskToBack(true); }); (Hands.me != null ? Hands.me : this).startActivity(i); }
  void alarm(long at) { AlarmManager a = getSystemService(AlarmManager.class); PendingIntent p = PendingIntent.getBroadcast(this, 9, new Intent(this, Boot.class).setAction("due"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); a.cancel(p); if (at > 0) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, Math.max(at, System.currentTimeMillis() + 500), p); }
}
