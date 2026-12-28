import { listenTo } from "./rhythm.js";
/* Sounds to relax or sleep with, made on the spot. Nothing is downloaded. */
const SEC = 9;
function noise(c, kind) {
  const n = c.sampleRate * SEC, b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let brown = 0, p = [0, 0, 0], drop = 0, dv = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1; brown = (brown + 0.02 * w) / 1.02; p[0] = 0.997 * p[0] + w * 0.099; p[1] = 0.963 * p[1] + w * 0.297; p[2] = 0.57 * p[2] + w * 1.053; const pink = (p[0] + p[1] + p[2] + w * 0.185) * 0.11;
      if (kind === "rain" && Math.random() < 0.0009) { drop = 0.35 + Math.random() * 0.5; } dv = drop * w; drop *= 0.992;
      d[i] = kind === "rain" ? pink * 0.7 + dv * 0.35 : kind === "white noise" ? w * 0.18 : kind === "fan" || kind === "ocean" ? brown * 3 : pink;
    }
    const e = Math.floor(c.sampleRate * 0.5); for (let i = 0; i < e; i++) { const k = i / e; d[i] = d[i] * k + d[n - e + i] * (1 - k); } // The end runs into the start, so the loop can't be heard.
  }
  return b;
}
const SHAPE = { rain: ["highpass", 400, 0.5, 0, 0], ocean: ["lowpass", 700, 0.5, 0.09, 0.75], fan: ["lowpass", 480, 0.7, 0, 0], wind: ["bandpass", 420, 0.8, 0.13, 0.6], stream: ["bandpass", 1500, 0.5, 0.6, 0.15], "white noise": ["lowpass", 9000, 0.5, 0, 0] };
let now = null;
export function stopSound(fade = 2) { const x = now; now = null; if (!x) return; clearTimeout(x.timer); x.g.gain.setTargetAtTime(0, x.c.currentTime, fade / 3); setTimeout(() => { x.nodes.forEach((n) => n.stop()); x.g.disconnect(); }, fade * 1000 + 300); }
export function playSound(c, kind, minutes) {
  stopSound(0.5); const [type, hz, q, speed, depth] = SHAPE[kind] || SHAPE.rain, s = c.createBufferSource(), f = c.createBiquadFilter(), wave = c.createGain(), g = c.createGain(), nodes = [s];
  s.buffer = noise(c, kind); s.loop = true; s.loopEnd = SEC - 0.5; f.type = type; f.frequency.value = hz; f.Q.value = q; wave.gain.value = 1 - depth / 2;
  if (speed) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = speed; a.gain.value = depth / 2; o.connect(a); a.connect(wave.gain); o.start(); nodes.push(o); }
  s.connect(f); f.connect(wave); wave.connect(g); g.connect(c.destination); g.gain.value = 0; g.gain.setTargetAtTime(0.4, c.currentTime, 1); s.start(); c.resume();
  now = { c, g, nodes, timer: minutes ? setTimeout(() => stopSound(20), minutes * 6e4) : 0 };
}
/** Softer while someone is talking. */
export const lowerSound = (on) => now?.g.gain.setTargetAtTime(on ? 0.1 : 0.4, now.c.currentTime, 0.2);
export const soundOn = () => !!now;

/** The laptop's own sound, taken apart for his moves. Nothing is kept or sent. */
export async function musicBeat() {
  const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); s.getVideoTracks().forEach((t) => t.stop());
  if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new Error("no sound"); }
  const c = new AudioContext(), a = c.createAnalyser(), late = c.createDelay(1), sound = listenTo(a); c.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(late).connect(a);
  // Bluetooth earphones play about a fifth of a second late, so he waits that long too.
  const outs = await navigator.mediaDevices.enumerateDevices().catch(() => []); if (/bluetooth|airpods|airdopes|buds|hands-?free/i.test(outs.find((d) => d.kind === "audiooutput" && d.deviceId === "default")?.label || "")) late.delayTime.value = 0.18;
  return { sound, loud() { let x = 0; for (const v of sound().f) if (v > x) x = v; return x > 24; }, stop() { s.getTracks().forEach((t) => t.stop()); c.close(); } };
}
