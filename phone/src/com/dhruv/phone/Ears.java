package com.dhruv.phone;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import com.k2fsa.sherpa.onnx.*;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** The microphone. Everything here happens on the phone: finding speech and his name. */
final class Ears extends Thread {
  interface Heard { void on(float[] sound, Set<String> words); }
  private static final int RATE = 16000, STEP = 512, LEAD = 5600, KEEP = RATE * 18;

  private final Context c; private final Heard heard;
  private volatile boolean live = true, paused, open; volatile boolean talking;
  private Vad vad; private KeywordSpotter spot; private String phrase = ""; 
  Ears(Context c, Heard h) { super("ears"); this.c = c; heard = h; testing = (c.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

  private void load() {
    AssetManager a = c.getAssets();
    SileroVadModelConfig s = new SileroVadModelConfig(); s.setModel("silero_vad.onnx"); s.setThreshold(0.5f); s.setMinSpeechDuration(0.25f); s.setMinSilenceDuration(0.45f); s.setMaxSpeechDuration(14f); s.setWindowSize(STEP);
    VadModelConfig v = new VadModelConfig(); v.setSileroVadModelConfig(s); v.setSampleRate(RATE); v.setNumThreads(1); vad = new Vad(a, v);
    OnlineTransducerModelConfig t = new OnlineTransducerModelConfig(); t.setEncoder("kws/encoder.onnx"); t.setDecoder("kws/decoder.onnx"); t.setJoiner("kws/joiner.onnx");
    OnlineModelConfig m = new OnlineModelConfig(); m.setTransducer(t); m.setTokens("kws/tokens.txt"); m.setNumThreads(1); m.setModelType("zipformer2");
    KeywordSpotterConfig k = new KeywordSpotterConfig(); k.setModelConfig(m); k.setKeywordsFile("kws/keywords.txt"); k.setMaxActivePaths(4); k.setNumTrailingBlanks(1); spot = new KeywordSpotter(a, k);
  }

  void end() { live = false; }
  /** Lets go of the microphone, so Google's ears or a phone call can have it. */
  void pause(boolean on) { paused = on; if (on) for (int i = 0; i < 40 && open; i++) try { Thread.sleep(25); } catch (InterruptedException e) { return; } }

  @SuppressWarnings("MissingPermission") @Override public void run() {
    android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO);
    try { load(); } catch (Throwable e) { Dhruv.oops("ears", e); return; }
    short[] in = new short[STEP]; float[] f = new float[STEP], past = new float[KEEP]; long at = 0;
    while (live) {
      if (paused) { nap(80); continue; }
      AudioRecord r = null;
      try {
        r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(16384, AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)));
        if (r.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("busy");
        r.startRecording(); open = true; vad.reset(); vad.clear(); at = 0;
        while (live && !paused) {
          int got = 0; while (got < STEP) { int n = r.read(in, got, STEP - got); if (n <= 0) throw new IllegalStateException("mic " + n); got += n; }
          for (int i = 0; i < STEP; i++) { f[i] = in[i] / 32768f; past[(int) ((at + i) % KEEP)] = f[i]; }
          at += STEP; if (testing && at % (STEP * 16L) == 0) trial(); vad.acceptWaveform(f); talking = vad.isSpeechDetected();
          while (!vad.empty()) { SpeechSegment s = vad.front(); float[] x = s.getSamples(); int st = s.getStart(); vad.pop(); hear(whole(past, at, st, x)); }
        }
      } catch (Throwable e) { Dhruv.oops("mic", e); nap(1500); }
      finally { talking = false; if (r != null) { try { r.stop(); } catch (Exception e) { /* it never started */ } r.release(); } open = false; }
    }
    vad.release(); spot.release();
  }
  /** The finder starts a little late, so the sound just before is put back. */
  private float[] whole(float[] past, long at, int start, float[] x) {
    long a = Math.max(Math.max(0, at - KEEP), start - LEAD); int lead = (int) (start - a); if (lead <= 0) return x;
    float[] o = new float[lead + x.length]; for (int i = 0; i < lead; i++) o[i] = past[(int) ((a + i) % KEEP)]; System.arraycopy(x, 0, o, lead, x.length); return o;
  }
  /** Only in the test build: plays a recorded file to him as if the microphone had heard it. The build for real phones never does this. */
  private final boolean testing; private void trial() throws java.io.IOException {
    java.io.File[] l = new java.io.File(c.getFilesDir(), "try").listFiles(); if (l == null || l.length == 0) return; byte[] b = java.nio.file.Files.readAllBytes(l[0].toPath()); String n = l[0].getName(); l[0].delete();
    float[] x = new float[b.length / 2]; for (int i = 0; i < x.length; i++) x[i] = (short) (b[i * 2] & 255 | b[i * 2 + 1] << 8) / 32768f; long t = System.nanoTime(); android.util.Log.i("dhruv", "trial " + n + " words " + words(x) + " ms " + (System.nanoTime() - t) / 1000000); hear(x);
  }
  private void hear(float[] x) { if (x.length < RATE / 4) return; heard.on(x, words(x)); }
  private static void nap(int ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { /* carry on */ } }

  Set<String> words(float[] x) {
    Set<String> out = new HashSet<>(); OnlineStream s = spot.createStream(phrase);
    float[] p = new float[x.length + 11200]; System.arraycopy(x, 0, p, 1600, x.length);
    for (int i = 0; i < p.length; i += 1600) {
      s.acceptWaveform(Arrays.copyOfRange(p, i, Math.min(p.length, i + 1600)), RATE);
      while (spot.isReady(s)) { spot.decode(s); String w = spot.getResult(s).getKeyword(); if (!w.isEmpty()) { if (!w.equals("DHRUV") || i < 40000) out.add(w); spot.reset(s); } }
    }
    s.release(); return out;
  }

}
