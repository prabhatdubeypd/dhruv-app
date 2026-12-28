/* Takes a sound apart, many times a second. Six kinds of sound are followed on their own, and each new stroke in any of them is a hit:
   0 kick, 1 bass and dhol, 2 drums and low voice, 3 singing and speech, 4 claps and strings, 5 cymbals and "s" sounds. */
const EDGE = [30, 115, 280, 800, 2600, 6000, 15000], GAP = [0.15, 0.13, 0.11, 0.1, 0.09, 0.075], FADE = [6, 7, 8, 7, 11, 15];
export function makeRhythm() {
  const six = () => new Float32Array(6), hit = six(), env = six(), avg = six(), top = six().fill(0.05), low = six().fill(0.2), high = six().fill(0.4), wait = six(), bars = new Float32Array(32); let old = null, room = 0.5;
  const out = { hit, env, bars, struck: 0, loud: 0, energy: 0 };
  /** `f` is the sound's strength per frequency (0 to 255), `hz` how wide each step is. `struck` says which kinds began just now, one bit each. */
  out.feed = (f, hz, dt) => {
    if (!old || old.length !== f.length) { old = Float32Array.from(f); } out.struck = 0; let all = 0;
    for (let i = 0; i < 6; i++) {
      const a = Math.max(1, Math.round(EDGE[i] / hz)), b = Math.min(f.length - 1, Math.max(a + 1, Math.round(EDGE[i + 1] / hz))); let e = 0, up = 0;
      for (let k = a; k < b; k++) { e += f[k]; const d = f[k] - old[k]; if (d > 0) up += d; } e /= 255 * (b - a); up /= 255 * (b - a); all = Math.max(all, e);
      // A stroke stands out from what this kind of sound was doing a moment ago, however loud or soft the song is.
      wait[i] -= dt; top[i] = Math.max(0.03, top[i] * Math.exp(-dt * 0.35), up); const strong = up - avg[i] * 1.5;
      if (wait[i] <= 0 && e > Math.max(0.12, high[i] - 0.18) && strong > Math.max(0.012, top[i] * 0.2)) { hit[i] = Math.max(hit[i], Math.min(1, 0.4 + (0.75 * strong) / top[i])); wait[i] = GAP[i]; out.struck |= 1 << i; } else hit[i] *= Math.exp(-dt * FADE[i]);
      avg[i] += (up - avg[i]) * Math.min(1, dt * 5);
      low[i] += (e - low[i]) * Math.min(1, dt * (e < low[i] ? 8 : 0.25)); high[i] += (e - high[i]) * Math.min(1, dt * (e > high[i] ? 12 : 0.25)); const v = e < 0.06 ? 0 : Math.max(0, Math.min(1, (e - low[i]) / Math.max(0.1, high[i] - low[i]))); env[i] += (v - env[i]) * Math.min(1, dt * (v > env[i] ? 30 : 11));
    }
    // 32 fine bands, spaced the way an ear hears them.
    room += (Math.max(0.25, all) - room) * Math.min(1, dt * (all > room ? 6 : 0.4)); let at = 40;
    for (let i = 0; i < 32; i++) { const end = at * 1.196, a = Math.max(1, Math.floor(at / hz)), b = Math.min(f.length - 1, Math.max(a, Math.floor(end / hz))); let m = 0; for (let k = a; k <= b; k++) if (f[k] > m) m = f[k]; const v = Math.max(0, Math.min(1, ((m / 255) * (1 + i * 0.012) / room - 0.6) * 2.1)); bars[i] += (v - bars[i]) * Math.min(1, dt * (v > bars[i] ? 45 : 13)); at = end; }
    old.set(f); out.loud = all; out.energy += (all - out.energy) * Math.min(1, dt * 1.2); return out;
  };
  return out;
}
/** Reads one sound line for makeRhythm. Loud songs need the wide range, or everything would be flat at the top. */
export function listenTo(node) { node.fftSize = 2048; node.smoothingTimeConstant = 0; node.minDecibels = -88; node.maxDecibels = -12; const f = new Uint8Array(node.frequencyBinCount), one = { f, hz: node.context.sampleRate / node.fftSize }; return () => { node.getByteFrequencyData(f); return one; }; }
