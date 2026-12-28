/* Knowing whose voice it is. Only a list of numbers about the voice is kept, never the sound, and it stays on this laptop. */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DATA, settings } from "./store.js";
import { hasPart, partPath } from "./parts.js";
const require = createRequire(import.meta.url), FILE = join(DATA, "voice.json");
let made = null, me;
const unit = (v) => { const n = Math.hypot(...v) || 1; return Float32Array.from(v, (x) => x / n); };
export const likeness = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export function print(samples) {
  if (!hasPart("me")) return null; const { SpeakerEmbeddingExtractor } = require("sherpa-onnx-node"); made ??= new SpeakerEmbeddingExtractor({ model: partPath("me", "me.onnx"), numThreads: 2, debug: 0 });
  const s = made.createStream(); s.acceptWaveform({ samples, sampleRate: 16000 }); s.inputFinished(); return made.isReady(s) ? unit(made.compute(s, false)) : null;
}
export const known = () => { if (me === undefined) try { me = Float32Array.from(JSON.parse(readFileSync(FILE, "utf8"))); } catch { me = null; } return me; };
export function learnVoice(list) { const v = new Float32Array(list[0].length); for (const p of list) p.forEach((x, i) => { v[i] += x; }); me = unit(v); writeFileSync(FILE, JSON.stringify(Array.from(me, (x) => +x.toFixed(5)))); }
export function forgetVoice() { me = null; rmSync(FILE, { force: true }); }
/** Very short sounds say little about a voice, so they need less proof. */
export function isMe(samples) {
  if (!settings().onlyMe || !known() || samples.length < 16000 * 0.7) return true;
  const p = print(samples); return !p || likeness(p, known()) > (samples.length > 16000 * 2 ? 0.46 : samples.length > 16000 * 1.2 ? 0.4 : 0.33);
}
