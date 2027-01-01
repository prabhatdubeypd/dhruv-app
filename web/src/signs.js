/* Signs the user teaches him. Only the shape of the hand is kept, as numbers: never a picture. */
const ASPECT = 0.75;
/** A hand as 40 numbers: where each joint is from the wrist, however near or far the hand is. Which way it points still counts. */
export function shapeOf(p) { const w = p[0], size = Math.hypot(p[9].x - w.x, (p[9].y - w.y) * ASPECT) || 0.01, out = []; for (let i = 1; i < 21; i++) out.push(Math.round(((p[i].x - w.x) / size) * 1000) / 1000, Math.round((((p[i].y - w.y) * ASPECT) / size) * 1000) / 1000); return out; }
export const gapOf = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 2) { const tip = i % 8 === 6 ? 2 : 1; n += tip * ((a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2); } return Math.sqrt(n / 25); };
/** Out of many looks at one sign: a few that stand for all, and how much the hand moved between them. Null when it was not one steady sign. */
export function learnSign(looks) {
  if (looks.length < 12) return null; const mid = looks[0].map((_, i) => looks.map((l) => l[i]).sort((a, b) => a - b)[looks.length >> 1]), far = looks.map((l) => gapOf(l, mid)).sort((a, b) => a - b), good = looks.filter((l) => gapOf(l, mid) < 0.3); if (good.length < looks.length * 0.7 || far[far.length >> 1] > 0.2) return null;
  const keep = [mid]; while (keep.length < 5) { let best = null, d = 0.05; for (const l of good) { const k = Math.min(...keep.map((x) => gapOf(l, x))); if (k > d) { d = k; best = l; } } if (!best) break; keep.push(best); } return { looks: keep, room: Math.round(Math.min(0.24, Math.max(0.15, far[Math.floor(far.length * 0.8)] * 1.6)) * 100) / 100 };
}
/** The taught sign this hand shows, if it is clearly that one and no other. */
export function knownSign(p, signs) { if (!signs?.length) return ""; const s = shapeOf(p), l = signs.map((x) => ({ x, d: Math.min(...x.looks.map((q) => gapOf(s, q))) })).sort((a, b) => a.d - b.d), [a, b] = l; return a.d < a.x.room && !(b && b.d < a.d * 1.25 && (b.x.as || b.x.name) !== (a.x.as || a.x.name)) ? a.x.as || `my:${a.x.name}` : ""; }
