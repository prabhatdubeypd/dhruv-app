import { createRequire } from "node:module";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { MODELS } from "./paths.js";
import { join } from "node:path";
import { cpus } from "node:os";
import { settings } from "./store.js";
import { forHindiVoice } from "./hindi.js";

const require = createRequire(import.meta.url);
const M = MODELS;
const LIVE = 35200; // His name is only looked for in the first two seconds of talk.
const has = (...p) => existsSync(join(M, ...p));
const threads = Math.max(2, Math.min(4, Math.floor(cpus().length / 2)));
export const earsReady = () => has("silero_vad.onnx") && (has("sherpa-onnx-whisper-base") || has("sherpa-onnx-whisper-small"));
export const voiceReady = () => readdirSync(M).some((d) => d.startsWith("vits-piper-en") || d === NATURAL);

const made = {}, NATURAL = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11", WHO = 6;
const HINDI = "sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12";
function ear(kind) {
  return (made[kind] ??= (async () => {
    const { OfflineRecognizer } = require("sherpa-onnx-node"), base = { numThreads: threads, provider: "cpu", debug: 0 };
    const d = join(M, kind === "hindi" ? HINDI : `sherpa-onnx-whisper-${kind}`);
    const modelConfig = kind === "hindi" ? { ...base, omnilingual: { model: join(d, "model.int8.onnx") }, tokens: join(d, "tokens.txt") }
      : { ...base, whisper: { encoder: join(d, `${kind}-encoder.int8.onnx`), decoder: join(d, `${kind}-decoder.int8.onnx`), language: "", task: "transcribe", tailPaddings: 800 }, tokens: join(d, `${kind}-tokens.txt`) };
    return OfflineRecognizer.createAsync({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig });
  })());
}
/** The Hindi ears sometimes write the right sounds in a sister script. Those alphabets share one layout in Unicode, so each letter maps straight to Hindi. */
export const toHindi = (t) => t.replace(/[\u0980-\u0D7F]/g, (c) => String.fromCharCode(0x0900 + (c.charCodeAt(0) & 0x7f))).replace(/(?<=[\u0900-\u097F])[a-z]+/g, (x) => x.replace(/a/g, "ा").replace(/[ei]/g, "ि").replace(/[ou]/g, "ो").replace(/n/g, "न").replace(/m/g, "म").replace(/[a-z]/g, ""));
let line = Promise.resolve();
/** Words from sound. The quick ears hear everything first. Hindi goes to the Hindi ears; `careful` asks for the slow, exact ones. */
export function hear(samples, careful = false) {
  const padded = new Float32Array(samples.length + 8000); padded.set(samples, 4800); // A little quiet around the words helps him catch the first and last one.
  const job = line.then(async () => {
    const go = async (kind) => { const r = await ear(kind), s = r.createStream(); s.acceptWaveform({ samples: padded, sampleRate: 16000 }); const x = await r.decodeAsync(s); return { text: kind === "hindi" ? toHindi(String(x.text || "")).trim() : String(x.text || "").trim(), lang: kind === "hindi" ? "hi" : String(x.lang || "").replace(/[<|>]/g, "") }; };
    const x = await go(careful && has("sherpa-onnx-whisper-small") ? "small" : "base");
    return x.lang === "en" || !has(HINDI) ? x : go("hindi");
  });
  line = job.catch(() => {});
  return job;
}
/** The Hindi ears alone. Null when they are not here yet. */
export const hearHindi = async (samples) => { if (!has(HINDI)) return null; const job = line.then(async () => { const p = new Float32Array(samples.length + 8000); p.set(samples, 4800); const r = await ear("hindi"), s = r.createStream(); s.acceptWaveform({ samples: p, sampleRate: 16000 }); return toHindi(String((await r.decodeAsync(s)).text || "")).trim(); }); line = job.catch(() => {}); return job; };
export const warmEars = async (all = true) => { await ear("base"); if (all && has(HINDI)) await ear("hindi"); if (all && has("sherpa-onnx-whisper-small")) await ear("small"); };

/* His name as a sound, so it works however the ears would spell it. */
const SPOT = "sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20", SOUNDS = ["D R UW1 V", "D R UH1 V", "D R UW0 V", "DH R UW1 V", "D R UW1 W", "D UW1 R UW1 V", "D AH0 R UW1 V", "D R UW1 F", "D R UW1 P", "D R OW1 V"];
function spotter() {
  return (made.spot ??= (() => {
    const { KeywordSpotter } = require("sherpa-onnx-node"), d = join(M, SPOT), e = "epoch-13-avg-2-chunk-8-left-64", f = join(M, "name.txt");
    writeFileSync(f, SOUNDS.map((x) => `${x} :2.5 #0.08 @DHRUV`).join("\n") + "\n");
    return new KeywordSpotter({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { transducer: { encoder: join(d, `encoder-${e}.int8.onnx`), decoder: join(d, `decoder-${e}.onnx`), joiner: join(d, `joiner-${e}.int8.onnx`) }, tokens: join(d, "tokens.txt"), numThreads: 1, provider: "cpu", debug: 0 }, maxActivePaths: 4, numTrailingBlanks: 1, keywordsFile: f });
  })());
}
/** Was his name said in the first two seconds? */
export function named(samples) {
  if (!has(SPOT)) return false;
  const k = spotter(), s = k.createStream(), f = new Float32Array(Math.min(samples.length, 35200) + 8000); f.set(samples.subarray(0, 35200), 1600);
  for (let i = 0; i < f.length; i += 1600) { s.acceptWaveform({ samples: f.slice(i, i + 1600), sampleRate: 16000 }); while (k.isReady(s)) { k.decode(s); if (k.getResult(s).keyword) return true; } }
  return false;
}

/** Cuts the microphone's sound into spoken pieces. */
export function makeCutter(onName) {
  const { Vad } = require("sherpa-onnx-node");
  const v = new Vad({ sileroVad: { model: join(M, "silero_vad.onnx"), threshold: 0.5, minSpeechDuration: 0.25, minSilenceDuration: 0.45, maxSpeechDuration: 14, windowSize: 512 }, sampleRate: 16000, debug: 0, numThreads: 1 }, 30);
  let live = null; // While someone is talking, his name is looked for at once, so he can answer before they finish.
  const spot = (chunk) => {
    if (!has(SPOT)) return;
    if (!v.isDetected()) { live = null; return; }
    if (!live) { live = { s: spotter().createStream(), n: 0, hit: false }; chunk = past.slice(-Math.max(8000, chunk.length)); live.s.acceptWaveform({ samples: new Float32Array(1600), sampleRate: 16000 }); }
    if (live.hit || live.n > LIVE) return; live.n += chunk.length; live.s.acceptWaveform({ samples: chunk, sampleRate: 16000 });
    const k = spotter(); while (k.isReady(live.s)) { k.decode(live.s); if (k.getResult(live.s).keyword) { live.hit = true; onName?.(); break; } }
  };
  let left = new Float32Array(0), past = new Float32Array(0), end = 0;
  /* The finder starts a little late, so the first word can lose its beginning. The sound just before it is added back. */
  const whole = (start, samples) => { const from = end - past.length, a = Math.max(from, start - 5600); if (start <= a || start > end) return Float32Array.from(samples); const lead = past.slice(a - from, start - from), f = new Float32Array(lead.length + samples.length); f.set(lead); f.set(samples, lead.length); return f; };
  return {
    push(f) {
      const a = new Float32Array(left.length + f.length); a.set(left); a.set(f, left.length);
      let i = 0; for (; i + 512 <= a.length; i += 512) v.acceptWaveform(a.slice(i, i + 512));
      left = a.slice(i); end += i;
      const p = new Float32Array(Math.min(past.length + i, 16000 * 18)); const keep = p.length - i; if (keep > 0) p.set(past.slice(past.length - keep)); p.set(a.slice(0, i), Math.max(0, keep)); past = p; if (onName) spot(a.slice(0, i));
      const out = [];
      while (!v.isEmpty()) { const x = v.front(false); out.push(whole(x.start, x.samples)); v.pop(); }
      return out;
    },
    get talking() { return v.isDetected(); },
    reset() { v.reset(); v.clear(); left = new Float32Array(0); past = new Float32Array(0); end = 0; },
  };
}

function voice(lang) {
  return (made["v" + lang] ??= (async () => {
    const { OfflineTts } = require("sherpa-onnx-node"), dir = readdirSync(M).find((d) => d.startsWith(`vits-piper-${lang}`));
    if (!dir) throw new Error("No voice is installed");
    const d = join(M, dir), onnx = readdirSync(d).find((f) => f.endsWith(".onnx"));
    return new OfflineTts({ model: { vits: { model: join(d, onnx), tokens: join(d, "tokens.txt"), dataDir: join(d, "espeak-ng-data"), noiseScale: 0.5, lengthScale: 1.02 }, numThreads: 2, provider: "cpu", debug: 0 }, maxNumSentences: 1 });
  })());
}
/* The natural voice speaks both languages with one throat, so he stays the same person in Hindi and English. */
const natural = () => (made.natural ??= (async () => {
  const { OfflineTts } = require("sherpa-onnx-node"), d = join(M, NATURAL), f = (x) => join(d, x);
  return OfflineTts.createAsync({ model: { supertonic: { durationPredictor: f("duration_predictor.int8.onnx"), textEncoder: f("text_encoder.int8.onnx"), vectorEstimator: f("vector_estimator.int8.onnx"), vocoder: f("vocoder.int8.onnx"), ttsJson: f("tts.json"), unicodeIndexer: f("unicode_indexer.bin"), voiceStyle: f("voice.bin") }, numThreads: threads, provider: "cpu", debug: 0 }, maxNumSentences: 1 });
})());
const useNatural = () => has(NATURAL) && (settings().voice === "natural" || !readdirSync(M).some((d) => d.startsWith("vits-piper-en")));
export const warmVoice = () => (useNatural() ? natural() : voice("en"));
/** Splits long answers so the first words come quickly. */
export const pieces = (t) => (t.replace(/^([^,.!?।]{8,60},) /, "$1\u0001").split("\u0001").flatMap((x) => x.match(/[^.!?।]+[.!?।]*/g) || [x])).reduce((a, s) => { if (a.length > 1 && (a.at(-1) + s).length < 60) a[a.length - 1] += s; else a.push(s); return a; }, []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
const said = new Map(); // Short things he says often are kept, so they come out at once.
const keep = (key, text, r) => { if (text.length < 40) { said.set(key, r); if (said.size > 80) said.delete(said.keys().next().value); } return r; };
export async function speak(text) {
  const nat = useNatural(), key = `${nat} ${text}`;
  if (said.has(key)) return said.get(key);
  if (nat) {
    const hindi = /[\u0900-\u097F]/.test(text), { GenerationConfig } = require("sherpa-onnx-node"), t = await natural();
    const a = await t.generateAsync({ text: hindi ? forHindiVoice(text) : text, enableExternalBuffer: false, generationConfig: new GenerationConfig({ sid: WHO, speed: 1.08, numSteps: 5, extra: { lang: hindi ? "hi" : "en" } }) });
    return keep(key, text, { samples: a.samples, rate: a.sampleRate });
  }
  const hi = /[\u0900-\u097F]/.test(text) && readdirSync(M).some((d) => d.startsWith("vits-piper-hi"));
  const t = await voice(hi ? "hi" : "en"), a = await t.generateAsync({ text: hi ? text : text.replace(/\bDhruv\b/gi, "Droov"), sid: 0, speed: 1, enableExternalBuffer: false });
  return keep(key, text, { samples: a.samples, rate: a.sampleRate });
}
