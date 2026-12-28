/* Two claps wake him. Measured on real hands: a clap is loud, rises at once and is gone in about a tenth of a second, and the second one is often three times as loud as the first.
   Keys, mouse clicks and taps are much quieter or gone in a hundredth of a second. When the sound checker is here (see speech.js), it has the last word. */
const FRAME = 80; // 5 ms at 16 kHz
const CLAP = { loud: 0.12, before: 1000, after: 700, near: 170, far: 760, alike: 6, body: 0.3 };
/** Keeps the last two and a half seconds, so the sound can be checked afterwards. */
const keeper = (n = 40000) => { let a = new Float32Array(n); return { add(f) { const b = new Float32Array(n); if (f.length >= n) b.set(f.subarray(f.length - n)); else { b.set(a.subarray(f.length)); b.set(f, n - f.length); } a = b; }, last: (sec) => a.slice(-Math.min(n, Math.round(sec * 16000))) }; };
/** `onTwo(sound, sure)`: `sure` is false when only the sound checker can tell. */
export function makeClaps(onTwo) {
  const kept = keeper(); let left = new Float32Array(0), t = 0, floor = 0.002, prev = 0, before = [], hit = null, first = null, second = null, noisy = -1e9; // `noisy`: when something else was last heard.
  const forget = () => { first = second = null; };
  const frame = (x) => {
    let peak = 0, e = 0, d = 0; for (const v of x) { peak = Math.max(peak, Math.abs(v)); e += v * v; d += (v - prev) ** 2; prev = v; }
    const rms = Math.sqrt(e / x.length); t += 5;
    if (hit) {
      hit.age += 5; hit.top = Math.max(hit.top, rms); hit.peak = Math.max(hit.peak, peak);
      if (hit.age <= 60) { hit.e += e; hit.d += d; }
      if (hit.age >= 20 && hit.age <= 60) hit.body = Math.max(hit.body, rms);
      if (hit.age >= 130) hit.tail = Math.max(hit.tail, rms);
      if (hit.age >= 155) {
        const h = hit, clap = h.tail < h.top * 0.45 && h.d / h.e > 0.2 && h.peak > CLAP.loud && h.body > h.top * CLAP.body; hit = null;
        if (!clap) { if (first || h.peak > CLAP.loud) { forget(); noisy = h.at; } } // Not a clap. A faint tick in between is no reason to give up.
        else if (second) { forget(); noisy = h.at; } // A third one: that is applause.
        else if (first && h.at - first.at >= CLAP.near && h.at - first.at <= CLAP.far && Math.max(h.top / first.top, first.top / h.top) < CLAP.alike) second = h;
        else if (first || h.at - noisy < CLAP.before) { forget(); noisy = h.at; } // Knocks keep coming: somebody is working.
        else first = h;
      }
    } else {
      const was = before.length ? Math.max(...before) : 0;
      if (peak > Math.max(0.03, floor * 10) && rms > was * 3) hit = { at: t, age: 0, e, d, top: rms, peak, tail: 0, body: 0 };
      else if (rms > Math.max(0.05, floor * 10)) { forget(); noisy = t; } // Someone is talking or music plays.
      floor += (rms - floor) * (rms < floor ? 0.05 : 0.002);
    }
    before.push(rms); if (before.length > 8) before.shift();
    if (first && !second && !hit && t - first.at > CLAP.far) { noisy = first.at; first = null; }
    if (second && !hit && t - second.at > CLAP.after) { const sure = [first, second].every((h) => h.peak > 0.2); forget(); noisy = t; onTwo(kept.last(1.7), sure); }
  };
  return { push(f) { kept.add(f); const a = new Float32Array(left.length + f.length); a.set(left); a.set(f, left.length); let i = 0; for (; i + FRAME <= a.length; i += FRAME) frame(a.subarray(i, i + FRAME)); left = a.slice(i); } };
}

/* A whistle is one clean, high tone, held for a moment, with quiet before and after. Voices and music are many tones at once. */
const W = 320; // 20 ms
/** A bell or a phone chime is also one clean tone, but it starts with a bang and fades away. A blown tone holds. */
const fades = (l) => { const n = l.length, m = (a) => a.reduce((x, y) => x + y, 0) / a.length, top = m(l.slice(0, Math.ceil(n / 4))), mid = m(l.slice(Math.floor(n / 2), Math.ceil(n * 0.8))); return mid < top * 0.45; };
export function makeWhistle(onWhistle) {
  const kept = keeper(); let left = new Float32Array(0), quiet = 0, run = 0, gap = 0, dirty = 0, last = 0, floor = 0.002, held = [], low = 0, high = 0;
  const frame = (x) => {
    let e = 0, a = 0, b = 0; for (let i = 2; i < x.length; i++) { e += x[i] * x[i]; a += (x[i] + x[i - 2]) * x[i - 1]; b += x[i - 1] * x[i - 1]; }
    const rms = Math.sqrt(e / x.length), c = b ? a / b : 0; let r = 0; for (let i = 2; i < x.length; i++) r += (x[i] + x[i - 2] - c * x[i - 1]) ** 2;
    const hz = Math.abs(c) < 2 ? (Math.acos(c / 2) * 16000) / (2 * Math.PI) : 0, loud = rms > Math.max(0.008, floor * 4), tone = loud && hz > 750 && hz < 4000 && r / (e || 1) < 0.06 && (!run || Math.abs(hz - last) < 350);
    if (tone) { if (!run && quiet < 4) { quiet = 0; return; } low = run ? Math.min(low, hz) : hz; high = run ? Math.max(high, hz) : hz; run++; held.push(rms); gap = 0; last = hz; }
    else if (run) { gap++; if (loud) dirty++; if (gap >= 10) { if (run >= 8 && run <= 90 && dirty <= 5) { const bell = fades(held); if (!bell || high > low * 1.25) onWhistle(kept.last((run + 22) / 50), run >= 14 && !bell); } /* A bell fades on one note. A whistle that fades slides. */ run = gap = dirty = 0; held = []; quiet = loud ? 0 : 10; } }
    else quiet = loud ? 0 : quiet + 1;
    if (!run) floor += (rms - floor) * (rms < floor ? 0.1 : 0.005);
  };
  return { push(f) { kept.add(f); const a = new Float32Array(left.length + f.length); a.set(left); a.set(f, left.length); let i = 0; for (; i + W <= a.length; i += W) frame(a.subarray(i, i + W)); left = a.slice(i); } };
}
