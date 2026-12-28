/* Two claps wake him. A clap is a sudden, hissy crack that is gone in a tenth of a second. A spoken word starts softer, lasts longer and is less hissy. */
const FRAME = 80; // 5 ms at 16 kHz
export function makeClaps(onTwo) {
  let left = new Float32Array(0), t = 0, floor = 0.002, prev = 0, before = [], hit = null, first = 0, second = 0;
  const frame = (x) => {
    let peak = 0, e = 0, d = 0; for (const v of x) { peak = Math.max(peak, Math.abs(v)); e += v * v; d += (v - prev) ** 2; prev = v; }
    const rms = Math.sqrt(e / x.length); t += 5;
    if (hit) {
      hit.age += 5; hit.e += e; hit.d += d; hit.top = Math.max(hit.top, rms);
      if (hit.age >= 60) hit.tail = Math.max(hit.tail, rms);
      if (hit.age >= 110) {
        const clap = hit.tail < hit.top * 0.3 && hit.d / hit.e > 0.35, at = hit.at; hit = null;
        if (!clap) first = second = 0;
        else if (second) first = second = 0; // A third one: that is applause.
        else if (first && at - first >= 140 && at - first <= 900) second = at;
        else first = at;
      }
    } else {
      const was = before.length ? Math.max(...before) : 0;
      if (peak > Math.max(0.09, floor * 14) && rms > was * 4) hit = { at: t, age: 0, e, d, top: rms, tail: 0 };
      else if (rms > Math.max(0.05, floor * 10)) first = second = 0; // Someone is talking or music plays.
      floor += (rms - floor) * (rms < floor ? 0.05 : 0.002);
    }
    before.push(rms); if (before.length > 8) before.shift();
    if (second && !hit && t - second > 450) { first = second = 0; onTwo(); }
  };
  return { push(f) { const a = new Float32Array(left.length + f.length); a.set(left); a.set(f, left.length); let i = 0; for (; i + FRAME <= a.length; i += FRAME) frame(a.subarray(i, i + FRAME)); left = a.slice(i); } };
}

/* A whistle is one clean, high tone, held for a moment, with quiet before and after. Voices and music are many tones at once. */
const W = 320; // 20 ms
export function makeWhistle(onWhistle) {
  let left = new Float32Array(0), quiet = 0, run = 0, gap = 0, dirty = 0, last = 0, floor = 0.002;
  const frame = (x) => {
    let e = 0, a = 0, b = 0; for (let i = 2; i < x.length; i++) { e += x[i] * x[i]; a += (x[i] + x[i - 2]) * x[i - 1]; b += x[i - 1] * x[i - 1]; }
    const rms = Math.sqrt(e / x.length), c = b ? a / b : 0; let r = 0; for (let i = 2; i < x.length; i++) r += (x[i] + x[i - 2] - c * x[i - 1]) ** 2;
    const hz = Math.abs(c) < 2 ? (Math.acos(c / 2) * 16000) / (2 * Math.PI) : 0, loud = rms > Math.max(0.008, floor * 4), tone = loud && hz > 750 && hz < 4000 && r / (e || 1) < 0.06 && (!run || Math.abs(hz - last) < 350);
    if (tone) { if (!run && quiet < 6) { quiet = 0; return; } run++; gap = 0; last = hz; }
    else if (run) { gap++; if (loud) dirty++; if (gap >= 10) { if (run >= 14 && run <= 90 && dirty <= 5) onWhistle(); run = gap = dirty = 0; quiet = loud ? 0 : 10; } }
    else quiet = loud ? 0 : quiet + 1;
    if (!run) floor += (rms - floor) * (rms < floor ? 0.1 : 0.005);
  };
  return { push(f) { const a = new Float32Array(left.length + f.length); a.set(left); a.set(f, left.length); let i = 0; for (; i + W <= a.length; i += W) frame(a.subarray(i, i + W)); left = a.slice(i); } };
}
