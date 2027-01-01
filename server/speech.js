import { createRequire } from "node:module";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { MODELS } from "./paths.js";
import { join } from "node:path";
import { cpus } from "node:os";
import { settings } from "./store.js";
import { forHindiVoice } from "./hindi.js";
import { commands } from "./intents.js";

const require = createRequire(import.meta.url);
const M = MODELS;
const LIVE = 35200; // His name is only looked for in the first two seconds of talk.
const has = (...p) => existsSync(join(M, ...p));
const threads = Math.max(2, Math.min(4, Math.floor(cpus().length / 2)));
export const earsReady = () => has("silero_vad.onnx") && (has("sherpa-onnx-whisper-base") || has("sherpa-onnx-whisper-small"));
export const voiceReady = () => readdirSync(M).some((d) => d.startsWith("vits-piper-en") || d === NATURAL);

const made = {}, NATURAL = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11";
const HINDI = "sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12";
/** AI4Bharat's Hindi ears are smaller and make less than half the mistakes. Older copies of him have the first ones until the new ones have come down. */
const BEST = "hindi-ears.onnx", best = () => has(BEST) && has("hindi-ears.txt"), hindiHere = () => best() || has(HINDI);
function ear(kind) {
  if (kind === "hindi" && best()) kind = "best";
  return (made[kind] ??= (async () => {
    const { OfflineRecognizer } = require("sherpa-onnx-node"), base = { numThreads: threads, provider: "cpu", debug: 0 };
    const d = join(M, kind === "hindi" ? HINDI : `sherpa-onnx-whisper-${kind}`);
    const modelConfig = kind === "best" ? { ...base, nemoCtc: { model: join(M, BEST) }, tokens: join(M, "hindi-ears.txt") } : kind === "hindi" ? { ...base, omnilingual: { model: join(d, "model.int8.onnx") }, tokens: join(d, "tokens.txt") }
      : { ...base, whisper: { encoder: join(d, `${kind}-encoder.int8.onnx`), decoder: join(d, `${kind}-decoder.int8.onnx`), language: "", task: "transcribe", tailPaddings: 800 }, tokens: join(d, `${kind}-tokens.txt`) };
    return OfflineRecognizer.createAsync({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig });
  })());
}
/* Spoken Hindi and Urdu are nearly the same, so the ears sometimes write Hindi in Urdu letters. He only ever shows Hindi letters. */
const URDU = { "ب": "ब", "پ": "प", "ت": "त", "ٹ": "ट", "ث": "स", "ج": "ज", "چ": "च", "ح": "ह", "خ": "ख़", "د": "द", "ڈ": "ड", "ذ": "ज़", "ر": "र", "ڑ": "ड़", "ز": "ज़", "ژ": "ज़", "س": "स", "ش": "श", "ص": "स", "ض": "ज़", "ط": "त", "ظ": "ज़", "غ": "ग़", "ف": "फ़", "ق": "क़", "ک": "क", "ك": "क", "گ": "ग", "ل": "ल", "م": "म", "ن": "न", "ہ": "ह", "ه": "ह", "ۃ": "ह" };
const BREATH = { "क": "ख", "ग": "घ", "च": "छ", "ज": "झ", "ट": "ठ", "ड": "ढ", "त": "थ", "द": "ध", "प": "फ", "ब": "भ", "ड़": "ढ़" };
const WHOLE = { "یوٹیوب": "यूट्यूब", "واٹس": "व्हाट्स", "ایپ": "ऐप", "اور": "और", "گانا": "गाना", "گانے": "गाने", "ہے": "है", "ہیں": "हैं", "میں": "में", "کو": "को", "کا": "का", "کی": "की", "کے": "के", "سے": "से", "پر": "पर", "بھی": "भी", "کرو": "करो", "کریں": "करें", "کر": "कर", "دو": "दो", "بند": "बंद", "کھولو": "खोलो", "چلاؤ": "चलाओ", "چلاو": "चलाओ", "بجاؤ": "बजाओ", "سلپ": "स्लीप", "گوٹو": "गो टू", "کروم": "क्रोम", "آواز": "आवाज़", "کم": "कम", "نہیں": "नहीं", "کیا": "क्या", "مجھے": "मुझे", "اوپن": "ओपन", "پلے": "प्ले", "سونگ": "सॉन्ग" };
function fromUrdu(w) {
  if (WHOLE[w]) return WHOLE[w];
  let out = ""; const cons = () => /[\u0915-\u0939\u093c\u0958-\u095f]$/u.test(out);
  for (const c of w) {
    if (URDU[c]) out += URDU[c]; else if (c === "ھ") out = out.replace(/ड़$|.$/u, (x) => BREATH[x] || x + "ह");
    else if (c === "ا" || c === "آ" || c === "أ") out += cons() ? "ा" : c === "آ" || out ? "आ" : "अ"; else if (c === "و" || c === "ؤ") out += cons() ? "ो" : out ? "ओ" : "व"; else if (c === "ی" || c === "ي" || c === "ئ") out += cons() ? "ी" : out ? "ई" : "य"; else if (c === "ے") out += cons() ? "े" : "ए"; else if (c === "ں") out += "ं"; else if (c === "ع") out += out ? "" : "अ"; else if (!/[\u0600-\u06ff]/.test(c)) out += c;
  }
  return out;
}
/** Only Hindi and English letters are left. Null when it was some other language, or a jumble. */
export function twoTongues(t) {
  const alphabets = [/[\u0900-\u097F]/, /[\u0600-\u06FF]/, /[a-z]/i, /[\u0980-\u0D7F]/].filter((r) => r.test(t)).length;
  if (/[^\u0000-\u007F\u0600-\u06FF\u0900-\u0D7F\u2000-\u206F₹]/.test(t) || (alphabets > 2 && t.length > 60)) return null;
  return toHindi(t).replace(/[^\s.,!?।]*[\u0600-\u06FF][^\s.,!?।]*/g, fromUrdu).replace(/[؟،۔]/g, "").trim();
}
/** The Hindi ears sometimes write the right sounds in a sister script. Those alphabets share one layout in Unicode, so each letter maps straight to Hindi. */
export const toHindi = (t) => t.replace(/[\u0980-\u0D7F]/g, (c) => String.fromCharCode(0x0900 + (c.charCodeAt(0) & 0x7f))).replace(/(?<=[\u0900-\u097F])[a-z]+/g, (x) => x.replace(/a/g, "ा").replace(/[ei]/g, "ि").replace(/[ou]/g, "ो").replace(/n/g, "न").replace(/m/g, "म").replace(/[a-z]/g, ""));
/** Small slips the Hindi ears make in English words. */
const neat = (t) => t.replace(/\u094d{2,}/g, "\u094d").replace(/एप्प?(?![\u0900-\u097F])/g, "ऐप").replace(/व्हात्स/g, "व्हाट्स").replace(/य[ुू][तट](?:्य)?[ुू]ब[ेे]?(?![\u0900-\u097F])/g, "यूट्यूब").replace(/(^| )ताइमर/g, "$1टाइमर");
let line = Promise.resolve();
/** Words from sound. The quick ears hear everything first. Hindi goes to the Hindi ears; `careful` asks for the slow, exact ones. */
export function hear(samples, careful = false) {
  const padded = new Float32Array(samples.length + 8000); padded.set(samples, 4800); // A little quiet around the words helps him catch the first and last one.
  const job = line.then(async () => {
    const go = async (kind) => { const r = await ear(kind), s = r.createStream(); s.acceptWaveform({ samples: padded, sampleRate: 16000 }); const x = await r.decodeAsync(s); const w = String(x.text || "").trim(), two = twoTongues(kind === "hindi" ? neat(w) : w); return { text: two ?? "", sure: two !== null, lang: kind === "hindi" ? "hi" : String(x.lang || "").replace(/[<|>]/g, "") }; };
    const x = await go(careful && has("sherpa-onnx-whisper-small") ? "small" : "base");
    if (!hindiHere()) return x; if (x.lang !== "en") return go("hindi");
    if (!x.text || commands(x.text)) return x; const h = await go("hindi"); return commands(h.text) ? h : x; // Hinglish is often taken for English. The ears that hear a real request win.
  });
  line = job.catch(() => {});
  return job;
}
/** A quick listen for plain English commands. Null when it was not clearly English. */
export const hearQuick = (samples) => { const p = new Float32Array(samples.length + 8000); p.set(samples, 4800); const job = line.then(async () => { const r = await ear("base"), s = r.createStream(); s.acceptWaveform({ samples: p, sampleRate: 16000 }); const x = await r.decodeAsync(s); return /en/.test(x.lang || "") ? String(x.text || "").trim() : null; }); line = job.catch(() => {}); return job; };
/** The Hindi ears alone. Null when they are not here yet. */
export const hearHindi = async (samples) => { if (!hindiHere()) return null; const job = line.then(async () => { const p = new Float32Array(samples.length + 8000); p.set(samples, 4800); const r = await ear("hindi"), s = r.createStream(); s.acceptWaveform({ samples: p, sampleRate: 16000 }); return (twoTongues(neat(String((await r.decodeAsync(s)).text || ""))) || "").trim(); }); line = job.catch(() => {}); return job; };
export const warmEars = async (all = true) => { await ear("base"); if (all && hindiHere()) await ear("hindi"); if (all && has("sherpa-onnx-whisper-small")) await ear("small"); };

/* The sound checker knows five hundred everyday sounds. It decides whether a crack was hands and a tone was a whistle. */
const GOOD = { clap: /^(?:Clapping|Hands|Finger snapping|Slap, smack|Whack, thwack|Sound effect|Plop|Applause)$/, whistle: /^(?:Whistling|Whistle)$/ };
const BAD = { clap: /^(?:Speech|Music|Singing|Television|Typing|Computer keyboard|Typewriter|Mouse|Click|Clicking|Tick|Tick-tock|Clock|Tap|Knock|Door|Slam|Cupboard open or close|Drawer open or close|Drum|Snare drum|Dishes, pots, and pans)$/, whistle: /^(?:Speech|Singing|Music|Ringtone|Telephone bell ringing|Beep, bleep|Alarm|Smoke detector, smoke alarm|Bird|Chirp, tweet|Bell|Chime|Ding)$/ };
/** Null when the checker is not here yet. */
export function soundIs(samples, what) {
  if (!has("sounds.onnx") || !has("sounds.csv")) return null;
  const { AudioTagging } = require("sherpa-onnx-node"), t = (made.sounds ??= new AudioTagging({ model: { zipformer: { model: join(M, "sounds.onnx") }, numThreads: 2, provider: "cpu", debug: 0 }, labels: join(M, "sounds.csv"), topK: 12 }));
  const s = t.createStream(); s.acceptWaveform({ samples, sampleRate: 16000 }); const r = t.compute(s, 12), top = (re) => r.filter((x) => re.test(x.name)).reduce((n, x) => n + x.prob, 0), good = top(GOOD[what]), bad = top(BAD[what]);
  return what === "clap" ? good > 0.1 && good > bad * 1.3 : good > 0.3 && good > bad;
}

/* His name as a sound, so it works however the ears would spell it. */
const SPOT = "sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20", SOUNDS = ["D R UW1 V", "D R UH1 V", "D R UW0 V", "DH R UW1 V", "D R UW1 W", "D UW1 R UW1 V", "D AH0 R UW1 V", "D R UW1 F", "D R UW1 P", "D R OW1 V"];
/** A name the user chose, as sounds. Null means Dhruv. */
let own = null;
export const listenFor = (sounds) => { own = sounds; made.spot = null; };
function spotter() {
  return (made.spot ??= (() => {
    const { KeywordSpotter } = require("sherpa-onnx-node"), d = join(M, SPOT), e = "epoch-13-avg-2-chunk-8-left-64", f = join(M, "name.txt");
    writeFileSync(f, (own || SOUNDS).map((x) => `${x} :${own ? 2 : 2.5} #${own ? 0.12 : 0.08} @NAME`).join("\n") + "\n");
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
    if (!live) { live = { k: spotter(), s: null, n: 0, hit: false }; live.s = live.k.createStream(); chunk = past.slice(-Math.max(8000, chunk.length)); live.s.acceptWaveform({ samples: new Float32Array(1600), sampleRate: 16000 }); }
    if (live.hit || live.n > LIVE) return; live.n += chunk.length; live.s.acceptWaveform({ samples: chunk, sampleRate: 16000 });
    const k = live.k; while (k.isReady(live.s)) { k.decode(live.s); if (k.getResult(live.s).keyword) { live.hit = true; onName?.(); break; } }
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
      while (!v.isEmpty()) { const x = v.front(false); const w = whole(x.start, x.samples); w.at = Math.max(0, x.start - (w.length - x.samples.length)); out.push(w); v.pop(); }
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
  return OfflineTts.createAsync({ model: { supertonic: { durationPredictor: f("duration_predictor.int8.onnx"), textEncoder: f("text_encoder.int8.onnx"), vectorEstimator: f("vector_estimator.int8.onnx"), vocoder: f("vocoder.int8.onnx"), ttsJson: f("tts.json"), unicodeIndexer: f("unicode_indexer.bin"), voiceStyle: f("voice.bin") }, numThreads: 2, provider: "cpu", debug: 0 }, maxNumSentences: 1 });
})());
const useNatural = () => has(NATURAL) && (settings().voice === "natural" || !readdirSync(M).some((d) => d.startsWith("vits-piper-en")));
export const warmVoice = () => (useNatural() ? natural() : voice("en"));
/* A very long sentence is cut at a comma or a joining word. While one piece is being made nothing else can be, so a new question would have to wait for it. */
const shorter = (s) => { if (s.length <= 120) return [s]; let at = -1; for (const m of s.matchAll(/, |(?<=[^,]) (?=(?:and|which|who|while|but|because|where|और|जो|लेकिन) )/g)) { const i = m.index + (m[0][0] === "," ? 1 : 0); if (i > 35 && s.length - i > 25 && (at < 0 || Math.abs(i - 85) < Math.abs(at - 85))) at = i; } return at < 0 ? [s] : [s.slice(0, at), ...shorter(s.slice(at).trim())]; };
/** Splits long answers so the first words come quickly. */
export const pieces = (t, whole = false) => ((!whole ? t.replace(/^(?:([^,.!?।]{8,60},)|([^,.!?।]{16,60}?)(?= (?:who|which|that|because|known as|where|जो|जिस|क्योंकि) [^.!?।]{24})) /, "$1$2\u0001") : t).split("\u0001").flatMap((x) => x.match(/[^.!?।]+[.!?।]*/g) || [x])).reduce((a, s) => { if (a.length > 1 && !s.startsWith("\n") && (a.at(-1) + s).length < 60) a[a.length - 1] += s; else a.push(s); return a; }, []).flatMap((s) => (whole ? [s] : shorter(s.trim()))).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
/** Is there enough sound ready to start, or would he stop in the middle of a sentence to make the rest? `pace` is seconds of work for one second of sound. */
export const enough = (ready, pace, next) => !next || pace * next.length * 0.065 <= ready;
const said = new Map(); // Short things he says often are kept, so they come out at once.
const keep = (key, text, r) => { if (text.length < 40) { said.set(key, r); if (said.size > 80) said.delete(said.keys().next().value); } return r; };
/** `quick` starts sooner. The rest of an answer is made more smoothly, while he is already talking. */
export async function speak(text, quick = true) {
  const nat = useNatural(), who = Math.max(0, Math.min(9, settings().speaker | 0)), pace = settings().pace || 1, key = `${nat} ${who} ${pace} ${text}`;
  if (said.has(key)) return said.get(key);
  if (nat) {
    const hindi = /[\u0900-\u097F]/.test(text), { GenerationConfig } = require("sherpa-onnx-node"), t = await natural();
    const a = await t.generateAsync({ text: hindi ? forHindiVoice(text) : text, enableExternalBuffer: false, generationConfig: new GenerationConfig({ sid: who, speed: 1.06 * pace, numSteps: quick ? 5 : 9, extra: { lang: hindi ? "hi" : "en" } }) });
    return keep(key, text, { samples: a.samples, rate: a.sampleRate });
  }
  const hi = /[\u0900-\u097F]/.test(text) && readdirSync(M).some((d) => d.startsWith("vits-piper-hi"));
  const t = await voice(hi ? "hi" : "en"), a = await t.generateAsync({ text: hi ? text : text.replace(/\bDhruv\b/gi, "Droov"), sid: 0, speed: pace, enableExternalBuffer: false });
  return keep(key, text, { samples: a.samples, rate: a.sampleRate });
}
