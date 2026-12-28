/* His other bodies, made of points of light: a cube, a face and a suit of armour. Each gives places for the same number of points,
   so one can flow into the other, and any of them can burst into dust and come together again. */
export const POINTS = 9000;
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), TAU = Math.PI * 2, gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
/** A place on an egg shape. */
const egg = (cx, cy, cz, rx, ry, rz) => { const z = rnd(1, -1), a = rnd(TAU), r = Math.sqrt(1 - z * z); return [cx + Math.cos(a) * r * rx, cy + z * ry, cz + Math.sin(a) * r * rz]; };
/** A place on a tube that gets thinner, from one point to another. */
const limb = (a, b, r1, r2, flat = 1) => { const t = Math.random(), q = rnd(TAU), r = r1 + (r2 - r1) * t, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(...d), u = Math.abs(d[1]) > 0.7 * n ? [1, 0, 0] : [0, 1, 0], s = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]].map((x) => x / n), k = Math.hypot(...s) || 1, S = s.map((x) => x / k), T = [d[1] * S[2] - d[2] * S[1], d[2] * S[0] - d[0] * S[2], d[0] * S[1] - d[1] * S[0]].map((x) => x / n); return [0, 1, 2].map((i) => a[i] + d[i] * t + (S[i] * Math.cos(q) + T[i] * Math.sin(q)) * r * (i === 2 ? flat : 1)); };
const line = (a, b) => { const t = Math.random(); return a.map((x, i) => x + (b[i] - x) * t); };
const pick = (list) => { let n = Math.random() * list.reduce((s, [w]) => s + w, 0); for (const [w, f] of list) if ((n -= w) <= 0) return f(); return list[0][1](); };

function ball() { const p = Math.random(); if (p < 0.45) { const a = rnd(TAU), r = rnd(1.03, 0.82); return [Math.cos(a) * r, Math.sin(a) * r, rnd(0.03, -0.03), 0.7]; } if (p < 0.6) { const a = rnd(TAU); return [Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0, 0.4]; } return [rnd(0.42, -0.42), rnd(0.36, -0.36), rnd(0.38, -0.38), 0.9]; }
/* Cubes inside cubes, with circuits on the outer sides. */
function cube() {
  const s = [0.68, 0.68, 0.68, 0.42, 0.42, 0.2][(Math.random() * 6) | 0], p = Math.random(), ax = (Math.random() * 3) | 0, side = () => (Math.random() < 0.5 ? -s : s), v = [side(), side(), side()];
  if (p < 0.55) { v[ax] = rnd(s, -s); return [...v, 1]; } const g = 7, on = (x) => (Math.round(((x / s + 1) / 2) * g) / g) * 2 * s - s, b = (ax + 1) % 3, c = (ax + 2) % 3; v[b] = rnd(s, -s); v[c] = rnd(s, -s); if (Math.random() < 0.5) v[b] = on(v[b]); else v[c] = on(v[c]); return [...v, 0.45];
}
/* A calm face looking forward. `k` over 2 marks the lower lip and jaw, which move when he speaks. */
function depth(x, y) { const w = 0.52 * (y > 0 ? Math.sqrt(Math.max(0, 1 - (y / 0.82) ** 2)) : Math.max(0, 1 - (-y / 0.86) ** 2.6) ** 0.62), q = 1 - (x / (w || 1e-3)) ** 2; if (q <= 0) return null; let z = 0.5 * Math.sqrt(q) * (1 - 0.16 * Math.max(0, y));
  z += gauss(x, 0, 0.055 + 0.05 * gauss(y, -0.14, 0.1)) * (y < 0.16 && y > -0.2 ? 0.17 * Math.min(1, (0.2 - y) / 0.3) * (y < -0.13 ? (y + 0.2) / 0.07 : 1) : 0); for (const e of [-0.19, 0.19]) z -= 0.1 * gauss(x, e, 0.1) * gauss(y, 0.12, 0.065); z += 0.045 * gauss(y, 0.23, 0.05) * gauss(Math.abs(x), 0.18, 0.13); z += 0.05 * gauss(y, -0.33, 0.055) * gauss(x, 0, 0.13); z += 0.05 * gauss(y, -0.68, 0.09) * gauss(x, 0, 0.12); z += 0.03 * gauss(Math.abs(x), 0.3, 0.09) * gauss(y, -0.05, 0.12); return z; }
const onFace = (x, y, b) => { const z = depth(x, y); return z === null ? face() : [x, y + 0.02, z - 0.06, b]; };
function face() {
  return pick([
    [30, () => { const row = Math.round(rnd(41, 0)) / 41, y = -0.84 + row * 1.6; return onFace(rnd(0.52, -0.52), y, 0.42 + (y < -0.36 ? 2 : 0)); }], // Fine lines across, like a scan.
    [10, () => { const c = Math.round(rnd(13, 0)) / 13; return onFace(-0.5 + c, rnd(0.78, -0.84), 0.28); }],
    [9, () => { const s = Math.random() < 0.5 ? -1 : 1, t = rnd(1, -1), up = Math.random() < 0.55; return onFace(s * 0.19 + t * 0.095, 0.115 + (1 - t * t) * (up ? 0.043 : -0.03), 1.35); }],
    [4, () => { const s = Math.random() < 0.5 ? -1 : 1, a = rnd(TAU), r = 0.03 * Math.sqrt(Math.random()); return onFace(s * 0.19 + Math.cos(a) * r, 0.12 + Math.sin(a) * r, 1.9); }],
    [6, () => { const s = Math.random() < 0.5 ? -1 : 1, t = Math.random(); return onFace(s * (0.075 + t * 0.23), 0.235 + 0.035 * Math.sin(t * 2.6) + rnd(0.012, -0.012), 0.95); }],
    [6, () => { const t = rnd(1, -1); return onFace(t * 0.055 * (0.6 + Math.abs(t) * 0.5), -0.145 - (1 - t * t) * 0.02, 0.9); }],
    [6, () => { const t = rnd(1, -1); return onFace(t * 0.15, -0.325 + 0.022 * (1 - t * t) - 0.012 * gauss(t, 0, 0.22) + rnd(0.006, -0.006), 1.15); }],
    [7, () => { const t = rnd(1, -1); return onFace(t * 0.14, -0.345 - 0.05 * (1 - t * t) + rnd(0.006, -0.006), 3.15); }],
    [7, () => { const y = rnd(0.6, -0.8), w = 0.52 * (y > 0 ? Math.sqrt(1 - (y / 0.82) ** 2) : (1 - (-y / 0.86) ** 2.6) ** 0.62), s = Math.random() < 0.5 ? -1 : 1; return [s * w, y + 0.02, -0.06, 0.8 + (y < -0.36 ? 2 : 0)]; }],
    [5, () => limb([rnd(0.02, -0.02), -0.7, -0.12], [0, -1.12, -0.16], 0.2, 0.27).concat(0.3)],
  ]);
}
/* A suit of armour of his own: a plain helm, a wide chest with a star in it, and thin lines of light behind the shoulders. */
function armour() {
  const s = Math.random() < 0.5 ? -1 : 1, on = (f, b) => () => [...f(), b];
  return pick([
    [8, on(() => egg(0, 0.98, 0, 0.115, 0.155, 0.125), 0.6)], [2.4, on(() => line([-0.075, 0.99, 0.12], [-0.025, 0.975, 0.13]).map((v, i) => (i ? v : v * s)), 2)], [2, on(() => line([0, 1.14, 0.03], [s * 0.05, 1.27, -0.05]), 1.1)], [1.6, on(() => line([s * 0.1, 0.92, 0.07], [0, 0.85, 0.12]), 1)],
    [2, on(() => limb([0, 0.84, 0], [0, 0.76, 0], 0.06, 0.08), 0.5)], [15, on(() => { const y = Math.random(), a = rnd(TAU), w = 0.17 + 0.14 * y ** 0.7; return [Math.cos(a) * w, 0.3 + y * 0.46, Math.sin(a) * w * 0.55 + 0.02 * y]; }, 0.5)],
    [4, on(() => line([s * 0.28, 0.72, 0.1], [0, 0.5, 0.19]), 1.05)], [3, on(() => line([0, 0.5, 0.18], [s * 0.15, 0.3, 0.1]), 0.9)], [4, () => { const a = rnd(TAU), r = 0.055 * (0.55 + 0.45 * Math.abs(Math.cos(a * 2.5))); return [Math.cos(a) * r, 0.58 + Math.sin(a) * r, 0.2, 2]; }],
    [6, on(() => egg(s * 0.36, 0.7, 0, 0.115, 0.1, 0.12), 0.85)], [7, on(() => limb([s * 0.4, 0.62, 0], [s * 0.47, 0.32, 0], 0.07, 0.055), 0.5)], [7, on(() => limb([s * 0.47, 0.3, 0], [s * 0.5, -0.02, 0.05], 0.08, 0.055), 0.65)], [2, on(() => { const a = rnd(TAU); return [s * 0.47 + Math.cos(a) * 0.08, 0.3, Math.sin(a) * 0.08]; }, 1.3)], [3, on(() => egg(s * 0.505, -0.09, 0.06, 0.045, 0.07, 0.05), 0.9)],
    [6, on(() => limb([0, 0.31, 0], [0, 0.1, 0], 0.17, 0.2, 0.7), 0.45)], [2.5, on(() => { const a = rnd(TAU); return [Math.cos(a) * 0.205, 0.1, Math.sin(a) * 0.14]; }, 1.2)], [10, on(() => limb([s * 0.11, 0.08, 0], [s * 0.15, -0.42, 0], 0.105, 0.075), 0.5)], [2, on(() => egg(s * 0.15, -0.44, 0.03, 0.07, 0.065, 0.07), 1.1)], [10, on(() => limb([s * 0.15, -0.47, 0], [s * 0.165, -0.98, 0], 0.09, 0.055), 0.55)], [3, on(() => line([s * 0.15, -0.52, 0.09], [s * 0.165, -0.94, 0.06]), 1.1)], [3.5, on(() => egg(s * 0.17, -1.05, 0.06, 0.06, 0.045, 0.13), 0.9)],
    [6, () => { const i = (Math.random() * 7) | 0, t = Math.random() ** 1.3, a = 0.95 - i * 0.24; return [s * (0.2 + t * (0.92 - i * 0.05) * Math.cos(a)), 0.62 + t * 0.72 * Math.sin(a) - 0.1 * t * t, -0.14 - t * 0.24, 0.95 * (1 - t * 0.75)]; }],
  ]);
}
const MAKE = { rings: ball, light: ball, globe: ball, cube, face, armour };
/** Places and brightness for one body: x, y, z, k for each point. */
export function body(name) { const f = MAKE[name] || ball, a = new Float32Array(POINTS * 4); for (let i = 0; i < POINTS; i++) a.set(f(), i * 4); return a; }
export const SOLID = { cube: 1, face: 1, armour: 1 };
