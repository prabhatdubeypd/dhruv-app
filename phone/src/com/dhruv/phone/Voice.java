package com.dhruv.phone;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.k2fsa.sherpa.onnx.*;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The same voice as on the laptop. If this phone is too slow for it, the phone's own voice takes over. */
final class Voice {
  private final Context c; private final ExecutorService make = Executors.newSingleThreadExecutor(), play = Executors.newSingleThreadExecutor();
  private volatile OfflineTts mine; private TextToSpeech google; private volatile boolean googleReady, slow; private volatile int turn; volatile boolean speaking; volatile long ended;
  private final Map<String, Runnable> ends = new ConcurrentHashMap<>(); private final Map<String, GeneratedAudio> kept = new HashMap<>();
  Voice(Context c) {
    this.c = c; slow = Safe.store(c).getBoolean("slowVoice", false);
    google = new TextToSpeech(c, s -> googleReady = s == TextToSpeech.SUCCESS);
    google.setOnUtteranceProgressListener(new UtteranceProgressListener() { @Override public void onStart(String i) { } @Override public void onDone(String i) { end(i); } @Override public void onError(String i) { end(i); } @Override public void onStop(String i, boolean b) { end(i); } });
    if (!slow) new Thread(this::load, "voice").start();
  }
  private void end(String i) { Runnable r = ends.remove(i); if (r != null) r.run(); }
  private void load() {
    try {
      OfflineTtsSupertonicModelConfig s = new OfflineTtsSupertonicModelConfig(); s.setDurationPredictor("tts/duration_predictor.int8.onnx"); s.setTextEncoder("tts/text_encoder.int8.onnx"); s.setVectorEstimator("tts/vector_estimator.int8.onnx"); s.setVocoder("tts/vocoder.int8.onnx"); s.setTtsJson("tts/tts.json"); s.setUnicodeIndexer("tts/unicode_indexer.bin"); s.setVoiceStyle("tts/voice.bin");
      OfflineTtsModelConfig m = new OfflineTtsModelConfig(); m.setSupertonic(s); m.setNumThreads(4); OfflineTtsConfig o = new OfflineTtsConfig(); o.setModel(m); o.setMaxNumSentences(1); OfflineTts t = new OfflineTts(c.getAssets(), o); sound(t, "Hello.", false); sound(t, "I'm here, what can I do for you?", false); if (!slow) { for (String h : new String[] { "I'm here.", "Yes?", "Listening.", "Go ahead." }) sound(t, h, false); mine = t; } else t.release();
    } catch (Throwable e) { Dhruv.oops("voice", e); slow = true; }
  }
  private GeneratedAudio sound(OfflineTts mine, String text, boolean hindi) {
    GeneratedAudio k = kept.get(text); if (k != null) return k;
    GenerationConfig g = new GenerationConfig(); g.setSid(6); g.setSpeed(1.08f); g.setNumSteps(5); Map<String, String> x = new HashMap<>(); x.put("lang", hindi ? "hi" : "en"); g.setExtra(x);
    long t = System.nanoTime(); GeneratedAudio a = mine.generateWithConfig(text, g); double took = (System.nanoTime() - t) / 1e9, len = a.getSamples().length / (double) a.getSampleRate();
    if (len > 1.2 && took > len * 1.8) { slow = true; Safe.store(c).edit().putBoolean("slowVoice", true).apply(); }
    Safe.store(c).edit().putString("voiceSpeed", String.format(Locale.US, "%.1f s to make %.1f s", took, len)).apply();
    if (text.length() < 40 && kept.size() < 60) kept.put(text, a); return a;
  }
  /** Says it, after whatever is already waiting. `done` always runs. */
  void say(String text, Runnable done) {
    int n = turn; boolean hindi = text.codePoints().anyMatch(x -> x >= 0x900 && x < 0x980);
    make.execute(() -> {
      if (n != turn) { play.execute(done); return; }
      GeneratedAudio a = null; if (!slow && mine != null) try { a = sound(mine, text, hindi); } catch (Throwable e) { Dhruv.oops("voice", e); slow = true; }
      GeneratedAudio b = a; play.execute(() -> { try { if (n == turn) { speaking = true; if (b != null) out(b, n); else phone(text, hindi, n); } } catch (Throwable e) { Dhruv.oops("voice", e); } finally { speaking = false; ended = android.os.SystemClock.elapsedRealtime(); Dhruv.level(0); done.run(); } });
    });
  }
  private void out(GeneratedAudio a, int n) {
    float[] s = a.getSamples(); int r = a.getSampleRate(), step = r / 25;
    AudioTrack t = new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate((int) (r * 0.95)).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setBufferSizeInBytes(Math.max(step * 8, AudioTrack.getMinBufferSize(r, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT))).build();
    try {
      t.play(); short[] b = new short[step];
      for (int i = 0; i < s.length && n == turn; i += step) { int len = Math.min(step, s.length - i); double e = 0; for (int j = 0; j < len; j++) { float edge = Math.min(1f, Math.min(i + j, s.length - 1 - i - j) / 300f), v = Math.max(-1, Math.min(1, s[i + j])) * edge; e += v * v; b[j] = (short) (v * 32000); } t.write(b, 0, len); Dhruv.level(Math.min(1, Math.sqrt(e / len) * 5.5)); }
      if (n == turn) { t.stop(); for (int k = 0; k < 40 && n == turn && t.getPlaybackHeadPosition() < s.length; k++) Thread.sleep(20); } else { t.pause(); t.flush(); }
    } catch (InterruptedException e) { /* stopped */ } finally { t.release(); }
  }
  private void phone(String text, boolean hindi, int n) throws InterruptedException {
    for (int i = 0; i < 30 && !googleReady; i++) Thread.sleep(100); if (!googleReady) return;
    google.setLanguage(new Locale(hindi ? "hi" : "en", "IN")); google.setPitch(0.82f); google.setSpeechRate(1.05f);
    java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1); String id = "u" + System.nanoTime(); ends.put(id, l::countDown); Dhruv.level(0.4);
    if (google.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), id) == TextToSpeech.SUCCESS) l.await(40, java.util.concurrent.TimeUnit.SECONDS); ends.remove(id);
  }
  void hush() { turn++; google.stop(); }
  void end() { hush(); google.shutdown(); make.execute(() -> { if (mine != null) mine.release(); }); make.shutdown(); play.shutdown(); }
}
